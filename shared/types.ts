export type UserRole = 'beekeeper' | 'buyer' | 'coordinator';

export type VerificationLevel =
  | 'beekeeper-entered'
  | 'sensor-measured'
  | 'coordinator-verified'
  | 'lab-verified';

export type LocationSource = 'browser-gps' | 'manual-pin' | 'beekeeper-entered';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  approved: boolean;
  emailVerified: boolean;
  clusterName?: string;
  district?: string;
  packerLicenseNo?: string;
  packerLicenseValidated?: boolean;
  isDemoData: boolean;
  createdAt: string;
}

export interface ApiaryMoveRecord {
  id: string;
  oldLocationLabel: string;
  oldPublicArea: string;
  newLocationLabel: string;
  newPublicArea: string;
  movedAt: string;
  updatedByUserId: string;
  updatedByName: string;
  reason: string;
}

export interface Apiary {
  id: string;
  beekeeperId: string;
  name: string;
  publicArea: string; // e.g., "Sathyamangalam Cluster, Erode District" — safe for public display
  privateGps?: { lat: number; lng: number } | null; // NEVER exposed on public passport
  privateLocationNote: string; // e.g. landmark, NEVER exposed publicly
  locationSource: LocationSource;
  verificationLevel: VerificationLevel;
  floralArea: string;
  beeType: string;
  hiveCount: number;
  notes: string;
  moveHistory: ApiaryMoveRecord[];
  isDemoData: boolean;
  createdAt: string;
}

export interface Hive {
  id: string;
  apiaryId: string;
  beekeeperId: string;
  hiveCode: string; // e.g. "HIVE-SAT-01"
  qrToken: string;
  beeType: string;
  status: 'active' | 'resting' | 'split' | 'retired';
  notes: string;
  isDemoData: boolean;
  createdAt: string;
}

export interface HiveInspection {
  id: string;
  hiveId: string;
  apiaryId: string;
  beekeeperId: string;
  observedAt: string;
  broodPatternNote: string;
  colonyStrength: 'strong' | 'moderate' | 'weak';
  cappedHoneyFramesPct: number;
  pestOrIssueObservation: string;
  careActionTaken: string;
  verificationLevel: VerificationLevel;
  isDemoData: boolean;
}

export interface IoTDevice {
  deviceId: string;
  beekeeperId: string;
  hiveId: string;
  installationDate: string;
  calibrationDate: string;
  status: 'active' | 'offline' | 'maintenance';
  lastSeenAt: string | null;
  scaleType: 'platform-load-cell';
  isSimulatedDevice: boolean;
  isDemoData: boolean;
}

export interface TelemetryReading {
  id: string;
  deviceId: string;
  hiveId: string;
  recordedAt: string;
  ingestedAt: string;
  temperatureC: number;
  humidityPct: number;
  totalHiveWeightKg: number;
  batteryPct: number;
  signalRssiDbm: number;
  isSimulated: boolean;
  sourceLabel: 'Device measured' | 'SIMULATED SENSOR DATA' | 'Beekeeper manual entry';
  isDemoData: boolean;
}

export interface WeatherFloweringInput {
  id: string;
  apiaryId: string;
  beekeeperId: string;
  recordedAt: string;
  sourceType: 'beekeeper-entered' | 'weather-provider';
  providerName?: string;
  ambientTempC: number;
  rainfallMm7d: number;
  floweringIntensity: 'low' | 'moderate' | 'peak';
  dominantBloomReported: string;
  notes: string;
  isDemoData: boolean;
}

export interface HarvestRecord {
  id: string;
  beekeeperId: string;
  apiaryId: string;
  publicArea: string;
  sourceHiveIds: string[];
  isPooledHarvest: boolean;
  harvestDateTime: string;
  honeyTypeReported: string; // always marked beekeeper-reported unless verified
  floralSourceVerification: VerificationLevel;
  containerToteId: string;
  extractedWeightKg: number; // measured separately on calibrated scale, NOT hive weight
  scaleCalibrationNote: string;
  frameMaturityConfirmed: boolean;
  colonyReservesConfirmed: boolean;
  manualOverrideUsed: boolean;
  manualOverrideNote?: string;
  cleanHandlingChecklist: {
    cleanFoodGradeContainer: boolean;
    dryToolsUsed: boolean;
    smokeMinimized: boolean;
    adequateBroodStoresLeft: boolean;
  };
  notes: string;
  verificationLevel: VerificationLevel;
  isDemoData: boolean;
  createdAt: string;
}

