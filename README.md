# DR.Car — Car Dealership App

DR.Car is a full-stack car dealership platform: an Expo (React Native) app for
iOS, Android and web, backed by a Node.js/Express/MongoDB REST API. Buyers can
browse, search and compare cars, view details and galleries, manage their
account and receive real-time notifications. Admins can manage cars, brands,
categories and car specifications, view users and send broadcasts.

The app supports English and Arabic (with RTL layout) and light/dark themes.

## Features

- **Accounts:** email/password signup and login, email verification, forgot/reset
  password, change password, Google sign-in, JWT access tokens with refresh
  rotation, logout.
- **Catalog:** cars, brands, categories, car specifications (transmission/fuel
  types), featured cars, image galleries, advanced search and filters.
- **Notifications:** in-app notification center, Socket.IO real-time updates and
  Firebase Cloud Messaging push notifications.
- **Admin:** dashboard stats, car CRUD with Cloudinary image uploads, brand and
  category management, notification broadcast, user role management.
- **Client experience:** offline-aware caching, retry logic in the API client,
  pull-to-refresh, skeleton loaders, Arabic/English localization and theming.

## Tech stack

| Layer | Technologies |
|---|---|
| Frontend | Expo SDK 54, React 19, React Native 0.81, Expo Router, Redux Toolkit, TanStack Query, Axios, i18next, Socket.IO client, MMKV |
| Backend | Node.js, Express 4, Mongoose 8, MongoDB (local or Atlas), JWT, Socket.IO, Redis (optional cache), Cloudinary, Nodemailer/Resend, Firebase Admin (FCM) |
| Tooling | npm (backend), Yarn (frontend), ESLint, EAS Build/Submit |

## Repository structure

```text
.
├── backend/                  Express API
│   ├── src/
│   │   ├── controllers/      Request handlers
│   │   ├── models/           Mongoose schemas
│   │   ├── routes/           REST endpoints
│   │   ├── middleware(s)/    Auth, RBAC, error handling, Redis cache
│   │   ├── services/         FCM push notifications
│   │   ├── utils/            Email, verification, password reset, role helpers
│   │   ├── migrations/       One-off database migrations
│   │   ├── seeders/          Demo data seeder
│   │   └── docs/             JWT and RBAC guides
│   ├── scripts/              Export / import / connection-test scripts
│   └── backup/               Local-only database backups (exports ignored)
└── frontend/                 Expo app
    ├── app/                  Expo Router screens and API routes
    ├── components/           UI components
    ├── services/             API client, auth, notifications, caching
    ├── store/                Redux Toolkit store and slices
    ├── contexts/             Theme, language, interaction lock
    ├── hooks/, lib/, utils/  Shared hooks and helpers
    ├── locales/              en.json and ar.json
    ├── assets/               Icons, splash screens, fonts
    └── scripts/              prebuild checks
```

## Prerequisites

- Node.js 20 LTS or newer and npm
- Yarn (frontend uses `yarn.lock`)
- MongoDB (local instance or MongoDB Atlas connection string)
- Git
- For native builds: an Expo account with your own EAS project (`EAS_OWNER` and
  `EAS_PROJECT_ID` in `frontend/.env`), and the Android/iOS toolchains or EAS
  cloud builds. iOS builds require macOS for local builds; EAS cloud builds can
  run from Windows.

Optional services (the API degrades gracefully without them): Redis, Cloudinary,
SMTP/Gmail or Resend, Google OAuth, Firebase Cloud Messaging.

## Quick start

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
# edit .env with your MongoDB URI and secrets
npm run migrate:up
npm run seed              # OPTIONAL: wipes collections and inserts demo data
npm run dev
```

The API listens on `http://localhost:5000` by default. Check it with:

```bash
curl http://localhost:5000/api/health
```

The seed script **deletes existing data** before inserting demo users, brands,
categories, cars and notifications. Demo credentials it creates:

- Admin: `admin@drcar.com` / `admin123456`
- User: `john.smith@email.com` / `user123456`

Never run the seeder against production data.

### 2. Frontend

```bash
cd frontend
yarn install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
# fill in your own API URL, Google OAuth client IDs and EAS project
cp google-services.json.example google-services.json
# replace google-services.json with your Firebase Android config (needed for Android push/builds)
yarn start
```

Then press `a` (Android), `i` (iOS) or `w` (web), or run `yarn android`,
`yarn ios` or `yarn web` directly. If the API runs on a physical device, set
`EXPO_PUBLIC_API_BASE_URL` to your machine's LAN IP, for example
`http://192.168.1.20:5000/api`, not `localhost`, and add the same origin to
`CORS_ORIGINS` in `backend/.env`.

A development build (`yarn build:development`) is recommended for native
modules, push notifications and Google sign-in; Expo Go only covers basic UI.

## Environment variables

