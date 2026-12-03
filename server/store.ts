import crypto from 'node:crypto';
import type {
  AgentRunLog,
  Apiary,
  CustomerFeedback,
  HarvestRecord,
  Hive,
  HiveInspection,
  HoneyBatch,
  IoTDevice,
  LabReport,
  MarketplaceListing,
  ProcessingBooking,
  ProcessingFacility,
  PurchaseOrder,
  QualityThresholds,
  TelemetryReading,
  TraceEvent,
  UserAccount,
  WeatherFloweringInput,
} from '../shared/types';
import { createLinkedTraceEvent } from '../shared/ledger';
import { AgentCoordinator, type AgentContextData } from '../shared/agents';
import { hashPassword, type StoredCredential } from './auth';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetId: string;
  detail: string;
  isDemoData: boolean;
}

export interface DeviceCredentialRecord {
  deviceId: string;
  secretHash: string;
}

export class HoneyChainStore {
  users: UserAccount[] = [];
  credentials = new Map<string, StoredCredential>();
  deviceSecrets = new Map<string, DeviceCredentialRecord>();
  apiaries: Apiary[] = [];
  hives: Hive[] = [];
  inspections: HiveInspection[] = [];
  devices: IoTDevice[] = [];
  telemetry: TelemetryReading[] = [];
  weatherInputs: WeatherFloweringInput[] = [];
  harvests: HarvestRecord[] = [];
  batches: HoneyBatch[] = [];
  labReports: LabReport[] = [];
  facilities: ProcessingFacility[] = [];
  bookings: ProcessingBooking[] = [];
  listings: MarketplaceListing[] = [];
  orders: PurchaseOrder[] = [];
  feedback: CustomerFeedback[] = [];
  traceEvents: TraceEvent[] = [];
  agentLogs: AgentRunLog[] = [];
  auditLogs: AuditLogEntry[] = [];
  thresholds!: QualityThresholds;
  coordinator = new AgentCoordinator();

  constructor() {
    this.seedDemoData();
  }

  isFirebaseConfigured(): boolean {
    return Boolean(
      process.env.FIREBASE_PROJECT_ID &&
        process.env.VITE_FIREBASE_API_KEY &&
        process.env.VITE_FIREBASE_PROJECT_ID
    );
  }

  getAgentContext(): AgentContextData {
    return {
      apiaries: this.apiaries,
      hives: this.hives,
      devices: this.devices,
      telemetry: this.telemetry,
      weatherInputs: this.weatherInputs,
      inspections: this.inspections,
      batches: this.batches,
      thresholds: this.thresholds,
      facilities: this.facilities,
      bookings: this.bookings,
      listings: this.listings,
      traceEvents: this.traceEvents,
    };
  }

  appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>) {
    this.auditLogs.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }

  verifyDeviceSecret(deviceId: string, providedSecret: string | undefined): boolean {
    if (!providedSecret) return false;
    const envMaster = process.env.DEVICE_INGEST_SECRET;
    if (envMaster && providedSecret === envMaster) {
      return true;
    }
    const rec = this.deviceSecrets.get(deviceId);
    if (!rec) return false;
    const digest = crypto.createHash('sha256').update(providedSecret).digest('hex');
    const a = Buffer.from(digest);
    const b = Buffer.from(rec.secretHash);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  registerDeviceSecret(deviceId: string, rawSecret: string) {
    const secretHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
    this.deviceSecrets.set(deviceId, { deviceId, secretHash });
  }

  seedDemoData() {
    this.users = [
      {
        id: 'bk-karthik',
        name: 'Karthik Rajan (Demo Beekeeper)',
        email: 'karthik.demo@honeychain.example',
        phone: '+91-90000-00001',
        role: 'beekeeper',
        approved: true,
        emailVerified: true,
        clusterName: 'Sathyamangalam Cluster',
        district: 'Erode District, Tamil Nadu',
        packerLicenseNo: 'DEMO-FSSAI-NOT-REAL-001',
        packerLicenseValidated: false,
        isDemoData: true,
        createdAt: '2026-09-01T08:00:00Z',
      },
      {
        id: 'bk-meena',
        name: 'Meena Sundaram (Demo Beekeeper)',
        email: 'meena.demo@honeychain.example',
        phone: '+91-90000-00002',
        role: 'beekeeper',
        approved: true,
        emailVerified: true,
        clusterName: 'Kolli Hills Cluster',
        district: 'Namakkal District, Tamil Nadu',
        packerLicenseNo: 'DEMO-FSSAI-NOT-REAL-002',
        packerLicenseValidated: true,
        isDemoData: true,
        createdAt: '2026-09-05T08:00:00Z',
      },
      {
        id: 'buyer-anand',
        name: 'Anandhi Krishnan (Demo Buyer)',
        email: 'anand.demo@honeychain.example',
        phone: '+91-90000-00003',
        role: 'buyer',
        approved: true,
        emailVerified: true,
        district: 'Coimbatore, Tamil Nadu',
        isDemoData: true,
        createdAt: '2026-09-10T08:00:00Z',
      },
      {
        id: 'coord-selvam',
        name: 'Selvam Natarajan (Demo Cluster Coordinator)',
        email: 'selvam.coord@honeychain.example',
        phone: '+91-90000-00004',
        role: 'coordinator',
        approved: true,
        emailVerified: true,
        clusterName: 'Western Ghats Federation',
        district: 'Erode & Namakkal, Tamil Nadu',
        isDemoData: true,
        createdAt: '2026-08-25T08:00:00Z',
      },
    ];

    this.credentials.clear();
    for (const u of this.users) {
      const cred = hashPassword('demo-preview-only');
      this.credentials.set(u.email, { userId: u.id, ...cred });
    }

    this.thresholds = {
      maxMoisturePct: 20.0,
      minReceivingTempC: 15,
      maxReceivingTempC: 35,
      policyNote:
        'Demo configurable cluster threshold (inspired by FSSAI raw honey moisture guidance; coordinators must verify current statutory standard before commercial release).',
      updatedByUserId: 'coord-selvam',
      updatedAt: '2026-10-01T09:00:00Z',
    };

    this.apiaries = [
      {
        id: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        name: 'Bhavani Foothill Apiary',
        publicArea: 'Sathyamangalam Cluster, Erode District',
        privateGps: { lat: 11.5054, lng: 77.2391 },
        privateLocationNote: 'Private Demo Plot 14B behind orchard bund (never shown on public QR)',
        locationSource: 'browser-gps',
        verificationLevel: 'coordinator-verified',
        floralArea: 'Neem, Pongamia & Foothill Wildflowers',
        beeType: 'Apis cerana indica',
        hiveCount: 2,
        notes: 'Stationary shade-covered stand.',
        moveHistory: [],
        isDemoData: true,
        createdAt: '2026-09-12T07:00:00Z',
      },
      {
        id: 'ap-kolli-1',
        beekeeperId: 'bk-meena',
        name: 'Kolli Slope Apiary',
        publicArea: 'Kolli Hills Cluster, Namakkal District',
        privateGps: null,
        privateLocationNote: 'Private Demo Terrace 3 near silver oak grove (manual pin)',
        locationSource: 'manual-pin',
        verificationLevel: 'beekeeper-entered',
        floralArea: 'Hill Forest & Coffee Shade Flora',
        beeType: 'Apis cerana indica',
        hiveCount: 1,
        notes: 'GPS unavailable on phone; pin placed manually.',
        moveHistory: [
          {
            id: 'mv-1',
            oldLocationLabel: 'Lower Valley Plot (demo)',
            oldPublicArea: 'Sendamangalam Foothills, Namakkal District',
            newLocationLabel: 'Kolli Terrace 3 (demo)',
            newPublicArea: 'Kolli Hills Cluster, Namakkal District',
            movedAt: '2026-10-04T06:30:00Z',
            updatedByUserId: 'bk-meena',
            updatedByName: 'Meena Sundaram (Demo Beekeeper)',
            reason: 'Seasonal post-monsoon floral migration',
          },
        ],
        isDemoData: true,
        createdAt: '2026-09-14T09:00:00Z',
      },
    ];

    this.hives = [
      {
        id: 'hive-sat-01',
        apiaryId: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        hiveCode: 'HIVE-SAT-01',
        qrToken: 'hive-qr-sat-01',
        beeType: 'Apis cerana indica',
        status: 'active',
        notes: 'Equipped with demo platform load-cell scale base.',
        isDemoData: true,
        createdAt: '2026-09-12T07:10:00Z',
      },
      {
        id: 'hive-sat-02',
        apiaryId: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        hiveCode: 'HIVE-SAT-02',
        qrToken: 'hive-qr-sat-02',
        beeType: 'Apis cerana indica',
        status: 'active',
        notes: 'Manual inspection only (no sensor installed).',
        isDemoData: true,
        createdAt: '2026-09-12T07:15:00Z',
      },
      {
        id: 'hive-kol-01',
        apiaryId: 'ap-kolli-1',
        beekeeperId: 'bk-meena',
        hiveCode: 'HIVE-KOL-01',
        qrToken: 'hive-qr-kol-01',
        beeType: 'Apis cerana indica',
        status: 'active',
        notes: 'Strong hill colony; manual entries.',
        isDemoData: true,
        createdAt: '2026-09-14T09:15:00Z',
      },
    ];

    this.inspections = [
      {
        id: 'insp-1',
        hiveId: 'hive-sat-01',
        apiaryId: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        observedAt: '2026-11-22T08:30:00Z',
        broodPatternNote: 'Compact worker brood across 4 lower frames.',
        colonyStrength: 'strong',
        cappedHoneyFramesPct: 82,
        pestOrIssueObservation: 'None',
        careActionTaken: 'Cleaned bottom board; left brood chamber intact.',
        verificationLevel: 'beekeeper-entered',
        isDemoData: true,
      },
      {
        id: 'insp-2',
        hiveId: 'hive-sat-02',
        apiaryId: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        observedAt: '2026-11-24T09:00:00Z',
        broodPatternNote: 'Moderate brood; 2 super frames newly drawn.',
        colonyStrength: 'moderate',
        cappedHoneyFramesPct: 55,
        pestOrIssueObservation: 'Minor wax moth webbing near outer edge',
        careActionTaken: 'Removed outer debris; scheduled follow-up inspection.',
        verificationLevel: 'beekeeper-entered',
        isDemoData: true,
      },
    ];

    const now = Date.now();
    const recentIso = new Date(now - 25 * 60 * 1000).toISOString();
    const dayAgoIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const twoDaysAgoIso = new Date(now - 48 * 60 * 60 * 1000).toISOString();
    const staleIso = new Date(now - 14 * 60 * 60 * 1000).toISOString();

    this.devices = [
      {
        deviceId: 'DEMO-SCALE-SAT-01',
        beekeeperId: 'bk-karthik',
        hiveId: 'hive-sat-01',
        installationDate: '2026-09-15',
        calibrationDate: '2026-11-01',
        status: 'active',
        lastSeenAt: recentIso,
        scaleType: 'platform-load-cell',
        isSimulatedDevice: true,
        isDemoData: true,
      },
      {
        deviceId: 'DEMO-SCALE-SAT-02-STALE',
        beekeeperId: 'bk-karthik',
        hiveId: 'hive-sat-02',
        installationDate: '2026-09-20',
        calibrationDate: '2026-09-20',
        status: 'offline',
        lastSeenAt: staleIso,
        scaleType: 'platform-load-cell',
        isSimulatedDevice: true,
        isDemoData: true,
      },
    ];
    this.deviceSecrets.clear();
    this.registerDeviceSecret('DEMO-SCALE-SAT-01', 'demo-device-key-sat-01');
    this.registerDeviceSecret('DEMO-SCALE-SAT-02-STALE', 'demo-device-key-sat-02');

    this.telemetry = [
      {
        id: 'tel-1',
        deviceId: 'DEMO-SCALE-SAT-01',
        hiveId: 'hive-sat-01',
        recordedAt: twoDaysAgoIso,
        ingestedAt: twoDaysAgoIso,
        temperatureC: 33.8,
        humidityPct: 61,
        totalHiveWeightKg: 31.2,
        batteryPct: 91,
        signalRssiDbm: -74,
        isSimulated: true,
        sourceLabel: 'SIMULATED SENSOR DATA',
        isDemoData: true,
      },
      {
        id: 'tel-2',
        deviceId: 'DEMO-SCALE-SAT-01',
        hiveId: 'hive-sat-01',
        recordedAt: dayAgoIso,
        ingestedAt: dayAgoIso,
        temperatureC: 34.1,
        humidityPct: 59,
        totalHiveWeightKg: 32.7,
        batteryPct: 90,
        signalRssiDbm: -73,
        isSimulated: true,
        sourceLabel: 'SIMULATED SENSOR DATA',
        isDemoData: true,
      },
      {
        id: 'tel-3',
        deviceId: 'DEMO-SCALE-SAT-01',
        hiveId: 'hive-sat-01',
        recordedAt: recentIso,
        ingestedAt: recentIso,
        temperatureC: 34.4,
        humidityPct: 58,
        totalHiveWeightKg: 34.1,
        batteryPct: 89,
        signalRssiDbm: -71,
        isSimulated: true,
        sourceLabel: 'SIMULATED SENSOR DATA',
        isDemoData: true,
      },
      {
        id: 'tel-4',
        deviceId: 'DEMO-SCALE-SAT-02-STALE',
        hiveId: 'hive-sat-02',
        recordedAt: staleIso,
        ingestedAt: staleIso,
        temperatureC: 32.9,
        humidityPct: 64,
        totalHiveWeightKg: 26.8,
        batteryPct: 18,
        signalRssiDbm: -98,
        isSimulated: true,
        sourceLabel: 'SIMULATED SENSOR DATA',
        isDemoData: true,
      },
    ];

    this.weatherInputs = [
      {
        id: 'wx-1',
        apiaryId: 'ap-sathy-1',
        beekeeperId: 'bk-karthik',
        recordedAt: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
        sourceType: 'beekeeper-entered',
        ambientTempC: 29.5,
        rainfallMm7d: 14,
        floweringIntensity: 'peak',
        dominantBloomReported: 'Foothill wildflower & pongamia',
        notes: 'Morning nectar foraging active between 6:30–10:30 AM.',
        isDemoData: true,
      },
    ];

    this.harvests = [
      {
        id: 'harv-demo-1',
        beekeeperId: 'bk-karthik',
        apiaryId: 'ap-sathy-1',
        publicArea: 'Sathyamangalam Cluster, Erode District',
        sourceHiveIds: ['hive-sat-01', 'hive-sat-02'],
        isPooledHarvest: true,
        harvestDateTime: '2026-11-12T07:30:00Z',
        honeyTypeReported: 'Sathyamangalam Foothill Wildflower',
        floralSourceVerification: 'beekeeper-entered',
        containerToteId: 'TOTE-FG-104',
        extractedWeightKg: 26.4,
        scaleCalibrationNote: 'Bench scale verified with 5 kg test mass before extraction',
        frameMaturityConfirmed: true,
        colonyReservesConfirmed: true,
        manualOverrideUsed: false,
        cleanHandlingChecklist: {
          cleanFoodGradeContainer: true,
          dryToolsUsed: true,
          smokeMinimized: true,
          adequateBroodStoresLeft: true,
        },
        notes: 'Pooled super frames >=80% capped from 2 stationary hives.',
        verificationLevel: 'beekeeper-entered',
        isDemoData: true,
        createdAt: '2026-11-12T08:00:00Z',
      },
      {
        id: 'harv-demo-2',
        beekeeperId: 'bk-meena',
        apiaryId: 'ap-kolli-1',
        publicArea: 'Kolli Hills Cluster, Namakkal District',
        sourceHiveIds: ['hive-kol-01'],
        isPooledHarvest: false,
        harvestDateTime: '2026-11-15T08:15:00Z',
        honeyTypeReported: 'Kolli Hills Forest Honey',
        floralSourceVerification: 'beekeeper-entered',
        containerToteId: 'TOTE-KOL-22',
        extractedWeightKg: 14.0,
        scaleCalibrationNote: 'Calibrated digital platform bench scale',
        frameMaturityConfirmed: true,
        colonyReservesConfirmed: true,
        manualOverrideUsed: false,
        cleanHandlingChecklist: {
          cleanFoodGradeContainer: true,
          dryToolsUsed: true,
          smokeMinimized: true,
          adequateBroodStoresLeft: true,
        },
        notes: 'Single-hive harvest.',
        verificationLevel: 'beekeeper-entered',
        isDemoData: true,
        createdAt: '2026-11-15T08:45:00Z',
      },
    ];

    this.labReports = [
      {
        id: 'lab-demo-1',
        batchId: 'batch-demo-1',
        labName: 'Demo Regional Honey Quality Lab (Fictional)',
        reportNumber: 'DEMO-RPT-2026-104',
        sampleId: 'SMP-SAT-01',
        reportDate: '2026-11-16',
        moisturePct: 18.4,
        hmfMgKg: 12.1,
        pollenSummary: 'Mixed dicot & Myrtaceae pollen observed (demo entry)',
        antibioticResidueScreen: 'Not detected in demo sample record',
        summaryNote: 'DEMO DATA ONLY — sample fictional lab sheet for UI verification.',
        publishableSummaryAllowed: true,
        verificationLevel: 'lab-verified',
        verifiedByCoordinatorId: 'coord-selvam',
        verifiedAt: '2026-11-17T11:00:00Z',
        isDemoData: true,
      },
    ];

    this.batches = [
      {
        id: 'batch-demo-1',
        batchCode: 'HC-2026-SAT-001',
        publicToken: 'demo-sat-2026-a1',
        beekeeperId: 'bk-karthik',
        harvestIds: ['harv-demo-1'],
        parentBatchIds: [],
        childBatchIds: [],
        productName: 'Raw Foothill Wildflower Honey (Demo Batch)',
        publicOriginArea: 'Sathyamangalam Cluster, Erode District',
        floralSourceReported: 'Foothill Wildflower & Pongamia',
        floralSourceStatus: 'beekeeper-entered',
        harvestDate: '2026-11-12',
        receivingWeightKg: 26.4,
        extractionMethod: 'centrifugal',
        filteringMethod: '200-micron stainless steel food-grade mesh',
        settlingHours: 48,
        processingLossKg: 1.4,
        packedNetWeightKg: 25.0,
        packSizeLabel: '500 g glass jar',
        packingDate: '2026-11-15',
        processingFacilityId: 'fac-sathy-1',
        processingFacilityName: 'Sathyamangalam Collective Extraction Unit',
        packerName: 'Sathyamangalam Apiculture Producer Collective (Demo)',
        packerAddressPublic: 'Erode District, Tamil Nadu',
        packerLicenseNo: 'DEMO-PACKER-UNVALIDATED',
        packerLicenseValidated: false,
        bestBeforeDate: undefined,
        storageInstructions: 'Keep sealed in a cool dry place away from direct sunlight. Do not refrigerate.',
        moistureMeasurement: {
          valuePct: 18.6,
          instrumentType: 'refractometer',
          measuredAt: '2026-11-15T10:30:00Z',
          operatorName: 'Karthik Rajan',
          calibrationStatus: 'calibrated',
          verificationLevel: 'beekeeper-entered',
        },
        storageTemperatureLog: null, // Explicitly null: no separate storage logger installed
        labReportIds: ['lab-demo-1'],
        qualityGateStatus: 'within-configured-threshold',
        coordinatorVerifiedBy: 'coord-selvam',
        coordinatorVerifiedAt: '2026-11-17T11:00:00Z',
        status: 'listed',
        isDemoData: true,
        createdAt: '2026-11-12T10:00:00Z',
      },
      {
        id: 'batch-demo-2',
        batchCode: 'HC-2026-KOL-002',
        publicToken: 'demo-kol-2026-b2',
        beekeeperId: 'bk-meena',
        harvestIds: ['harv-demo-2'],
        parentBatchIds: [],
        childBatchIds: [],
        productName: 'Kolli Hills Dark Forest Honey (Demo Batch)',
        publicOriginArea: 'Kolli Hills Cluster, Namakkal District',
        floralSourceReported: 'Hill Forest & Coffee Shade Flora',
        floralSourceStatus: 'beekeeper-entered',
        harvestDate: '2026-11-15',
        receivingWeightKg: 14.0,
        extractionMethod: 'drip-comb',
        filteringMethod: 'Gravity settle + coarse food-grade sieve',
        settlingHours: 36,
        processingLossKg: 0.5,
        packedNetWeightKg: 13.5,
        packSizeLabel: '500 g glass jar',
        packingDate: '2026-11-18',
        processingFacilityId: 'fac-kolli-1',
        processingFacilityName: 'Kolli Hills Producer Processing Room',
        packerName: 'Meena Sundaram (Demo Packer)',
        packerAddressPublic: 'Namakkal District, Tamil Nadu',
        packerLicenseNo: 'DEMO-VALIDATED-PACKER-002',
        packerLicenseValidated: true,
        bestBeforeDate: '2028-05-18',
        storageInstructions: 'Store at room temperature below 30°C with lid tightly closed.',
        moistureMeasurement: {
          valuePct: 19.2,
          instrumentType: 'refractometer',
          measuredAt: '2026-11-18T11:00:00Z',
          operatorName: 'Meena Sundaram',
          calibrationStatus: 'calibrated',
          verificationLevel: 'coordinator-verified',
        },
        storageTemperatureLog: {
          loggerDeviceId: 'DEMO-STORE-LOG-01',
          measuredAt: recentIso,
          storageTempC: 24.2,
          relativeHumidityPct: 54,
          isSimulated: true,
        },
        labReportIds: [],
        qualityGateStatus: 'within-configured-threshold',
        coordinatorVerifiedBy: 'coord-selvam',
        coordinatorVerifiedAt: '2026-11-19T15:00:00Z',
        status: 'listed',
        isDemoData: true,
        createdAt: '2026-11-15T12:00:00Z',
      },
    ];

    this.facilities = [
      {
        id: 'fac-sathy-1',
        name: 'Sathyamangalam Collective Extraction Unit',
        publicArea: 'Sathyamangalam Cluster, Erode District',
        equipmentSummary: 'SS 4-frame radial extractor, 200-micron filter, settling tank, digital refractometer',
        registeredByCoordinatorId: 'coord-selvam',
        availableSlots: [
          { slotId: 'slot-1', date: '2026-12-03', windowLabel: '09:00–13:00', capacityKg: 120, bookedKg: 35 },
          { slotId: 'slot-2', date: '2026-12-05', windowLabel: '14:00–18:00', capacityKg: 100, bookedKg: 20 },
        ],
        isDemoData: true,
      },
      {
        id: 'fac-kolli-1',
        name: 'Kolli Hills Producer Processing Room',
        publicArea: 'Kolli Hills Cluster, Namakkal District',
        equipmentSummary: 'Gravity drip-comb racks, stainless settling drums, bench scale',
        registeredByCoordinatorId: 'coord-selvam',
        availableSlots: [
          { slotId: 'slot-3', date: '2026-12-04', windowLabel: '10:00–14:00', capacityKg: 80, bookedKg: 15 },
        ],
        isDemoData: true,
      },
    ];

    this.bookings = [
      {
        id: 'book-demo-1',
        facilityId: 'fac-sathy-1',
        facilityName: 'Sathyamangalam Collective Extraction Unit',
        slotId: 'slot-1',
        slotDate: '2026-12-03',
        slotWindow: '09:00–13:00',
        beekeeperId: 'bk-karthik',
        beekeeperName: 'Karthik Rajan (Demo Beekeeper)',
        batchId: 'batch-demo-1',
        requestedType: 'processing-slot',
        estimatedKg: 35,
        status: 'confirmed',
        notes: 'Bring food-grade stainless totes.',
        isDemoData: true,
        createdAt: '2026-11-26T09:00:00Z',
      },
    ];

    this.listings = [
      {
        id: 'list-demo-1',
        batchId: 'batch-demo-1',
        batchCode: 'HC-2026-SAT-001',
        publicToken: 'demo-sat-2026-a1',
        beekeeperId: 'bk-karthik',
        beekeeperDisplayName: 'Karthik Rajan (Demo)',
        title: 'Raw Foothill Wildflower Honey',
        floralSourceReported: 'Foothill Wildflower & Pongamia',
        floralSourceStatus: 'beekeeper-entered',
        publicOriginArea: 'Sathyamangalam Cluster, Erode District',
        availableQuantityKg: 20,
        packSizeLabel: '500 g glass jar',
        askingPriceInrPerKg: 780,
        priceSourceLabel: 'Seller-entered price',
        pickupDeliveryArea: 'Sathyamangalam / Erode / Coimbatore',
        evidenceSummary: ['Moisture 18.6% (refractometer)', 'Coordinator origin verified', 'Demo lab report verified'],
        moisturePct: 18.6,
        labVerified: true,
        coordinatorVerified: true,
        imageUrl: '/src/assets/images/honey_jar_wildflower_1796025239986.jpg',
        status: 'active',
        isDemoData: true,
        createdAt: '2026-11-18T10:00:00Z',
      },
      {
        id: 'list-demo-2',
        batchId: 'batch-demo-2',
        batchCode: 'HC-2026-KOL-002',
        publicToken: 'demo-kol-2026-b2',
        beekeeperId: 'bk-meena',
        beekeeperDisplayName: 'Meena Sundaram (Demo)',
        title: 'Kolli Hills Dark Forest Honey',
        floralSourceReported: 'Hill Forest & Coffee Shade Flora',
        floralSourceStatus: 'beekeeper-entered',
        publicOriginArea: 'Kolli Hills Cluster, Namakkal District',
        availableQuantityKg: 13.5,
        packSizeLabel: '500 g glass jar',
        askingPriceInrPerKg: 920,
        priceSourceLabel: 'Seller-entered price',
        pickupDeliveryArea: 'Namakkal / Salem / Chennai parcel',
        evidenceSummary: ['Moisture 19.2% (coordinator-verified)', 'Storage logger active (simulated)', 'Validated demo packer'],
        moisturePct: 19.2,
        labVerified: false,
        coordinatorVerified: true,
        imageUrl: '/src/assets/images/honey_jar_forest_1796025240489.jpg',
        status: 'active',
        isDemoData: true,
        createdAt: '2026-11-19T16:00:00Z',
      },
    ];

    this.orders = [
      {
        id: 'ord-demo-1',
        listingId: 'list-demo-1',
        batchId: 'batch-demo-1',
        beekeeperId: 'bk-karthik',
        buyerId: 'buyer-anand',
        buyerName: 'Anandhi Krishnan (Demo Buyer)',
        requestedKg: 5,
        offerPriceInrPerKg: 780,
        deliveryArea: 'Coimbatore, Tamil Nadu',
        buyerNote: 'Interested in 10 x 500 g glass jars for family collective.',
        paymentStatus: 'payment-gateway-not-configured',
        status: 'requested',
        isDemoData: true,
        createdAt: '2026-11-27T11:30:00Z',
      },
    ];

    this.feedback = [
      {
        id: 'fb-demo-1',
        publicToken: 'demo-sat-2026-a1',
        batchId: 'batch-demo-1',
        authorUserId: 'buyer-anand',
        authorName: 'Anandhi Krishnan (Demo Buyer)',
        kind: 'feedback',
        rating: 5,
        message: 'Appreciated seeing the exact moisture reading and harvest date clearly distinguished from lab verification.',
        isDemoData: true,
        createdAt: '2026-11-28T09:00:00Z',
      },
    ];

    this.traceEvents = [];
    this.seedEventsForBatch1();
    this.seedEventsForBatch2();

    // Seed initial deterministic agent run logs
    this.agentLogs = [
      this.coordinator.runHarvestPlanningAgent({ apiaryId: 'ap-sathy-1', data: this.getAgentContext() }),
      this.coordinator.runQualityHandlingAgent({ batchId: 'batch-demo-1', data: this.getAgentContext() }),
      this.coordinator.runClusterLogisticsAgent({ requiredKg: 25, data: this.getAgentContext() }),
      this.coordinator.runBuyerMatchingAgent({ data: this.getAgentContext() }),
      this.coordinator.runTraceabilityAgent({ batchId: 'batch-demo-1', data: this.getAgentContext() }),
    ];

    this.auditLogs = [
      {
        id: 'aud-seed-1',
        timestamp: '2026-11-17T11:00:00Z',
        actorId: 'coord-selvam',
        actorRole: 'coordinator',
        action: 'COORDINATOR_VERIFIED_BATCH',
        targetId: 'batch-demo-1',
        detail: 'Demo coordinator verified origin area and lab report attachment for HC-2026-SAT-001.',
        isDemoData: true,
      },
    ];
  }

  private seedEventsForBatch1() {
    const pushEvent = (
      id: string,
      eventType: TraceEvent['eventType'],
      actorId: string,
      actorRole: TraceEvent['actorRole'],
      timestamp: string,
      summary: string,
      sourceEvidence: TraceEvent['sourceEvidence'],
      payloadData: Record<string, unknown>
    ) => {
      const existing = this.traceEvents.filter((e) => e.batchId === 'batch-demo-1');
      this.traceEvents.push(
        createLinkedTraceEvent({
          id,
          batchId: 'batch-demo-1',
          existingEventsForBatch: existing,
          eventType,
          actorId,
          actorRole,
          timestamp,
          summary,
          sourceEvidence,
          payloadData,
          isDemoData: true,
        })
      );
    };

    pushEvent(
      'ev-b1-1',
      'HARVEST_RECORDED',
      'bk-karthik',
      'beekeeper',
      '2026-11-12T08:00:00Z',
      'Pooled harvest recorded (26.4 kg extracted on calibrated scale from HIVE-SAT-01, HIVE-SAT-02).',
      'beekeeper-entered',
      { harvestId: 'harv-demo-1', extractedWeightKg: 26.4, sourceHives: ['HIVE-SAT-01', 'HIVE-SAT-02'] }
    );
    pushEvent(
      'ev-b1-2',
      'PROCESSING_RECORDED',
      'bk-karthik',
      'beekeeper',
      '2026-11-15T10:00:00Z',
      'Centrifugal extraction & 200-micron filtration at Sathyamangalam Collective Unit; 25.0 kg packed.',
      'beekeeper-entered',
      { packedNetWeightKg: 25.0, lossKg: 1.4 }
    );
    pushEvent(
      'ev-b1-3',
      'MOISTURE_MEASURED',
      'bk-karthik',
      'beekeeper',
      '2026-11-15T10:30:00Z',
      'Refractometer reading 18.6% recorded by Karthik Rajan (calibrated).',
      'beekeeper-entered',
      { moisturePct: 18.6, instrumentType: 'refractometer' }
    );
    pushEvent(
      'ev-b1-4',
      'LAB_REPORT_ATTACHED',
      'coord-selvam',
      'coordinator',
      '2026-11-17T11:00:00Z',
      'Demo Lab Report DEMO-RPT-2026-104 verified by cluster coordinator.',
      'lab-verified',
      { reportNumber: 'DEMO-RPT-2026-104', moisturePct: 18.4 }
    );
    pushEvent(
      'ev-b1-5',
      'LISTING_PUBLISHED',
      'bk-karthik',
      'beekeeper',
      '2026-11-18T10:00:00Z',
      'Listed 20 kg at seller-entered price ₹780/kg.',
      'beekeeper-entered',
      { listingId: 'list-demo-1', askingPriceInrPerKg: 780 }
    );
  }

  private seedEventsForBatch2() {
    const pushEvent = (
      id: string,
      eventType: TraceEvent['eventType'],
      actorId: string,
      actorRole: TraceEvent['actorRole'],
      timestamp: string,
      summary: string,
      sourceEvidence: TraceEvent['sourceEvidence'],
      payloadData: Record<string, unknown>
    ) => {
      const existing = this.traceEvents.filter((e) => e.batchId === 'batch-demo-2');
      this.traceEvents.push(
        createLinkedTraceEvent({
          id,
          batchId: 'batch-demo-2',
          existingEventsForBatch: existing,
          eventType,
          actorId,
          actorRole,
          timestamp,
          summary,
          sourceEvidence,
          payloadData,
          isDemoData: true,
        })
      );
    };

    pushEvent(
      'ev-b2-1',
      'HARVEST_RECORDED',
      'bk-meena',
      'beekeeper',
      '2026-11-15T08:45:00Z',
      'Single-hive harvest recorded (14.0 kg extracted on bench scale from HIVE-KOL-01).',
      'beekeeper-entered',
      { harvestId: 'harv-demo-2', extractedWeightKg: 14.0 }
    );
    pushEvent(
      'ev-b2-2',
      'COORDINATOR_VERIFIED',
      'coord-selvam',
      'coordinator',
      '2026-11-19T15:00:00Z',
      'Moisture (19.2%), origin area, and validated demo packer license confirmed.',
      'coordinator-verified',
      { moisturePct: 19.2 }
    );
  }
}
