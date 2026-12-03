import { createSpotifyArtworkResolver } from './spotify-artwork.mjs'
import { sanitizeSpotifyStatus } from './spotify-status.mjs'

const CACHE_MS = 25_000
const UPSTREAM_TIMEOUT_MS = 6_000
const FAILURE_BACKOFF_MS = 60_000

class ListeningUnavailable extends Error {
  constructor(reason, retryAfterSeconds = 60) {
    super('Listening status unavailable.')
    this.reason = reason
    this.retryAfterSeconds = retryAfterSeconds
  }
}

function upstreamFailure(response, data) {
  const code = Number(data?.error)
  if (code === 33) return new ListeningUnavailable('lastfm_pro_required')
  if (code === 10 || code === 26)
    return new ListeningUnavailable('lastfm_api_key_rejected')
  if (code === 6) return new ListeningUnavailable('lastfm_account_unavailable')
  if (response.status === 429 || code === 29) {
    const retry = Number(response.headers.get('Retry-After')) || 60
    return new ListeningUnavailable(
      'rate_limited',
      Math.min(900, Math.max(30, retry))
    )
  }
  return new ListeningUnavailable('upstream_unavailable')
}

function json(body, status = 200, cache = false) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': cache
        ? 'public, max-age=15, s-maxage=25, must-revalidate'
        : 'no-store',
    },
  })
}

function safeUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function normalizeTrack(track) {
  if (!track?.name) return null
  const artist =
    typeof track.artist === 'string'
      ? track.artist
      : track.artist?.['#text'] || track.artist?.name || ''
  const images = Array.isArray(track.image) ? track.image : []
  const image =
    images.find((item) => item.size === 'large' && item['#text']) ||
    images
      .slice()
      .reverse()
      .find((item) => item['#text'])
  const timestamp = Number(track.date?.uts)
  const isPlaying =
    track['@attr']?.nowplaying === 'true' || track['@attr']?.nowplaying === true
  return {
    title: track.name,
    artist,
    album:
      typeof track.album === 'string'
        ? track.album
        : track.album?.['#text'] || '',
    imageUrl: image?.['#text']?.includes('2a96cbd8b46e442fc41c2b86b821562f')
      ? null
      : safeUrl(image?.['#text']),
    url: safeUrl(track.url),
    spotifyUrl: `https://open.spotify.com/search/${encodeURIComponent(
      `${track.name} ${artist}`.trim()
    )}`,
    isPlaying,
    playedAt:
      !isPlaying && Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp * 1000).toISOString()
        : null,
  }
}

// Shared by the local Vite preview and the deployed Netlify function.
// No Spotify session or Last.fm write permission is needed for this read.
export function createListeningHandler({
  getConfig,
  fetcher = fetch,
  now = Date.now,
}) {
  let cached = null
  let pending = null
  const resolveArtwork = createSpotifyArtworkResolver({ fetcher, now })

  return async function listening(method = 'GET') {
    if (method !== 'GET') {
      const response = json({ error: 'Method not allowed.' }, 405)
      response.headers.set('Allow', 'GET')
      return response
    }

    const config = getConfig()
    const { username, apiKey } = config
    const spotifyListeningUrl = config.spotifyListeningUrl?.trim()
    if (!spotifyListeningUrl && (!username?.trim() || !apiKey?.trim())) {
      return json({ configured: false, track: null })
    }
    const identity = JSON.stringify([
      username?.trim(),
      apiKey?.trim(),
      spotifyListeningUrl,
      config.spotifyClientId?.trim(),
      config.spotifyClientSecret?.trim(),
    ])
    if (cached?.identity === identity && cached.until > now()) {
      return json(cached.body, 200, cached.cacheable)
    }

    if (!pending || pending.identity !== identity) {
      const promise = (async () => {
        if (spotifyListeningUrl) {
          const url = new URL(spotifyListeningUrl)
          if (url.protocol !== 'https:')
            throw new ListeningUnavailable('upstream_unavailable')
          const response = await fetcher(url.href, {
            signal: AbortSignal.timeout(8_000),
            headers: { Accept: 'application/json' },
          })
          if (!response.ok)
            throw new ListeningUnavailable('upstream_unavailable')
          const body = sanitizeSpotifyStatus(await response.json())
          const ttl =
            body.status === 'unavailable'
              ? body.retryAfterSeconds * 1000
              : CACHE_MS
          cached = {
            identity,
            until: now() + ttl,
            body,
            cacheable: body.status !== 'unavailable',
          }
          return body
        }
        const params = new URLSearchParams({
          method: 'user.getrecenttracks',
          user: username.trim(),
          api_key: apiKey.trim(),
          format: 'json',
          limit: '1',
        })
        const response = await fetcher(
          `https://ws.audioscrobbler.com/2.0/?${params}`,
          {
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
            headers: { Accept: 'application/json' },
          }
        )
        // Last.fm returns a structured error for subscription/auth failures.
        // Read it even on 403 so an account restriction is not mislabeled as
        // a gateway outage (or replaced by Cloudflare's HTML error page).
        const data = await response.json().catch(() => null)
        if (!response.ok || data?.error || !data?.recenttracks)
          throw upstreamFailure(response, data)
        const items = data.recenttracks.track
        const track = normalizeTrack(Array.isArray(items) ? items[0] : items)
        const spotify = await resolveArtwork(track, config)
        if (spotify) {
          track.fallbackImageUrl = track.imageUrl
          track.imageUrl = spotify.imageUrl
          track.spotifyUrl = spotify.spotifyUrl
          track.artworkSource = 'spotify'
        }
        const body = {
          configured: true,
          profileUrl: `https://www.last.fm/user/${encodeURIComponent(
            username.trim()
          )}`,
          track,
        }
        cached = { identity, until: now() + CACHE_MS, body, cacheable: true }
        return body
      })()
      pending = { identity, promise }
    }

    const request = pending
    try {
      const body = await request.promise
      return json(body, 200, body.status !== 'unavailable')
    } catch (error) {
      // Never label cached listening activity as live after an upstream failure.
      // This optional widget can be unavailable while the endpoint is healthy.
      // Return a truthful availability result, not a 502 for the whole route.
      const reason =
        error instanceof ListeningUnavailable
          ? error.reason
          : 'upstream_unavailable'
      const retryAfterSeconds =
        error instanceof ListeningUnavailable
          ? error.retryAfterSeconds
          : FAILURE_BACKOFF_MS / 1000
      const body = {
        configured: true,
        ...(spotifyListeningUrl ? { source: 'spotify' } : {}),
        status: 'unavailable',
        track: null,
        reason,
        retryAfterSeconds,
      }
      cached = {
        identity,
        until: now() + retryAfterSeconds * 1000,
        body,
        cacheable: false,
      }
      return json(body)
    } finally {
      if (pending === request) pending = null
    }
  }
}
