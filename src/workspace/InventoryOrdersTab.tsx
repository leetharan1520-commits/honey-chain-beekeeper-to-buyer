import { useState } from 'react';
import { Printer, ShieldCheck } from 'lucide-react';
import type { HoneyBatch } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { PrintableLabelModal } from '../components/PrintableLabelModal';
import { DemoDataTag, VerificationBadge } from '../components/VerificationBadge';

export function InventoryOrdersTab() {
  const { workspace, user, apiFetch, refreshAll, navigate } = useApp();

  // Create listing form
  const [listBatchId, setListBatchId] = useState(workspace?.batches[0]?.id || '');
  const [listTitle, setListTitle] = useState('');
  const [listQtyKg, setListQtyKg] = useState('10');
  const [listPriceInr, setListPriceInr] = useState('820');
  const [listArea, setListArea] = useState('Erode / Coimbatore');

  // Split / Merge form
  const [splitBatchId, setSplitBatchId] = useState(workspace?.batches[0]?.id || '');
  const [splitKg, setSplitKg] = useState('5');
  const [mergeSelected, setMergeSelected] = useState<string[]>([]);
  const [mergeName, setMergeName] = useState('');

  // Coordinator verification form
  const [coordBatchId, setCoordBatchId] = useState(workspace?.batches[0]?.id || '');
  const [coordLicNo, setCoordLicNo] = useState('');
  const [coordBestBefore, setCoordBestBefore] = useState('2028-11-30');
  const [maxMoistureInput, setMaxMoistureInput] = useState(
    String(workspace?.thresholds.maxMoisturePct ?? 20)
  );
  const [newFacName, setNewFacName] = useState('');
  const [newFacArea, setNewFacArea] = useState('');
  const [newFacDate, setNewFacDate] = useState('2026-12-10');
  const [newFacCap, setNewFacCap] = useState('100');

  const [labelBatch, setLabelBatch] = useState<HoneyBatch | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (!workspace) return null;

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const target = workspace.batches.find((b) => b.id === (listBatchId || workspace.batches[0]?.id));
    if (!target) return;
    try {
      await apiFetch('/api/listings', {
        method: 'POST',
        body: JSON.stringify({
          batchId: target.id,
          title: listTitle || target.productName,
          availableQuantityKg: Number(listQtyKg),
          askingPriceInrPerKg: Number(listPriceInr),
          pickupDeliveryArea: listArea,
        }),
      });
      setMsg(`Published listing for ${target.batchCode} at ₹${listPriceInr}/kg (Seller-entered price).`);
      setListTitle('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to create listing');
    }
  };

  const handleOrderTransition = async (
    orderId: string,
    status: 'accepted' | 'rejected' | 'dispatched' | 'delivered'
  ) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          dispatchNote: status === 'dispatched' ? 'Sealed food-grade parcel dispatched' : undefined,
        }),
      });
      setMsg(`Order ${orderId} updated to ${status}.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Order update failed');
    }
  };

  const handleSplitBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const target = splitBatchId || workspace.batches[0]?.id;
      const res = await apiFetch<{ childBatch: HoneyBatch }>(`/api/batches/${target}/split`, {
        method: 'POST',
        body: JSON.stringify({ splitWeightKg: Number(splitKg) }),
      });
      setMsg(`Split into child batch ${res.childBatch.batchCode} while preserving parent link.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Split failed');
    }
  };

  const handleMergeBatches = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ mergedBatch: HoneyBatch }>('/api/batches/merge', {
        method: 'POST',
        body: JSON.stringify({ sourceBatchIds: mergeSelected, productName: mergeName }),
      });
      setMsg(`Merged into ${res.mergedBatch.batchCode} with all parent batch links preserved.`);
      setMergeSelected([]);
      setMergeName('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Merge failed');
    }
  };

  const handleCoordinatorVerifyBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/coordinator/verify-batch', {
        method: 'POST',
        body: JSON.stringify({
          batchId: coordBatchId || workspace.batches[0]?.id,
          verifyOrigin: true,
          validatePackerLicense: Boolean(coordLicNo.trim()),
          packerLicenseNo: coordLicNo.trim() || undefined,
          bestBeforeDate: coordLicNo.trim() ? coordBestBefore : undefined,
        }),
      });
      setMsg('Coordinator verification recorded.');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Verification failed');
    }
  };

  const handleVerifyLab = async (reportId: string, level: 'coordinator-verified' | 'lab-verified') => {
    try {
      await apiFetch('/api/coordinator/verify-lab', {
        method: 'POST',
        body: JSON.stringify({ reportId, verificationLevel: level }),
      });
      setMsg(`Lab report marked ${level}.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Lab verification failed');
    }
  };

  const handleUpdateThreshold = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/coordinator/thresholds', {
        method: 'PUT',
        body: JSON.stringify({ maxMoisturePct: Number(maxMoistureInput) }),
      });
      setMsg(`Updated configurable moisture threshold to ${maxMoistureInput}%.`);
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Threshold update failed');
    }
  };

  const handleApproveBeekeeper = async (userId: string, approved: boolean) => {
    try {
      await apiFetch('/api/coordinator/approve-beekeeper', {
        method: 'POST',
        body: JSON.stringify({ userId, approved }),
      });
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Approval failed');
    }
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/facilities', {
        method: 'POST',
        body: JSON.stringify({
          name: newFacName,
          publicArea: newFacArea,
          slotDate: newFacDate,
          slotWindow: '09:00–13:00',
          capacityKg: Number(newFacCap),
        }),
      });
      setMsg('Registered new shared processing facility slot.');
      setNewFacName('');
      setNewFacArea('');
      await refreshAll();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Facility creation failed');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#1C1917]">Inventory, Listings, Orders & Labels</h1>
        <p className="text-xs text-[#57534E] mt-1">
          Publish batches with seller-entered prices, print jar QR stickers, manage buyer dispatch, or split/merge batches with full lineage.
        </p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{msg}</div>}
      {err && <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{err}</div>}

      {/* Batches Inventory Table */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#1C1917]">Batches & Printable QR Labels ({workspace.batches.length})</h2>
        <div className="overflow-x-auto bg-white border border-[#E6E2D8] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F1EC] text-[#57534E]">
              <tr>
                <th className="py-3 px-4 font-semibold">Batch Code</th>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Net Wt</th>
                <th className="py-3 px-4 font-semibold">Moisture</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {workspace.batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-3 px-4 font-mono font-semibold">
                    {b.batchCode} {b.isDemoData && <DemoDataTag />}
                  </td>
                  <td className="py-3 px-4">{b.productName}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{b.packedNetWeightKg} kg</td>
                  <td className="py-3 px-4 font-mono tabular-nums">
                    {b.moistureMeasurement ? `${b.moistureMeasurement.valuePct}%` : '—'}
                  </td>
                  <td className="py-3 px-4 uppercase">{b.status}</td>
                  <td className="py-3 px-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/trace/${b.publicToken}`)}
                      className="text-[#1C1917] font-semibold underline"
                    >
                      Passport
                    </button>
                    <button
                      type="button"
                      onClick={() => setLabelBatch(b)}
                      className="text-[#B45309] font-semibold underline inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print QR Label</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Marketplace Listing + Split / Merge */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCreateListing} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-[#1C1917]">Publish Marketplace Listing</h2>
          <p className="text-xs text-[#57534E]">
            Asking prices are labeled <strong>Seller-entered price</strong>. Online payment gateway is not configured.
          </p>
          <div>
            <label htmlFor="ls-batch" className="block text-xs font-medium mb-1">Source Batch</label>
            <select
              id="ls-batch"
              value={listBatchId || workspace.batches[0]?.id || ''}
              onChange={(e) => setListBatchId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white font-mono"
            >
              {workspace.batches.map((b) => (
                <option key={b.id} value={b.id}>{b.batchCode} ({b.packedNetWeightKg} kg)</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ls-title" className="block text-xs font-medium mb-1">Listing Title</label>
            <input id="ls-title" type="text" value={listTitle} onChange={(e) => setListTitle(e.target.value)} placeholder="Leave blank to use batch product name" className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ls-qty" className="block text-xs font-medium mb-1">Available Qty (kg)</label>
              <input id="ls-qty" type="number" step="0.5" required value={listQtyKg} onChange={(e) => setListQtyKg(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
            <div>
              <label htmlFor="ls-price" className="block text-xs font-medium mb-1">Seller Asking Price (₹/kg)</label>
              <input id="ls-price" type="number" required value={listPriceInr} onChange={(e) => setListPriceInr(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg tabular-nums" />
            </div>
          </div>
          <div>
            <label htmlFor="ls-area" className="block text-xs font-medium mb-1">Pickup / Delivery Area</label>
            <input id="ls-area" type="text" required value={listArea} onChange={(e) => setListArea(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg" />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">
            Publish Listing
          </button>
        </form>

        <div className="space-y-4">
          <form onSubmit={handleSplitBatch} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#1C1917]">Split Batch (Preserves Parent Lineage)</h2>
            <div className="grid grid-cols-2 gap-3">
              <select
                aria-label="Batch to split"
                value={splitBatchId || workspace.batches[0]?.id || ''}
                onChange={(e) => setSplitBatchId(e.target.value)}
                className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg bg-white font-mono"
              >
                {workspace.batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.batchCode} ({b.packedNetWeightKg} kg)</option>
                ))}
              </select>
              <input
                type="number"
                step="0.5"
                min="0.5"
                aria-label="Split weight in kg"
                value={splitKg}
                onChange={(e) => setSplitKg(e.target.value)}
                className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg tabular-nums"
              />
            </div>
            <button type="submit" className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC]">
              Split Child Batch
            </button>
          </form>

          <form onSubmit={handleMergeBatches} className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#1C1917]">Merge Batches (Select 2+)</h2>
            <div className="flex flex-wrap gap-2">
              {workspace.batches.map((b) => {
                const checked = mergeSelected.includes(b.id);
                return (
                  <label key={b.id} className="px-2.5 py-1.5 rounded border border-[#E6E2D8] text-xs font-mono flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setMergeSelected((prev) =>
                          prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                        )
                      }
                    />
                    <span>{b.batchCode}</span>
                  </label>
                );
              })}
            </div>
            <input
              type="text"
              placeholder="Merged lot product name"
              value={mergeName}
              onChange={(e) => setMergeName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg"
            />
            <button type="submit" className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC]">
              Merge Selected Batches
            </button>
          </form>
        </div>
      </div>

      {/* Buyer Requests & Dispatch */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#1C1917]">Buyer Purchase Requests & Dispatch ({workspace.orders.length})</h2>
        <div className="overflow-x-auto bg-white border border-[#E6E2D8] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F3F1EC] text-[#57534E]">
              <tr>
                <th className="py-3 px-4 font-semibold">Order</th>
                <th className="py-3 px-4 font-semibold">Buyer</th>
                <th className="py-3 px-4 font-semibold">Qty & Offer</th>
                <th className="py-3 px-4 font-semibold">Delivery Area</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2D8]">
              {workspace.orders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-3 px-4 font-mono">{ord.id}</td>
                  <td className="py-3 px-4">{ord.buyerName}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{ord.requestedKg} kg @ ₹{ord.offerPriceInrPerKg}/kg</td>
                  <td className="py-3 px-4">{ord.deliveryArea}</td>
                  <td className="py-3 px-4 font-semibold uppercase">{ord.status}</td>
                  <td className="py-3 px-4 flex flex-wrap gap-2">
                    {ord.status === 'requested' && (
                      <>
                        <button type="button" onClick={() => handleOrderTransition(ord.id, 'accepted')} className="text-[#15803D] font-semibold underline">
                          Accept
                        </button>
                        <button type="button" onClick={() => handleOrderTransition(ord.id, 'rejected')} className="text-[#B91C1C] font-semibold underline">
                          Reject
                        </button>
                      </>
                    )}
                    {ord.status === 'accepted' && (
                      <button type="button" onClick={() => handleOrderTransition(ord.id, 'dispatched')} className="text-[#B45309] font-semibold underline">
                        Mark Dispatched
                      </button>
                    )}
                    {ord.status === 'dispatched' && (
                      <button type="button" onClick={() => handleOrderTransition(ord.id, 'delivered')} className="text-[#15803D] font-semibold underline">
                        Mark Delivered
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Coordinator / Admin Verification Panel */}
      {user?.role === 'coordinator' && (
        <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#15803D]" />
            <h2 className="font-display text-xl font-bold text-[#1C1917]">Coordinator Verification & Governance</h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCoordinatorVerifyBatch} className="space-y-3 border border-[#E6E2D8] rounded-lg p-4">
              <h3 className="text-sm font-semibold">Verify Batch Origin & Packer Licence</h3>
              <select
                aria-label="Batch to verify"
                value={coordBatchId || workspace.batches[0]?.id || ''}
                onChange={(e) => setCoordBatchId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg bg-white font-mono"
              >
                {workspace.batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.batchCode} · {b.productName}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Validated packer licence (optional)"
                  value={coordLicNo}
                  onChange={(e) => setCoordLicNo(e.target.value)}
                  className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg"
                />
                <input
                  type="date"
                  value={coordBestBefore}
                  onChange={(e) => setCoordBestBefore(e.target.value)}
                  aria-label="Validated best-before date"
                  className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg font-mono"
                />
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white">
                Mark Coordinator-Verified
              </button>
            </form>

            <form onSubmit={handleUpdateThreshold} className="space-y-3 border border-[#E6E2D8] rounded-lg p-4">
              <h3 className="text-sm font-semibold">Configurable Moisture Quality Gate</h3>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  aria-label="Maximum moisture percentage"
                  value={maxMoistureInput}
                  onChange={(e) => setMaxMoistureInput(e.target.value)}
                  className="w-28 px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg tabular-nums"
                />
                <span className="text-xs text-[#57534E]">% max moisture before Hold Review</span>
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white">
                Save Threshold
              </button>
            </form>
          </div>

          {/* Pending Lab Verification & Beekeeper Approvals */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Lab Reports Awaiting Verification</h3>
              {workspace.labReports.map((r) => (
                <div key={r.id} className="p-3 rounded-lg border border-[#E6E2D8] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold">{r.reportNumber} · {r.labName}</div>
                    <VerificationBadge level={r.verificationLevel} />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVerifyLab(r.id, 'lab-verified')}
                    className="px-3 py-1.5 rounded bg-[#15803D] text-white font-semibold"
                  >
                    Mark Lab-Verified
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Beekeeper Registrations</h3>
              {workspace.pendingBeekeepers.map((bk) => (
                <div key={bk.id} className="p-3 rounded-lg border border-[#E6E2D8] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{bk.name}</div>
                    <div className="text-[#57534E]">{bk.clusterName || bk.district || bk.email} · {bk.approved ? 'Approved' : 'Pending'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApproveBeekeeper(bk.id, !bk.approved)}
                    className="px-3 py-1.5 rounded border border-[#D6D3CD] font-semibold"
                  >
                    {bk.approved ? 'Suspend' : 'Approve'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreateFacility} className="pt-4 border-t border-[#E6E2D8] grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
            <input type="text" required placeholder="New Facility Name" value={newFacName} onChange={(e) => setNewFacName(e.target.value)} className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg" />
            <input type="text" required placeholder="Public Cluster Area" value={newFacArea} onChange={(e) => setNewFacArea(e.target.value)} className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg" />
            <input type="date" required value={newFacDate} onChange={(e) => setNewFacDate(e.target.value)} className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg font-mono" />
            <input type="number" required placeholder="Cap kg" value={newFacCap} onChange={(e) => setNewFacCap(e.target.value)} className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg tabular-nums" />
            <button type="submit" className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white">Add Facility Slot</button>
          </form>
        </section>
      )}

      <PrintableLabelModal batch={labelBatch} onClose={() => setLabelBatch(null)} />
    </div>
  );
}
