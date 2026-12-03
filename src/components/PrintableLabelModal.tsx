import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { HoneyBatch } from '../../shared/types';
import { QrCanvas } from './QrCanvas';

export function PrintableLabelModal({
  batch,
  onClose,
}: {
  batch: HoneyBatch | null;
  onClose: () => void;
}) {
  const [checks, setChecks] = useState({
    fssaiReviewed: false,
    legalMetrologyChecked: false,
    netQuantityPrinted: false,
    packerAddressPrinted: false,
    noPurityClaim: false,
  });

  if (!batch) return null;

  const passportUrl = `${window.location.origin}/trace/${batch.publicToken}`;
  const allChecked = Object.values(checks).every(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="label-modal-title"
    >
      <div className="bg-white border border-[#E6E2D8] rounded-xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5">
        <div className="no-print flex items-start justify-between gap-4">
          <div>
            <h2 id="label-modal-title" className="font-display text-xl font-bold text-[#1C1917]">
              Printable Jar QR Sticker · {batch.batchCode}
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              The QR sticker supplements the physical package label; it does not replace statutory labelling.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#E6E2D8]"
            aria-label="Close printable label dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable sticker preview */}
        <div className="border-2 border-dashed border-[#D6D3CD] rounded-xl p-5 bg-[#FAF9F6] flex flex-col sm:flex-row items-center gap-5">
          <QrCanvas value={passportUrl} size={140} label={`QR code for batch ${batch.batchCode}`} />
          <div className="flex-1 space-y-1.5 text-sm">
            <p className="font-mono text-xs uppercase text-[#92400E] font-semibold">
              {batch.isDemoData ? 'DEMO SAMPLE LABEL — NOT FOR COMMERCIAL SALE' : 'Honey Chain Batch Sticker'}
            </p>
            <h3 className="font-display text-lg font-bold text-[#1C1917]">{batch.productName}</h3>
            <p className="text-xs text-[#57534E]">
              Batch ID: <span className="font-mono font-semibold text-[#1C1917]">{batch.batchCode}</span> · Pack:{' '}
              {batch.packSizeLabel}
            </p>
            <p className="text-xs text-[#57534E]">
              Origin Area: <span className="text-[#1C1917]">{batch.publicOriginArea}</span>
            </p>
            <p className="text-xs text-[#57534E]">
              Harvest Date: <span className="font-mono tabular-nums">{batch.harvestDate}</span>
              {batch.packingDate ? ` · Packed: ${batch.packingDate}` : ''}
            </p>
            <p className="text-xs text-[#57534E]">
              Packer: {batch.packerName || 'Not entered'}
              {batch.packerLicenseValidated && batch.packerLicenseNo
                ? ` · Licence: ${batch.packerLicenseNo}`
                : ' · (Statutory licence & best-before must be verified on physical label)'}
            </p>
            <p className="text-[11px] text-[#57534E] pt-1">
              Scan QR to view source attribution & test history. QR does not independently certify purity.
            </p>
          </div>
        </div>

        {/* Mandatory Admin Compliance Checklist */}
        <div className="no-print space-y-2.5 border border-[#E6E2D8] rounded-xl p-4 bg-white">
          <h3 className="text-sm font-semibold text-[#1C1917]">
            Pre-Print FSSAI & Legal Metrology Review Checklist (Admin / Packer)
          </h3>
          <p className="text-xs text-[#57534E]">
            Complete all checks against current FSSAI Labelling & Display Regulations and Legal Metrology (Packaged Commodities) Rules before printing labels for sale.
          </p>
          {[
            ['fssaiReviewed', 'Verified active FSSAI registration/licence number belongs to the authorized packer (never printed from placeholder).'],
            ['legalMetrologyChecked', 'Confirmed Legal Metrology fields on physical label: MRP, net quantity, unit sale price, customer care contact.'],
            ['netQuantityPrinted', 'Verified calibrated packed net weight matches physical jar fill weight.'],
            ['packerAddressPrinted', 'Verified full packer/manufacturer name and address appear on physical package.'],
            ['noPurityClaim', 'Confirmed label and QR copy avoid unverified "100% pure" or laboratory endorsement claims.'],
          ].map(([key, text]) => (
            <label key={key} className="flex items-start gap-2.5 text-xs text-[#1C1917] cursor-pointer py-1">
              <input
                type="checkbox"
                checked={checks[key as keyof typeof checks]}
                onChange={(e) => setChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="mt-0.5 w-4 h-4 accent-[#B45309]"
              />
              <span>{text}</span>
            </label>
          ))}
        </div>

        <div className="no-print flex items-center justify-between gap-3">
          <span className="text-xs text-[#57534E]">
            {allChecked ? 'Checklist complete — ready to print.' : 'Complete checklist before commercial label printing.'}
          </span>
          <button
            type="button"
            disabled={!allChecked}
            onClick={() => window.print()}
            className="px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#B45309] text-white disabled:opacity-40 hover:bg-[#92400E] flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span>Print Label</span>
          </button>
        </div>
      </div>
    </div>
  );
}
