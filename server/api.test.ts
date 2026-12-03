import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server';

async function startTestServer() {
  const { app, store } = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl, store };
}

test('API enforces RBAC, cross-beekeeper isolation, self-role prevention, and public passport privacy', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Public passport works WITHOUT login and exposes zero private GPS/email/phone
    const passRes = await fetch(`${baseUrl}/api/passport/demo-sat-2026-a1`);
    assert.equal(passRes.status, 200);
    const passJson = (await passRes.json()) as { passport: Record<string, unknown> };
    assert.equal(passJson.passport.batchCode, 'HC-2026-SAT-001');
    assert.equal('privateGps' in passJson.passport, false);
    assert.equal('phone' in passJson.passport, false);
    assert.equal('email' in passJson.passport, false);

    // 2. Self-registration cannot select coordinator role
    const regCoord = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Mallory',
        email: 'mallory@example.com',
        password: 'password123',
        role: 'coordinator',
      }),
    });
    assert.equal(regCoord.status, 403);

    // 3. Sign in as Demo Beekeeper Karthik
    const loginRes = await fetch(`${baseUrl}/api/auth/demo-signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'bk-karthik' }),
    });
    assert.equal(loginRes.status, 200);
    const { token: karthikToken } = (await loginRes.json()) as { token: string };

    // 4. Beekeeper cannot change own role via profile patch
    const escalateRes = await fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${karthikToken}`,
      },
      body: JSON.stringify({ role: 'coordinator' }),
    });
    assert.equal(escalateRes.status, 403);

    // 5. Beekeeper cannot access coordinator-only verification endpoints
    const coordOnlyRes = await fetch(`${baseUrl}/api/coordinator/verify-batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${karthikToken}`,
      },
      body: JSON.stringify({ batchId: 'batch-demo-1', verifyOrigin: true }),
    });
    assert.equal(coordOnlyRes.status, 403);

    // 6. Beekeeper Karthik cannot move Meena's apiary (ap-kolli-1)
    const crossMoveRes = await fetch(`${baseUrl}/api/apiaries/ap-kolli-1/move`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${karthikToken}`,
      },
      body: JSON.stringify({ newPublicArea: 'Hijacked', reason: 'test' }),
    });
    assert.equal(crossMoveRes.status, 403);

    // 7. Device telemetry rejects wrong secret and accepts valid secret
    const badTel = await fetch(`${baseUrl}/api/devices/DEMO-SCALE-SAT-01/telemetry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-secret': 'wrong-secret',
      },
      body: JSON.stringify({
        hiveId: 'hive-sat-01',
        recordedAt: new Date().toISOString(),
        temperatureC: 34.0,
        humidityPct: 58,
        totalHiveWeightKg: 35.1,
        batteryPct: 88,
        signalRssiDbm: -70,
      }),
    });
    assert.equal(badTel.status, 401);

    const goodTel = await fetch(`${baseUrl}/api/devices/DEMO-SCALE-SAT-01/telemetry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-device-secret': 'demo-device-key-sat-01',
      },
      body: JSON.stringify({
        hiveId: 'hive-sat-01',
        recordedAt: new Date(Date.now() - 1000).toISOString(),
        temperatureC: 34.0,
        humidityPct: 58,
        totalHiveWeightKg: 35.1,
        batteryPct: 88,
        signalRssiDbm: -70,
      }),
    });
    assert.equal(goodTel.status, 201);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
