import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Lock, MessageSquare, ShieldCheck } from 'lucide-react';
import { t } from '../../shared/i18n';
import type { PublicPassportDTO } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { QrCanvas } from '../components/QrCanvas';
import { DemoDataTag, StatusText, VerificationBadge } from '../components/VerificationBadge';

export function PublicPassport({ publicToken }: { publicToken: string }) {
  const { lang, navigate, user, apiFetch, setAuthModalOpen } = useApp();
  const [passport, setPassport] = useState<PublicPassportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fbKind, setFbKind] = useState<'feedback' | 'purchase-enquiry'>('feedback');
  const [fbRating, setFbRating] = useState(5);
  const [fbMessage, setFbMessage] = useState('');
  const [fbStatus, setFbStatus] = useState<string | null>(null);

  const loadPassport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/passport/${encodeURIComponent(publicToken)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Passport not found');
      setPassport(json.passport);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load batch passport');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPassport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicToken]);

  const handleDownloadLabSummary = (report: PublicPassportDTO['labReports'][number]) => {
    const content = [
      `HONEY CHAIN — LAB REPORT SUMMARY (${passport?.isDemoData ? 'DEMO DATA' : 'RECORDED'})`,
      `Batch Code: ${passport?.batchCode}`,
      `Lab Name: ${report.labName}`,
      `Report Number: ${report.reportNumber}`,
      `Sample ID: ${report.sampleId}`,
      `Report Date: ${report.reportDate}`,
      `Verification Status: ${report.verificationLevel}`,
      report.moisturePct !== undefined ? `Moisture: ${report.moisturePct}%` : '',
      report.hmfMgKg !== undefined ? `HMF: ${report.hmfMgKg} mg/kg` : '',
      report.pollenSummary ? `Pollen Summary: ${report.pollenSummary}` : '',
      report.antibioticResidueScreen ? `Residue Screen: ${report.antibioticResidueScreen}` : '',
      `Note: ${report.summaryNote}`,
      `Disclaimer: QR links to recorded evidence; consult the issuing laboratory for original signed certificate.`,
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.reportNumber}-summary.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbStatus(null);
    try {
      await apiFetch(`/api/passport/${encodeURIComponent(publicToken)}/feedback`, {
        method: 'POST',
        body: JSON.stringify({
          kind: fbKind,
          rating: fbKind === 'feedback' ? fbRating : undefined,
          message: fbMessage,
        }),
      });
      setFbMessage('');
      setFbStatus('Submitted successfully.');
      await loadPassport();
    } catch (err) {
      setFbStatus(err instanceof Error ? err.message : 'Could not submit');
    }
  };

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="p-8 rounded-xl border border-[#E6E2D8] bg-white text-sm text-[#57534E]">
          Loading batch passport...
        </div>
      </main>
    );
  }

  if (error || !passport) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Marketplace</span>
        </button>
        <div className="p-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-sm text-[#B91C1C]">
          {error || 'Passport not found.'}
        </div>
      </main>
    );
  }

  const shareUrl = `${window.location.origin}/trace/${passport.publicToken}`;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Marketplace</span>
        </button>
        <div className="flex items-center gap-3">
          {passport.isDemoData && <DemoDataTag />}
          <StatusText
            ok={passport.ledgerIntegrityValid}
            label={passport.ledgerIntegrityValid ? 'Ledger Hash Chain Intact' : 'Ledger Integrity Alert'}
          />
        </div>
      </div>

      {/* Header Card */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#57534E]">
            <span>{passport.batchCode}</span>
            <span aria-hidden="true">·</span>
            <span>Token: {passport.publicToken}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1917]">
            {passport.productName}
          </h1>
          <p className="text-sm text-[#57534E]">
            Public Origin: <strong className="text-[#1C1917]">{passport.publicOriginArea}</strong>
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="text-xs text-[#57534E]">Floral Source: {passport.floralSourceReported}</span>
            <VerificationBadge level={passport.floralSourceStatus} />
          </div>
          {passport.parentBatchCodes.length > 0 && (
            <p className="text-xs text-[#57534E]">
              Derived from parent batch(es): <span className="font-mono">{passport.parentBatchCodes.join(', ')}</span>
            </p>
          )}
        </div>
        <div className="shrink-0 flex flex-col items-center gap-1.5">
          <QrCanvas value={shareUrl} size={112} label={`QR code for ${passport.batchCode}`} />
          <span className="text-[11px] font-mono text-[#57534E]">Read-only public view</span>
        </div>
      </section>

      {/* Honest QR Disclaimer + Privacy Notice */}
      <section className="p-4 rounded-xl bg-[#F3F1EC] border border-[#E6E2D8] space-y-1.5 text-xs text-[#57534E]">
        <p className="font-semibold text-[#1C1917] flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-[#92400E]" aria-hidden="true" />
          <span>{t(lang, 'qrDisclaimer')}</span>
        </p>
        <p>{t(lang, 'publicOriginNote')}</p>
      </section>

      {/* Origin, Handling & Packer Details */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <h2 className="font-display text-xl font-bold text-[#1C1917]">{t(lang, 'originAndPacker')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#57534E]">Harvest Date</div>
            <div className="font-mono font-medium tabular-nums mt-0.5">{passport.harvestDate}</div>
          </div>
          <div>
            <div className="text-xs text-[#57534E]">Packing Date</div>
            <div className="font-mono font-medium tabular-nums mt-0.5">
              {passport.packingDate || 'Not packed yet'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#57534E]">Batch Net Quantity</div>
            <div className="font-mono font-medium tabular-nums mt-0.5">
              {passport.packedNetWeightKg} kg ({passport.packSizeLabel})
            </div>
          </div>
          <div>
            <div className="text-xs text-[#57534E]">Packer / Collective</div>
            <div className="font-medium mt-0.5">
              {passport.packerName || 'Not specified'}
              {passport.packerAddressPublic ? ` · ${passport.packerAddressPublic}` : ''}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#57534E]">Validated Packer Licence</div>
            <div className="font-mono text-xs mt-0.5">
              {passport.packerLicenseValidated && passport.packerLicenseNo
                ? passport.packerLicenseNo
                : 'Not validated on file — see physical label'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#57534E]">Best-Before Date</div>
            <div className="font-mono text-xs mt-0.5">
              {passport.packerLicenseValidated && passport.bestBeforeDate
                ? passport.bestBeforeDate
                : 'Shown only when entered by validated packer'}
            </div>
          </div>
        </div>
        {passport.storageInstructions && (
          <div className="pt-3 border-t border-[#E6E2D8] text-xs text-[#57534E]">
            <strong className="text-[#1C1917]">Storage instructions:</strong> {passport.storageInstructions}
          </div>
        )}
      </section>

      {/* Moisture, Storage Logger & Laboratory Evidence */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-5">
        <h2 className="font-display text-xl font-bold text-[#1C1917]">{t(lang, 'labAndMoisture')}</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1917]">Moisture Measurement</span>
              <VerificationBadge
                level={passport.moistureMeasurement ? passport.moistureMeasurement.verificationLevel : 'not-verified'}
              />
            </div>
            {passport.moistureMeasurement ? (
              <>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
                  {passport.moistureMeasurement.valuePct}%
                </div>
                <p className="text-xs text-[#57534E]">
                  Instrument: {passport.moistureMeasurement.instrumentType} · Calibration:{' '}
                  {passport.moistureMeasurement.calibrationStatus} · Operator:{' '}
                  {passport.moistureMeasurement.operatorName}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#57534E]">No moisture test recorded for this batch.</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1917]">Storage / Transport Temperature</span>
              {passport.storageTemperatureLog ? (
                <VerificationBadge
                  level={passport.storageTemperatureLog.isSimulated ? 'SIMULATED SENSOR DATA' : 'Device measured'}
                />
              ) : (
                <VerificationBadge level="not-verified" />
              )}
            </div>
            {passport.storageTemperatureLog ? (
              <>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
                  {passport.storageTemperatureLog.storageTempC} °C
                </div>
                <p className="text-xs text-[#57534E]">
                  Logger {passport.storageTemperatureLog.loggerDeviceId} · RH{' '}
                  {passport.storageTemperatureLog.relativeHumidityPct}% · Recorded{' '}
                  {new Date(passport.storageTemperatureLog.measuredAt).toLocaleString()}
                </p>
              </>
            ) : (
              <p className="text-xs text-[#57534E]">
                No separate storage temperature logger recorded. Hive temperature is never substituted as jar storage temperature.
              </p>
            )}
          </div>
        </div>

        {/* Lab Reports */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#1C1917]">Laboratory Reports</h3>
          {passport.labReports.length === 0 ? (
            <p className="text-xs text-[#57534E]">No laboratory test report is attached to this batch.</p>
          ) : (
            passport.labReports.map((rep) => (
              <div
                key={rep.reportNumber}
                className="p-4 rounded-lg border border-[#E6E2D8] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1C1917]">{rep.labName}</span>
                    <VerificationBadge level={rep.verificationLevel} />
                  </div>
                  <p className="text-xs font-mono text-[#57534E]">
                    Report #{rep.reportNumber} · Sample {rep.sampleId} · Date {rep.reportDate}
                  </p>
                  <p className="text-xs text-[#57534E]">
                    {rep.moisturePct !== undefined ? `Moisture: ${rep.moisturePct}% · ` : ''}
                    {rep.hmfMgKg !== undefined ? `HMF: ${rep.hmfMgKg} mg/kg · ` : ''}
                    {rep.pollenSummary || rep.summaryNote}
                  </p>
                </div>
                {rep.publishableSummaryAllowed && (
                  <button
                    type="button"
                    onClick={() => handleDownloadLabSummary(rep)}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#D6D3CD] hover:bg-[#F3F1EC] flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Summary</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* What is verified? */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#15803D]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#1C1917]">{t(lang, 'whatIsVerified')}</h2>
        </div>
        <div className="divide-y divide-[#E6E2D8]">
          {passport.whatIsVerified.map((row) => (
            <div key={row.item} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#1C1917]">{row.item}</div>
                <div className="text-xs text-[#57534E]">{row.detail}</div>
              </div>
              <div className="shrink-0">
                <VerificationBadge level={row.status} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Batch Milestones */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-[#1C1917]">{t(lang, 'milestonesTitle')}</h2>
          <span className="text-xs text-[#57534E]">{t(lang, 'ledgerDisclaimer')}</span>
        </div>
        {passport.milestones.length === 0 ? (
          <p className="text-xs text-[#57534E]">No trace events recorded yet.</p>
        ) : (
          <ol className="space-y-3">
            {passport.milestones.map((m, idx) => (
              <li key={`${m.eventType}-${idx}`} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-[#1C1917]">
                    {idx + 1}. {m.eventType}
                  </span>
                  <span className="font-mono text-[#57534E] tabular-nums">
                    {new Date(m.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-sm text-[#1C1917]">{m.summary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#57534E]">
                  <span>
                    Evidence:{' '}
                    {m.sourceEvidence === 'system-ledger' ? (
                      'System ledger'
                    ) : (
                      <VerificationBadge level={m.sourceEvidence} />
                    )}
                  </span>
                  <span className="font-mono">SHA-256: {m.hashPreview}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Customer Feedback / Purchase Enquiry */}
      <section className="bg-white border border-[#E6E2D8] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-[#1C1917]">{t(lang, 'sendEnquiry')}</h2>
        </div>

        {!user ? (
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#57534E]">{t(lang, 'signInRequiredForBuyer')}</p>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#B45309] text-white hover:bg-[#92400E]"
            >
              Sign In / Buyer Role
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitFeedback} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="fb-kind" className="block text-xs font-medium mb-1">
                  Message Type
                </label>
                <select
                  id="fb-kind"
                  value={fbKind}
                  onChange={(e) => setFbKind(e.target.value as 'feedback' | 'purchase-enquiry')}
                  className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
                >
                  <option value="feedback">Customer Feedback</option>
                  <option value="purchase-enquiry">Purchase Enquiry</option>
                </select>
              </div>
              {fbKind === 'feedback' && (
                <div>
                  <label htmlFor="fb-rating" className="block text-xs font-medium mb-1">
                    Rating (1–5)
                  </label>
                  <select
                    id="fb-rating"
                    value={fbRating}
                    onChange={(e) => setFbRating(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg bg-white"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="fb-msg" className="block text-xs font-medium mb-1">
                Message
              </label>
              <textarea
                id="fb-msg"
                rows={2}
                required
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E6E2D8] rounded-lg"
                placeholder="Share jar feedback or ask the beekeeper about batch availability..."
              />
            </div>
            {fbStatus && <p className="text-xs font-medium text-[#15803D]">{fbStatus}</p>}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1C1917] text-white hover:bg-[#44403C]"
            >
              Submit
            </button>
          </form>
        )}

        {passport.recentFeedback.length > 0 && (
          <div className="pt-3 border-t border-[#E6E2D8] space-y-2">
            <h3 className="text-xs font-semibold text-[#57534E]">Recent Buyer Feedback & Enquiries</h3>
            {passport.recentFeedback.map((fb) => (
              <div key={fb.id} className="text-xs p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2D8]">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#1C1917]">
                  <span>
                    {fb.authorName} · {fb.kind === 'purchase-enquiry' ? 'Enquiry' : `Feedback (${fb.rating ?? 5}/5)`}
                  </span>
                  <span className="font-mono text-[#57534E] font-normal">
                    {new Date(fb.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-[#57534E] mt-1">{fb.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
