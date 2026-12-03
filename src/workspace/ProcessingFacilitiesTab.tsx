import { useState } from 'react';
import { Bot } from 'lucide-react';
import type { AgentRunLog, HoneyBatch } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { DemoDataTag, VerificationBadge } from '../components/VerificationBadge';

export function ProcessingFacilitiesTab({ initialBatchId }: { initialBatchId?: string }) {
  const { workspace, user, apiFetch, refreshAll } = useApp();
  const [selectedBatchId, setSelectedBatchId] = useState(
    initialBatchId || workspace?.batches[0]?.id || ''
  );

  // Processing & Moisture fields
  const [receivingWeightKg, setReceivingWeightKg] = useState('25');
  const [extractionMethod, setExtractionMethod] = useState<HoneyBatch['extractionMethod']>('centrifugal');
  const [filteringMethod, setFilteringMethod] = useState('200-micron food-grade mesh');
  const [settlingHours, setSettlingHours] = useState('48');
  const [processingLossKg, setProcessingLossKg] = useState('1.0');
  const [packedNetWeightKg, setPackedNetWeightKg] = useState('24.0');
  const [packingDate, setPackingDate] = useState(new Date().toISOString().slice(0, 10));
  const [facilityName, setFacilityName] = useState(workspace?.facilities[0]?.name || '');
  const [moisturePct, setMoisturePct] = useState('18.5');
  const [instrumentType, setInstrumentType] = useState<'refractometer' | 'connected-meter'>('refractometer');
  const [operatorName, setOperatorName] = useState(user?.name || '');
  const [calibrationStatus, setCalibrationStatus] = useState<'calibrated' | 'calibration-due' | 'unverified'>('calibrated');

  // Lab report upload fields
  const [labName, setLabName] = useState('');
  const [reportNumber, setReportNumber] = useState('');
  const [sampleId, setSampleId] = useState('');
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [labMoisture, setLabMoisture] = useState('');
  const [hmfMgKg, setHmfMgKg] = useState('');
  const [pollenSummary, setPollenSummary] = useState('');
  const [publishableSummaryAllowed, setPublishableSummaryAllowed] = useState(true);

  // Facility booking fields
  const [bookFacilityId, setBookFacilityId] = useState(workspace?.facilities[0]?.id || '');
  const [bookSlotId, setBookSlotId] = useState(workspace?.facilities[0]?.availableSlots[0]?.slotId || '');
  const [bookType, setBookType] = useState<'processing-slot' | 'cluster-pickup'>('processing-slot');
  const [bookKg, setBookKg] = useState('20');
  const [logisticsLog, setLogisticsLog] = useState<AgentRunLog | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!workspace) return null;

  const activeBatch = workspace.batches.find((b) => b.id === (selectedBatchId || workspace.batches[0]?.id));
  const activeFacility = workspace.facilities.find((f) => f.id === bookFacilityId) || workspace.facilities[0];

  const handleSaveProcessing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) return;
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/batches/${activeBatch.id}/processing`, {
        method: 'PATCH',
        body: JSON.stringify({
          receivingWeightKg: Number(receivingWeightKg),
          extractionMethod,
          filteringMethod,
          settlingHours: Number(settlingHours),
          processingLossKg: Number(processingLossKg),
          packedNetWeightKg: Number(packedNetWeightKg),
          packingDate,
          processingFacilityName: facilityName,
          moisturePct: moisturePct ? Number(moisturePct) : undefined,
          instrumentType,
          operatorName,
          calibrationStatus,
        }),
      });
      setMsg(`Updated processing & moisture evidence for ${activeBatch.batchCode}.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save processing');
    }
  };

  const handleAttachLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) return;
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/batches/${activeBatch.id}/lab-reports`, {
        method: 'POST',
        body: JSON.stringify({
          labName,
          reportNumber,
          sampleId,
          reportDate,
          moisturePct: labMoisture ? Number(labMoisture) : undefined,
          hmfMgKg: hmfMgKg ? Number(hmfMgKg) : undefined,
          pollenSummary,
          publishableSummaryAllowed,
        }),
      });
      setMsg('Lab report attached as "beekeeper-entered". It remains unverified until a coordinator reviews it.');
      setLabName('');
      setReportNumber('');
      setSampleId('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to attach lab report');
    }
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFacility) return;
    setMsg(null);
    setErr(null);
    const chosenSlot = activeFacility.availableSlots.find((s) => s.slotId === bookSlotId) || activeFacility.availableSlots[0];
    if (!chosenSlot) {
      setErr('No available slot on this facility.');
      return;
    }
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          facilityId: activeFacility.id,
          slotId: chosenSlot.slotId,
          batchId: activeBatch?.id,
          requestedType: bookType,
          estimatedKg: Number(bookKg),
        }),
      });
      setMsg('Processing / pickup slot requested.');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Booking request failed');
    }
  };

  const handleBookingStatus = async (bookingId: string, status: 'confirmed' | 'completed' | 'cancelled') => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/bookings/${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Status update failed');
    }
  };

  const handleLogisticsAgent = async () => {
    try {
      const res = await apiFetch<{ log: AgentRunLog }>('/api/agents/run', {
        method: 'POST',
        body: JSON.stringify({ agent: 'logistics', requiredKg: Number(bookKg || 15) }),
      });
      setLogisticsLog(res.log);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Agent failed');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1C1917]">Processing, Quality Evidence & Shared Facilities</h1>
        <p className="text-xs text-[#57534E] mt-1">
          Configured quality threshold: max moisture <strong className="font-mono">{workspace.thresholds.maxMoisturePct}%</strong> (admin-configurable, not an automatic purity certification).
        </p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{err}</div>}

      {/* Batch Selector */}
      <div className="bg-white border border-[#E6E2D8] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label htmlFor="proc-batch" className="text-xs font-semibold text-[#1C1917]">Active Batch:</label>
          <select
            id="proc-batch"
            value={activeBatch?.id || ''}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white font-mono"
          >
            {workspace.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchCode} · {b.productName}
              </option>
            ))}
          </select>
        </div>
        {activeBatch && (
          <div className="text-xs text-[#57534E]">
            Gate status: <strong className="text-[#1C1917]">{activeBatch.qualityGateStatus}</strong> · Status:{' '}
            <strong className="uppercase">{activeBatch.status}</strong>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Processing & Refractometer Moisture */}
        <form onSubmit={handleSaveProcessing} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Extraction, Packing & Moisture Evidence</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pr-rec" className="block text-xs font-medium mb-1">Receiving Weight (kg)</label>
              <input id="pr-rec" type="number" step="0.1" value={receivingWeightKg} onChange={(e) => setReceivingWeightKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
            <div>
              <label htmlFor="pr-net" className="block text-xs font-medium mb-1">Packed Net Weight (kg)</label>
              <input id="pr-net" type="number" step="0.1" value={packedNetWeightKg} onChange={(e) => setPackedNetWeightKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="pr-meth" className="block text-xs font-medium mb-1">Extraction</label>
              <select id="pr-meth" value={extractionMethod} onChange={(e) => setExtractionMethod(e.target.value as HoneyBatch['extractionMethod'])} className="w-full px-2.5 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white">
                <option value="centrifugal">Centrifugal</option>
                <option value="drip-comb">Drip-comb</option>
                <option value="pressed">Pressed</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="pr-settle" className="block text-xs font-medium mb-1">Settling (hrs)</label>
              <input id="pr-settle" type="number" value={settlingHours} onChange={(e) => setSettlingHours(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
            <div>
              <label htmlFor="pr-loss" className="block text-xs font-medium mb-1">Losses (kg)</label>
              <input id="pr-loss" type="number" step="0.1" value={processingLossKg} onChange={(e) => setProcessingLossKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pr-filt" className="block text-xs font-medium mb-1">Filtering / Settling Method</label>
              <input id="pr-filt" type="text" value={filteringMethod} onChange={(e) => setFilteringMethod(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
            </div>
            <div>
              <label htmlFor="pr-date" className="block text-xs font-medium mb-1">Packing Date</label>
              <input id="pr-date" type="date" value={packingDate} onChange={(e) => setPackingDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono" />
            </div>
          </div>
          <div>
            <label htmlFor="pr-fac" className="block text-xs font-medium mb-1">Processing Facility Used</label>
            <input id="pr-fac" type="text" value={facilityName} onChange={(e) => setFacilityName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
          </div>

          <div className="pt-2 border-t border-[#E6E2D8] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#1C1917]">Moisture Measurement (Refractometer / Meter)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label htmlFor="ms-val" className="block text-[11px] font-medium mb-1">Moisture (%)</label>
                <input id="ms-val" type="number" step="0.1" value={moisturePct} onChange={(e) => setMoisturePct(e.target.value)} className="w-full px-2.5 py-1.5 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
              </div>
              <div>
                <label htmlFor="ms-inst" className="block text-[11px] font-medium mb-1">Instrument</label>
                <select id="ms-inst" value={instrumentType} onChange={(e) => setInstrumentType(e.target.value as 'refractometer' | 'connected-meter')} className="w-full px-2 py-1.5 text-xs border border-[#E6E2D8] rounded-lg bg-white">
                  <option value="refractometer">Refractometer</option>
                  <option value="connected-meter">Connected meter</option>
                </select>
              </div>
              <div>
                <label htmlFor="ms-cal" className="block text-[11px] font-medium mb-1">Calibration</label>
                <select id="ms-cal" value={calibrationStatus} onChange={(e) => setCalibrationStatus(e.target.value as 'calibrated' | 'calibration-due' | 'unverified')} className="w-full px-2 py-1.5 text-xs border border-[#E6E2D8] rounded-lg bg-white">
                  <option value="calibrated">Calibrated</option>
                  <option value="calibration-due">Due</option>
                  <option value="unverified">Unverified</option>
                </select>
              </div>
              <div>
                <label htmlFor="ms-op" className="block text-[11px] font-medium mb-1">Operator</label>
                <input id="ms-op" type="text" value={operatorName} onChange={(e) => setOperatorName(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-[#E6E2D8] rounded-lg" />
              </div>
            </div>
          </div>

          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">
            Save Processing & Moisture
          </button>
        </form>

        {/* Laboratory Report Entry */}
        <form onSubmit={handleAttachLab} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Attach Laboratory Test Report</h2>
          <p className="text-xs text-[#57534E]">
            Uploading or entering a report marks it <strong>beekeeper-entered</strong>. Only an authorized coordinator can mark it <strong>lab-verified</strong> after checking the original report.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lb-name" className="block text-xs font-medium mb-1">Laboratory Name</label>
              <input id="lb-name" type="text" required value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="e.g. Regional Food Testing Lab" className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
            </div>
            <div>
              <label htmlFor="lb-num" className="block text-xs font-medium mb-1">Report Number</label>
              <input id="lb-num" type="text" required value={reportNumber} onChange={(e) => setReportNumber(e.target.value)} placeholder="e.g. RPT-2026-44" className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lb-smp" className="block text-xs font-medium mb-1">Sample ID</label>
              <input id="lb-smp" type="text" required value={sampleId} onChange={(e) => setSampleId(e.target.value)} placeholder="SMP-001" className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono" />
            </div>
            <div>
              <label htmlFor="lb-date" className="block text-xs font-medium mb-1">Report Date</label>
              <input id="lb-date" type="date" required value={reportDate} onChange={(e) => setReportDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="lb-moist" className="block text-xs font-medium mb-1">Lab Moisture (%)</label>
              <input id="lb-moist" type="number" step="0.1" value={labMoisture} onChange={(e) => setLabMoisture(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
            <div>
              <label htmlFor="lb-hmf" className="block text-xs font-medium mb-1">HMF (mg/kg)</label>
              <input id="lb-hmf" type="number" step="0.1" value={hmfMgKg} onChange={(e) => setHmfMgKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
          </div>
          <div>
            <label htmlFor="lb-pollen" className="block text-xs font-medium mb-1">Measured Parameters / Pollen Summary</label>
            <input id="lb-pollen" type="text" value={pollenSummary} onChange={(e) => setPollenSummary(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={publishableSummaryAllowed} onChange={(e) => setPublishableSummaryAllowed(e.target.checked)} className="w-4 h-4 accent-[#B45309]" />
            <span>Owner permits publishing safe downloadable summary on public QR passport</span>
          </label>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white">
            Attach Lab Report
          </button>

          {workspace.labReports.length > 0 && (
            <div className="pt-3 border-t border-[#E6E2D8] space-y-2 text-xs">
              <div className="font-semibold text-[#1C1917]">Attached Reports</div>
              {workspace.labReports.map((r) => (
                <div key={r.id} className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold">{r.reportNumber}</span> · {r.labName}
                  </div>
                  <VerificationBadge level={r.verificationLevel} />
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Shared Processing Facilities & Pickup Bookings */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1C1917]">Shared Processing & Cluster Pickup</h2>
            <p className="text-xs text-[#57534E]">Slots reflect real coordinator-registered facilities and remaining kg capacity.</p>
          </div>
          <button
            type="button"
            onClick={handleLogisticsAgent}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white flex items-center gap-1.5"
          >
            <Bot className="w-4 h-4" />
            <span>Find Open Slots (Logistics Agent)</span>
          </button>
        </div>

        {logisticsLog && (
          <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] text-xs space-y-1">
            <div className="font-semibold text-[#1C1917]">{logisticsLog.outputSummary}</div>
            {logisticsLog.recommendations.map((rec, i) => (
              <div key={i} className="text-[#57534E]">• {rec}</div>
            ))}
          </div>
        )}

        <form onSubmit={handleBookSlot} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="bk-fac" className="block text-xs font-medium mb-1">Facility</label>
            <select
              id="bk-fac"
              value={activeFacility?.id || ''}
              onChange={(e) => {
                const f = workspace.facilities.find((x) => x.id === e.target.value);
                setBookFacilityId(e.target.value);
                setBookSlotId(f?.availableSlots[0]?.slotId || '');
              }}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
            >
              {workspace.facilities.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bk-slot" className="block text-xs font-medium mb-1">Registered Slot</label>
            <select
              id="bk-slot"
              value={bookSlotId}
              onChange={(e) => setBookSlotId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
            >
              {(activeFacility?.availableSlots || []).map((s) => (
                <option key={s.slotId} value={s.slotId}>
                  {s.date} {s.windowLabel} ({s.capacityKg - s.bookedKg} kg free)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="bk-type" className="block text-xs font-medium mb-1">Request Type</label>
            <select
              id="bk-type"
              value={bookType}
              onChange={(e) => setBookType(e.target.value as 'processing-slot' | 'cluster-pickup')}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
            >
              <option value="processing-slot">Processing Slot</option>
              <option value="cluster-pickup">Cluster Pickup</option>
            </select>
          </div>
          <div>
            <label htmlFor="bk-kg" className="block text-xs font-medium mb-1">Est. Qty (kg)</label>
            <input id="bk-kg" type="number" min="1" value={bookKg} onChange={(e) => setBookKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
          </div>
          <button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#B45309] text-white min-h-[40px]">
            Request Slot
          </button>
        </form>

        <div className="overflow-x-auto border border-[#E6E2D8] rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F1EC] text-[#57534E]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Facility</th>
                <th className="py-2.5 px-3 font-semibold">Date & Window</th>
                <th className="py-2.5 px-3 font-semibold">Type</th>
                <th className="py-2.5 px-3 font-semibold">Est. Kg</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {workspace.bookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-3 font-medium">
                    {b.facilityName} {b.isDemoData && <DemoDataTag />}
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">{b.slotDate} · {b.slotWindow}</td>
                  <td className="py-2.5 px-3">{b.requestedType}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums">{b.estimatedKg} kg</td>
                  <td className="py-2.5 px-3 font-semibold uppercase">{b.status}</td>
                  <td className="py-2.5 px-3 flex flex-wrap gap-2">
                    {user?.role === 'coordinator' && b.status === 'requested' && (
                      <button type="button" onClick={() => handleBookingStatus(b.id, 'confirmed')} className="text-[#15803D] font-semibold underline">
                        Confirm
                      </button>
                    )}
                    {user?.role === 'coordinator' && b.status === 'confirmed' && (
                      <button type="button" onClick={() => handleBookingStatus(b.id, 'completed')} className="text-[#15803D] font-semibold underline">
                        Complete
                      </button>
                    )}
                    {(b.status === 'requested' || b.status === 'confirmed') && (
                      <button type="button" onClick={() => handleBookingStatus(b.id, 'cancelled')} className="text-[#B91C1C] font-semibold underline">
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
