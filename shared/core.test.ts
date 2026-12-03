import test from 'node:test';
import assert from 'node:assert/strict';
import { createLinkedTraceEvent, verifyTraceChain } from './ledger';
import {
  evaluateBatchQualityGate,
  isReadingStale,
  toPublicPassportDTO,
  validateHarvestInput,
  validateTelemetryPayload,
} from './validation';
import { AgentCoordinator, type AgentContextData } from './agents';
import type { HoneyBatch, IoTDevice, LabReport, QualityThresholds, TraceEvent } from './types';

test('SHA-256 ledger chain verifies valid events and detects tampering', () => {
  const e1 = createLinkedTraceEvent({
    id: 'ev-1',
    batchId: 'b-1',
    existingEventsForBatch: [],
    eventType: 'HARVEST_RECORDED',
    actorId: 'bk-1',
    actorRole: 'beekeeper',
    timestamp: '2026-10-01T08:00:00Z',
    summary: 'Harvested 24.5 kg from 2 hives',
    sourceEvidence: 'beekeeper-entered',
    payloadData: { extractedWeightKg: 24.5 },
    isDemoData: true,
  });

  const e2 = createLinkedTraceEvent({
    id: 'ev-2',
    batchId: 'b-1',
    existingEventsForBatch: [e1],
    eventType: 'MOISTURE_MEASURED',
    actorId: 'bk-1',
    actorRole: 'beekeeper',
    timestamp: '2026-10-01T14:00:00Z',
    summary: 'Refractometer moisture 18.6%',
    sourceEvidence: 'beekeeper-entered',
    payloadData: { moisturePct: 18.6 },
    isDemoData: true,
  });

  const validCheck = verifyTraceChain([e1, e2]);
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.checkedCount, 2);

  // Tamper with e1 payload without updating hashes
  const tampered: TraceEvent[] = [
    { ...e1, payloadData: { extractedWeightKg: 999 } },
    e2,
  ];
  const tamperCheck = verifyTraceChain(tampered);
  assert.equal(tamperCheck.valid, false);
  assert.equal(tamperCheck.brokenAtEventId, 'ev-1');
});

test('Telemetry validator enforces device assignment, ranges, duplicates, and staleness', () => {
  const device: IoTDevice = {
    deviceId: 'DEV-SCALE-01',
    beekeeperId: 'bk-1',
    hiveId: 'hive-1',
    installationDate: '2026-09-01',
    calibrationDate: '2026-09-01',
    status: 'active',
    lastSeenAt: '2026-11-29T10:00:00Z',
    scaleType: 'platform-load-cell',
    isSimulatedDevice: false,
    isDemoData: false,
  };

  const okRes = validateTelemetryPayload({
    device,
    hiveId: 'hive-1',
    recordedAt: '2026-11-29T10:30:00Z',
    temperatureC: 34.5,
    humidityPct: 58,
    totalHiveWeightKg: 38.4,
    batteryPct: 87,
    signalRssiDbm: -72,
    existingReadings: [],
    nowMs: Date.parse('2026-11-29T10:35:00Z'),
  });
  assert.equal(okRes.ok, true);

  const wrongHive = validateTelemetryPayload({
    device,
    hiveId: 'hive-99',
    recordedAt: '2026-11-29T10:30:00Z',
    temperatureC: 34.5,
    humidityPct: 58,
    totalHiveWeightKg: 38.4,
    batteryPct: 87,
    signalRssiDbm: -72,
    existingReadings: [],
    nowMs: Date.parse('2026-11-29T10:35:00Z'),
  });
  assert.equal(wrongHive.ok, false);

  const outOfRange = validateTelemetryPayload({
    device,
    hiveId: 'hive-1',
    recordedAt: '2026-11-29T10:30:00Z',
    temperatureC: 120,
    humidityPct: 58,
    totalHiveWeightKg: 38.4,
    batteryPct: 87,
    signalRssiDbm: -72,
    existingReadings: [],
    nowMs: Date.parse('2026-11-29T10:35:00Z'),
  });
  assert.equal(outOfRange.ok, false);

  assert.equal(isReadingStale('2026-11-29T01:00:00Z', Date.parse('2026-11-29T10:00:00Z')), true);
  assert.equal(isReadingStale('2026-11-29T09:30:00Z', Date.parse('2026-11-29T10:00:00Z')), false);
});

