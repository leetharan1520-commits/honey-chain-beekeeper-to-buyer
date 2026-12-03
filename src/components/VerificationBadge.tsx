import { AlertTriangle, CheckCircle2, Cpu, FileEdit, FlaskConical, ShieldCheck } from 'lucide-react';
import type { VerificationLevel } from '../../shared/types';

export function VerificationBadge({
  level,
}: {
  level: VerificationLevel | 'not-verified' | 'SIMULATED SENSOR DATA' | 'Device measured';
}) {
  if (level === 'lab-verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
        <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Lab-verified</span>
      </span>
    );
  }
  if (level === 'coordinator-verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Coordinator-verified</span>
      </span>
    );
  }
  if (level === 'sensor-measured' || level === 'Device measured') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0369A1]">
        <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Device measured</span>
      </span>
    );
  }
  if (level === 'SIMULATED SENSOR DATA') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>SIMULATED SENSOR DATA</span>
      </span>
    );
  }
  if (level === 'not-verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Not verified</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#92400E]">
      <FileEdit className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Beekeeper-entered</span>
    </span>
  );
}

export function DemoDataTag() {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold uppercase tracking-wide text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B]/40 px-2 py-0.5 rounded">
      DEMO DATA
    </span>
  );
}

export function StatusText({
  ok,
  label,
}: {
  ok: boolean;
  label: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${ok ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
      {ok ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
