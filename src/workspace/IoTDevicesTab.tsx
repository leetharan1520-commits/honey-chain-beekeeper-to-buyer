import { useState } from 'react';
import { Cpu } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isReadingStale } from '../../shared/validation';
import { DemoDataTag, StatusText, VerificationBadge } from '../components/VerificationBadge';

export function IoTDevicesTab() {
  const { workspace, apiFetch, refreshAll } = useApp();
  const [deviceId, setDeviceId] = useState('');
  const [hiveId, setHiveId] = useState(workspace?.hives[0]?.id || '');
  const [calibrationDate, setCalibrationDate] = useState(new Date().toISOString().slice(0, 10));
  const [deviceSecret, setDeviceSecret] = useState('');

  const [manualHiveId, setManualHiveId] = useState(workspace?.hives[0]?.id || '');
  const [manualWeight, setManualWeight] = useState('31.5');
  const [manualTemp, setManualTemp] = useState('34.0');
  const [manualHumidity, setManualHumidity] = useState('58');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!workspace) return null;

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/devices', {
        method: 'POST',
        body: JSON.stringify({
          deviceId,
          hiveId: hiveId || workspace.hives[0]?.id,
          calibrationDate,
          deviceSecret,
        }),
      });
      setMsg(`Enrolled device ${deviceId.toUpperCase()}. Keep your device secret secure on the hardware gateway.`);
      setDeviceId('');
      setDeviceSecret('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Enrollment failed');
    }
  };

  const handleSimulate = async (devId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/devices/${encodeURIComponent(devId)}/simulate`, { method: 'POST' });
      setMsg(`Generated simulated sensor reading for ${devId} (permanently tagged SIMULATED SENSOR DATA).`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Simulation failed');
    }
  };

  const handleManualReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const target = manualHiveId || workspace.hives[0]?.id;
      await apiFetch(`/api/hives/${target}/manual-reading`, {
        method: 'POST',
        body: JSON.stringify({
          totalHiveWeightKg: Number(manualWeight),
          temperatureC: Number(manualTemp),
          humidityPct: Number(manualHumidity),
        }),
      });
      setMsg('Recorded manual hive reading (attributed as Beekeeper manual entry).');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Manual reading failed');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1C1917]">IoT Devices & Manual Hive Readings</h1>
        <p className="text-xs text-[#57534E] mt-1">
          The workspace runs fully with manual entries. Connect real calibrated platform load-cell scales via <code>POST /api/devices/:deviceId/telemetry</code>, or test with the clearly labelled simulator.
        </p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{err}</div>}

      {/* Hardware Architecture Reference */}
      <div className="bg-white border border-[#E6E2D8] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-5 rounded-lg overflow-hidden border border-[#E6E2D8]">
          <img
            src="/src/assets/images/hive_scale_platform_1796025241625.jpg"
            alt="Purpose-built platform load-cell scale base supporting the Langstroth beehive"
            referrerPolicy="no-referrer"
            className="w-full h-44 object-cover"
          />
        </div>
        <div className="md:col-span-7 space-y-2 text-xs text-[#57534E]">
          <h2 className="text-sm font-bold text-[#1C1917] flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-[#B45309]" />
            <span>Platform Load-Cell Base & Telemetry Security</span>
          </h2>
          <p>
            Hive weight must be measured on a calibrated platform load-cell base supporting the hive stand—never a loose weight sensor on the ground. Stationary apiaries register GPS at the apiary level rather than inside every hive.
          </p>
          <pre className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] font-mono text-[11px] overflow-x-auto text-[#1C1917]">
{`POST /api/devices/:deviceId/telemetry
Header: x-device-secret: <device-credential>
Body: { hiveId, recordedAt, temperatureC, humidityPct, totalHiveWeightKg, batteryPct, signalRssiDbm }`}
          </pre>
        </div>
      </div>

      {/* Enroll Device & Manual Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleEnroll} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Enroll Platform Scale Device</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dev-id" className="block text-xs font-medium mb-1">Device ID</label>
              <input
                id="dev-id"
                type="text"
                required
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="e.g. SCALE-SAT-03"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="dev-hive" className="block text-xs font-medium mb-1">Assigned Hive</label>
              <select
                id="dev-hive"
                value={hiveId || workspace.hives[0]?.id || ''}
                onChange={(e) => setHiveId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
              >
                {workspace.hives.map((h) => (
                  <option key={h.id} value={h.id}>{h.hiveCode}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="dev-cal" className="block text-xs font-medium mb-1">Calibration Date</label>
              <input
                id="dev-cal"
                type="date"
                value={calibrationDate}
                onChange={(e) => setCalibrationDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="dev-sec" className="block text-xs font-medium mb-1">Device Secret (min 8 chars)</label>
              <input
                id="dev-sec"
                type="password"
                required
                minLength={8}
                value={deviceSecret}
                onChange={(e) => setDeviceSecret(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">
            Enroll Device
          </button>
        </form>

        <form onSubmit={handleManualReading} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Manual Hive Reading (No Sensor Required)</h2>
          <div>
            <label htmlFor="man-hive" className="block text-xs font-medium mb-1">Hive</label>
            <select
              id="man-hive"
              value={manualHiveId || workspace.hives[0]?.id || ''}
              onChange={(e) => setManualHiveId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
            >
              {workspace.hives.map((h) => (
                <option key={h.id} value={h.id}>{h.hiveCode}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="man-w" className="block text-xs font-medium mb-1">Hive Wt (kg)</label>
              <input
                id="man-w"
                type="number"
                step="0.1"
                required
                value={manualWeight}
                onChange={(e) => setManualWeight(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="man-t" className="block text-xs font-medium mb-1">Temp (°C)</label>
              <input
                id="man-t"
                type="number"
                step="0.1"
                value={manualTemp}
                onChange={(e) => setManualTemp(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="man-h" className="block text-xs font-medium mb-1">RH (%)</label>
              <input
                id="man-h"
                type="number"
                value={manualHumidity}
                onChange={(e) => setManualHumidity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
              />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white">
            Log Manual Reading
          </button>
        </form>
      </div>

      {/* Enrolled Devices List */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#1C1917]">Enrolled Devices ({workspace.devices.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspace.devices.map((d) => {
            const stale = isReadingStale(d.lastSeenAt);
            const latest = workspace.telemetry
              .filter((t) => t.deviceId === d.deviceId)
              .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
            const hive = workspace.hives.find((h) => h.id === d.hiveId);

            return (
              <div key={d.deviceId} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-bold text-[#1C1917]">{d.deviceId}</div>
                    <div className="text-xs text-[#57534E]">
                      Assigned: {hive?.hiveCode || d.hiveId} · Calibrated: {d.calibrationDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {d.isDemoData && <DemoDataTag />}
                    <StatusText ok={!stale} label={stale ? 'Stale / Offline' : 'Recent'} />
                  </div>
                </div>

                {latest ? (
                  <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <VerificationBadge level={latest.isSimulated ? 'SIMULATED SENSOR DATA' : 'Device measured'} />
                      <span className="font-mono text-[#57534E] tabular-nums">
                        {new Date(latest.recordedAt).toLocaleString()}
                      </span>
                    </div>
                    {stale ? (
                      <p className="text-[#B91C1C] font-medium pt-1">
                        Last reading is older than 3 hours ({latest.totalHiveWeightKg} kg). Flagged stale — not displayed as live telemetry.
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 pt-1 font-mono tabular-nums text-[#1C1917]">
                        <div>{latest.totalHiveWeightKg} kg</div>
                        <div>{latest.temperatureC} °C</div>
                        <div>{latest.humidityPct}% RH</div>
                        <div>Bat {latest.batteryPct}%</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#57534E]">No telemetry readings ingested yet.</p>
                )}

                {d.isSimulatedDevice && (
                  <button
                    type="button"
                    onClick={() => handleSimulate(d.deviceId)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#B45309] text-[#92400E] hover:bg-[#FEF3C7]"
                  >
                    Simulate Demo Reading (Marked Simulated)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
