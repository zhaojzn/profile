import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeSpotifyStatus } from './spotify-status.mjs'
import { createListeningHandler } from './listening.mjs'

const song = {
  title: 'A song',
  artist: 'An artist',
  album: 'An album',
  spotifyUrl: 'https://open.spotify.com/track/0123456789abcdefghijkl',
  imageUrl: 'https://i.scdn.co/image/cover',
  isPlaying: true,
}

test('direct Spotify status strips tokens, device metadata and account fields', () => {
  const result = sanitizeSpotifyStatus({
    configured: true,
    accessToken: 'private-token',
    device: { id: 'private-device' },
    track: { ...song, refreshToken: 'private-refresh' },
  })
  assert.equal(result.source, 'spotify')
  assert.equal(result.track.isPlaying, true)
  assert.equal(result.track.artworkSource, 'spotify')
  assert.equal(JSON.stringify(result).includes('private'), false)
})

test('direct Spotify listener does not call blocked Last.fm or require a Last.fm key', async () => {
  const handler = createListeningHandler({
    getConfig: () => ({
      spotifyListeningUrl: 'https://backend.example/api/listening',
    }),
    fetcher: async (url) => {
      assert.equal(url, 'https://backend.example/api/listening')
      return Response.json({ configured: true, track: song })
    },
  })
  const response = await handler()
  const data = await response.json()
  assert.equal(response.status, 200)
  assert.equal(data.track.title, song.title)
  assert.equal(data.source, 'spotify')
})

test('unconnected and temporarily failing Spotify sources return safe JSON availability', async () => {
  for (const upstream of [
    () =>
      Response.json({
        configured: false,
        reason: 'spotify_connection_required',
        track: null,
      }),
    () => new Response('Bad gateway', { status: 502 }),
  ]) {
    const handler = createListeningHandler({
      getConfig: () => ({
        spotifyListeningUrl: 'https://backend.example/api/listening',
      }),
      fetcher: async () => upstream(),
    })
    const response = await handler()
    const data = await response.json()
    assert.equal(response.status, 200)
    assert.equal(data.status, 'unavailable')
    assert.equal(data.track, null)
  }
})

test('no player/history is an honest empty result, while unsafe links are rejected', () => {
  assert.equal(
    sanitizeSpotifyStatus({ configured: true, track: null }).track,
    null
  )
  assert.equal(
    sanitizeSpotifyStatus({
      configured: true,
      track: { ...song, spotifyUrl: 'javascript:alert(1)' },
    }).status,
    'unavailable'
  )
  const result = sanitizeSpotifyStatus({
    track: {
      ...song,
      imageUrl: 'https://untrusted.example/cover',
      isPlaying: false,
      playedAt: '2026-12-02T22:00:00Z',
    },
  })
  assert.equal(result.track.imageUrl, null)
  assert.equal(result.track.playedAt, '2026-12-02T22:00:00.000Z')
})
