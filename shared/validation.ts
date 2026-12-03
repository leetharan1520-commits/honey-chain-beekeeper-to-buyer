import type {
  CustomerFeedback,
  HoneyBatch,
  IoTDevice,
  LabReport,
  PublicPassportDTO,
  QualityThresholds,
  TelemetryReading,
  TraceEvent,
} from './types';
import { verifyTraceChain } from './ledger';

export interface TelemetryValidationResult {
  ok: boolean;
  error?: string;
}

export function validateTelemetryPayload(params: {
  device: IoTDevice | undefined;
  hiveId: string;
  recordedAt: string;
  temperatureC: number;
  humidityPct: number;
  totalHiveWeightKg: number;
  batteryPct: number;
  signalRssiDbm: number;
  existingReadings: TelemetryReading[];
  nowMs?: number;
}): TelemetryValidationResult {
  const {
    device,
    hiveId,
    recordedAt,
    temperatureC,
    humidityPct,
    totalHiveWeightKg,
    batteryPct,
    signalRssiDbm,
    existingReadings,
    nowMs = Date.now(),
  } = params;

  if (!device) {
    return { ok: false, error: 'Unknown deviceId. Register device before posting telemetry.' };
  }
  if (device.hiveId !== hiveId) {
    return {
      ok: false,
      error: `Device ${device.deviceId} is assigned to hive ${device.hiveId}, not ${hiveId}.`,
    };
  }
  const ts = Date.parse(recordedAt);
  if (Number.isNaN(ts)) {
    return { ok: false, error: 'Invalid ISO-8601 recordedAt timestamp.' };
  }
  if (ts > nowMs + 5 * 60 * 1000) {
    return { ok: false, error: 'Timestamp cannot be more than 5 minutes in the future.' };
  }
  if (typeof temperatureC !== 'number' || temperatureC < -10 || temperatureC > 65) {
    return { ok: false, error: 'temperatureC out of plausible hive range (-10 to 65 °C).' };
  }
  if (typeof humidityPct !== 'number' || humidityPct < 5 || humidityPct > 100) {
    return { ok: false, error: 'humidityPct out of valid range (5 to 100%).' };
  }
  if (typeof totalHiveWeightKg !== 'number' || totalHiveWeightKg < 1 || totalHiveWeightKg > 250) {
    return { ok: false, error: 'totalHiveWeightKg out of valid range (1 to 250 kg).' };
  }
  if (typeof batteryPct !== 'number' || batteryPct < 0 || batteryPct > 100) {
    return { ok: false, error: 'batteryPct out of valid range (0 to 100%).' };
  }
  if (typeof signalRssiDbm !== 'number' || signalRssiDbm < -140 || signalRssiDbm > 0) {
    return { ok: false, error: 'signalRssiDbm out of valid range (-140 to 0 dBm).' };
  }

  const duplicate = existingReadings.some(
    (r) => r.deviceId === device.deviceId && r.recordedAt === recordedAt
  );
  if (duplicate) {
    return { ok: false, error: 'Duplicate reading for this deviceId and recordedAt timestamp.' };
  }

  return { ok: true };
}

export function isReadingStale(lastSeenAt: string | null, nowMs = Date.now(), maxAgeMinutes = 180): boolean {
  if (!lastSeenAt) return true;
  const ts = Date.parse(lastSeenAt);
  if (Number.isNaN(ts)) return true;
  return nowMs - ts > maxAgeMinutes * 60 * 1000;
}

export function validateHarvestInput(input: {
  sourceHiveIds: string[];
  extractedWeightKg: number;
  honeyTypeReported: string;
  containerToteId: string;
  frameMaturityConfirmed: boolean;
  colonyReservesConfirmed: boolean;
  manualOverrideUsed?: boolean;
  manualOverrideNote?: string;
}): { ok: boolean; error?: string } {
  if (!Array.isArray(input.sourceHiveIds) || input.sourceHiveIds.length === 0) {
    return { ok: false, error: 'Select at least one source hive.' };
  }
  if (!input.honeyTypeReported || !input.honeyTypeReported.trim()) {
    return { ok: false, error: 'Enter the beekeeper-reported honey type.' };
  }
  if (!input.containerToteId || !input.containerToteId.trim()) {
    return { ok: false, error: 'Enter a clean food-grade container/tote ID.' };
  }
  if (typeof input.extractedWeightKg !== 'number' || input.extractedWeightKg <= 0 || input.extractedWeightKg > 5000) {
    return { ok: false, error: 'Enter a valid calibrated extracted honey weight in kg (> 0).' };
  }
  if (!input.frameMaturityConfirmed) {
    return {
      ok: false,
      error: 'Beekeeper confirmation of frame maturity (capped comb check) is required before recording a harvest.',
    };
  }
  if (!input.colonyReservesConfirmed) {
    return {
      ok: false,
      error: 'Beekeeper confirmation of adequate colony honey reserves is required before recording a harvest.',
    };
  }
  if (input.manualOverrideUsed && (!input.manualOverrideNote || input.manualOverrideNote.trim().length < 5)) {
    return {
      ok: false,
      error: 'Provide a short note explaining the manual override.',
    };
  }
  return { ok: true };
}

export function evaluateBatchQualityGate(
  moisturePct: number | undefined,
  thresholds: QualityThresholds
): HoneyBatch['qualityGateStatus'] {
  if (typeof moisturePct !== 'number') {
    return 'pending-evidence';
  }
  return moisturePct <= thresholds.maxMoisturePct
    ? 'within-configured-threshold'
    : 'hold-review';
}

