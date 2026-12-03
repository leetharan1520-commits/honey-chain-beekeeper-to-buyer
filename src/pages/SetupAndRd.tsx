import { useApp } from '../context/AppContext';

export function SetupAndRd() {
  const { systemStatus } = useApp();

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1917]">
          Firebase Setup Guide, R&D & Assumptions
        </h1>
        <p className="text-sm text-[#57534E]">
          Transparent documentation of current integrations, data sources, device assumptions, and steps required to run in production.
        </p>
      </div>

      {/* Step-by-step Firebase Setup Guide */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-[#1C1917]">
            Step-by-Step Firebase Production Setup
          </h2>
          <span className="font-mono text-xs text-[#92400E]">
            Current mode: {systemStatus?.firebaseConfigured ? 'Firebase Configured' : 'Demo Preview (Firebase missing)'}
          </span>
        </div>
        <ol className="list-decimal pl-5 space-y-2.5 text-sm text-[#1C1917]">
          <li>
            <strong>Create a Firebase Project:</strong> Open the Firebase Console, create or select your project, and register a Web App to obtain your Firebase config values.
          </li>
          <li>
            <strong>Enable Authentication:</strong> Go to Authentication → Sign-in method and enable <strong>Email/Password</strong> (with email verification) and optionally Google Sign-In.
          </li>
          <li>
            <strong>Provision Firestore Database:</strong> Create a Firestore database in your target region (e.g., <code>asia-south1</code> for India).
          </li>
          <li>
            <strong>Deploy Hardened Security Rules:</strong> Review the included <code>firestore.rules</code> file in the repository root and deploy it via <code>firebase deploy --only firestore:rules</code>. Create <code>/coordinators/&lt;adminUid&gt;</code> manually in Firestore Console for your first cluster coordinator so admin privileges cannot be self-assigned.
          </li>
          <li>
            <strong>Set Environment Variables:</strong> Copy <code>.env.example</code> to <code>.env</code> (or set Cloud Run / AI Studio Secrets) with <code>FIREBASE_PROJECT_ID</code>, <code>VITE_FIREBASE_API_KEY</code>, <code>VITE_FIREBASE_AUTH_DOMAIN</code>, <code>VITE_FIREBASE_PROJECT_ID</code>, <code>VITE_FIREBASE_APP_ID</code>, and <code>DEVICE_INGEST_SECRET</code>.
          </li>
        </ol>
      </section>

      {/* Hardware & Sensor Assumptions */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[#1C1917]">
          IoT Scale, Moisture & Storage Logger Assumptions
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="space-y-3 text-sm text-[#57534E]">
            <p>
              <strong className="text-[#1C1917]">Purpose-built platform scale base:</strong> A valid hive scale supports the entire hive box on a calibrated galvanized/stainless steel load-cell platform base—never a loose sensor resting on soil.
            </p>
            <p>
              <strong className="text-[#1C1917]">Whole-hive weight vs. extracted honey weight:</strong> Scale trends reflect colony + brood + wood + stores and can suggest a harvest inspection window, but actual extracted honey weight must always be measured separately on a calibrated bench scale.
            </p>
            <p>
              <strong className="text-[#1C1917]">Hive temp vs. honey-jar storage temp:</strong> Brood-nest hive sensors (~34°C) are never shown as jar storage temperatures. Storage temperature appears only when a dedicated storage/transport logger reports it.
            </p>
            <p>
              <strong className="text-[#1C1917]">Telemetry security:</strong> Hardware gateways post to <code>POST /api/devices/:deviceId/telemetry</code> with header <code>x-device-secret</code>, verified against server-hashed credentials.
            </p>
          </div>
          <div className="rounded-xl overflow-hidden border border-[#E6E2D8] bg-[#F3F1EC]">
            <img
              src="/src/assets/images/hive_scale_platform_1796025241625.jpg"
              alt="Wooden Langstroth beehive mounted stably on a galvanized steel platform load-cell scale base"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-cover"
            />
          </div>
        </div>
      </section>

      {/* R&D & Partner Integration Matrix */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[#1C1917]">
          R&D Register: Data Sources & Partner Integrations Needed
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F1EC] text-[#57534E]">
              <tr>
                <th className="py-3 px-4 font-semibold">Capability</th>
                <th className="py-3 px-4 font-semibold">Current Implementation</th>
                <th className="py-3 px-4 font-semibold">Real-World Partner / Hardware Needed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8] text-[#1C1917]">
              <tr>
                <td className="py-3 px-4 font-semibold">Authentication & DB</td>
                <td className="py-3 px-4">Demo Preview in-memory store + scrypt/HMAC sessions when Firebase env vars are absent.</td>
                <td className="py-3 px-4 text-[#57534E]">Provisioned Firebase Auth + Firestore using included <code>firestore.rules</code>.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold">Hive Weight & Climate</td>
                <td className="py-3 px-4">Manual readings + real <code>/api/devices/:deviceId/telemetry</code> ingest + labelled simulated generator.</td>
                <td className="py-3 px-4 text-[#57534E]">Calibrated platform load-cell scale + LoRaWAN/GSM gateway with provisioned device secret.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold">Laboratory Testing</td>
                <td className="py-3 px-4">Manual metadata upload (`beekeeper-entered`) upgraded only by Coordinator review (`lab-verified`).</td>
                <td className="py-3 px-4 text-[#57534E]">NABL/FSSAI-notified honey testing lab webhook or signed PDF verification integration.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold">Government Registries</td>
                <td className="py-3 px-4">Authorized CSV import for approved apiary/hive records.</td>
                <td className="py-3 px-4 text-[#57534E]">Official API partnership & consent with National Bee Board / state horticulture boards.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold">Pricing & Payments</td>
                <td className="py-3 px-4">Seller-entered asking prices; payment gateway explicitly marked Not Configured.</td>
                <td className="py-3 px-4 text-[#57534E]">UPI / Razorpay / ONDC settlement integration with merchant KYC.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold">Weather & Floral Bloom</td>
                <td className="py-3 px-4">Beekeeper-entered bloom & local rainfall logs.</td>
                <td className="py-3 px-4 text-[#57534E]">Configured external weather API key (`WEATHER_API_KEY`) & botanical phenology dataset.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
