# profile
personal profile.

## Running log

The existing Stravify API supplies recorded Strava best efforts for 5K, 10K,
half marathon and marathon. PBs use elapsed effort times, never an extrapolated
average pace. A distance without a recorded effort stays empty.

Run details use Strava's activity-level average/max heart rate and exact zone
buckets. The frontend does not estimate zones from age, an assumed maximum,
or downsampled chart streams. Whole-number zone percentages total 100%.
Spotify supplies matching song covers and track links; Last.fm still supplies
the listening history. Backend caches are additive and don't modify Strava
activity descriptions or replace music history.

## Listening status

The homepage reads `/api/now-playing` and checks every 30 seconds while the page
is visible. With `SPOTIFY_LISTENING_URL` configured, it uses the portfolio's
direct Spotify reader: currently playing, or the real most recently played
track when no player is active. Song links and artwork come from Spotify.
The AWS backend stores/refreshes the user's OAuth tokens; no refresh token,
private account data or playback/device metadata reaches the browser.

The owner must approve `user-read-currently-playing` and
`user-read-recently-played` through the existing Spotify OAuth callback.
The owner/admin setup command in Stravify, `connectPortfolioSpotify.ts`, uses
AWS IAM credentials to create a ten-minute, single-use connection link for the
fixed portfolio owner. Consent and sign-in still happen on Spotify. It does
not expose an anonymous connect endpoint or accept a public user ID.

Without a direct Spotify source URL, the legacy Last.fm reader remains
available. It shows the current track, or the latest scrobble when idle:

1. Connect Spotify Scrobbling and Spotify Playback in your
   [Last.fm application settings](https://www.last.fm/settings/applications).
2. Get a [Last.fm API key](https://www.last.fm/api/account/create).
3. Copy `.env.example` to `.env.local`, fill in `LASTFM_USERNAME` and
   `LASTFM_API_KEY`, and run `npm run dev`. Local environment files are ignored
   by Git. The key is only used by the server; do not add a `VITE_` prefix.
4. On Netlify, add the same environment variables for the production context,
   using the default scopes (or **Functions** if your plan supports scope
   selection). Mark the API key as secret, then redeploy. The included function
   and redirect handle the endpoint.

Until connected/configured, or if the selected provider is unavailable, the listening line stays hidden.
An outage never presents a cached track as currently playing. The endpoint caches
successful responses for 25 seconds to limit upstream requests.

Last.fm requires an active Pro subscription on the API key owner's account for
`user.getRecentTracks` as of December 1, 2026. Its error 33 is reported as
`{ status: "unavailable", reason: "lastfm_pro_required", track: null }` with
HTTP 200, rather than a misleading 502/Cloudflare gateway error. Other provider
outages also return a safe availability result. Failures back off for a minute;
rate limits respect `Retry-After`. No cached song is mislabeled as playing live.
Spotify app credentials by themselves provide artwork only; live Spotify
listening uses the separate user authorization described above.

### Spotify album artwork (optional)

Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` from a
[Spotify Developer app](https://developer.spotify.com/dashboard) to `.env.local`
and to the production Netlify environment. Mark the client secret as secret.
Do not use `VITE_` prefixes or commit credentials. Restart Vite after editing
local configuration; redeploy after changing production configuration.

The server uses Spotify's
[client credentials flow](https://developer.spotify.com/documentation/web-api/tutorials/client-credentials-flow)
to match the Last.fm song by title and artist, preferring the matching album.
This is a public catalog lookup; it doesn't request access to your Spotify
account or change how listening status is determined. Spotify development-mode
apps currently require the app owner to have Premium.

With a match, the cover and song link point to Spotify. Artwork is cached for
six hours, access tokens are reused until shortly before expiry, and rate-limit
responses honor `Retry-After`. Missing credentials, unmatched songs, or Spotify
errors leave Last.fm's song and artwork intact. Missing/broken covers show the
local music-note icon instead of a broken image.