/**
 * Explicit allowlist sanitizer for public customer QR passport (/trace/:publicToken).
 * NEVER includes private GPS coordinates, beekeeper phone, private email,
 * auth fields, or IoT device secrets.
 */
export function toPublicPassportDTO(params: {
  batch: HoneyBatch;
  allBatches: HoneyBatch[];
  labReports: LabReport[];
  events: TraceEvent[];
  feedback: CustomerFeedback[];
}): PublicPassportDTO {
  const { batch, allBatches, labReports, events, feedback } = params;
  const batchEvents = events
    .filter((e) => e.batchId === batch.id)
    .sort((a, b) => a.sequence - b.sequence);
  const chainCheck = verifyTraceChain(batchEvents);

  const batchLabReports = labReports
    .filter((r) => batch.labReportIds.includes(r.id) || r.batchId === batch.id)
    .map((r) => ({
      labName: r.labName,
      reportNumber: r.reportNumber,
      sampleId: r.sampleId,
      reportDate: r.reportDate,
      moisturePct: r.moisturePct,
      hmfMgKg: r.hmfMgKg,
      pollenSummary: r.pollenSummary,
      antibioticResidueScreen: r.antibioticResidueScreen,
      summaryNote: r.summaryNote,
      verificationLevel: r.verificationLevel,
      publishableSummaryAllowed: r.publishableSummaryAllowed,
    }));

  const parentBatchCodes = batch.parentBatchIds
    .map((pid) => allBatches.find((b) => b.id === pid)?.batchCode)
    .filter((x): x is string => Boolean(x));

  const hasLabVerifiedReport = batchLabReports.some((r) => r.verificationLevel === 'lab-verified');

  const whatIsVerified: PublicPassportDTO['whatIsVerified'] = [
    {
      item: 'Origin area (cluster & district)',
      status: batch.coordinatorVerifiedBy ? 'coordinator-verified' : 'beekeeper-entered',
      detail: batch.coordinatorVerifiedBy
        ? `Public area "${batch.publicOriginArea}" confirmed by cluster coordinator. Exact apiary GPS is kept private.`
        : `Public area "${batch.publicOriginArea}" entered by beekeeper. Exact apiary GPS is kept private.`,
    },
    {
      item: 'Floral source',
      status: batch.floralSourceStatus,
      detail:
        batch.floralSourceStatus === 'lab-verified'
          ? 'Supported by melissopalynology/lab report.'
          : 'Reported by beekeeper from local flora; not inferred from GPS.',
    },
    {
      item: 'Moisture reading',
      status: batch.moistureMeasurement ? batch.moistureMeasurement.verificationLevel : 'not-verified',
      detail: batch.moistureMeasurement
        ? `${batch.moistureMeasurement.valuePct}% via ${batch.moistureMeasurement.instrumentType} (calibration: ${batch.moistureMeasurement.calibrationStatus}).`
        : 'No moisture measurement recorded yet.',
    },
    {
      item: 'Laboratory test report',
      status: hasLabVerifiedReport
        ? 'lab-verified'
        : batchLabReports.length > 0
          ? batchLabReports[0].verificationLevel
          : 'not-verified',
      detail: hasLabVerifiedReport
        ? 'Lab report reviewed and marked lab-verified.'
        : batchLabReports.length > 0
          ? 'Report uploaded; awaiting independent coordinator/lab verification.'
          : 'No laboratory report attached to this batch.',
    },
    {
      item: 'Packer licence & best-before date',
      status: batch.packerLicenseValidated ? 'coordinator-verified' : 'not-verified',
      detail: batch.packerLicenseValidated && batch.packerLicenseNo
        ? `Validated packer details provided (${batch.packerLicenseNo}).`
        : 'Packer licence / validated best-before not on file; QR supplements physical label only.',
    },
  ];

  const batchFeedback = feedback.filter((f) => f.batchId === batch.id);

  return {
    batchCode: batch.batchCode,
    publicToken: batch.publicToken,
    productName: batch.productName,
    publicOriginArea: batch.publicOriginArea,
    floralSourceReported: batch.floralSourceReported,
    floralSourceStatus: batch.floralSourceStatus,
    harvestDate: batch.harvestDate,
    packingDate: batch.packingDate,
    packedNetWeightKg: batch.packedNetWeightKg,
    packSizeLabel: batch.packSizeLabel,
    packerName: batch.packerName,
    packerAddressPublic: batch.packerAddressPublic,
    packerLicenseNo: batch.packerLicenseValidated ? batch.packerLicenseNo : undefined,
    packerLicenseValidated: batch.packerLicenseValidated,
    bestBeforeDate: batch.packerLicenseValidated ? batch.bestBeforeDate : undefined,
    storageInstructions: batch.storageInstructions,
    moistureMeasurement: batch.moistureMeasurement,
    storageTemperatureLog: batch.storageTemperatureLog ?? null,
    labReports: batchLabReports,
    milestones: batchEvents.map((e) => ({
      eventType: e.eventType,
      timestamp: e.timestamp,
      summary: e.summary,
      sourceEvidence: e.sourceEvidence,
      hashPreview: `${e.hash.slice(0, 12)}...${e.hash.slice(-6)}`,
    })),
    whatIsVerified,
    parentBatchCodes,
    ledgerIntegrityValid: chainCheck.valid,
    isDemoData: batch.isDemoData,
    feedbackCount: batchFeedback.length,
    recentFeedback: batchFeedback.slice(-5).reverse().map((f) => ({
      id: f.id,
      authorName: f.authorName,
      kind: f.kind,
      rating: f.rating,
      message: f.message,
      createdAt: f.createdAt,
    })),
  };
}
