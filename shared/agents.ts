import type {
  AgentRunLog,
  Apiary,
  Hive,
  HiveInspection,
  HoneyBatch,
  IoTDevice,
  MarketplaceListing,
  ProcessingBooking,
  ProcessingFacility,
  QualityThresholds,
  TelemetryReading,
  TraceEvent,
  WeatherFloweringInput,
} from './types';
import { verifyTraceChain } from './ledger';
import { isReadingStale } from './validation';

export interface AgentContextData {
  apiaries: Apiary[];
  hives: Hive[];
  devices: IoTDevice[];
  telemetry: TelemetryReading[];
  weatherInputs: WeatherFloweringInput[];
  inspections: HiveInspection[];
  batches: HoneyBatch[];
  thresholds: QualityThresholds;
  facilities: ProcessingFacility[];
  bookings: ProcessingBooking[];
  listings: MarketplaceListing[];
  traceEvents: TraceEvent[];
}

export class AgentCoordinator {
  runHarvestPlanningAgent(params: {
    apiaryId: string;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const apiary = params.data.apiaries.find((a) => a.id === params.apiaryId);
    const apiaryHives = params.data.hives.filter((h) => h.apiaryId === params.apiaryId);
    const hiveIds = new Set(apiaryHives.map((h) => h.id));

    const recentWeather = params.data.weatherInputs
      .filter((w) => w.apiaryId === params.apiaryId)
      .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];

    const readings = params.data.telemetry
      .filter((t) => hiveIds.has(t.hiveId))
      .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

    const activeDevices = params.data.devices.filter((d) => hiveIds.has(d.hiveId));
    const hasFreshScale = activeDevices.some((d) => !isReadingStale(d.lastSeenAt, Date.parse(nowIso)));
    const usesDemo = Boolean(apiary?.isDemoData || readings.some((r) => r.isDemoData));

    const recommendations: string[] = [];
    let weightDeltaKg: number | null = null;
    if (readings.length >= 2 && hasFreshScale) {
      const first = readings[0];
      const last = readings[readings.length - 1];
      weightDeltaKg = Number((last.totalHiveWeightKg - first.totalHiveWeightKg).toFixed(2));
      recommendations.push(
        `Whole-hive scale delta over recorded window: ${weightDeltaKg >= 0 ? '+' : ''}${weightDeltaKg} kg (note: includes brood, frames, and wood; not extracted honey weight).`
      );
    } else {
      recommendations.push('No live scale data available. Inspect frames directly before planning harvest.');
    }

    if (recentWeather) {
      recommendations.push(
        `Weather/bloom entry (${recentWeather.sourceType}): ${recentWeather.floweringIntensity} flowering (${recentWeather.dominantBloomReported}), ${recentWeather.rainfallMm7d} mm rain (7d).`
      );
    } else {
      recommendations.push('No weather or flowering input recorded for this apiary yet.');
    }

    let windowSuggestion = 'Hold and monitor';
    let confidenceNote = 'Low confidence — insufficient sensor or weather history.';
    if (recentWeather?.floweringIntensity === 'peak' && (weightDeltaKg === null || weightDeltaKg > 1.5)) {
      windowSuggestion = 'Schedule manual frame-maturity inspection within 3–5 days';
      confidenceNote = hasFreshScale
        ? 'Moderate confidence (weather/bloom + platform scale trend). Beekeeper must still confirm >=75% capped cells and adequate colony reserves.'
        : 'Low-to-moderate confidence (beekeeper-entered bloom only; no live scale).';
    } else if (weightDeltaKg !== null && weightDeltaKg > 2.5) {
      windowSuggestion = 'Inspect supers for nectar storage & capping progress this week';
      confidenceNote = 'Moderate confidence — positive hive weight trend observed; frame maturity check mandatory.';
    }

    recommendations.push(
      'Guardrail: Hive weight trends never determine harvest readiness alone. Confirm frame maturity and colony stores manually.'
    );

    return {
      id: `agent-${Date.now()}-harvest`,
      agentName: 'Harvest Planning Agent',
      runAt: nowIso,
      inputSummary: `Apiary ${apiary?.name ?? params.apiaryId}: ${apiaryHives.length} hives, ${readings.length} scale readings, weather=${recentWeather ? 'present' : 'missing'}.`,
      outputSummary: `${windowSuggestion}. ${confidenceNote}`,
      recommendations,
      confidenceNote,
      status: hasFreshScale || recentWeather ? 'completed' : 'warning',
      dataSource: hasFreshScale ? 'Platform scale telemetry + beekeeper bloom log' : 'Beekeeper entries only (no live scale)',
      usedDemoData: usesDemo,
      deterministicRuleMode: true,
    };
  }