export interface QualityThresholds {
  maxMoisturePct: number; // Configurable by authorized coordinator/admin
  minReceivingTempC: number;
  maxReceivingTempC: number;
  policyNote: string;
  updatedByUserId: string;
  updatedAt: string;
}

export interface MoistureMeasurement {
  valuePct: number;
  instrumentType: 'refractometer' | 'connected-meter';
  measuredAt: string;
  operatorName: string;
  calibrationStatus: 'calibrated' | 'calibration-due' | 'unverified';
  verificationLevel: VerificationLevel;
}

export interface LabReport {
  id: string;
  batchId: string;
  labName: string;
  reportNumber: string;
  sampleId: string;
  reportDate: string;
  moisturePct?: number;
  hmfMgKg?: number;
  pollenSummary?: string;
  antibioticResidueScreen?: string;
  summaryNote: string;
  publishableSummaryAllowed: boolean;
  verificationLevel: 'beekeeper-entered' | 'coordinator-verified' | 'lab-verified';
  verifiedByCoordinatorId?: string;
  verifiedAt?: string;
  isDemoData: boolean;
}

export interface StorageLoggerReading {
  loggerDeviceId: string;
  measuredAt: string;
  storageTempC: number;
  relativeHumidityPct: number;
  isSimulated: boolean;
}

export interface HoneyBatch {
  id: string;
  batchCode: string; // Human-readable e.g. "HC-2026-SAT-001"
  publicToken: string; // Unguessable public URL token for /trace/:publicToken
  beekeeperId: string;
  harvestIds: string[];
  parentBatchIds: string[]; // For split/merge lineage
  childBatchIds: string[];
  productName: string;
  publicOriginArea: string;
  floralSourceReported: string;
  floralSourceStatus: VerificationLevel;
  harvestDate: string;
  receivingWeightKg: number;
  extractionMethod: 'centrifugal' | 'drip-comb' | 'pressed' | 'other';
  filteringMethod: string;
  settlingHours: number;
  processingLossKg: number;
  packedNetWeightKg: number;
  packSizeLabel: string;
  packingDate?: string;
  processingFacilityId?: string;
  processingFacilityName?: string;
  packerName?: string;
  packerAddressPublic?: string;
  packerLicenseNo?: string;
  packerLicenseValidated: boolean;
  bestBeforeDate?: string; // Only shown if entered by authorized validated packer
  storageInstructions?: string;
  moistureMeasurement?: MoistureMeasurement;
  storageTemperatureLog?: StorageLoggerReading | null; // Separate from hive temp!
  labReportIds: string[];
  qualityGateStatus: 'pending-evidence' | 'within-configured-threshold' | 'hold-review';
  coordinatorVerifiedBy?: string;
  coordinatorVerifiedAt?: string;
  status: 'harvested' | 'processing' | 'packed' | 'listed' | 'split' | 'merged';
  isDemoData: boolean;
  createdAt: string;
}

export interface ProcessingFacility {
  id: string;
  name: string;
  publicArea: string;
  equipmentSummary: string;
  registeredByCoordinatorId: string;
  availableSlots: {
    slotId: string;
    date: string;
    windowLabel: string;
    capacityKg: number;
    bookedKg: number;
  }[];
  isDemoData: boolean;
}

export interface ProcessingBooking {
  id: string;
  facilityId: string;
  facilityName: string;
  slotId: string;
  slotDate: string;
  slotWindow: string;
  beekeeperId: string;
  beekeeperName: string;
  batchId?: string;
  requestedType: 'processing-slot' | 'cluster-pickup';
  estimatedKg: number;
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled';
  notes: string;
  isDemoData: boolean;
  createdAt: string;
}

