<div align="center">

  <img src="mobile/flutter_app/assets/images/app_logo.png" alt="GeoBuzz Logo" width="120" style="border-radius: 26px;" />

  # GeoBuzz
  ### **"Your phone knows where you are. GeoBuzz knows what to do."**

  [![Flutter](https://img.shields.io/badge/Flutter-3.x-02569B?style=for-the-badge&logo=flutter&logoColor=white)](https://flutter.dev)
  [![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev)
  [![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
  [![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.tech)
  [![License](https://img.shields.io/badge/License-MIT-14563F?style=for-the-badge)](LICENSE)

  <p align="center">
    <strong>GeoBuzz</strong> turns the places in your life into quiet automations.
    Cross a boundary and the phone silences itself, an alarm rings, a reminder
    appears, or hardware controls open — evaluated on device, synced only when
    you choose.
  </p>

  <p align="center">
    <a href="#-two-clients-one-account">Clients</a> •
    <a href="#-features">Features</a> •
    <a href="#-design-language">Design</a> •
    <a href="#-getting-started">Getting Started</a> •
    <a href="#-api">API</a>
  </p>
</div>

---

## 📱 Two clients, one account

| | Flutter app | React web app |
|:---|:---|:---|
| Path | `mobile/flutter_app` | `web-app` |
| Platforms | Android, iOS, Web, Windows | Browser |
| Role | Full geofence engine, native alarms, sound profiles, on-device evaluation | Premium workspace: overview, automations, live map, activity, settings |
| Auth | Email + Google (Firebase) | Email + Google (Firebase) |

Both clients share the same Express API, PostgreSQL database and account, so a
place created in the web console appears on the phone and vice versa.

---

## ✨ Features

### Flutter (mobile + desktop)
- **On-device geofence engine** with discrete `OUTSIDE → INSIDE → OUTSIDE`
  transitions, accuracy outlier rejection and optional immediate baseline
  trigger.
- **Native Android actions** via MethodChannels: sound profiles / DND, alarms
  with vibration, Wi-Fi and Bluetooth controls, notifications.
- **Alarms** with looping audio, vibration and a floating dismiss banner.
- **Live map + radar** on OpenStreetMap tiles, radius visualisation and place
  search.
- **Local-first storage** (SQLite) with cloud sync when online.

### React (web console)
- **Editorial landing page**, sign-in / sign-up, Google sign-in.
- **Overview** with engine status, KPIs, live map, saved places and recent
  activity.
- **Automations** with search, filters, create/edit, enable/pause, test trigger
  and delete.
- **Map** with a dependency-light OSM tile renderer, geofence rings and
  “locate me”.
- **Activity** grouped by day with event filters and clear-history.
- **Settings** with account summary, API endpoint and privacy/terms.

---

## 🎨 Design language

The authenticated experience was rebuilt around a restrained, editorial system —
closer to a print magazine than a typical dashboard:

| Token | Value | Use |
|:---|:---|:---|
| Paper | `#F4F1E8` | App canvas |
| Card | `#FCFAF4` | Panels |
| Ink | `#131A16` | Headlines, primary buttons |
| Forest | `#14563F` | Single accent, active states |
| Terracotta | `#AD5F39` | Alarms / attention |
| Ochre | `#B98A2E` | Bluetooth / warning |
| Line | `#DED8C9` | Hairline borders |

- **Playfair Display** for display headlines, system sans (Inter on web) for UI.
- Generous whitespace, hairline rules, quiet shadows — no neon gradients or
  glassmorphism.
- Flutter design tokens live in `mobile/flutter_app/lib/core/theme/premium_theme.dart`.
  Redesign touchpoints are marked `[PREMIUM]` inside the Dart files.
- Web tokens live in `web-app/src/styles.css`.

---

## 🚀 Getting started

### Prerequisites
- Flutter SDK `>= 3.3`
- Node.js `>= 18` and npm
- A PostgreSQL database (Neon, Supabase or local)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env       # then set DATABASE_URL and JWT_SECRET
npm run dev
```

The API runs at `http://localhost:5000/api`. Tables are created automatically on
first connection.

`GOOGLE_CLIENT_IDS` is optional: leave it empty to accept any verified
Firebase/Google ID token, or pin the allowed OAuth client ids in production.

### 2. Flutter app

```bash
cd mobile/flutter_app
flutter pub get
flutter run -d chrome      # or a connected device
```

API host selection (`lib/core/config/api_config.dart`):
- Web on localhost → `http://localhost:5000/api`
- Android emulator → `http://10.0.2.2:5000/api`
- Release / deployed web → `https://geobuzz-backend.onrender.com/api`

Override with `--dart-define=API_URL=https://your-api.example.com`.

### 3. React web app

```bash
cd web-app
npm install
cp .env.example .env       # set VITE_API_URL if not localhost
npm run dev                # http://localhost:5173
```

Build with `npm run build` (output in `web-app/dist`).

### Google sign-in notes
- Firebase project: `geobuzz-9c0dc` (set `FIREBASE_PROJECT_ID=geobuzz-9c0dc` on
  the deployed backend).
- Add every deployed web domain under **Firebase → Authentication → Settings →
  Authorized domains**, otherwise the popup returns `auth/unauthorized-domain`.
- The backend verifies the Firebase ID token server-side; the client can no
  longer claim an arbitrary email address.
- Set `VITE_GOOGLE_AUTH=false` to hide the Google button on web while a domain is
  being verified.

---

## 📡 API

### Auth (`/api/auth`)
- `POST /register` — create an account (name, email, password ≥ 6 chars).
- `POST /login` — returns a signed JWT.
- `POST /google` — verifies a Firebase ID token and signs in / registers.
- `GET /me` — current profile.

### Rules (`/api/rules`, JWT required)
- `GET /` — list automations.
- `POST /` — create.
- `PUT /:id` — update.
- `PATCH /:id/toggle` — enable / pause.
- `DELETE /:id` — delete.

### History (`/api/history`, JWT required)
- `GET /` — paginated activity.
- `POST /` — record a trigger.
- `DELETE /` — clear activity.

---

## 🧪 Testing

```bash
cd mobile/flutter_app
flutter analyze
flutter test

cd ../../web-app
npm run typecheck
npm run build
```

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE`.

<div align="center">
  <sub>Built with care by <strong>Rakshak</strong> and the GeoBuzz Engineering Team.</sub>
</div>