  runHiveCareAgent(params: {
    hiveId: string;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const hive = params.data.hives.find((h) => h.id === params.hiveId);
    const inspections = params.data.inspections
      .filter((i) => i.hiveId === params.hiveId)
      .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt));

    const latest = inspections[0];
    const recommendations: string[] = [];
    if (!latest) {
      recommendations.push('No inspection recorded yet. Log brood pattern, stores, and colony strength on next visit.');
    } else {
      if (latest.colonyStrength === 'weak') {
        recommendations.push('Follow-up within 4–5 days: check queen laying pattern and ensure colony has adequate honey/pollen stores.');
      }
      if (latest.pestOrIssueObservation && latest.pestOrIssueObservation.toLowerCase() !== 'none') {
        recommendations.push(
          `Recorded observation ("${latest.pestOrIssueObservation}"): schedule physical follow-up or consult a trained apiculture officer. This tool does not diagnose disease.`
        );
      }
      if (latest.cappedHoneyFramesPct >= 75) {
        recommendations.push(`Capped honey frames reported at ${latest.cappedHoneyFramesPct}%: eligible for harvest checklist review.`);
      } else {
        recommendations.push(`Capped honey frames at ${latest.cappedHoneyFramesPct}%: allow bees more time to dehydrate nectar.`);
      }
    }