export interface MarketplaceListing {
  id: string;
  batchId: string;
  batchCode: string;
  publicToken: string;
  beekeeperId: string;
  beekeeperDisplayName: string;
  title: string;
  floralSourceReported: string;
  floralSourceStatus: VerificationLevel;
  publicOriginArea: string;
  availableQuantityKg: number;
  packSizeLabel: string;
  askingPriceInrPerKg: number;
  priceSourceLabel: 'Seller-entered price'; // Never "live market rate"
  pickupDeliveryArea: string;
  evidenceSummary: string[];
  moisturePct?: number;
  labVerified: boolean;
  coordinatorVerified: boolean;
  imageUrl?: string;
  status: 'active' | 'reserved' | 'sold-out' | 'paused';
  isDemoData: boolean;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  listingId: string;
  batchId: string;
  beekeeperId: string;
  buyerId: string;
  buyerName: string;
  requestedKg: number;
  offerPriceInrPerKg: number;
  deliveryArea: string;
  buyerNote: string;
  paymentStatus: 'payment-gateway-not-configured';
  status: 'requested' | 'accepted' | 'rejected' | 'dispatched' | 'delivered';
  dispatchNote?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  isDemoData: boolean;
  createdAt: string;
}

export interface CustomerFeedback {
  id: string;
  publicToken: string;
  batchId: string;
  authorUserId: string;
  authorName: string;
  kind: 'feedback' | 'purchase-enquiry';
  rating?: number;
  message: string;
  isDemoData: boolean;
  createdAt: string;
}

export interface TraceEvent {
  id: string;
  batchId: string;
  sequence: number;
  eventType:
    | 'HARVEST_RECORDED'
    | 'PROCESSING_RECORDED'
    | 'MOISTURE_MEASURED'
    | 'LAB_REPORT_ATTACHED'
    | 'COORDINATOR_VERIFIED'
    | 'BATCH_SPLIT'
    | 'BATCH_MERGED'
    | 'LISTING_PUBLISHED'
    | 'ORDER_DISPATCHED'
    | 'ORDER_DELIVERED';
  actorId: string;
  actorRole: UserRole | 'system';
  timestamp: string;
  summary: string;
  sourceEvidence: VerificationLevel | 'system-ledger';
  payloadData: Record<string, unknown>;
  previousHash: string;
  hash: string;
  isDemoData: boolean;
}

export interface AgentRunLog {
  id: string;
  agentName:
    | 'Harvest Planning Agent'
    | 'Hive Care Agent'
    | 'Quality and Handling Agent'
    | 'Cluster Logistics Agent'
    | 'Buyer Matching Agent'
    | 'Traceability Agent';
  runAt: string;
  inputSummary: string;
  outputSummary: string;
  recommendations: string[];
  confidenceNote?: string;
  status: 'completed' | 'warning' | 'blocked';
  dataSource: string;
  usedDemoData: boolean;
  deterministicRuleMode: true;
}

export interface PublicPassportDTO {
  batchCode: string;
  publicToken: string;
  productName: string;
  publicOriginArea: string;
  floralSourceReported: string;
  floralSourceStatus: VerificationLevel;
  harvestDate: string;
  packingDate?: string;
  packedNetWeightKg: number;
  packSizeLabel: string;
  packerName?: string;
  packerAddressPublic?: string;
  packerLicenseNo?: string;
  packerLicenseValidated: boolean;
  bestBeforeDate?: string;
  storageInstructions?: string;
  moistureMeasurement?: MoistureMeasurement;
  storageTemperatureLog?: StorageLoggerReading | null;
  labReports: {
    labName: string;
    reportNumber: string;
    sampleId: string;
    reportDate: string;
    moisturePct?: number;
    hmfMgKg?: number;
    pollenSummary?: string;
    antibioticResidueScreen?: string;
    summaryNote: string;
    verificationLevel: VerificationLevel;
    publishableSummaryAllowed: boolean;
  }[];
  milestones: {
    eventType: TraceEvent['eventType'];
    timestamp: string;
    summary: string;
    sourceEvidence: TraceEvent['sourceEvidence'];
    hashPreview: string;
  }[];
  whatIsVerified: {
    item: string;
    status: VerificationLevel | 'not-verified';
    detail: string;
  }[];
  parentBatchCodes: string[];
  ledgerIntegrityValid: boolean;
  isDemoData: boolean;
  feedbackCount: number;
  recentFeedback: {
    id: string;
    authorName: string;
    kind: CustomerFeedback['kind'];
    rating?: number;
    message: string;
    createdAt: string;
  }[];
}
