# Honey Chain: Beekeeper-to-Buyer

Honest honey traceability, harvest planning, processing evidence, and buyer marketplace application built with React, TypeScript, Tailwind CSS, and Node.js/Express.

## Current Mode & Important Accuracy Notes

- **Demo Preview Mode:** When Firebase credentials are not configured, the application runs in **Demo Preview** mode using an in-memory server store seeded with fictional data marked **DEMO DATA**. Demo sign-in is for evaluation only and is disabled if Firebase production credentials are configured.
- **No Fabricated Claims:**
  - QR codes link to recorded batch history and never certify purity on their own.
  - Exact apiary GPS coordinates are stored privately and never returned on public `/trace/:publicToken` passports.
  - Marketplace prices are explicitly labeled **Seller-entered price** (no simulated live market feed).
  - Payment gateway integration is marked **Not configured** unless real provider credentials are added.
  - Hive scale readings represent whole-hive weight on a purpose-built platform load-cell base; extracted honey weight is recorded separately on a calibrated bench scale.

## Running Locally

```bash
npm install
npm run dev
```

The Express server + Vite frontend runs at `http://localhost:3000`.

Run unit and API security tests:

```bash
npx --yes tsx --test shared/core.test.ts server/api.test.ts
```

Build and start in production mode:

```bash
npm run build
npm start
```

## Production Firebase Setup Guide

1. Create a Firebase project in the Firebase Console.
2. Enable **Authentication** -> Sign-in method -> **Email/Password** (with email verification) and/or **Google**.
3. Create a **Firestore** database in your chosen region.
4. Deploy the included `firestore.rules` file via Firebase CLI (`firebase deploy --only firestore:rules`), and add your first coordinator UID into `/coordinators/{uid}` manually via the Firebase Console (coordinator rights are never self-assignable from the client).
5. Copy `.env.example` to `.env` (or configure secrets in your hosting environment) with your Firebase project values (`FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_FIRESTORE_DATABASE_ID`).

## Registering Real IoT Hive Scale Sensors

1. Set a strong server-side `DEVICE_INGEST_SECRET` in `.env` (or enroll each device in the **IoT Devices** workspace page with its own per-device secret).
2. Mount the hive on a calibrated platform load-cell scale base (do not place loose weight sensors directly on soil).
3. Send JSON readings from your gateway to `POST /api/devices/:deviceId/telemetry` with header `x-device-secret: <secret>`:

```bash
curl -X POST http://localhost:3000/api/devices/HIVE-SCALE-01/telemetry \
  -H "Content-Type: application/json" \
  -H "x-device-secret: YOUR_DEVICE_SECRET" \
  -d '{
    "hiveId": "hive-sat-01",
    "recordedAt": "2026-11-29T10:15:00Z",
    "temperatureC": 34.2,
    "humidityPct": 58,
    "totalHiveWeightKg": 35.4,
    "batteryPct": 92,
    "signalRssiDbm": -71
  }'
```

The server validates the credential, hive assignment, timestamp (rejecting future or duplicate timestamps), and physical bounds before storing the reading as **Device measured**.

## Authoritative Government / Lab Integrations

- **Hive registries:** No external government hive registry API is assumed; use the **Authorized CSV Import** tool on the Apiaries page for approved records.
- **FSSAI & Legal Metrology labels:** Use the admin compliance checklist inside the Printable Label drawer before using any printed jar label commercially.
