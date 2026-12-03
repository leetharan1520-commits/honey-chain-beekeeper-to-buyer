import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createAuthMiddleware,
  hashPassword,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import { HoneyChainStore } from './server/store';
import { createLinkedTraceEvent, verifyTraceChain } from './shared/ledger';
import {
  evaluateBatchQualityGate,
  toPublicPassportDTO,
  validateHarvestInput,
  validateTelemetryPayload,
} from './shared/validation';
import type {
  Apiary,
  HarvestRecord,
  Hive,
  HoneyBatch,
  IoTDevice,
  LabReport,
  MarketplaceListing,
  ProcessingBooking,
  PurchaseOrder,
  TraceEvent,
  UserAccount,
} from './shared/types';

dotenv.config();

export function createApp() {
  const app = express();
  const store = new HoneyChainStore();
  const auth = createAuthMiddleware((id) => store.users.find((u) => u.id === id));

  app.use(express.json({ limit: '1mb' }));
  app.use(auth.attachUser);

  const appendBatchEvent = (params: {
    batchId: string;
    eventType: TraceEvent['eventType'];
    actorId: string;
    actorRole: TraceEvent['actorRole'];
    summary: string;
    sourceEvidence: TraceEvent['sourceEvidence'];
    payloadData: Record<string, unknown>;
    isDemoData: boolean;
  }) => {
    const existing = store.traceEvents.filter((e) => e.batchId === params.batchId);
    const ev = createLinkedTraceEvent({
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      batchId: params.batchId,
      existingEventsForBatch: existing,
      eventType: params.eventType,
      actorId: params.actorId,
      actorRole: params.actorRole,
      timestamp: new Date().toISOString(),
      summary: params.summary,
      sourceEvidence: params.sourceEvidence,
      payloadData: params.payloadData,
      isDemoData: params.isDemoData,
    });
    store.traceEvents.push(ev);
    return ev;
  };

  // --- System Mode & Public Config ---
  app.get('/api/system/status', (_req, res) => {
    res.json({
      mode: store.isFirebaseConfigured() ? 'firebase-configured' : 'demo-preview',
      firebaseConfigured: store.isFirebaseConfigured(),
      paymentGatewayConfigured: false,
      weatherProviderConfigured: Boolean(process.env.WEATHER_API_KEY),
      thresholds: store.thresholds,
    });
  });

  // --- Auth Routes (Demo Preview / Server-Verified Session) ---
  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/demo-signin', (req, res) => {
    if (store.isFirebaseConfigured()) {
      res.status(403).json({ error: 'Demo sign-in disabled when Firebase production auth is active.' });
      return;
    }
    const { userId } = req.body as { userId?: string };
    const user = store.users.find((u) => u.id === userId && u.isDemoData);
    if (!user) {
      res.status(404).json({ error: 'Demo user not found.' });
      return;
    }
    const token = signSessionToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    store.appendAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'DEMO_SIGN_IN',
      targetId: user.id,
      detail: `Signed into Demo Preview as ${user.role}`,
      isDemoData: true,
    });
    res.json({ token, user });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, role, clusterName, district, phone } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: string;
      clusterName?: string;
      district?: string;
      phone?: string;
    };

    if (!name || !name.trim() || !email || !email.includes('@') || !password || password.length < 8) {
      res.status(400).json({ error: 'Valid name, email, and password (min 8 chars) are required.' });
      return;
    }
    // Security: Prevent self-assigning coordinator/admin rights
    if (role !== 'beekeeper' && role !== 'buyer') {
      res.status(403).json({
        error: 'Self-registration is restricted to beekeeper or buyer accounts. Coordinator rights cannot be self-selected.',
      });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newUser: UserAccount = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().slice(0, 80),
      email: normalizedEmail,
      phone: phone?.trim().slice(0, 24),
      role,
      approved: role === 'buyer', // Beekeepers require coordinator approval
      emailVerified: false,
      clusterName: clusterName?.trim().slice(0, 80),
      district: district?.trim().slice(0, 80),
      isDemoData: !store.isFirebaseConfigured(),
      createdAt: new Date().toISOString(),
    };

    const cred = hashPassword(password);
    store.users.push(newUser);
    store.credentials.set(normalizedEmail, { userId: newUser.id, ...cred });
    store.appendAudit({
      actorId: newUser.id,
      actorRole: newUser.role,
      action: 'USER_REGISTERED',
      targetId: newUser.id,
      detail: `Registered ${role} account (emailVerified=false, approved=${newUser.approved})`,
      isDemoData: newUser.isDemoData,
    });

    const token = signSessionToken({
      userId: newUser.id,
      role: newUser.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    res.status(201).json({
      token,
      user: newUser,
      notice:
        'Demo Preview registration created in memory. For production security, configure Firebase Authentication (see Setup & R&D).',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const cred = store.credentials.get(normalizedEmail);
    const user = store.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!cred || !user || !verifyPassword(password, cred.salt, cred.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signSessionToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    res.json({ token, user });
  });

  app.post('/api/auth/verify-email', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    user.emailVerified = true;
    store.appendAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'EMAIL_VERIFIED',
      targetId: user.id,
      detail: 'Email verification marked complete in Demo Preview',
      isDemoData: user.isDemoData,
    });
    res.json({ user });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    res.json({
      ok: true,
      message: store.isFirebaseConfigured()
        ? 'Use Firebase Auth password reset flow.'
        : 'Demo Preview: password reset email simulated (configure Firebase Auth for real email delivery).',
    });
  });

  // Security check: Users can NEVER change their own role
  app.patch('/api/auth/profile', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    if ('role' in req.body || 'approved' in req.body) {
      res.status(403).json({ error: 'Users cannot modify their own role or approval status.' });
      return;
    }
    const user = req.authUser!;
    const { name, clusterName, district } = req.body as {
      name?: string;
      clusterName?: string;
      district?: string;
    };
    if (name && name.trim()) user.name = name.trim().slice(0, 80);
    if (clusterName !== undefined) user.clusterName = clusterName.trim().slice(0, 80);
    if (district !== undefined) user.district = district.trim().slice(0, 80);
    res.json({ user });
  });

  // --- Public Marketplace & Public QR Passport (NO LOGIN REQUIRED) ---
  app.get('/api/listings', (_req, res) => {
    res.json({
      listings: store.listings.filter((l) => l.status === 'active'),
      paymentGatewayConfigured: false,
    });
  });

  app.get('/api/passport/:publicToken', (req, res) => {
    const token = String(req.params.publicToken || '').trim();
    const batch = store.batches.find((b) => b.publicToken === token);
    if (!batch) {
      res.status(404).json({ error: 'No honey batch passport matches this QR token.' });
      return;
    }
    // Explicit safe allowlist DTO: zero private GPS, phone, email, auth, or device secrets
    const dto = toPublicPassportDTO({
      batch,
      allBatches: store.batches,
      labReports: store.labReports,
      events: store.traceEvents,
      feedback: store.feedback,
    });
    res.json({ passport: dto });
  });

  // --- Customer Feedback & Purchase Requests (Auth Required) ---
  app.post('/api/passport/:publicToken/feedback', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const token = String(req.params.publicToken || '').trim();
    const batch = store.batches.find((b) => b.publicToken === token);
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }
    const { kind, rating, message } = req.body as {
      kind?: 'feedback' | 'purchase-enquiry';
      rating?: number;
      message?: string;
    };
    if (!message || message.trim().length < 4) {
      res.status(400).json({ error: 'Please write a short message (at least 4 characters).' });
      return;
    }
    const item = {
      id: `fb-${Date.now()}`,
      publicToken: token,
      batchId: batch.id,
      authorUserId: user.id,
      authorName: user.name,
      kind: kind === 'purchase-enquiry' ? ('purchase-enquiry' as const) : ('feedback' as const),
      rating: typeof rating === 'number' ? Math.min(5, Math.max(1, Math.round(rating))) : undefined,
      message: message.trim().slice(0, 600),
      isDemoData: user.isDemoData,
      createdAt: new Date().toISOString(),
    };
    store.feedback.push(item);
    res.status(201).json({ feedback: item });
  });

  app.post('/api/orders', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { listingId, requestedKg, offerPriceInrPerKg, deliveryArea, buyerNote } = req.body as {
      listingId?: string;
      requestedKg?: number;
      offerPriceInrPerKg?: number;
      deliveryArea?: string;
      buyerNote?: string;
    };
    const listing = store.listings.find((l) => l.id === listingId && l.status === 'active');
    if (!listing) {
      res.status(404).json({ error: 'Active listing not found.' });
      return;
    }
    if (typeof requestedKg !== 'number' || requestedKg <= 0 || requestedKg > listing.availableQuantityKg) {
      res.status(400).json({
        error: `Requested quantity must be between 0.5 and ${listing.availableQuantityKg} kg.`,
      });
      return;
    }
    if (typeof offerPriceInrPerKg !== 'number' || offerPriceInrPerKg <= 0) {
      res.status(400).json({ error: 'Enter a valid offer price in INR/kg.' });
      return;
    }
    if (!deliveryArea || !deliveryArea.trim()) {
      res.status(400).json({ error: 'Enter a delivery or pickup area.' });
      return;
    }

    const order: PurchaseOrder = {
      id: `ord-${Date.now()}`,
      listingId: listing.id,
      batchId: listing.batchId,
      beekeeperId: listing.beekeeperId,
      buyerId: user.id,
      buyerName: user.name,
      requestedKg,
      offerPriceInrPerKg,
      deliveryArea: deliveryArea.trim().slice(0, 120),
      buyerNote: (buyerNote || '').trim().slice(0, 400),
      paymentStatus: 'payment-gateway-not-configured',
      status: 'requested',
      isDemoData: user.isDemoData || listing.isDemoData,
      createdAt: new Date().toISOString(),
    };
    store.orders.unshift(order);
    res.status(201).json({ order });
  });

  app.get('/api/orders/mine', auth.requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'coordinator') {
      res.json({ orders: store.orders });
      return;
    }
    if (user.role === 'beekeeper') {
      res.json({ orders: store.orders.filter((o) => o.beekeeperId === user.id) });
      return;
    }
    res.json({ orders: store.orders.filter((o) => o.buyerId === user.id) });
  });

  // --- Workspace Bootstrap (Strictly Scoped to User Role & Ownership) ---
  app.get(
    '/api/workspace/bootstrap',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const isCoord = user.role === 'coordinator';
      const own = <T extends { beekeeperId: string }>(arr: T[]) =>
        isCoord ? arr : arr.filter((item) => item.beekeeperId === user.id);

      const apiaries = own(store.apiaries);
      const hives = own(store.hives);
      const hiveIds = new Set(hives.map((h) => h.id));
      const batches = own(store.batches);
      const batchIds = new Set(batches.map((b) => b.id));

      res.json({
        user,
        apiaries,
        hives,
        inspections: own(store.inspections),
        devices: own(store.devices),
        telemetry: store.telemetry.filter((t) => hiveIds.has(t.hiveId)),
        weatherInputs: own(store.weatherInputs),
        harvests: own(store.harvests),
        batches,
        labReports: store.labReports.filter((r) => batchIds.has(r.batchId)),
        facilities: store.facilities,
        bookings: isCoord ? store.bookings : store.bookings.filter((b) => b.beekeeperId === user.id),
        listings: isCoord ? store.listings : store.listings.filter((l) => l.beekeeperId === user.id),
        orders: isCoord ? store.orders : store.orders.filter((o) => o.beekeeperId === user.id),
        traceEvents: store.traceEvents.filter((e) => batchIds.has(e.batchId)),
        thresholds: store.thresholds,
        agentLogs: store.agentLogs,
        auditLogs: isCoord ? store.auditLogs : store.auditLogs.filter((a) => a.actorId === user.id),
        pendingBeekeepers: isCoord
          ? store.users.filter((u) => u.role === 'beekeeper')
          : [],
      });
    }
  );

  // --- Apiaries & Hives ---
  app.post(
    '/api/apiaries',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const {
        name,
        publicArea,
        privateGps,
        privateLocationNote,
        locationSource,
        floralArea,
        beeType,
        hiveCount,
        notes,
      } = req.body as Partial<Apiary>;

      if (!name || !name.trim() || !publicArea || !publicArea.trim() || !floralArea || !floralArea.trim()) {
        res.status(400).json({ error: 'Apiary name, public cluster/district area, and floral area are required.' });
        return;
      }

      const apiary: Apiary = {
        id: `ap-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        beekeeperId: user.id,
        name: name.trim().slice(0, 100),
        publicArea: publicArea.trim().slice(0, 120),
        privateGps:
          privateGps && typeof privateGps.lat === 'number' && typeof privateGps.lng === 'number'
            ? { lat: privateGps.lat, lng: privateGps.lng }
            : null,
        privateLocationNote: (privateLocationNote || '').trim().slice(0, 200),
        locationSource:
          locationSource === 'browser-gps' || locationSource === 'manual-pin'
            ? locationSource
            : 'beekeeper-entered',
        verificationLevel: 'beekeeper-entered',
        floralArea: floralArea.trim().slice(0, 120),
        beeType: (beeType || 'Unknown / Local honeybee').trim().slice(0, 80),
        hiveCount: typeof hiveCount === 'number' && hiveCount >= 0 ? Math.round(hiveCount) : 0,
        notes: (notes || '').trim().slice(0, 300),
        moveHistory: [],
        isDemoData: user.isDemoData,
        createdAt: new Date().toISOString(),
      };
      store.apiaries.push(apiary);
      res.status(201).json({ apiary });
    }
  );

  app.post(
    '/api/apiaries/:id/move',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const apiary = store.apiaries.find((a) => a.id === req.params.id);
      if (!apiary) {
        res.status(404).json({ error: 'Apiary not found.' });
        return;
      }
      if (user.role !== 'coordinator' && apiary.beekeeperId !== user.id) {
        res.status(403).json({ error: 'You cannot move another beekeeper’s apiary.' });
        return;
      }
      const { newPublicArea, newPrivateLocationNote, newPrivateGps, reason } = req.body as {
        newPublicArea?: string;
        newPrivateLocationNote?: string;
        newPrivateGps?: { lat: number; lng: number } | null;
        reason?: string;
      };
      if (!newPublicArea || !newPublicArea.trim() || !reason || !reason.trim()) {
        res.status(400).json({ error: 'New public area and reason for move are required.' });
        return;
      }
      const moveRecord = {
        id: `mv-${Date.now()}`,
        oldLocationLabel: apiary.privateLocationNote || apiary.publicArea,
        oldPublicArea: apiary.publicArea,
        newLocationLabel: (newPrivateLocationNote || newPublicArea).trim(),
        newPublicArea: newPublicArea.trim(),
        movedAt: new Date().toISOString(),
        updatedByUserId: user.id,
        updatedByName: user.name,
        reason: reason.trim().slice(0, 200),
      };
      apiary.moveHistory.unshift(moveRecord);
      apiary.publicArea = newPublicArea.trim();
      if (newPrivateLocationNote !== undefined) {
        apiary.privateLocationNote = newPrivateLocationNote.trim();
      }
      if (newPrivateGps !== undefined) {
        apiary.privateGps = newPrivateGps;
      }
      apiary.verificationLevel = 'beekeeper-entered';
      store.appendAudit({
        actorId: user.id,
        actorRole: user.role,
        action: 'MOVE_APIARY',
        targetId: apiary.id,
        detail: `Moved from "${moveRecord.oldPublicArea}" to "${moveRecord.newPublicArea}"`,
        isDemoData: apiary.isDemoData,
      });
      res.json({ apiary });
    }
  );

  app.post(
    '/api/hives',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { apiaryId, hiveCode, beeType, notes } = req.body as {
        apiaryId?: string;
        hiveCode?: string;
        beeType?: string;
        notes?: string;
      };
      const apiary = store.apiaries.find((a) => a.id === apiaryId);
      if (!apiary) {
        res.status(404).json({ error: 'Apiary not found.' });
        return;
      }
      if (user.role !== 'coordinator' && apiary.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot add hive to another beekeeper’s apiary.' });
        return;
      }
      const code = (hiveCode || `HIVE-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
      const hive: Hive = {
        id: `hive-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        apiaryId: apiary.id,
        beekeeperId: apiary.beekeeperId,
        hiveCode: code,
        qrToken: `hive-${crypto.randomBytes(6).toString('hex')}`,
        beeType: (beeType || apiary.beeType || 'Apis cerana indica').trim(),
        status: 'active',
        notes: (notes || '').trim().slice(0, 240),
        isDemoData: apiary.isDemoData,
        createdAt: new Date().toISOString(),
      };
      store.hives.push(hive);
      apiary.hiveCount = store.hives.filter((h) => h.apiaryId === apiary.id).length;
      res.status(201).json({ hive });
    }
  );

  // Authorized CSV Import for apiaries/hives
  app.post(
    '/api/import/csv',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { csvText } = req.body as { csvText?: string };
      if (!csvText || !csvText.trim()) {
        res.status(400).json({ error: 'Provide CSV content with header: apiaryName,publicArea,floralArea,beeType,hiveCode' });
        return;
      }
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        res.status(400).json({ error: 'CSV must include header row and at least one data row.' });
        return;
      }
      const importedHives: Hive[] = [];
      for (let i = 1; i < lines.length && i <= 50; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const [apiaryName, publicArea, floralArea, beeType, hiveCode] = cols;
        if (!apiaryName || !publicArea) continue;

        let apiary = store.apiaries.find(
          (a) => a.beekeeperId === user.id && a.name.toLowerCase() === apiaryName.toLowerCase()
        );
        if (!apiary) {
          apiary = {
            id: `ap-csv-${Date.now()}-${i}`,
            beekeeperId: user.id,
            name: apiaryName,
            publicArea,
            privateGps: null,
            privateLocationNote: 'Imported via authorized CSV',
            locationSource: 'beekeeper-entered',
            verificationLevel: 'beekeeper-entered',
            floralArea: floralArea || 'Beekeeper-reported local flora',
            beeType: beeType || 'Apis cerana indica',
            hiveCount: 0,
            notes: 'Imported via authorized CSV record.',
            moveHistory: [],
            isDemoData: user.isDemoData,
            createdAt: new Date().toISOString(),
          };
          store.apiaries.push(apiary);
        }
        const hive: Hive = {
          id: `hive-csv-${Date.now()}-${i}`,
          apiaryId: apiary.id,
          beekeeperId: user.id,
          hiveCode: (hiveCode || `CSV-HIVE-${i}`).toUpperCase(),
          qrToken: `hive-${crypto.randomBytes(6).toString('hex')}`,
          beeType: beeType || apiary.beeType,
          status: 'active',
          notes: 'Imported via CSV',
          isDemoData: user.isDemoData,
          createdAt: new Date().toISOString(),
        };
        store.hives.push(hive);
        apiary.hiveCount = store.hives.filter((h) => h.apiaryId === apiary!.id).length;
        importedHives.push(hive);
      }
      res.status(201).json({ importedCount: importedHives.length, importedHives });
    }
  );

  // --- Inspections & Weather/Flowering Entries ---
  app.post(
    '/api/inspections',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { hiveId, broodPatternNote, colonyStrength, cappedHoneyFramesPct, pestOrIssueObservation, careActionTaken } =
        req.body as {
          hiveId?: string;
          broodPatternNote?: string;
          colonyStrength?: 'strong' | 'moderate' | 'weak';
          cappedHoneyFramesPct?: number;
          pestOrIssueObservation?: string;
          careActionTaken?: string;
        };
      const hive = store.hives.find((h) => h.id === hiveId);
      if (!hive) {
        res.status(404).json({ error: 'Hive not found.' });
        return;
      }
      if (user.role !== 'coordinator' && hive.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Not authorized for this hive.' });
        return;
      }
      const insp = {
        id: `insp-${Date.now()}`,
        hiveId: hive.id,
        apiaryId: hive.apiaryId,
        beekeeperId: hive.beekeeperId,
        observedAt: new Date().toISOString(),
        broodPatternNote: (broodPatternNote || 'Observed during routine visit').trim(),
        colonyStrength: colonyStrength || 'moderate',
        cappedHoneyFramesPct: Math.min(100, Math.max(0, Number(cappedHoneyFramesPct ?? 50))),
        pestOrIssueObservation: (pestOrIssueObservation || 'None').trim(),
        careActionTaken: (careActionTaken || '').trim(),
        verificationLevel: 'beekeeper-entered' as const,
        isDemoData: hive.isDemoData,
      };
      store.inspections.unshift(insp);
      res.status(201).json({ inspection: insp });
    }
  );

  app.post(
    '/api/weather-inputs',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { apiaryId, ambientTempC, rainfallMm7d, floweringIntensity, dominantBloomReported, notes } = req.body as {
        apiaryId?: string;
        ambientTempC?: number;
        rainfallMm7d?: number;
        floweringIntensity?: 'low' | 'moderate' | 'peak';
        dominantBloomReported?: string;
        notes?: string;
      };
      const apiary = store.apiaries.find((a) => a.id === apiaryId);
      if (!apiary) {
        res.status(404).json({ error: 'Apiary not found.' });
        return;
      }
      if (user.role !== 'coordinator' && apiary.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot log weather for another beekeeper’s apiary.' });
        return;
      }
      const entry = {
        id: `wx-${Date.now()}`,
        apiaryId: apiary.id,
        beekeeperId: apiary.beekeeperId,
        recordedAt: new Date().toISOString(),
        sourceType: 'beekeeper-entered' as const,
        ambientTempC: Number(ambientTempC ?? 28),
        rainfallMm7d: Number(rainfallMm7d ?? 0),
        floweringIntensity: floweringIntensity || 'moderate',
        dominantBloomReported: (dominantBloomReported || apiary.floralArea).trim(),
        notes: (notes || '').trim(),
        isDemoData: apiary.isDemoData,
      };
      store.weatherInputs.unshift(entry);
      res.status(201).json({ weatherInput: entry });
    }
  );

  // --- IoT Devices & Real Telemetry Ingest Endpoint ---
  app.post(
    '/api/devices',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { deviceId, hiveId, installationDate, calibrationDate, deviceSecret } = req.body as {
        deviceId?: string;
        hiveId?: string;
        installationDate?: string;
        calibrationDate?: string;
        deviceSecret?: string;
      };
      if (!deviceId || !deviceId.trim() || !hiveId) {
        res.status(400).json({ error: 'deviceId and hiveId are required.' });
        return;
      }
      const cleanId = deviceId.trim().toUpperCase();
      if (store.devices.some((d) => d.deviceId === cleanId)) {
        res.status(409).json({ error: 'A device with this deviceId is already enrolled.' });
        return;
      }
      const hive = store.hives.find((h) => h.id === hiveId);
      if (!hive) {
        res.status(404).json({ error: 'Assigned hive not found.' });
        return;
      }
      if (user.role !== 'coordinator' && hive.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot assign a device to another beekeeper’s hive.' });
        return;
      }
      if (!deviceSecret || deviceSecret.length < 8) {
        res.status(400).json({ error: 'Provide an initial device credential secret (min 8 chars) stored hashed on server.' });
        return;
      }
      const dev: IoTDevice = {
        deviceId: cleanId,
        beekeeperId: hive.beekeeperId,
        hiveId: hive.id,
        installationDate: installationDate || new Date().toISOString().slice(0, 10),
        calibrationDate: calibrationDate || new Date().toISOString().slice(0, 10),
        status: 'active',
        lastSeenAt: null,
        scaleType: 'platform-load-cell',
        isSimulatedDevice: false,
        isDemoData: user.isDemoData,
      };
      store.devices.push(dev);
      store.registerDeviceSecret(cleanId, deviceSecret);
      res.status(201).json({ device: dev });
    }
  );

  // Secured IoT Telemetry Ingest Endpoint
  app.post('/api/devices/:deviceId/telemetry', (req, res) => {
    const deviceId = String(req.params.deviceId || '').trim();
    const providedSecret = req.headers['x-device-secret'] as string | undefined;
    const device = store.devices.find((d) => d.deviceId === deviceId);

    if (!device || !store.verifyDeviceSecret(deviceId, providedSecret)) {
      res.status(401).json({ error: 'Invalid deviceId or device credential (x-device-secret).' });
      return;
    }

    const { hiveId, recordedAt, temperatureC, humidityPct, totalHiveWeightKg, batteryPct, signalRssiDbm } = req.body as {
      hiveId?: string;
      recordedAt?: string;
      temperatureC?: number;
      humidityPct?: number;
      totalHiveWeightKg?: number;
      batteryPct?: number;
      signalRssiDbm?: number;
    };

    const validation = validateTelemetryPayload({
      device,
      hiveId: String(hiveId || ''),
      recordedAt: String(recordedAt || ''),
      temperatureC: Number(temperatureC),
      humidityPct: Number(humidityPct),
      totalHiveWeightKg: Number(totalHiveWeightKg),
      batteryPct: Number(batteryPct),
      signalRssiDbm: Number(signalRssiDbm),
      existingReadings: store.telemetry,
    });

    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const reading = {
      id: `tel-${Date.now()}`,
      deviceId: device.deviceId,
      hiveId: device.hiveId,
      recordedAt: recordedAt!,
      ingestedAt: new Date().toISOString(),
      temperatureC: Number(temperatureC),
      humidityPct: Number(humidityPct),
      totalHiveWeightKg: Number(totalHiveWeightKg),
      batteryPct: Number(batteryPct),
      signalRssiDbm: Number(signalRssiDbm),
      isSimulated: device.isSimulatedDevice,
      sourceLabel: device.isSimulatedDevice ? ('SIMULATED SENSOR DATA' as const) : ('Device measured' as const),
      isDemoData: device.isDemoData,
    };

    store.telemetry.push(reading);
    device.lastSeenAt = reading.ingestedAt;
    device.status = 'active';
    res.status(201).json({ reading });
  });

  // Demo Sensor Simulator (permanently marked SIMULATED SENSOR DATA)
  app.post(
    '/api/devices/:deviceId/simulate',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const device = store.devices.find((d) => d.deviceId === req.params.deviceId);
      if (!device) {
        res.status(404).json({ error: 'Device not found.' });
        return;
      }
      if (user.role !== 'coordinator' && device.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Not authorized for this device.' });
        return;
      }
      const prev = store.telemetry
        .filter((t) => t.deviceId === device.deviceId)
        .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
      const baseWeight = prev ? prev.totalHiveWeightKg : 32.0;
      const nowIso = new Date().toISOString();
      const reading = {
        id: `tel-sim-${Date.now()}`,
        deviceId: device.deviceId,
        hiveId: device.hiveId,
        recordedAt: nowIso,
        ingestedAt: nowIso,
        temperatureC: Number((33.5 + Math.random() * 1.4).toFixed(1)),
        humidityPct: Math.round(55 + Math.random() * 8),
        totalHiveWeightKg: Number((baseWeight + 0.35).toFixed(2)),
        batteryPct: prev ? Math.max(10, prev.batteryPct - 1) : 88,
        signalRssiDbm: -72,
        isSimulated: true,
        sourceLabel: 'SIMULATED SENSOR DATA' as const,
        isDemoData: true,
      };
      store.telemetry.push(reading);
      device.lastSeenAt = nowIso;
      device.status = 'active';
      res.status(201).json({ reading });
    }
  );

  // Manual Hive Reading Entry (no IoT hardware required)
  app.post(
    '/api/hives/:hiveId/manual-reading',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const hive = store.hives.find((h) => h.id === req.params.hiveId);
      if (!hive) {
        res.status(404).json({ error: 'Hive not found.' });
        return;
      }
      if (user.role !== 'coordinator' && hive.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Not authorized for this hive.' });
        return;
      }
      const { temperatureC, humidityPct, totalHiveWeightKg } = req.body as {
        temperatureC?: number;
        humidityPct?: number;
        totalHiveWeightKg?: number;
      };
      if (typeof totalHiveWeightKg !== 'number' || totalHiveWeightKg <= 0) {
        res.status(400).json({ error: 'Enter total hive weight in kg.' });
        return;
      }
      const nowIso = new Date().toISOString();
      const reading = {
        id: `tel-man-${Date.now()}`,
        deviceId: 'MANUAL-ENTRY',
        hiveId: hive.id,
        recordedAt: nowIso,
        ingestedAt: nowIso,
        temperatureC: Number(temperatureC ?? 34),
        humidityPct: Number(humidityPct ?? 60),
        totalHiveWeightKg: Number(totalHiveWeightKg),
        batteryPct: 100,
        signalRssiDbm: 0,
        isSimulated: false,
        sourceLabel: 'Beekeeper manual entry' as const,
        isDemoData: hive.isDemoData,
      };
      store.telemetry.push(reading);
      res.status(201).json({ reading });
    }
  );

  // --- Harvest Capture & Batch Creation ---
  app.post(
    '/api/harvests',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const body = req.body as Partial<HarvestRecord> & {
        productName?: string;
        packSizeLabel?: string;
        createBatchImmediately?: boolean;
      };

      const check = validateHarvestInput({
        sourceHiveIds: body.sourceHiveIds || [],
        extractedWeightKg: Number(body.extractedWeightKg),
        honeyTypeReported: String(body.honeyTypeReported || ''),
        containerToteId: String(body.containerToteId || ''),
        frameMaturityConfirmed: Boolean(body.frameMaturityConfirmed),
        colonyReservesConfirmed: Boolean(body.colonyReservesConfirmed),
        manualOverrideUsed: Boolean(body.manualOverrideUsed),
        manualOverrideNote: body.manualOverrideNote,
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }

      const sourceHives = store.hives.filter((h) => body.sourceHiveIds!.includes(h.id));
      if (sourceHives.length !== body.sourceHiveIds!.length) {
        res.status(400).json({ error: 'One or more selected hives were not found.' });
        return;
      }
      if (user.role !== 'coordinator' && sourceHives.some((h) => h.beekeeperId !== user.id)) {
        res.status(403).json({ error: 'Cannot record harvest for another beekeeper’s hives.' });
        return;
      }

      const apiary = store.apiaries.find((a) => a.id === sourceHives[0].apiaryId);
      const harvest: HarvestRecord = {
        id: `harv-${Date.now()}`,
        beekeeperId: sourceHives[0].beekeeperId,
        apiaryId: sourceHives[0].apiaryId,
        publicArea: apiary?.publicArea || 'Cluster Area (Beekeeper-entered)',
        sourceHiveIds: body.sourceHiveIds!,
        isPooledHarvest: body.sourceHiveIds!.length > 1,
        harvestDateTime: body.harvestDateTime || new Date().toISOString(),
        honeyTypeReported: body.honeyTypeReported!.trim(),
        floralSourceVerification: 'beekeeper-entered',
        containerToteId: body.containerToteId!.trim(),
        extractedWeightKg: Number(body.extractedWeightKg),
        scaleCalibrationNote: (body.scaleCalibrationNote || 'Calibrated bench scale').trim(),
        frameMaturityConfirmed: true,
        colonyReservesConfirmed: true,
        manualOverrideUsed: Boolean(body.manualOverrideUsed),
        manualOverrideNote: body.manualOverrideNote?.trim(),
        cleanHandlingChecklist: body.cleanHandlingChecklist || {
          cleanFoodGradeContainer: true,
          dryToolsUsed: true,
          smokeMinimized: true,
          adequateBroodStoresLeft: true,
        },
        notes: (body.notes || '').trim(),
        verificationLevel: 'beekeeper-entered',
        isDemoData: user.isDemoData,
        createdAt: new Date().toISOString(),
      };
      store.harvests.unshift(harvest);

      let createdBatch: HoneyBatch | undefined;
      if (body.createBatchImmediately !== false) {
        const batchId = `batch-${Date.now()}`;
        const batchCode = `HC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const publicToken = `hc-${crypto.randomBytes(8).toString('hex')}`;
        createdBatch = {
          id: batchId,
          batchCode,
          publicToken,
          beekeeperId: harvest.beekeeperId,
          harvestIds: [harvest.id],
          parentBatchIds: [],
          childBatchIds: [],
          productName: (body.productName || `${harvest.honeyTypeReported} Honey`).trim(),
          publicOriginArea: harvest.publicArea,
          floralSourceReported: harvest.honeyTypeReported,
          floralSourceStatus: 'beekeeper-entered',
          harvestDate: harvest.harvestDateTime.slice(0, 10),
          receivingWeightKg: harvest.extractedWeightKg,
          extractionMethod: 'centrifugal',
          filteringMethod: 'Pending processing details',
          settlingHours: 0,
          processingLossKg: 0,
          packedNetWeightKg: harvest.extractedWeightKg,
          packSizeLabel: body.packSizeLabel || '500 g glass jar',
          packerName: user.name,
          packerAddressPublic: user.district || harvest.publicArea,
          packerLicenseNo: user.packerLicenseNo,
          packerLicenseValidated: Boolean(user.packerLicenseValidated),
          storageTemperatureLog: null,
          labReportIds: [],
          qualityGateStatus: 'pending-evidence',
          status: 'harvested',
          isDemoData: user.isDemoData,
          createdAt: new Date().toISOString(),
        };
        store.batches.unshift(createdBatch);
        appendBatchEvent({
          batchId: createdBatch.id,
          eventType: 'HARVEST_RECORDED',
          actorId: user.id,
          actorRole: user.role,
          summary: `${harvest.isPooledHarvest ? 'Pooled' : 'Single-hive'} harvest recorded: ${harvest.extractedWeightKg} kg from ${sourceHives.map((h) => h.hiveCode).join(', ')}.`,
          sourceEvidence: 'beekeeper-entered',
          payloadData: {
            harvestId: harvest.id,
            extractedWeightKg: harvest.extractedWeightKg,
            containerToteId: harvest.containerToteId,
          },
          isDemoData: createdBatch.isDemoData,
        });
      }

      res.status(201).json({ harvest, batch: createdBatch });
    }
  );

  // --- Processing, Moisture & Lab Report Attachment ---
  app.patch(
    '/api/batches/:id/processing',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const batch = store.batches.find((b) => b.id === req.params.id);
      if (!batch) {
        res.status(404).json({ error: 'Batch not found.' });
        return;
      }
      if (user.role !== 'coordinator' && batch.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot update another beekeeper’s batch.' });
        return;
      }
      const {
        receivingWeightKg,
        extractionMethod,
        filteringMethod,
        settlingHours,
        processingLossKg,
        packedNetWeightKg,
        packSizeLabel,
        packingDate,
        processingFacilityName,
        storageInstructions,
        bestBeforeDate,
        moisturePct,
        instrumentType,
        operatorName,
        calibrationStatus,
      } = req.body as Record<string, unknown>;

      if (typeof receivingWeightKg === 'number' && receivingWeightKg > 0) batch.receivingWeightKg = receivingWeightKg;
      if (extractionMethod) batch.extractionMethod = extractionMethod as HoneyBatch['extractionMethod'];
      if (typeof filteringMethod === 'string') batch.filteringMethod = filteringMethod.trim();
      if (typeof settlingHours === 'number') batch.settlingHours = Math.max(0, settlingHours);
      if (typeof processingLossKg === 'number') batch.processingLossKg = Math.max(0, processingLossKg);
      if (typeof packedNetWeightKg === 'number' && packedNetWeightKg > 0) batch.packedNetWeightKg = packedNetWeightKg;
      if (typeof packSizeLabel === 'string' && packSizeLabel.trim()) batch.packSizeLabel = packSizeLabel.trim();
      if (typeof packingDate === 'string' && packingDate) batch.packingDate = packingDate;
      if (typeof processingFacilityName === 'string') batch.processingFacilityName = processingFacilityName.trim();
      if (typeof storageInstructions === 'string') batch.storageInstructions = storageInstructions.trim();
      if (typeof bestBeforeDate === 'string' && bestBeforeDate) batch.bestBeforeDate = bestBeforeDate;

      batch.status = batch.packingDate ? 'packed' : 'processing';

      appendBatchEvent({
        batchId: batch.id,
        eventType: 'PROCESSING_RECORDED',
        actorId: user.id,
        actorRole: user.role,
        summary: `Processing updated (${batch.extractionMethod}, ${batch.packedNetWeightKg} kg net packed).`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: {
          receivingWeightKg: batch.receivingWeightKg,
          packedNetWeightKg: batch.packedNetWeightKg,
          processingLossKg: batch.processingLossKg,
        },
        isDemoData: batch.isDemoData,
      });

      if (typeof moisturePct === 'number' && moisturePct > 0) {
        batch.moistureMeasurement = {
          valuePct: moisturePct,
          instrumentType: instrumentType === 'connected-meter' ? 'connected-meter' : 'refractometer',
          measuredAt: new Date().toISOString(),
          operatorName: String(operatorName || user.name),
          calibrationStatus:
            calibrationStatus === 'calibrated' || calibrationStatus === 'calibration-due'
              ? calibrationStatus
              : 'unverified',
          verificationLevel: instrumentType === 'connected-meter' ? 'sensor-measured' : 'beekeeper-entered',
        };
        batch.qualityGateStatus = evaluateBatchQualityGate(moisturePct, store.thresholds);
        appendBatchEvent({
          batchId: batch.id,
          eventType: 'MOISTURE_MEASURED',
          actorId: user.id,
          actorRole: user.role,
          summary: `Moisture ${moisturePct}% recorded via ${batch.moistureMeasurement.instrumentType} (calibration: ${batch.moistureMeasurement.calibrationStatus}).`,
          sourceEvidence: batch.moistureMeasurement.verificationLevel,
          payloadData: { moisturePct, gate: batch.qualityGateStatus },
          isDemoData: batch.isDemoData,
        });
      }

      res.json({ batch });
    }
  );

  app.post(
    '/api/batches/:id/lab-reports',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const batch = store.batches.find((b) => b.id === req.params.id);
      if (!batch) {
        res.status(404).json({ error: 'Batch not found.' });
        return;
      }
      if (user.role !== 'coordinator' && batch.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot attach lab report to another beekeeper’s batch.' });
        return;
      }
      const {
        labName,
        reportNumber,
        sampleId,
        reportDate,
        moisturePct,
        hmfMgKg,
        pollenSummary,
        antibioticResidueScreen,
        summaryNote,
        publishableSummaryAllowed,
      } = req.body as Partial<LabReport>;

      if (!labName || !reportNumber || !sampleId || !reportDate) {
        res.status(400).json({ error: 'Lab name, report number, sample ID, and date are required.' });
        return;
      }
      // Security & accuracy: uploading a lab report by a beekeeper marks it 'beekeeper-entered', NEVER automatically 'lab-verified'
      const report: LabReport = {
        id: `lab-${Date.now()}`,
        batchId: batch.id,
        labName: labName.trim(),
        reportNumber: reportNumber.trim(),
        sampleId: sampleId.trim(),
        reportDate,
        moisturePct: typeof moisturePct === 'number' ? moisturePct : undefined,
        hmfMgKg: typeof hmfMgKg === 'number' ? hmfMgKg : undefined,
        pollenSummary: pollenSummary?.trim(),
        antibioticResidueScreen: antibioticResidueScreen?.trim(),
        summaryNote: (summaryNote || 'Uploaded report awaiting coordinator/lab verification.').trim(),
        publishableSummaryAllowed: Boolean(publishableSummaryAllowed),
        verificationLevel: 'beekeeper-entered',
        isDemoData: batch.isDemoData,
      };
      store.labReports.push(report);
      batch.labReportIds.push(report.id);

      appendBatchEvent({
        batchId: batch.id,
        eventType: 'LAB_REPORT_ATTACHED',
        actorId: user.id,
        actorRole: user.role,
        summary: `Lab report ${report.reportNumber} from ${report.labName} attached (status: beekeeper-entered, awaiting verification).`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: { labReportId: report.id, reportNumber: report.reportNumber },
        isDemoData: batch.isDemoData,
      });

      res.status(201).json({ report, batch });
    }
  );

  // --- Batch Split & Merge (Preserving Lineage Links) ---
  app.post(
    '/api/batches/:id/split',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const source = store.batches.find((b) => b.id === req.params.id);
      if (!source) {
        res.status(404).json({ error: 'Source batch not found.' });
        return;
      }
      if (user.role !== 'coordinator' && source.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Not authorized to split this batch.' });
        return;
      }
      const { splitWeightKg, newPackSizeLabel } = req.body as {
        splitWeightKg?: number;
        newPackSizeLabel?: string;
      };
      if (typeof splitWeightKg !== 'number' || splitWeightKg <= 0 || splitWeightKg >= source.packedNetWeightKg) {
        res.status(400).json({
          error: `Split weight must be > 0 and less than ${source.packedNetWeightKg} kg.`,
        });
        return;
      }

      const remaining = Number((source.packedNetWeightKg - splitWeightKg).toFixed(2));
      source.packedNetWeightKg = remaining;

      const child: HoneyBatch = {
        ...source,
        id: `batch-${Date.now()}-sp`,
        batchCode: `${source.batchCode}-S${source.childBatchIds.length + 1}`,
        publicToken: `hc-${crypto.randomBytes(8).toString('hex')}`,
        parentBatchIds: [source.id],
        childBatchIds: [],
        receivingWeightKg: splitWeightKg,
        packedNetWeightKg: splitWeightKg,
        packSizeLabel: newPackSizeLabel || source.packSizeLabel,
        status: 'packed',
        createdAt: new Date().toISOString(),
      };
      source.childBatchIds.push(child.id);
      store.batches.unshift(child);

      appendBatchEvent({
        batchId: source.id,
        eventType: 'BATCH_SPLIT',
        actorId: user.id,
        actorRole: user.role,
        summary: `Split ${splitWeightKg} kg into child batch ${child.batchCode}; ${remaining} kg remains.`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: { childBatchId: child.id, splitWeightKg },
        isDemoData: source.isDemoData,
      });
      appendBatchEvent({
        batchId: child.id,
        eventType: 'BATCH_SPLIT',
        actorId: user.id,
        actorRole: user.role,
        summary: `Created by splitting ${splitWeightKg} kg from parent batch ${source.batchCode}.`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: { parentBatchId: source.id, splitWeightKg },
        isDemoData: child.isDemoData,
      });

      res.status(201).json({ sourceBatch: source, childBatch: child });
    }
  );

  app.post(
    '/api/batches/merge',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { sourceBatchIds, productName, packSizeLabel } = req.body as {
        sourceBatchIds?: string[];
        productName?: string;
        packSizeLabel?: string;
      };
      if (!Array.isArray(sourceBatchIds) || sourceBatchIds.length < 2) {
        res.status(400).json({ error: 'Select at least 2 batches to merge.' });
        return;
      }
      const sources = store.batches.filter((b) => sourceBatchIds.includes(b.id));
      if (sources.length !== sourceBatchIds.length) {
        res.status(404).json({ error: 'One or more source batches not found.' });
        return;
      }
      if (user.role !== 'coordinator' && sources.some((b) => b.beekeeperId !== user.id)) {
        res.status(403).json({ error: 'Cannot merge batches owned by another beekeeper.' });
        return;
      }

      const totalWeight = Number(
        sources.reduce((acc, b) => acc + b.packedNetWeightKg, 0).toFixed(2)
      );
      const mergedId = `batch-${Date.now()}-mg`;
      const merged: HoneyBatch = {
        id: mergedId,
        batchCode: `HC-${new Date().getFullYear()}-MG-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
        publicToken: `hc-${crypto.randomBytes(8).toString('hex')}`,
        beekeeperId: sources[0].beekeeperId,
        harvestIds: Array.from(new Set(sources.flatMap((s) => s.harvestIds))),
        parentBatchIds: sources.map((s) => s.id),
        childBatchIds: [],
        productName: (productName || `Merged Lot (${sources.map((s) => s.batchCode).join(' + ')})`).trim(),
        publicOriginArea: Array.from(new Set(sources.map((s) => s.publicOriginArea))).join(' / '),
        floralSourceReported: Array.from(new Set(sources.map((s) => s.floralSourceReported))).join(' + '),
        floralSourceStatus: 'beekeeper-entered',
        harvestDate: sources[0].harvestDate,
        receivingWeightKg: totalWeight,
        extractionMethod: sources[0].extractionMethod,
        filteringMethod: sources[0].filteringMethod,
        settlingHours: sources[0].settlingHours,
        processingLossKg: 0,
        packedNetWeightKg: totalWeight,
        packSizeLabel: packSizeLabel || sources[0].packSizeLabel,
        packerName: user.name,
        packerAddressPublic: sources[0].packerAddressPublic,
        packerLicenseValidated: sources.every((s) => s.packerLicenseValidated),
        packerLicenseNo: sources.every((s) => s.packerLicenseValidated) ? sources[0].packerLicenseNo : undefined,
        storageTemperatureLog: null,
        labReportIds: Array.from(new Set(sources.flatMap((s) => s.labReportIds))),
        qualityGateStatus: 'pending-evidence',
        status: 'merged',
        isDemoData: sources.some((s) => s.isDemoData),
        createdAt: new Date().toISOString(),
      };

      for (const s of sources) {
        s.childBatchIds.push(merged.id);
        s.status = 'merged';
      }
      store.batches.unshift(merged);

      appendBatchEvent({
        batchId: merged.id,
        eventType: 'BATCH_MERGED',
        actorId: user.id,
        actorRole: user.role,
        summary: `Merged ${sources.map((s) => s.batchCode).join(' + ')} into ${merged.batchCode} (${totalWeight} kg).`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: { parentBatchIds: merged.parentBatchIds, totalWeight },
        isDemoData: merged.isDemoData,
      });

      res.status(201).json({ mergedBatch: merged });
    }
  );

  // --- Shared Processing Bookings ---
  app.post(
    '/api/bookings',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { facilityId, slotId, batchId, requestedType, estimatedKg, notes } = req.body as {
        facilityId?: string;
        slotId?: string;
        batchId?: string;
        requestedType?: 'processing-slot' | 'cluster-pickup';
        estimatedKg?: number;
        notes?: string;
      };
      const facility = store.facilities.find((f) => f.id === facilityId);
      if (!facility) {
        res.status(404).json({ error: 'Processing facility not found.' });
        return;
      }
      const slot = facility.availableSlots.find((s) => s.slotId === slotId);
      if (!slot) {
        res.status(404).json({ error: 'Selected slot does not exist.' });
        return;
      }
      const qty = Number(estimatedKg);
      if (!qty || qty <= 0 || slot.bookedKg + qty > slot.capacityKg) {
        res.status(400).json({
          error: `Insufficient slot capacity. Remaining: ${slot.capacityKg - slot.bookedKg} kg.`,
        });
        return;
      }
      const booking: ProcessingBooking = {
        id: `book-${Date.now()}`,
        facilityId: facility.id,
        facilityName: facility.name,
        slotId: slot.slotId,
        slotDate: slot.date,
        slotWindow: slot.windowLabel,
        beekeeperId: user.id,
        beekeeperName: user.name,
        batchId,
        requestedType: requestedType === 'cluster-pickup' ? 'cluster-pickup' : 'processing-slot',
        estimatedKg: qty,
        status: 'requested',
        notes: (notes || '').trim(),
        isDemoData: facility.isDemoData || user.isDemoData,
        createdAt: new Date().toISOString(),
      };
      slot.bookedKg += qty;
      store.bookings.unshift(booking);
      res.status(201).json({ booking });
    }
  );

  app.patch(
    '/api/bookings/:id',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const booking = store.bookings.find((b) => b.id === req.params.id);
      if (!booking) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      const { status } = req.body as { status?: ProcessingBooking['status'] };
      if (!status || !['requested', 'confirmed', 'completed', 'cancelled'].includes(status)) {
        res.status(400).json({ error: 'Invalid booking status.' });
        return;
      }
      if (user.role !== 'coordinator') {
        if (booking.beekeeperId !== user.id || status !== 'cancelled') {
          res.status(403).json({ error: 'Only coordinators can confirm or complete facility bookings.' });
          return;
        }
      }
      booking.status = status;
      res.json({ booking });
    }
  );

  // --- Marketplace Listings & Order Dispatch ---
  app.post(
    '/api/listings',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const { batchId, title, availableQuantityKg, askingPriceInrPerKg, pickupDeliveryArea } = req.body as {
        batchId?: string;
        title?: string;
        availableQuantityKg?: number;
        askingPriceInrPerKg?: number;
        pickupDeliveryArea?: string;
      };
      const batch = store.batches.find((b) => b.id === batchId);
      if (!batch) {
        res.status(404).json({ error: 'Batch not found.' });
        return;
      }
      if (user.role !== 'coordinator' && batch.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot list another beekeeper’s batch.' });
        return;
      }
      if (typeof availableQuantityKg !== 'number' || availableQuantityKg <= 0 || availableQuantityKg > batch.packedNetWeightKg) {
        res.status(400).json({ error: `Quantity must be between 0.5 and ${batch.packedNetWeightKg} kg.` });
        return;
      }
      if (typeof askingPriceInrPerKg !== 'number' || askingPriceInrPerKg <= 0) {
        res.status(400).json({ error: 'Enter a valid asking price in INR/kg.' });
        return;
      }
      const batchLabs = store.labReports.filter((r) => batch.labReportIds.includes(r.id));
      const evidenceSummary: string[] = [];
      if (batch.moistureMeasurement) {
        evidenceSummary.push(`Moisture ${batch.moistureMeasurement.valuePct}% (${batch.moistureMeasurement.instrumentType})`);
      }
      if (batch.coordinatorVerifiedBy) {
        evidenceSummary.push('Coordinator origin verified');
      }
      if (batchLabs.some((r) => r.verificationLevel === 'lab-verified')) {
        evidenceSummary.push('Lab report verified');
      }
      if (evidenceSummary.length === 0) {
        evidenceSummary.push('Beekeeper-entered harvest & batch record');
      }

      const listing: MarketplaceListing = {
        id: `list-${Date.now()}`,
        batchId: batch.id,
        batchCode: batch.batchCode,
        publicToken: batch.publicToken,
        beekeeperId: batch.beekeeperId,
        beekeeperDisplayName: user.name,
        title: (title || batch.productName).trim(),
        floralSourceReported: batch.floralSourceReported,
        floralSourceStatus: batch.floralSourceStatus,
        publicOriginArea: batch.publicOriginArea,
        availableQuantityKg,
        packSizeLabel: batch.packSizeLabel,
        askingPriceInrPerKg,
        priceSourceLabel: 'Seller-entered price',
        pickupDeliveryArea: (pickupDeliveryArea || batch.publicOriginArea).trim(),
        evidenceSummary,
        moisturePct: batch.moistureMeasurement?.valuePct,
        labVerified: batchLabs.some((r) => r.verificationLevel === 'lab-verified'),
        coordinatorVerified: Boolean(batch.coordinatorVerifiedBy),
        imageUrl: '/src/assets/images/honey_jar_wildflower_1796025239986.jpg',
        status: 'active',
        isDemoData: batch.isDemoData,
        createdAt: new Date().toISOString(),
      };
      batch.status = 'listed';
      store.listings.unshift(listing);
      appendBatchEvent({
        batchId: batch.id,
        eventType: 'LISTING_PUBLISHED',
        actorId: user.id,
        actorRole: user.role,
        summary: `Listed ${availableQuantityKg} kg at seller-entered price ₹${askingPriceInrPerKg}/kg.`,
        sourceEvidence: 'beekeeper-entered',
        payloadData: { listingId: listing.id, askingPriceInrPerKg },
        isDemoData: batch.isDemoData,
      });
      res.status(201).json({ listing });
    }
  );

  app.patch(
    '/api/orders/:id',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const user = req.authUser!;
      const order = store.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (user.role !== 'coordinator' && order.beekeeperId !== user.id) {
        res.status(403).json({ error: 'Cannot manage orders for another beekeeper.' });
        return;
      }
      const { status, dispatchNote } = req.body as {
        status?: PurchaseOrder['status'];
        dispatchNote?: string;
      };
      if (!status || !['accepted', 'rejected', 'dispatched', 'delivered'].includes(status)) {
        res.status(400).json({ error: 'Invalid order status transition.' });
        return;
      }
      order.status = status;
      if (dispatchNote) order.dispatchNote = dispatchNote.trim();
      if (status === 'dispatched') {
        order.dispatchedAt = new Date().toISOString();
        appendBatchEvent({
          batchId: order.batchId,
          eventType: 'ORDER_DISPATCHED',
          actorId: user.id,
          actorRole: user.role,
          summary: `Dispatched ${order.requestedKg} kg to ${order.deliveryArea}.`,
          sourceEvidence: 'beekeeper-entered',
          payloadData: { orderId: order.id, requestedKg: order.requestedKg },
          isDemoData: order.isDemoData,
        });
      }
      if (status === 'delivered') {
        order.deliveredAt = new Date().toISOString();
        appendBatchEvent({
          batchId: order.batchId,
          eventType: 'ORDER_DELIVERED',
          actorId: user.id,
          actorRole: user.role,
          summary: `Recorded delivery of ${order.requestedKg} kg in ${order.deliveryArea}.`,
          sourceEvidence: 'beekeeper-entered',
          payloadData: { orderId: order.id },
          isDemoData: order.isDemoData,
        });
      }
      res.json({ order });
    }
  );

  // --- Coordinator / Admin Protected Routes ---
  app.post('/api/coordinator/approve-beekeeper', auth.requireRole('coordinator'), (req: AuthenticatedRequest, res) => {
    const { userId, approved } = req.body as { userId?: string; approved?: boolean };
    const target = store.users.find((u) => u.id === userId && u.role === 'beekeeper');
    if (!target) {
      res.status(404).json({ error: 'Beekeeper user not found.' });
      return;
    }
    target.approved = Boolean(approved);
    store.appendAudit({
      actorId: req.authUser!.id,
      actorRole: 'coordinator',
      action: 'APPROVE_BEEKEEPER',
      targetId: target.id,
      detail: `Set approved=${target.approved}`,
      isDemoData: target.isDemoData,
    });
    res.json({ user: target });
  });

  app.post('/api/coordinator/verify-batch', auth.requireRole('coordinator'), (req: AuthenticatedRequest, res) => {
    const { batchId, verifyOrigin, validatePackerLicense, packerLicenseNo, bestBeforeDate } = req.body as {
      batchId?: string;
      verifyOrigin?: boolean;
      validatePackerLicense?: boolean;
      packerLicenseNo?: string;
      bestBeforeDate?: string;
    };
    const batch = store.batches.find((b) => b.id === batchId);
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }
    if (verifyOrigin) {
      batch.coordinatorVerifiedBy = req.authUser!.id;
      batch.coordinatorVerifiedAt = new Date().toISOString();
      if (batch.moistureMeasurement) {
        batch.moistureMeasurement.verificationLevel = 'coordinator-verified';
      }
    }
    if (validatePackerLicense !== undefined) {
      batch.packerLicenseValidated = Boolean(validatePackerLicense);
      if (packerLicenseNo) batch.packerLicenseNo = packerLicenseNo.trim();
      if (bestBeforeDate) batch.bestBeforeDate = bestBeforeDate;
    }
    const listing = store.listings.find((l) => l.batchId === batch.id);
    if (listing && verifyOrigin) {
      listing.coordinatorVerified = true;
      if (!listing.evidenceSummary.includes('Coordinator origin verified')) {
        listing.evidenceSummary.push('Coordinator origin verified');
      }
    }
    appendBatchEvent({
      batchId: batch.id,
      eventType: 'COORDINATOR_VERIFIED',
      actorId: req.authUser!.id,
      actorRole: 'coordinator',
      summary: `Coordinator verified origin/handling records for ${batch.batchCode}.`,
      sourceEvidence: 'coordinator-verified',
      payloadData: { packerLicenseValidated: batch.packerLicenseValidated },
      isDemoData: batch.isDemoData,
    });
    store.appendAudit({
      actorId: req.authUser!.id,
      actorRole: 'coordinator',
      action: 'VERIFY_BATCH',
      targetId: batch.id,
      detail: `Verified origin & packer status for ${batch.batchCode}`,
      isDemoData: batch.isDemoData,
    });
    res.json({ batch });
  });

  app.post('/api/coordinator/verify-lab', auth.requireRole('coordinator'), (req: AuthenticatedRequest, res) => {
    const { reportId, verificationLevel } = req.body as {
      reportId?: string;
      verificationLevel?: 'coordinator-verified' | 'lab-verified';
    };
    const report = store.labReports.find((r) => r.id === reportId);
    if (!report) {
      res.status(404).json({ error: 'Lab report not found.' });
      return;
    }
    report.verificationLevel = verificationLevel === 'lab-verified' ? 'lab-verified' : 'coordinator-verified';
    report.verifiedByCoordinatorId = req.authUser!.id;
    report.verifiedAt = new Date().toISOString();

    const listing = store.listings.find((l) => l.batchId === report.batchId);
    if (listing && report.verificationLevel === 'lab-verified') {
      listing.labVerified = true;
      if (!listing.evidenceSummary.includes('Lab report verified')) {
        listing.evidenceSummary.push('Lab report verified');
      }
    }
    appendBatchEvent({
      batchId: report.batchId,
      eventType: 'COORDINATOR_VERIFIED',
      actorId: req.authUser!.id,
      actorRole: 'coordinator',
      summary: `Lab report ${report.reportNumber} marked ${report.verificationLevel}.`,
      sourceEvidence: report.verificationLevel,
      payloadData: { reportId: report.id },
      isDemoData: report.isDemoData,
    });
    res.json({ report });
  });

  app.put('/api/coordinator/thresholds', auth.requireRole('coordinator'), (req: AuthenticatedRequest, res) => {
    const { maxMoisturePct, minReceivingTempC, maxReceivingTempC, policyNote } = req.body as {
      maxMoisturePct?: number;
      minReceivingTempC?: number;
      maxReceivingTempC?: number;
      policyNote?: string;
    };
    if (typeof maxMoisturePct !== 'number' || maxMoisturePct < 12 || maxMoisturePct > 28) {
      res.status(400).json({ error: 'maxMoisturePct must be between 12 and 28.' });
      return;
    }
    store.thresholds = {
      maxMoisturePct,
      minReceivingTempC: Number(minReceivingTempC ?? store.thresholds.minReceivingTempC),
      maxReceivingTempC: Number(maxReceivingTempC ?? store.thresholds.maxReceivingTempC),
      policyNote: (policyNote || store.thresholds.policyNote).trim(),
      updatedByUserId: req.authUser!.id,
      updatedAt: new Date().toISOString(),
    };
    for (const b of store.batches) {
      b.qualityGateStatus = evaluateBatchQualityGate(b.moistureMeasurement?.valuePct, store.thresholds);
    }
    store.appendAudit({
      actorId: req.authUser!.id,
      actorRole: 'coordinator',
      action: 'UPDATE_THRESHOLDS',
      targetId: 'quality-thresholds',
      detail: `Updated maxMoisturePct=${maxMoisturePct}%`,
      isDemoData: !store.isFirebaseConfigured(),
    });
    res.json({ thresholds: store.thresholds });
  });

  app.post('/api/facilities', auth.requireRole('coordinator'), (req: AuthenticatedRequest, res) => {
    const { name, publicArea, equipmentSummary, slotDate, slotWindow, capacityKg } = req.body as {
      name?: string;
      publicArea?: string;
      equipmentSummary?: string;
      slotDate?: string;
      slotWindow?: string;
      capacityKg?: number;
    };
    if (!name || !publicArea || !slotDate || !slotWindow || !capacityKg) {
      res.status(400).json({ error: 'Facility name, public area, slot date, window, and capacity are required.' });
      return;
    }
    const fac = {
      id: `fac-${Date.now()}`,
      name: name.trim(),
      publicArea: publicArea.trim(),
      equipmentSummary: (equipmentSummary || 'Standard extraction room').trim(),
      registeredByCoordinatorId: req.authUser!.id,
      availableSlots: [
        {
          slotId: `slot-${Date.now()}`,
          date: slotDate,
          windowLabel: slotWindow,
          capacityKg: Number(capacityKg),
          bookedKg: 0,
        },
      ],
      isDemoData: req.authUser!.isDemoData,
    };
    store.facilities.unshift(fac);
    res.status(201).json({ facility: fac });
  });

  // --- Multi-Agent Coordinator Dispatch & Integrity Ledger ---
  app.post(
    '/api/agents/run',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      const { agent, apiaryId, hiveId, batchId, publicArea, requiredKg, buyerDesiredArea, minKg, maxPriceInrPerKg, requireLabVerified } =
        req.body as Record<string, unknown>;
      const ctx = store.getAgentContext();
      let log;
      switch (agent) {
        case 'harvest':
          log = store.coordinator.runHarvestPlanningAgent({ apiaryId: String(apiaryId || ''), data: ctx });
          break;
        case 'care':
          log = store.coordinator.runHiveCareAgent({ hiveId: String(hiveId || ''), data: ctx });
          break;
        case 'quality':
          log = store.coordinator.runQualityHandlingAgent({ batchId: String(batchId || ''), data: ctx });
          break;
        case 'logistics':
          log = store.coordinator.runClusterLogisticsAgent({
            publicArea: publicArea ? String(publicArea) : undefined,
            requiredKg: Number(requiredKg || 10),
            data: ctx,
          });
          break;
        case 'buyer':
          log = store.coordinator.runBuyerMatchingAgent({
            buyerDesiredArea: buyerDesiredArea ? String(buyerDesiredArea) : undefined,
            minKg: minKg ? Number(minKg) : undefined,
            maxPriceInrPerKg: maxPriceInrPerKg ? Number(maxPriceInrPerKg) : undefined,
            requireLabVerified: Boolean(requireLabVerified),
            data: ctx,
          });
          break;
        case 'traceability':
          log = store.coordinator.runTraceabilityAgent({ batchId: String(batchId || ''), data: ctx });
          break;
        default:
          res.status(400).json({ error: 'Unknown agent identifier.' });
          return;
      }
      store.agentLogs.unshift(log);
      res.status(201).json({ log });
    }
  );

  app.get('/api/ledger/verify/:batchId', (req, res) => {
    const batch = store.batches.find((b) => b.id === req.params.batchId);
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }
    const events = store.traceEvents.filter((e) => e.batchId === batch.id);
    const result = verifyTraceChain(events);
    res.json({
      batchId: batch.id,
      batchCode: batch.batchCode,
      ...result,
      events: [...events].sort((a, b) => a.sequence - b.sequence),
    });
  });

  // Demo-only tamper simulation (requires Demo mode and explicit warning confirmation)
  app.post(
    '/api/demo/tamper',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      if (store.isFirebaseConfigured()) {
        res.status(403).json({ error: 'Demo tamper test is strictly disabled in production Firebase mode.' });
        return;
      }
      const { batchId, confirmDemoWarning } = req.body as {
        batchId?: string;
        confirmDemoWarning?: boolean;
      };
      if (!confirmDemoWarning) {
        res.status(400).json({ error: 'Explicit demo tamper warning confirmation is required.' });
        return;
      }
      const events = store.traceEvents.filter((e) => e.batchId === batchId && e.isDemoData);
      if (events.length === 0) {
        res.status(404).json({ error: 'No demo ledger events found for this batch.' });
        return;
      }
      const target = events[0];
      target.summary = `${target.summary} [DEMO-TAMPERED WEIGHT: 999 kg]`;
      store.appendAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'DEMO_LEDGER_TAMPER_TEST',
        targetId: target.id,
        detail: `Simulated post-entry alteration on demo event ${target.id} to test SHA-256 detection.`,
        isDemoData: true,
      });
      res.json({
        tamperedEventId: target.id,
        verification: verifyTraceChain(events),
      });
    }
  );

  app.post(
    '/api/demo/reset',
    auth.requireRole('beekeeper', 'coordinator'),
    (req: AuthenticatedRequest, res) => {
      if (store.isFirebaseConfigured()) {
        res.status(403).json({ error: 'Demo reset is only available in Demo Preview mode.' });
        return;
      }
      store.seedDemoData();
      store.appendAudit({
        actorId: req.authUser!.id,
        actorRole: req.authUser!.role,
        action: 'DEMO_DATA_RESET',
        targetId: 'all',
        detail: 'Restored sample fictional DEMO dataset.',
        isDemoData: true,
      });
      res.json({ ok: true });
    }
  );

  return { app, store };
}

async function startServer() {
  const { app } = createApp();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Honey Chain server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    console.error('Failed to start Honey Chain server:', err);
    process.exit(1);
  });
}