Copy `.env.example` to `.env` in each folder. Real `.env` files are git-ignored.

### Backend (`backend/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB / Atlas connection string |
| `JWT_SECRET` | Yes | Signs access/refresh tokens; use a long random value |
| `PORT` | No | API port (default `5000`) |
| `NODE_ENV` | No | `development` or `production` |
| `JWT_EXPIRE`, `JWT_ISSUER`, `JWT_AUDIENCE`, `REFRESH_TOKEN_TTL_DAYS` | No | Token lifetime/claims |
| `FRONTEND_URL` | No | Deep-link base used in password-reset redirects (e.g. `drcar://`) |
| `BACKEND_URL`, `BASE_URL` | No | Public API URL used in links and local upload URLs |
| `REDIS_URL` | No | Redis cache; caching is disabled when unreachable |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For uploads | Car/brand/category images |
| `EMAIL_PROVIDER`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | No | Gmail SMTP email (default provider) |
| `RESEND_API_KEY`, `RESEND_DEFAULT_FROM` | No | Resend email when `EMAIL_PROVIDER=resend` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For Google sign-in | Google OAuth |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | No | FCM push notifications |
| `DEPLOY_ENV` | No | Set to `cloud` behind a reverse proxy (e.g. Render) |
| `CORS_ORIGINS` | No | Comma-separated extra dev origins (e.g. a LAN Expo URL) |
| `EXPO_HOSTED_PATTERN` | No | Regex for Expo-hosted preview origins allowed in production |
| `DEV_FRONTEND_URL` | No | Expo Go base URL for dev password-reset deep links (default `exp://localhost:8081`) |

Without email or FCM credentials, those features log a warning and are
disabled instead of crashing the server.

### Frontend (`frontend/.env`)

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | API base URL, e.g. `http://localhost:5000/api` |
| `EXPO_PUBLIC_SOCKET_URL` | Socket.IO origin, e.g. `http://localhost:5000` |
| `EXPO_PUBLIC_ENABLE_SOCKET` | `true`/`false` |
| `EXPO_PUBLIC_FRONTEND_URL` | App/web origin used in redirects |
| `EXPO_PUBLIC_APP_ENV` | `development`, `staging` or `production` |
| `EXPO_PUBLIC_DEALERSHIP_PHONE`, `EXPO_PUBLIC_DEALERSHIP_EMAIL` | Contact details shown in the app (placeholders if unset) |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID`, `_WEB_CLIENT`, `_CLIENT_ID_IOS`, `_CLIENT_ID_ANDROID` | Google OAuth client IDs |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project for push notifications |
| `EAS_OWNER` | Your Expo account username (used by EAS builds) |
| `EAS_PROJECT_ID` | Your EAS project ID from `eas init` / expo.dev |

`EXPO_PUBLIC_*` values are embedded in the client bundle and are **not
secrets** — never put API keys or private keys in this file. `app.config.js`
takes all environment-specific values from this file (or Expo's runtime
environment); there are no live account IDs or production URLs checked in.

### Configuring your own external services

- **Firebase Android:** download your own `google-services.json` from the
  Firebase console and replace the example file. It is git-ignored.
- **Google Sign-In:** create OAuth client IDs for web, iOS and Android for your
  own project and put them in `frontend/.env` and (for backend token exchange)
  `backend/.env`.
- **EAS builds:** set `EAS_OWNER` and `EAS_PROJECT_ID` locally, then create the
  `EXPO_PUBLIC_*` variables in your EAS project environment (the build profiles
  in `eas.json` contain no account-specific values).
- **Play Store submission:** download your own service-account key to
  `frontend/google-service-account.json` (git-ignored).

## Commands

### Backend (`backend/`)

| Command | Description |
|---|---|
| `npm run dev` | Start API with nodemon |
| `npm start` | Start API with Node |
| `npm run seed` | Wipe and seed demo data (destructive) |
| `npm run migrate:up` | Run all database migrations up |
| `npm run migrate:down` | Run all database migrations down |
| `npm run migrate:oauth` | Run only the Google OAuth user-field migration |
| `node scripts/export-data.js` | Export current database to `backup/database-export.json` |
| `node scripts/import-data.js` | Import that export (replaces target data) |
| `node scripts/test-app-connection.js` | Check DB connection and collection counts |

`npm test` is a placeholder that exits with an error; there is no automated
backend test suite yet.

### Frontend (`frontend/`)

| Command | Description |
|---|---|
| `yarn start` | Start the Expo dev server |
| `yarn android` / `yarn ios` / `yarn web` | Start on a specific platform |
| `yarn lint` | Run Expo ESLint |
| `yarn prebuild` | Validate required files and env (`EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_GOOGLE_CLIENT_ID`, `EAS_PROJECT_ID`) |
| `yarn build:web` | Export the web build |
| `yarn preview` | Serve the exported web build from `dist/` |
| `yarn build:development` | EAS development build |
| `yarn build:preview` | EAS internal preview build |
| `yarn build:production` | EAS production build |
| `yarn submit:android` / `yarn submit:ios` | Submit production builds with EAS |

Android production submission also needs a `google-service-account.json` Play
Console service-account key in `frontend/` (never commit it). Two test files
exist under `store/` and `contexts/`, but no test runner or `test` script is
configured yet.

## API overview

Base URL: `/api` (local default `http://localhost:5000/api`).

