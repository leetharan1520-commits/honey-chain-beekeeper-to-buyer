import { useState } from 'react';
import { Bot, CloudOff, MapPin, Navigation, QrCode, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AgentRunLog, Apiary, Hive } from '../../shared/types';
import { QrCanvas } from '../components/QrCanvas';
import { DemoDataTag, VerificationBadge } from '../components/VerificationBadge';

export function ApiariesHivesTab() {
  const { workspace, apiFetch, refreshAll, isOnline, offlineDrafts, addOfflineDraft, syncOfflineDrafts } = useApp();
  const [name, setName] = useState('');
  const [publicArea, setPublicArea] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [floralArea, setFloralArea] = useState('');
  const [beeType, setBeeType] = useState('Apis cerana indica');
  const [notes, setNotes] = useState('');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locSource, setLocSource] = useState<'browser-gps' | 'manual-pin'>('manual-pin');
  const [gpsStatus, setGpsStatus] = useState<string>('Manual pin selected (beekeeper-entered)');

  const [moveTarget, setMoveTarget] = useState<Apiary | null>(null);
  const [moveNewArea, setMoveNewArea] = useState('');
  const [moveNewNote, setMoveNewNote] = useState('');
  const [moveReason, setMoveReason] = useState('');

  const [hiveApiaryId, setHiveApiaryId] = useState(workspace?.apiaries[0]?.id || '');
  const [hiveCode, setHiveCode] = useState('');
  const [hiveNotes, setHiveNotes] = useState('');
  const [qrHive, setQrHive] = useState<Hive | null>(null);

  const [csvText, setCsvText] = useState(
    'apiaryName,publicArea,floralArea,beeType,hiveCode\nUpper Ridge Stand,Kotagiri Cluster Nilgiris,Eucalyptus & Hill Flora,Apis cerana indica,HIVE-KTG-01'
  );
  const [inspHiveId, setInspHiveId] = useState(workspace?.hives[0]?.id || '');
  const [inspStrength, setInspStrength] = useState<'strong' | 'moderate' | 'weak'>('strong');
  const [inspCappedPct, setInspCappedPct] = useState('78');
  const [inspIssue, setInspIssue] = useState('None');
  const [inspAction, setInspAction] = useState('');
  const [careLog, setCareLog] = useState<AgentRunLog | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!workspace) return null;

  const requestGps = () => {
    setErr(null);
    if (!navigator.geolocation) {
      setLocSource('manual-pin');
      setGpsStatus('Geolocation not supported; using manual pin (beekeeper-entered).');
      return;
    }
    setGpsStatus('Requesting browser GPS permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setLocSource('browser-gps');
        setGpsStatus(
          `Private GPS captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}). Never published on customer QR.`
        );
      },
      () => {
        setGpsCoords(null);
        setLocSource('manual-pin');
        setGpsStatus('GPS permission denied or unavailable — switched to manual pin (beekeeper-entered).');
      },
      { timeout: 6000 }
    );
  };

  const handleCreateApiary = async (e: React.FormEvent, saveOffline = false) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const payload = {
      name,
      publicArea,
      privateGps: gpsCoords,
      privateLocationNote: privateNote,
      locationSource: locSource,
      floralArea,
      beeType,
      hiveCount: 0,
      notes,
    };

    if (saveOffline || !isOnline) {
      addOfflineDraft({
        kind: 'apiary',
        payload,
        summary: `Apiary draft: ${name} (${publicArea})`,
      });
      setMsg('Saved to offline draft queue. Click Sync Pending Drafts when online.');
      setName('');
      setPublicArea('');
      setPrivateNote('');
      setFloralArea('');
      setNotes('');
      return;
    }

    try {
      await apiFetch('/api/apiaries', { method: 'POST', body: JSON.stringify(payload) });
      setMsg('Apiary registered. Exact GPS/private landmark stays hidden from public QR passports.');
      setName('');
      setPublicArea('');
      setPrivateNote('');
      setFloralArea('');
      setNotes('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to register apiary');
    }
  };

  const handleMoveApiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/apiaries/${moveTarget.id}/move`, {
        method: 'POST',
        body: JSON.stringify({
          newPublicArea: moveNewArea,
          newPrivateLocationNote: moveNewNote,
          reason: moveReason,
        }),
      });
      setMsg(`Recorded move for ${moveTarget.name} with timestamp & actor.`);
      setMoveTarget(null);
      setMoveNewArea('');
      setMoveNewNote('');
      setMoveReason('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Move failed');
    }
  };

  const handleCreateHive = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const targetApiary = hiveApiaryId || workspace.apiaries[0]?.id;
      await apiFetch('/api/hives', {
        method: 'POST',
        body: JSON.stringify({
          apiaryId: targetApiary,
          hiveCode,
          beeType,
          notes: hiveNotes,
        }),
      });
      setMsg('Hive registered with unique ID and QR label.');
      setHiveCode('');
      setHiveNotes('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to add hive');
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ importedCount: number }>('/api/import/csv', {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      });
      setMsg(`Imported ${res.importedCount} authorized hive record(s) from CSV.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'CSV import failed');
    }
  };

  const handleLogInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const targetHive = inspHiveId || workspace.hives[0]?.id;
    try {
      await apiFetch('/api/inspections', {
        method: 'POST',
        body: JSON.stringify({
          hiveId: targetHive,
          colonyStrength: inspStrength,
          cappedHoneyFramesPct: Number(inspCappedPct),
          pestOrIssueObservation: inspIssue,
          careActionTaken: inspAction,
        }),
      });
      const agentRes = await apiFetch<{ log: AgentRunLog }>('/api/agents/run', {
        method: 'POST',
        body: JSON.stringify({ agent: 'care', hiveId: targetHive }),
      });
      setCareLog(agentRes.log);
      setMsg('Inspection logged and Hive Care Agent reminder updated.');
      setInspAction('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Inspection log failed');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1C1917]">Apiaries, Hives & Offline Drafts</h1>
          <p className="text-xs text-[#57534E] mt-1">
            Register exact GPS privately or enter a manual pin. Public QR passports display only the cluster/district area.
          </p>
        </div>
        {offlineDrafts.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              const r = await syncOfflineDrafts();
              setMsg(`Synced ${r.synced} draft(s).`);
            }}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white flex items-center gap-2"
          >
            <CloudOff className="w-3.5 h-3.5" />
            <span>Sync {offlineDrafts.length} Draft(s)</span>
          </button>
        )}
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{err}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Register Apiary Form */}
        <form onSubmit={(e) => handleCreateApiary(e, false)} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Register Apiary</h2>
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[#1C1917] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#B45309]" />
                <span>{gpsStatus}</span>
              </span>
              <button
                type="button"
                onClick={requestGps}
                className="px-2.5 py-1.5 rounded-md border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC] font-semibold flex items-center gap-1"
              >
                <Navigation className="w-3 h-3" />
                <span>Use GPS</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ap-name" className="block text-xs font-medium mb-1">Apiary Name</label>
              <input
                id="ap-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Neem Ridge Apiary"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ap-pub-area" className="block text-xs font-medium mb-1">Public Area (Cluster / District)</label>
              <input
                id="ap-pub-area"
                type="text"
                required
                value={publicArea}
                onChange={(e) => setPublicArea(e.target.value)}
                placeholder="e.g. Gobichettipalayam, Erode"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ap-floral" className="block text-xs font-medium mb-1">Floral Area (Beekeeper-reported)</label>
              <input
                id="ap-floral"
                type="text"
                required
                value={floralArea}
                onChange={(e) => setFloralArea(e.target.value)}
                placeholder="e.g. Neem & Tamarind"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ap-bee" className="block text-xs font-medium mb-1">Bee Species (if known)</label>
              <input
                id="ap-bee"
                type="text"
                value={beeType}
                onChange={(e) => setBeeType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ap-priv" className="block text-xs font-medium mb-1">Private Landmark / Pin Note (kept private)</label>
            <input
              id="ap-priv"
              type="text"
              value={privateNote}
              onChange={(e) => setPrivateNote(e.target.value)}
              placeholder="Private plot details — never exposed on QR"
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white hover:bg-[#92400E]"
            >
              Save Apiary
            </button>
            <button
              type="button"
              onClick={(e) => handleCreateApiary(e, true)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC]"
            >
              Save as Offline Draft
            </button>
          </div>
        </form>

        {/* Add Hive & CSV Import */}
        <div className="space-y-6">
          <form onSubmit={handleCreateHive} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-[#1C1917]">Register Hive & Generate QR Label</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="hv-apiary" className="block text-xs font-medium mb-1">Parent Apiary</label>
                <select
                  id="hv-apiary"
                  value={hiveApiaryId || workspace.apiaries[0]?.id || ''}
                  onChange={(e) => setHiveApiaryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
                >
                  {workspace.apiaries.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="hv-code" className="block text-xs font-medium mb-1">Hive ID / Code</label>
                <input
                  id="hv-code"
                  type="text"
                  required
                  value={hiveCode}
                  onChange={(e) => setHiveCode(e.target.value)}
                  placeholder="e.g. HIVE-SAT-03"
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono"
                />
              </div>
            </div>
            <div>
              <label htmlFor="hv-notes" className="block text-xs font-medium mb-1">Notes</label>
              <input
                id="hv-notes"
                type="text"
                value={hiveNotes}
                onChange={(e) => setHiveNotes(e.target.value)}
                placeholder="e.g. 8-frame box on wooden stand"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white hover:bg-[#44403C]"
            >
              Add Hive
            </button>
          </form>

          <form onSubmit={handleImportCsv} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1C1917] flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-[#B45309]" />
                <span>Authorized CSV Import</span>
              </h2>
              <span className="text-[11px] text-[#57534E]">Requires official permission for gov registries</span>
            </div>
            <textarea
              rows={3}
              aria-label="CSV rows to import"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#E6E2D8] rounded-lg"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC]"
            >
              Import CSV Records
            </button>
          </form>
        </div>
      </div>

      {/* Apiary List with Move Apiary Action */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#1C1917]">Registered Apiaries ({workspace.apiaries.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspace.apiaries.map((ap) => (
            <div key={ap.id} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[#1C1917]">{ap.name}</h3>
                  <p className="text-xs text-[#57534E]">{ap.publicArea}</p>
                </div>
                <div className="flex items-center gap-2">
                  {ap.isDemoData && <DemoDataTag />}
                  <VerificationBadge level={ap.verificationLevel} />
                </div>
              </div>
              <div className="text-xs text-[#57534E] space-y-1">
                <p>Floral area: {ap.floralArea} · Bee type: {ap.beeType} · Hives: <span className="font-mono tabular-nums">{ap.hiveCount}</span></p>
                <p>
                  Private location ({ap.locationSource}):{' '}
                  {ap.privateGps ? `${ap.privateGps.lat}, ${ap.privateGps.lng} · ` : ''}
                  {ap.privateLocationNote || 'Manual entry'}
                </p>
              </div>
              {ap.moveHistory.length > 0 && (
                <div className="pt-2 border-t border-[#E6E2D8] text-[11px] text-[#57534E]">
                  Latest move: {ap.moveHistory[0].oldPublicArea} → {ap.moveHistory[0].newPublicArea} (
                  {new Date(ap.moveHistory[0].movedAt).toLocaleDateString()} by {ap.moveHistory[0].updatedByName})
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoveTarget(ap);
                  setMoveNewArea(ap.publicArea);
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC]"
              >
                Move Apiary
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Hives Table with Printable QR Trigger */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#1C1917]">Hives ({workspace.hives.length})</h2>
        <div className="overflow-x-auto bg-white border border-[#E6E2D8] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F1EC] text-[#57534E]">
              <tr>
                <th className="py-3 px-4 font-semibold">Hive Code</th>
                <th className="py-3 px-4 font-semibold">Apiary</th>
                <th className="py-3 px-4 font-semibold">Bee Type</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">QR Label</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {workspace.hives.map((h) => {
                const ap = workspace.apiaries.find((a) => a.id === h.apiaryId);
                return (
                  <tr key={h.id}>
                    <td className="py-3 px-4 font-mono font-semibold">{h.hiveCode}</td>
                    <td className="py-3 px-4">{ap?.name || h.apiaryId}</td>
                    <td className="py-3 px-4">{h.beeType}</td>
                    <td className="py-3 px-4 uppercase">{h.status}</td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setQrHive(h)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] underline"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>View / Print Hive QR</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hive Inspection & Hive Care Agent Reminders */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1C1917] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#B45309]" />
            <span>Hive Inspection & Hive Care Agent Reminders</span>
          </h2>
          <span className="text-xs text-[#57534E]">Turns observations into follow-up reminders; never diagnoses disease.</span>
        </div>
        <form onSubmit={handleLogInspection} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="in-hive" className="block text-xs font-medium mb-1">Hive</label>
            <select
              id="in-hive"
              value={inspHiveId || workspace.hives[0]?.id || ''}
              onChange={(e) => setInspHiveId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg bg-white"
            >
              {workspace.hives.map((h) => (
                <option key={h.id} value={h.id}>{h.hiveCode}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="in-str" className="block text-xs font-medium mb-1">Colony Strength</label>
            <select
              id="in-str"
              value={inspStrength}
              onChange={(e) => setInspStrength(e.target.value as 'strong' | 'moderate' | 'weak')}
              className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg bg-white"
            >
              <option value="strong">Strong</option>
              <option value="moderate">Moderate</option>
              <option value="weak">Weak</option>
            </select>
          </div>
          <div>
            <label htmlFor="in-cap" className="block text-xs font-medium mb-1">Capped Frames (%)</label>
            <input
              id="in-cap"
              type="number"
              min="0"
              max="100"
              value={inspCappedPct}
              onChange={(e) => setInspCappedPct(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="in-obs" className="block text-xs font-medium mb-1">Observation</label>
            <input
              id="in-obs"
              type="text"
              value={inspIssue}
              onChange={(e) => setInspIssue(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg"
            />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white min-h-[38px]">
            Log & Check Care
          </button>
        </form>
        {careLog && (
          <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] text-xs space-y-1">
            <div className="font-semibold text-[#1C1917]">{careLog.outputSummary}</div>
            {careLog.recommendations.map((r, idx) => (
              <div key={idx} className="text-[#57534E]">• {r}</div>
            ))}
          </div>
        )}
      </section>

      {/* Move Apiary Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleMoveApiary} className="bg-white border border-[#E6E2D8] rounded-xl max-w-md w-full p-6 space-y-3">
            <h3 className="font-display text-lg font-bold">Move Apiary · {moveTarget.name}</h3>
            <p className="text-xs text-[#57534E]">
              Logs old location ({moveTarget.publicArea}), new location, timestamp, and person making the update.
            </p>
            <div>
              <label htmlFor="mv-area" className="block text-xs font-medium mb-1">New Public Area</label>
              <input
                id="mv-area"
                type="text"
                required
                value={moveNewArea}
                onChange={(e) => setMoveNewArea(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="mv-note" className="block text-xs font-medium mb-1">New Private Location Note</label>
              <input
                id="mv-note"
                type="text"
                value={moveNewNote}
                onChange={(e) => setMoveNewNote(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="mv-reason" className="block text-xs font-medium mb-1">Reason for Move</label>
              <input
                id="mv-reason"
                type="text"
                required
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                placeholder="e.g. Migratory eucalyptus bloom"
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMoveTarget(null)} className="px-3 py-2 text-xs rounded-lg border border-[#E6E2D8]">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">Save Move</button>
            </div>
          </form>
        </div>
      )}

      {/* Hive QR Modal */}
      {qrHive && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#E6E2D8] rounded-xl max-w-sm w-full p-6 space-y-4 text-center">
            <h3 className="font-display text-lg font-bold">Hive Label · {qrHive.hiveCode}</h3>
            <div className="flex justify-center">
              <QrCanvas value={`honeychain://hive/${qrHive.qrToken}`} size={160} label={`QR label for ${qrHive.hiveCode}`} />
            </div>
            <p className="text-xs font-mono text-[#57534E]">Token: {qrHive.qrToken}</p>
            <div className="flex justify-center gap-2 no-print">
              <button type="button" onClick={() => window.print()} className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">Print Hive Tag</button>
              <button type="button" onClick={() => setQrHive(null)} className="px-4 py-2 text-xs rounded-lg border border-[#E6E2D8]">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
