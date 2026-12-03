import { createListeningHandler } from '../../server/listening.mjs'

const listening = createListeningHandler({
  getConfig: () => ({
    username: process.env.LASTFM_USERNAME,
    apiKey: process.env.LASTFM_API_KEY,
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID,
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    spotifyListeningUrl: process.env.SPOTIFY_LISTENING_URL,
  }),
})

export default (request) => listening(request.method)
