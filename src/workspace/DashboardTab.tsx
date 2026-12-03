import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DemoDataTag } from '../components/VerificationBadge';
import { isReadingStale } from '../../shared/validation';

export function DashboardTab({
  onSelectTab,
}: {
  onSelectTab: (tab: string) => void;
}) {
  const { workspace, user, offlineDrafts, isOnline, syncOfflineDrafts, refreshAll } = useApp();
  if (!workspace || !user) return null;

  const staleDevices = workspace.devices.filter((d) => isReadingStale(d.lastSeenAt));
  const pendingEvidenceBatches = workspace.batches.filter(
    (b) => !b.moistureMeasurement || b.labReportIds.length === 0 || !b.coordinatorVerifiedBy
  );
  const openOrders = workspace.orders.filter((o) => o.status === 'requested' || o.status === 'accepted');
  const activeBookings = workspace.bookings.filter((b) => b.status === 'requested' || b.status === 'confirmed');
  const harvestOpportunities = workspace.inspections.filter((i) => i.cappedHoneyFramesPct >= 75);

  const demoCount = workspace.batches.filter((b) => b.isDemoData).length;
  const liveCount = workspace.batches.filter((b) => !b.isDemoData).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#1C1917]">
            {user.role === 'coordinator' ? 'Cluster Coordinator Dashboard' : 'Beekeeper Dashboard'}
          </h1>
          <p className="text-xs text-[#57534E] mt-1">
            Signed in as {user.name} · Live batches: <span className="font-mono tabular-nums">{liveCount}</span> · Demo batches:{' '}
            <span className="font-mono tabular-nums">{demoCount}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user.isDemoData && <DemoDataTag />}
          <button
            type="button"
            onClick={() => refreshAll()}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[#E6E2D8] bg-white hover:bg-[#F3F1EC] flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Offline Draft Sync Alert */}
      {offlineDrafts.length > 0 && (
        <div className="p-4 rounded-xl bg-[#FEF3C7] border border-[#F59E0B]/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#78350F]">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              <strong>{offlineDrafts.length} offline draft(s)</strong> pending sync ({isOnline ? 'Connection online' : 'Offline'}).
            </span>
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => syncOfflineDrafts()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#B45309] text-white disabled:opacity-40"
          >
            Sync Pending Drafts
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Apiaries / Hives', value: `${workspace.apiaries.length} / ${workspace.hives.length}`, tab: 'apiaries' },
          { label: 'Harvest Opportunities', value: String(harvestOpportunities.length), tab: 'harvest' },
          { label: 'Processing Bookings', value: String(activeBookings.length), tab: 'processing' },
          { label: 'Open Buyer Requests', value: String(openOrders.length), tab: 'inventory' },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onSelectTab(kpi.tab)}
            className="text-left p-4 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#B45309] transition-colors"
          >
            <div className="text-xs text-[#57534E]">{kpi.label}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917] mt-1">{kpi.value}</div>
          </button>
        ))}
      </div>

      {/* Data-Quality Warnings & Pending Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#1C1917]">Data-Quality Warnings</h2>
          <div className="space-y-2 text-xs">
            {staleDevices.length > 0 && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {staleDevices.length} scale device(s) have stale or missing readings ({staleDevices.map((d) => d.deviceId).join(', ')}). Old values are flagged, not shown as live.
                </span>
              </div>
            )}
            {pendingEvidenceBatches.length > 0 && (
              <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {pendingEvidenceBatches.length} batch(es) are missing moisture readings, lab reports, or coordinator verification.
                </span>
              </div>
            )}
            {staleDevices.length === 0 && pendingEvidenceBatches.length === 0 && (
              <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>No active data-quality warnings.</span>
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-[#E6E2D8] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#1C1917]">Pending Actions & Harvest Review</h2>
          <ul className="divide-y divide-[#E6E2D8] text-xs">
            {harvestOpportunities.map((insp) => {
              const hive = workspace.hives.find((h) => h.id === insp.hiveId);
              return (
                <li key={insp.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span>
                    <strong>{hive?.hiveCode || insp.hiveId}</strong> reported {insp.cappedHoneyFramesPct}% capped honey frames — schedule maturity review.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectTab('harvest')}
                    className="font-semibold text-[#B45309] underline shrink-0"
                  >
                    Open Planner
                  </button>
                </li>
              );
            })}
            {openOrders.map((ord) => (
              <li key={ord.id} className="py-2.5 flex items-center justify-between gap-2">
                <span>
                  Order <strong>{ord.id}</strong>: {ord.requestedKg} kg requested by {ord.buyerName} ({ord.status}).
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTab('inventory')}
                  className="font-semibold text-[#B45309] underline shrink-0"
                >
                  Manage Order
                </button>
              </li>
            ))}
            {harvestOpportunities.length === 0 && openOrders.length === 0 && (
              <li className="py-2.5 text-[#57534E]">No urgent tasks pending.</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
