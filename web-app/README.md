# GeoBuzz web client

Premium React client for the GeoBuzz location-automation API. It shares the
backend (`../backend`) with the Flutter app, so accounts, automations and
activity are the same on both clients.

```bash
npm install
cp .env.example .env
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
```

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api` on localhost, otherwise `https://geobuzz-backend.onrender.com/api` | GeoBuzz API base URL |
| `VITE_GOOGLE_AUTH` | `true` | Set to `false` to hide "Continue with Google" |

Google sign-in reuses the Firebase project from the Flutter app
(`geobuzz-9c0dc`). Add the deployed web domain under **Firebase Authentication →
Settings → Authorized domains**, otherwise sign-in returns
`auth/unauthorized-domain`. The backend must verify tokens for the same
project (`FIREBASE_PROJECT_ID=geobuzz-9c0dc`).

## Structure

```
src/
  lib/        API client, auth context, shared types
  components/ design-system primitives + custom OSM tile map
  pages/      Landing, Auth, Overview, Automations, Map, Activity, Settings
```

The map is a small Web-Mercator tile renderer built on OpenStreetMap raster
tiles (no API key required), so there is no Leaflet/Google Maps dependency to
keep in sync.