    return {
      id: `agent-${Date.now()}-care`,
      agentName: 'Hive Care Agent',
      runAt: nowIso,
      inputSummary: `Hive ${hive?.hiveCode ?? params.hiveId}: ${inspections.length} inspection(s).`,
      outputSummary: recommendations[0] || 'Routine inspection schedule nominal.',
      recommendations,
      status: latest ? 'completed' : 'warning',
      dataSource: 'Beekeeper inspection observations',
      usedDemoData: Boolean(hive?.isDemoData),
      deterministicRuleMode: true,
    };
  }

  runQualityHandlingAgent(params: {
    batchId: string;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const batch = params.data.batches.find((b) => b.id === params.batchId);
    if (!batch) {
      return {
        id: `agent-${Date.now()}-quality`,
        agentName: 'Quality and Handling Agent',
        runAt: nowIso,
        inputSummary: `Batch ${params.batchId} not found.`,
        outputSummary: 'Cannot evaluate missing batch.',
        recommendations: ['Select a valid batch record.'],
        status: 'blocked',
        dataSource: 'Batch records',
        usedDemoData: false,
        deterministicRuleMode: true,
      };
    }

    const gaps: string[] = [];
    if (!batch.moistureMeasurement) {
      gaps.push('Missing refractometer moisture reading with operator & calibration status.');
    } else if (batch.moistureMeasurement.valuePct > params.data.thresholds.maxMoisturePct) {
      gaps.push(
        `Moisture ${batch.moistureMeasurement.valuePct}% exceeds configured threshold (${params.data.thresholds.maxMoisturePct}%). Hold for review.`
      );
    }
    if (batch.labReportIds.length === 0) {
      gaps.push('No laboratory test report attached.');
    }
    if (!batch.coordinatorVerifiedBy) {
      gaps.push('Awaiting coordinator verification of origin/processing records.');
    }
    if (!batch.packerLicenseValidated) {
      gaps.push('Packer licence and validated best-before date not entered/verified.');
    }

    const summary =
      gaps.length === 0
        ? 'All expected handling, moisture, and verification records are present. Note: completeness does not certify honey purity.'
        : `${gaps.length} evidence gap(s) identified for batch ${batch.batchCode}. Completeness checks do not certify purity.`;

    return {
      id: `agent-${Date.now()}-quality`,
      agentName: 'Quality and Handling Agent',
      runAt: nowIso,
      inputSummary: `Batch ${batch.batchCode}, configured max moisture ${params.data.thresholds.maxMoisturePct}%.`,
      outputSummary: summary,
      recommendations: gaps.length > 0 ? gaps : ['Record set complete for customer passport display.'],
      status: gaps.length === 0 ? 'completed' : 'warning',
      dataSource: 'Batch processing, moisture, and lab metadata',
      usedDemoData: batch.isDemoData,
      deterministicRuleMode: true,
    };
  }

  runClusterLogisticsAgent(params: {
    publicArea?: string;
    requiredKg: number;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const openSlots: string[] = [];
    for (const fac of params.data.facilities) {
      if (params.publicArea && !fac.publicArea.toLowerCase().includes(params.publicArea.toLowerCase())) {
        continue;
      }
      for (const s of fac.availableSlots) {
        const remaining = s.capacityKg - s.bookedKg;
        if (remaining >= params.requiredKg) {
          openSlots.push(`${fac.name} (${fac.publicArea}) · ${s.date} ${s.windowLabel} · ${remaining} kg capacity left`);
        }
      }
    }

    const pendingPickups = params.data.bookings.filter(
      (b) => b.requestedType === 'cluster-pickup' && b.status === 'requested'
    );

    const recommendations = [
      ...openSlots.slice(0, 4),
      `Open cluster pickup requests eligible for route grouping: ${pendingPickups.length}.`,
    ];

    return {
      id: `agent-${Date.now()}-logistics`,
      agentName: 'Cluster Logistics Agent',
      runAt: nowIso,
      inputSummary: `Requested ${params.requiredKg} kg in area "${params.publicArea || 'All'}".`,
      outputSummary:
        openSlots.length > 0
          ? `Found ${openSlots.length} real facility slot(s) with capacity.`
          : 'No registered facility slot has sufficient remaining capacity.',
      recommendations,
      status: openSlots.length > 0 ? 'completed' : 'warning',
      dataSource: 'Coordinator-registered processing facilities & booking queue',
      usedDemoData: params.data.facilities.some((f) => f.isDemoData),
      deterministicRuleMode: true,
    };
  }

  runBuyerMatchingAgent(params: {
    buyerDesiredArea?: string;
    minKg?: number;
    maxPriceInrPerKg?: number;
    requireLabVerified?: boolean;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const matches = params.data.listings.filter((l) => {
      if (l.status !== 'active') return false;
      if (params.minKg && l.availableQuantityKg < params.minKg) return false;
      if (params.maxPriceInrPerKg && l.askingPriceInrPerKg > params.maxPriceInrPerKg) return false;
      if (params.requireLabVerified && !l.labVerified) return false;
      if (
        params.buyerDesiredArea &&
        !l.publicOriginArea.toLowerCase().includes(params.buyerDesiredArea.toLowerCase()) &&
        !l.pickupDeliveryArea.toLowerCase().includes(params.buyerDesiredArea.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    const recommendations = matches.map(
      (m) =>
        `${m.title} (${m.batchCode}) · ${m.availableQuantityKg} kg available · ₹${m.askingPriceInrPerKg}/kg (seller-entered) · ${m.publicOriginArea}`
    );

    return {
      id: `agent-${Date.now()}-buyer`,
      agentName: 'Buyer Matching Agent',
      runAt: nowIso,
      inputSummary: `Filter: minKg=${params.minKg ?? 0}, maxPrice=${params.maxPriceInrPerKg ?? 'any'}, labOnly=${Boolean(params.requireLabVerified)}.`,
      outputSummary: `Matched ${matches.length} active beekeeper listing(s). No fabricated buyers or market prices used.`,
      recommendations: recommendations.length > 0 ? recommendations : ['No active listings match those buyer criteria.'],
      status: matches.length > 0 ? 'completed' : 'warning',
      dataSource: 'Active beekeeper listings',
      usedDemoData: matches.some((m) => m.isDemoData),
      deterministicRuleMode: true,
    };
  }

  runTraceabilityAgent(params: {
    batchId: string;
    data: AgentContextData;
    nowIso?: string;
  }): AgentRunLog {
    const nowIso = params.nowIso || new Date().toISOString();
    const events = params.data.traceEvents.filter((e) => e.batchId === params.batchId);
    const check = verifyTraceChain(events);
    const batch = params.data.batches.find((b) => b.id === params.batchId);

    return {
      id: `agent-${Date.now()}-trace`,
      agentName: 'Traceability Agent',
      runAt: nowIso,
      inputSummary: `Batch ${batch?.batchCode ?? params.batchId} (${events.length} linked events).`,
      outputSummary: check.valid
        ? `SHA-256 tamper-evident chain verified (${check.checkedCount} event(s)). Note: prototype ledger verifies hash continuity, not original claim truth.`
        : `Integrity failure at ${check.brokenAtEventId}: ${check.reason}`,
      recommendations: check.valid
        ? ['All previousHash pointers and event payload SHA-256 digests match.']
        : ['Quarantine batch listing until coordinator inspects altered ledger record.'],
      status: check.valid ? 'completed' : 'blocked',
      dataSource: 'SHA-256 append-only trace event chain',
      usedDemoData: Boolean(batch?.isDemoData),
      deterministicRuleMode: true,
    };
  }
}
