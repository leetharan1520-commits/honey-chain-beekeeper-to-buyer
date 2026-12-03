import { useEffect, useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { TraceEvent } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { DemoDataTag, StatusText } from '../components/VerificationBadge';

interface LedgerVerifyResponse {
  batchId: string;
  batchCode: string;
  valid: boolean;
  checkedCount: number;
  brokenAtEventId?: string;
  reason?: string;
  events: TraceEvent[];
}

export function AgentsAndLedger() {
  const { lang, user, workspace, apiFetch, refreshAll, demoSignIn, systemStatus } = useApp();
  const [selectedBatchId, setSelectedBatchId] = useState('batch-demo-1');
  const [verifyData, setVerifyData] = useState<LedgerVerifyResponse | null>(null);
  const [tamperConfirmOpen, setTamperConfirmOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVerify = async (batchId: string) => {
    try {
      const res = await fetch(`/api/ledger/verify/${encodeURIComponent(batchId)}`);
      if (res.ok) {
        const json = (await res.json()) as LedgerVerifyResponse;
        setVerifyData(json);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadVerify(selectedBatchId);
  }, [selectedBatchId, workspace?.traceEvents.length]);

  const ensureOperator = async () => {
    if (!user || user.role === 'buyer') {
      await demoSignIn('bk-karthik');
    }
  };

  const handleRunAgent = async (agent: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await ensureOperator();
      const body: Record<string, unknown> = { agent };
      if (agent === 'harvest') body.apiaryId = workspace?.apiaries[0]?.id || 'ap-sathy-1';
      if (agent === 'care') body.hiveId = workspace?.hives[0]?.id || 'hive-sat-01';
      if (agent === 'quality' || agent === 'traceability') body.batchId = selectedBatchId;
      if (agent === 'logistics') body.requiredKg = 20;
      if (agent === 'buyer') body.minKg = 5;

      await apiFetch('/api/agents/run', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await refreshAll();
      setStatusMsg(`Ran ${agent} agent using deterministic rules.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Agent run failed');
    }
  };

  const handleTamperDemo = async () => {
    setErrorMsg(null);
    try {
      await ensureOperator();
      await apiFetch('/api/demo/tamper', {
        method: 'POST',
        body: JSON.stringify({ batchId: selectedBatchId, confirmDemoWarning: true }),
      });
      setTamperConfirmOpen(false);
      await loadVerify(selectedBatchId);
      await refreshAll();
      setStatusMsg('Demo tamper applied. Integrity verification now detects the broken SHA-256 link.');
    } catch (err) {
      setTamperConfirmOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Tamper simulation failed');
    }
  };

  const handleResetDemo = async () => {
    setErrorMsg(null);
    try {
      await ensureOperator();
      await apiFetch('/api/demo/reset', { method: 'POST' });
      await loadVerify(selectedBatchId);
      await refreshAll();
      setStatusMsg('Demo dataset reset cleanly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo reset failed');
    }
  };

  const batches = workspace?.batches || [
    { id: 'batch-demo-1', batchCode: 'HC-2026-SAT-001' },
    { id: 'batch-demo-2', batchCode: 'HC-2026-KOL-002' },
  ];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1917]">
            AgentCoordinator & Tamper-Evident Ledger
          </h1>
          <p className="text-sm text-[#57534E] mt-1">
            Six deterministic rule-based agents work without any external LLM key. Every run logs inputs, outputs, and whether demo data was used.
          </p>
        </div>
        {!systemStatus?.firebaseConfigured && (
          <button
            type="button"
            onClick={handleResetDemo}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] bg-white hover:bg-[#F3F1EC] flex items-center gap-2 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Demo Data</span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D]">{statusMsg}</div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">{errorMsg}</div>
      )}

      {/* Multi-Agent Dispatch Panel */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-[#1C1917]">Dispatch Deterministic Agents</h2>
          </div>
          <span className="text-xs font-mono text-[#57534E]">Mode: Deterministic Rules (No LLM API required)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { id: 'harvest', name: '1. Harvest Planning Agent', desc: 'Summarizes bloom, weather, and hive weight delta; never decides harvest alone.' },
            { id: 'care', name: '2. Hive Care Agent', desc: 'Turns inspection observations into follow-up reminders; never diagnoses disease.' },
            { id: 'quality', name: '3. Quality & Handling Agent', desc: 'Audits missing moisture/lab/packer evidence; never certifies purity.' },
            { id: 'logistics', name: '4. Cluster Logistics Agent', desc: 'Finds real facility slots & groups cluster pickup requests.' },
            { id: 'buyer', name: '5. Buyer Matching Agent', desc: 'Matches real active listings to buyer constraints without fake market rates.' },
            { id: 'traceability', name: '6. Traceability Agent', desc: 'Checks SHA-256 hash chain continuity across batch events.' },
          ].map((a) => (
            <div key={a.id} className="p-4 rounded-lg border border-[#E6E2D8] bg-[#FAF9F6] flex flex-col justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1917]">{a.name}</h3>
                <p className="text-xs text-[#57534E] mt-1">{a.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => handleRunAgent(a.id)}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white hover:bg-[#44403C] self-start"
              >
                Run Agent
              </button>
            </div>
          ))}
        </div>

        {/* Agent Activity Log */}
        <div className="space-y-3 pt-2">
          <h3 className="text-sm font-semibold text-[#1C1917]">Agent Activity Log</h3>
          {!workspace?.agentLogs?.length ? (
            <p className="text-xs text-[#57534E]">
              Sign in as Beekeeper or Coordinator (or click any Run Agent button above) to inspect full agent run logs.
            </p>
          ) : (
            <div className="space-y-2.5">
              {workspace.agentLogs.slice(0, 10).map((log) => (
                <div key={log.id} className="p-4 rounded-lg border border-[#E6E2D8] bg-white space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[#1C1917]">{log.agentName}</span>
                      <StatusText ok={log.status === 'completed'} label={log.status.toUpperCase()} />
                      {log.usedDemoData && <DemoDataTag />}
                    </div>
                    <span className="font-mono text-[#57534E] tabular-nums">
                      {new Date(log.runAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[#57534E]">
                    <strong className="text-[#1C1917]">Input:</strong> {log.inputSummary} ·{' '}
                    <strong className="text-[#1C1917]">Source:</strong> {log.dataSource}
                  </p>
                  <p className="text-[#1C1917] font-medium">{log.outputSummary}</p>
                  <ul className="text-[#57534E] space-y-0.5 pl-3">
                    {log.recommendations.map((rec, i) => (
                      <li key={i}>• {rec}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SHA-256 Ledger Integrity Verification & Demo Tamper Test */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#1C1917]">SHA-256 Prototype Ledger Verification</h2>
            <p className="text-xs text-[#57534E] mt-1">{t(lang, 'ledgerDisclaimer')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ledger-batch-select" className="sr-only">
              Select batch to verify
            </label>
            <select
              id="ledger-batch-select"
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="px-3 py-2 text-xs border border-[#E6E2D8] rounded-lg bg-white font-mono"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadVerify(selectedBatchId)}
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-[#166534]"
            >
              Verify Chain
            </button>
            {!systemStatus?.firebaseConfigured && (
              <button
                type="button"
                onClick={() => setTamperConfirmOpen(true)}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2]"
              >
                Demo Tamper Test
              </button>
            )}
          </div>
        </div>

        {verifyData && (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-lg border flex items-start gap-3 text-sm ${
                verifyData.valid
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              }`}
            >
              {verifyData.valid ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">
                  {verifyData.valid
                    ? `Chain verified across ${verifyData.checkedCount} event(s) for ${verifyData.batchCode}`
                    : `Tamper detected at ${verifyData.brokenAtEventId}`}
                </div>
                {verifyData.reason && <p className="text-xs mt-1">{verifyData.reason}</p>}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E6E2D8] rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F1EC] text-[#57534E]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Seq</th>
                    <th className="py-2.5 px-3 font-semibold">Event</th>
                    <th className="py-2.5 px-3 font-semibold">Summary</th>
                    <th className="py-2.5 px-3 font-semibold">Previous Hash</th>
                    <th className="py-2.5 px-3 font-semibold">Event SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8]">
                  {verifyData.events.map((ev) => (
                    <tr
                      key={ev.id}
                      className={verifyData.brokenAtEventId === ev.id ? 'bg-[#FEF2F2]' : ''}
                    >
                      <td className="py-2.5 px-3 font-mono tabular-nums">{ev.sequence}</td>
                      <td className="py-2.5 px-3 font-mono font-medium">{ev.eventType}</td>
                      <td className="py-2.5 px-3">{ev.summary}</td>
                      <td className="py-2.5 px-3 font-mono text-[#57534E]">
                        {ev.previousHash === 'GENESIS' ? 'GENESIS' : `${ev.previousHash.slice(0, 12)}...`}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#1C1917]">{ev.hash.slice(0, 16)}...</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Demo Tamper Warning Modal */}
      {tamperConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#E6E2D8] rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-bold text-[#1C1917]">Demo-Only Tamper Warning</h3>
                <p className="text-xs text-[#57534E] mt-1">
                  This action is available ONLY in Demo Preview mode. It alters a demo ledger summary without updating its SHA-256 hash so you can verify that integrity checks catch post-entry modification. You can restore the clean demo chain afterwards via &quot;Reset Demo Data&quot;.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTamperConfirmOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#E6E2D8]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTamperDemo}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B91C1C] text-white hover:bg-[#991B1B]"
              >
                Confirm Demo Tamper
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