| Route prefix | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `/auth` | Signup, login, refresh, logout, profile, email verification, password reset/change, push token |
| `/cars` | List/search/filter cars, featured cars, car detail; admin create/update/delete with images |
| `/categories`, `/brands` | List and admin CRUD |
| `/car-specs` | Transmission and fuel types (admin mutations) |
| `/notifications` | User notification history, read/delete, admin broadcast and maintenance |
| `/pushtokens` | Register, list, remove and clean up device push tokens |
| `/admin` | Dashboard stats, user listing, role updates, admin car routes |

Google OAuth routes are mounted separately at `/oauth/google/redirect` and
`/api/auth/google/*`; the Expo client also exposes server API routes under
`frontend/app/api/auth/` for the web OAuth flow. Most mutating endpoints require
`Authorization: Bearer <accessToken>`; admin routes additionally require the
`admin` role.

## Architecture notes

- **API layering:** `routes/` wires middleware and controllers; `controllers/`
  hold business logic; `models/` define Mongoose schemas; `middlewares/` handles
  JWT auth, role checks and errors; `middleware/cacheMiddleware.js` adds
  optional Redis response caching with ETag support and cache invalidation on
  writes.
- **Auth:** short-lived JWT access tokens plus rotating refresh tokens stored
  in the database; request rate limiting on auth and global API routes. See
  `backend/src/docs/JWT_SECURITY_GUIDE.md` and
  `backend/src/docs/ROLE_BASED_ACCESS_CONTROL.md`.
- **Real-time:** Socket.IO (polling transport) pushes notification updates to
  authenticated users; sender falls back to FCM for background delivery.
- **Media:** new car, brand and category images are uploaded to Cloudinary.
  The backend still serves `backend/uploads/` at `/uploads` for legacy records.
  The folder is created at runtime and git-ignored; it is not included in this
  repository. Keep it on the server if existing records point to `/uploads/...`;
  otherwise it is safe to migrate those files to Cloudinary and remove it.
- **Frontend data flow:** `services/api.ts` handles auth headers, token refresh
  and retries; Redux Toolkit slices hold auth, cars, brands, categories, admin
  and notification state; TanStack Query manages server-state caching; custom
  caches in `services/cache/` use MMKV/AsyncStorage for offline support.
- **Security:** `helmet`, CORS allow-list, rate limiting, input validation with
  `express-validator`, bcrypt password hashing, role-based access checks.

## Testing and known gaps

- No working automated tests are wired up: the backend `test` script is a
  placeholder and the frontend has no test script or installed runner.
- Several older docs contain legacy emoji/broken encoding; behavior described
  above is taken from the current source.
- `eas.json` contains no account-specific values, and `app.config.js` reads
  OAuth/Firebase/EAS identifiers from environment variables. Server secrets
  belong only in `backend/.env` or your deployment/EAS environment settings.

## Security notes for this public repository

- This repository is a sanitized public snapshot: no live `.env` files,
  database exports, runtime uploads, `node_modules`, build output, real Firebase
  config (`google-services.json`), Play Store keys, EAS project ID, production
  API URLs, OAuth client IDs or personal contact details are tracked.
- Templates are provided instead: `.env.example` in both apps,
  `frontend/google-services.json.example`, and placeholder dealership contact
  details in `frontend/config/appConfig.ts` (real contact details come from the
  ignored `frontend/.env` via `EXPO_PUBLIC_DEALERSHIP_PHONE` and
  `EXPO_PUBLIC_DEALERSHIP_EMAIL`).
- Never commit real credentials. Generate fresh secrets for your deployment;
  the demo credentials in `src/seeders/seedData.js` are public and are only for
  local development.
- If you add a database export locally with `scripts/export-data.js`, remember
  that it contains real user data. It stays local only while `backup/` remains
  git-ignored; never force-add it.

## Further documentation

- `backend/scripts/README.md` — backup, import and DB connection scripts
- `backend/backup/README.md` — local backup handling and git-ignore guidance
- `backend/src/docs/JWT_SECURITY_GUIDE.md` — token design and security notes
- `backend/src/docs/ROLE_BASED_ACCESS_CONTROL.md` — roles and middleware
- `frontend/services/README.md` — API client, retries and error handling
- `frontend/services/cache/README.md` — client cache system
