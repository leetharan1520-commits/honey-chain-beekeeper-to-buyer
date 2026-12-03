import { useState } from 'react';
import { Bot, CheckCircle2 } from 'lucide-react';
import type { AgentRunLog } from '../../shared/types';
import { isReadingStale } from '../../shared/validation';
import { useApp } from '../context/AppContext';
import { DemoDataTag } from '../components/VerificationBadge';

export function HarvestTab({
  onBatchCreated,
}: {
  onBatchCreated: (batchId: string) => void;
}) {
  const { workspace, apiFetch, refreshAll } = useApp();

  // Weather & Flowering Planner inputs
  const [planApiaryId, setPlanApiaryId] = useState(workspace?.apiaries[0]?.id || '');
  const [ambientTempC, setAmbientTempC] = useState('29.5');
  const [rainfallMm7d, setRainfallMm7d] = useState('10');
  const [floweringIntensity, setFloweringIntensity] = useState<'low' | 'moderate' | 'peak'>('peak');
  const [dominantBloomReported, setDominantBloomReported] = useState('Wildflower & Neem');
  const [plannerLog, setPlannerLog] = useState<AgentRunLog | null>(null);

  // Harvest Capture inputs
  const [selectedHives, setSelectedHives] = useState<string[]>(() =>
    workspace?.hives[0] ? [workspace.hives[0].id] : []
  );
  const [honeyTypeReported, setHoneyTypeReported] = useState('Foothill Wildflower');
  const [containerToteId, setContainerToteId] = useState('TOTE-FG-201');
  const [extractedWeightKg, setExtractedWeightKg] = useState('16.5');
  const [scaleCalibrationNote, setScaleCalibrationNote] = useState('Bench scale verified with test weight');
  const [productName, setProductName] = useState('Raw Wildflower Honey');
  const [packSizeLabel, setPackSizeLabel] = useState('500 g glass jar');
  const [frameMaturityConfirmed, setFrameMaturityConfirmed] = useState(false);
  const [colonyReservesConfirmed, setColonyReservesConfirmed] = useState(false);
  const [manualOverrideUsed, setManualOverrideUsed] = useState(false);
  const [manualOverrideNote, setManualOverrideNote] = useState('');
  const [cleanContainer, setCleanContainer] = useState(true);
  const [dryTools, setDryTools] = useState(true);
  const [smokeMinimized, setSmokeMinimized] = useState(true);
  const [harvestNotes, setHarvestNotes] = useState('');

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!workspace) return null;

  const targetApiaryId = planApiaryId || workspace.apiaries[0]?.id || '';
  const apiaryHives = workspace.hives.filter((h) => h.apiaryId === targetApiaryId);
  const hiveIds = new Set(apiaryHives.map((h) => h.id));
  const apiaryDevices = workspace.devices.filter((d) => hiveIds.has(d.hiveId));
  const hasLiveScale = apiaryDevices.some((d) => !isReadingStale(d.lastSeenAt));
  const apiaryReadings = workspace.telemetry
    .filter((t) => hiveIds.has(t.hiveId))
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

  const handleLogWeather = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/weather-inputs', {
        method: 'POST',
        body: JSON.stringify({
          apiaryId: targetApiaryId,
          ambientTempC: Number(ambientTempC),
          rainfallMm7d: Number(rainfallMm7d),
          floweringIntensity,
          dominantBloomReported,
        }),
      });
      setMsg('Recorded beekeeper weather & flowering log.');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to log weather');
    }
  };

  const handleRunPlannerAgent = async () => {
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ log: AgentRunLog }>('/api/agents/run', {
        method: 'POST',
        body: JSON.stringify({ agent: 'harvest', apiaryId: targetApiaryId }),
      });
      setPlannerLog(res.log);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Planner agent failed');
    }
  };

  const toggleHive = (id: string) => {
    setSelectedHives((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCaptureHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{
        harvest: { id: string };
        batch?: { id: string; batchCode: string; publicToken: string };
      }>('/api/harvests', {
        method: 'POST',
        body: JSON.stringify({
          sourceHiveIds: selectedHives,
          honeyTypeReported,
          containerToteId,
          extractedWeightKg: Number(extractedWeightKg),
          scaleCalibrationNote,
          productName,
          packSizeLabel,
          frameMaturityConfirmed,
          colonyReservesConfirmed,
          manualOverrideUsed,
          manualOverrideNote,
          cleanHandlingChecklist: {
            cleanFoodGradeContainer: cleanContainer,
            dryToolsUsed: dryTools,
            smokeMinimized,
            adequateBroodStoresLeft: colonyReservesConfirmed,
          },
          notes: harvestNotes,
          createBatchImmediately: true,
        }),
      });
      setMsg(
        `Harvest recorded and batch ${res.batch?.batchCode} created (QR token: ${res.batch?.publicToken}).`
      );
      setFrameMaturityConfirmed(false);
      setColonyReservesConfirmed(false);
      await refreshAll();
      if (res.batch) {
        onBatchCreated(res.batch.id);
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to record harvest');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1C1917]">Harvest Planner & Harvest Capture</h1>
        <p className="text-xs text-[#57534E] mt-1">
          Hive weight trends can suggest a review window, but never determine readiness alone. Record extracted honey separately on a calibrated bench scale.
        </p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{err}</div>}

      {/* Harvest Planner Section */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-[#1C1917]">1. Harvest Planner</h2>
          <button
            type="button"
            onClick={handleRunPlannerAgent}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white hover:bg-[#44403C] flex items-center gap-1.5"
          >
            <Bot className="w-4 h-4" />
            <span>Run Harvest Planning Agent</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div>
              <label htmlFor="plan-ap" className="block text-xs font-medium mb-1">Apiary</label>
              <select
                id="plan-ap"
                value={targetApiaryId}
                onChange={(e) => setPlanApiaryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
              >
                {workspace.apiaries.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.publicArea})</option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-1.5 text-xs">
              <div className="font-semibold text-[#1C1917]">Whole-Hive Scale Trend</div>
              {hasLiveScale && apiaryReadings.length >= 2 ? (
                <p className="text-[#57534E]">
                  Recorded scale span: <span className="font-mono tabular-nums">{apiaryReadings[0].totalHiveWeightKg} kg</span> →{' '}
                  <span className="font-mono tabular-nums font-semibold text-[#1C1917]">
                    {apiaryReadings[apiaryReadings.length - 1].totalHiveWeightKg} kg
                  </span>{' '}
                  ({apiaryDevices.some((d) => d.isSimulatedDevice) ? 'SIMULATED SENSOR DATA' : 'Device measured'}).
                </p>
              ) : (
                <p className="text-[#92400E] font-medium">No live scale data. Plan inspection using bloom & direct frame checks.</p>
              )}
            </div>

            {plannerLog && (
              <div className="p-4 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#15803D]">
                  <span>{plannerLog.agentName} Suggestion</span>
                  {plannerLog.usedDemoData && <DemoDataTag />}
                </div>
                <p className="text-[#1C1917] font-medium">{plannerLog.outputSummary}</p>
                <ul className="text-[#57534E] space-y-0.5">
                  {plannerLog.recommendations.map((r, i) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <form onSubmit={handleLogWeather} className="space-y-3 border border-[#E6E2D8] rounded-lg p-4 bg-[#FAF9F6]">
            <h3 className="text-sm font-semibold text-[#1C1917]">Record Local Weather & Flowering (Beekeeper-entered)</h3>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="wx-temp" className="block text-xs font-medium mb-1">Temp (°C)</label>
                <input
                  id="wx-temp"
                  type="number"
                  step="0.5"
                  value={ambientTempC}
                  onChange={(e) => setAmbientTempC(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E6E2D8] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="wx-rain" className="block text-xs font-medium mb-1">7d Rain (mm)</label>
                <input
                  id="wx-rain"
                  type="number"
                  value={rainfallMm7d}
                  onChange={(e) => setRainfallMm7d(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E6E2D8] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="wx-flow" className="block text-xs font-medium mb-1">Flowering</label>
                <select
                  id="wx-flow"
                  value={floweringIntensity}
                  onChange={(e) => setFloweringIntensity(e.target.value as 'low' | 'moderate' | 'peak')}
                  className="w-full px-2.5 py-2 text-sm bg-white border border-[#E6E2D8] rounded-lg"
                >
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="peak">Peak</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="wx-bloom" className="block text-xs font-medium mb-1">Dominant Bloom Observed</label>
              <input
                id="wx-bloom"
                type="text"
                value={dominantBloomReported}
                onChange={(e) => setDominantBloomReported(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <button type="submit" className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC]">
              Save Weather / Bloom Log
            </button>
          </form>
        </div>
      </section>

      {/* Harvest Capture Section */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[#1C1917]">2. Harvest Capture & Batch Creation</h2>

        <form onSubmit={handleCaptureHarvest} className="space-y-4">
          <div>
            <span className="block text-xs font-semibold text-[#1C1917] mb-2">
              Select Source Hive(s) — select 2+ for a pooled harvest
            </span>
            <div className="flex flex-wrap gap-2">
              {workspace.hives.map((h) => {
                const checked = selectedHives.includes(h.id);
                return (
                  <label
                    key={h.id}
                    className={`px-3 py-2 rounded-lg border text-xs font-mono cursor-pointer flex items-center gap-2 ${
                      checked ? 'border-[#B45309] bg-[#FEF3C7] text-[#92400E] font-semibold' : 'border-[#E6E2D8] bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleHive(h.id)}
                      className="accent-[#B45309]"
                    />
                    <span>{h.hiveCode}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="hc-type" className="block text-xs font-medium mb-1">Honey Type (Beekeeper-reported)</label>
              <input
                id="hc-type"
                type="text"
                required
                value={honeyTypeReported}
                onChange={(e) => setHoneyTypeReported(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="hc-tote" className="block text-xs font-medium mb-1">Food-Grade Container / Tote ID</label>
              <input
                id="hc-tote"
                type="text"
                required
                value={containerToteId}
                onChange={(e) => setContainerToteId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono"
              />
            </div>
            <div>
              <label htmlFor="hc-weight" className="block text-xs font-medium mb-1">Extracted Honey Weight (kg, calibrated scale)</label>
              <input
                id="hc-weight"
                type="number"
                step="0.1"
                min="0.1"
                required
                value={extractedWeightKg}
                onChange={(e) => setExtractedWeightKg(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="hc-prod" className="block text-xs font-medium mb-1">Batch Product Name</label>
              <input
                id="hc-prod"
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="hc-cal" className="block text-xs font-medium mb-1">Calibrated Scale Note</label>
              <input
                id="hc-cal"
                type="text"
                value={scaleCalibrationNote}
                onChange={(e) => setScaleCalibrationNote(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="hc-pack" className="block text-xs font-medium mb-1">Target Pack Size</label>
              <input
                id="hc-pack"
                type="text"
                value={packSizeLabel}
                onChange={(e) => setPackSizeLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
              />
            </div>
          </div>

          {/* Mandatory Confirmations + Clean-Handling Checklist */}
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-2 text-xs">
            <div className="font-semibold text-[#1C1917]">Mandatory Beekeeper Confirmations & Clean-Handling Checklist</div>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={frameMaturityConfirmed}
                onChange={(e) => setFrameMaturityConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#B45309]"
              />
              <span><strong>Frame maturity confirmed:</strong> Super frames inspected visually and sufficiently capped before pulling.</span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={colonyReservesConfirmed}
                onChange={(e) => setColonyReservesConfirmed(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#B45309]"
              />
              <span><strong>Colony reserves confirmed:</strong> Adequate honey & pollen stores remain in brood chamber for colony health.</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={cleanContainer} onChange={(e) => setCleanContainer(e.target.checked)} className="w-4 h-4 accent-[#B45309]" />
                <span>Clean food-grade tote</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={dryTools} onChange={(e) => setDryTools(e.target.checked)} className="w-4 h-4 accent-[#B45309]" />
                <span>Dry uncapping tools</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={smokeMinimized} onChange={(e) => setSmokeMinimized(e.target.checked)} className="w-4 h-4 accent-[#B45309]" />
                <span>Minimal clean smoke</span>
              </label>
            </div>
            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={manualOverrideUsed}
                onChange={(e) => setManualOverrideUsed(e.target.checked)}
                className="w-4 h-4 accent-[#B45309]"
              />
              <span>Manual harvest override against planner recommendation (requires note)</span>
            </label>
            {manualOverrideUsed && (
              <input
                type="text"
                required
                value={manualOverrideNote}
                onChange={(e) => setManualOverrideNote(e.target.value)}
                placeholder="Explain manual override reason..."
                aria-label="Manual override explanation"
                className="w-full px-3 py-2 text-xs bg-white border border-[#E6E2D8] rounded-lg"
              />
            )}
          </div>

          <div>
            <label htmlFor="hc-notes" className="block text-xs font-medium mb-1">Harvest Notes</label>
            <input
              id="hc-notes"
              type="text"
              value={harvestNotes}
              onChange={(e) => setHarvestNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Record Harvest & Create Batch QR</span>
          </button>
        </form>
      </section>
    </div>
  );
}
