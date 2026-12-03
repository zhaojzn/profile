// An explicit allowlist keeps OAuth/account fields out of the public widget,
// even if the private backend's response shape changes in the future.
export function sanitizeSpotifyStatus(data) {
  const unavailable = {
    configured: data?.configured !== false,
    source: 'spotify',
    status: 'unavailable',
    track: null,
    reason: [
      'spotify_connection_required',
      'spotify_reconnect_required',
      'spotify_permission_required',
      'rate_limited',
    ].includes(data?.reason)
      ? data.reason
      : 'upstream_unavailable',
    retryAfterSeconds:
      data?.configured === false
        ? 5
        : Math.min(900, Math.max(5, Number(data?.retryAfterSeconds) || 60)),
  }
  if (!data || data.status === 'unavailable' || data.configured === false)
    return unavailable
  if (data.track === null)
    return {
      configured: true,
      source: 'spotify',
      profileUrl: 'https://open.spotify.com/',
      track: null,
    }
  const track = data.track
  if (typeof track?.title !== 'string' || typeof track?.artist !== 'string')
    return unavailable
  let spotifyUrl
  try {
    const url = new URL(track.spotifyUrl)
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'open.spotify.com' ||
      !/^\/track\/[a-zA-Z0-9]{22}$/.test(url.pathname)
    )
      return unavailable
    spotifyUrl = `${url.origin}${url.pathname}`
  } catch {
    return unavailable
  }
  let imageUrl = null
  try {
    const url = new URL(track.imageUrl)
    if (url.protocol === 'https:' && url.hostname === 'i.scdn.co')
      imageUrl = url.href
  } catch {}
  const played = track.playedAt ? new Date(track.playedAt) : null
  const isPlaying = track.isPlaying === true
  return {
    configured: true,
    source: 'spotify',
    profileUrl: 'https://open.spotify.com/',
    track: {
      title: track.title.slice(0, 500),
      artist: track.artist.slice(0, 500),
      album: typeof track.album === 'string' ? track.album.slice(0, 500) : '',
      imageUrl,
      url: spotifyUrl,
      spotifyUrl,
      artworkSource: 'spotify',
      isPlaying,
      playedAt:
        !isPlaying && played && Number.isFinite(played.getTime())
          ? played.toISOString()
          : null,
    },
  }
}