test('Harvest validation requires maturity and colony reserve confirmations', () => {
  const missingConfirm = validateHarvestInput({
    sourceHiveIds: ['hive-1'],
    extractedWeightKg: 14.2,
    honeyTypeReported: 'Wildflower',
    containerToteId: 'TOTE-04',
    frameMaturityConfirmed: false,
    colonyReservesConfirmed: true,
  });
  assert.equal(missingConfirm.ok, false);

  const valid = validateHarvestInput({
    sourceHiveIds: ['hive-1'],
    extractedWeightKg: 14.2,
    honeyTypeReported: 'Wildflower',
    containerToteId: 'TOTE-04',
    frameMaturityConfirmed: true,
    colonyReservesConfirmed: true,
  });
  assert.equal(valid.ok, true);
});

test('Public passport DTO strips private fields and respects validated packer rules', () => {
  const batch: HoneyBatch = {
    id: 'b-1',
    batchCode: 'HC-2026-01',
    publicToken: 'tok-abc-123',
    beekeeperId: 'bk-1',
    harvestIds: ['h-1'],
    parentBatchIds: [],
    childBatchIds: [],
    productName: 'Sathyamangalam Forest Honey',
    publicOriginArea: 'Sathyamangalam Cluster, Erode District',
    floralSourceReported: 'Neem & Wild Forest Flora',
    floralSourceStatus: 'beekeeper-entered',
    harvestDate: '2026-11-10',
    receivingWeightKg: 32,
    extractionMethod: 'centrifugal',
    filteringMethod: '200-micron food-grade mesh',
    settlingHours: 48,
    processingLossKg: 1.5,
    packedNetWeightKg: 30.5,
    packSizeLabel: '500 g glass jar',
    packingDate: '2026-11-14',
    packerName: 'Sathyamangalam Apiculture Co-op',
    packerAddressPublic: 'Erode District, Tamil Nadu',
    packerLicenseNo: 'UNVALIDATED-999',
    packerLicenseValidated: false,
    bestBeforeDate: '2028-11-14',
    storageInstructions: 'Store cool and dry.',
    labReportIds: ['lab-1'],
    qualityGateStatus: 'within-configured-threshold',
    status: 'listed',
    isDemoData: true,
    createdAt: '2026-11-10T10:00:00Z',
  };

  const lab: LabReport = {
    id: 'lab-1',
    batchId: 'b-1',
    labName: 'Demo Food Testing Lab',
    reportNumber: 'DEMO-LAB-01',
    sampleId: 'SMP-01',
    reportDate: '2026-11-15',
    moisturePct: 18.4,
    summaryNote: 'Demo report',
    publishableSummaryAllowed: true,
    verificationLevel: 'lab-verified',
    isDemoData: true,
  };

  const dto = toPublicPassportDTO({
    batch,
    allBatches: [batch],
    labReports: [lab],
    events: [],
    feedback: [],
  });

  // Unvalidated packer license and bestBeforeDate must not be exposed publicly
  assert.equal(dto.packerLicenseNo, undefined);
  assert.equal(dto.bestBeforeDate, undefined);
  // Ensure no private properties exist
  assert.equal('beekeeperId' in dto, false);
  assert.equal('privateGps' in dto, false);
});

test('Quality gate and AgentCoordinator deterministic rules respect guardrails', () => {
  const thresholds: QualityThresholds = {
    maxMoisturePct: 20,
    minReceivingTempC: 15,
    maxReceivingTempC: 35,
    policyNote: 'Configurable admin rule',
    updatedByUserId: 'coord-1',
    updatedAt: '2026-11-01T00:00:00Z',
  };

  assert.equal(evaluateBatchQualityGate(18.5, thresholds), 'within-configured-threshold');
  assert.equal(evaluateBatchQualityGate(21.2, thresholds), 'hold-review');
  assert.equal(evaluateBatchQualityGate(undefined, thresholds), 'pending-evidence');

  const coordinator = new AgentCoordinator();
  const emptyContext: AgentContextData = {
    apiaries: [],
    hives: [],
    devices: [],
    telemetry: [],
    weatherInputs: [],
    inspections: [],
    batches: [],
    thresholds,
    facilities: [],
    bookings: [],
    listings: [],
    traceEvents: [],
  };

  const plan = coordinator.runHarvestPlanningAgent({ apiaryId: 'missing', data: emptyContext });
  assert.equal(plan.deterministicRuleMode, true);
  assert.match(plan.recommendations.join(' '), /No live scale data/);
});
