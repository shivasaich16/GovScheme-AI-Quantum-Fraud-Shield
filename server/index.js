import './loadEnv.js';

/**
 * Real-Time Node.js + Express + WebSocket + Bit-Packed MongoDB Gateway
 */

import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';

import {
  connectMongo,
  getBitCollection,
  getDbInfo,
  closeMongo
} from './db.js';

import {
  encodeRecordToBits,
  decodeBitsToRecord,
  extractBitString
} from './bitStorage.js';

const PORT = Number(process.env.PORT || 4000);
const AI_ENGINE_URL =
  process.env.AI_ENGINE_URL || 'http://127.0.0.1:8000';

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// ==========================================
// ROOT ROUTE - FIXES CANNOT GET /
// ==========================================

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'GovScheme AI + Quantum Fraud Shield API is running!',
    server: 'Node.js + Express + WebSocket',
    database: getDbInfo(),
    port: PORT,
    endpoints: [
      '/',
      '/api/health',
      '/api/applications',
      '/api/storage/bits',
      '/api/models/telemetry'
    ]
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// ==========================================
// WEBSOCKET BROADCAST
// ==========================================

function broadcast(eventType, payload) {
  const msg = JSON.stringify({
    type: eventType,
    payload,
    timestamp: new Date().toISOString()
  });

  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(
    JSON.stringify({
      type: 'CONNECTED',
      payload: {
        db: getDbInfo(),
        aiEngineUrl: AI_ENGINE_URL
      },
      timestamp: new Date().toISOString()
    })
  );
});

// ==========================================
// AI ENGINE CONNECTION
// ==========================================

async function callAiEngine(endpoint, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json'
    }
  };

  if (body !== null) {
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(`${AI_ENGINE_URL}${endpoint}`, opts);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `AI Engine ${endpoint} failed (${res.status}): ${text}`
    );
  }

  return res.json();
}

// ==========================================
// GET APPLICATION RECORDS
// ==========================================

async function getDecodedApplications(limit = 150) {
  const docs = await getBitCollection()
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((d) => decodeBitsToRecord(d));
}

// ==========================================
// ANALYZE AND PERSIST APPLICATION
// ==========================================

async function analyzeAndPersist(application, meta = {}) {
  const existing = await getDecodedApplications(100);

  const existingSummary = existing.map((r) => ({
    applicant_name: r.application.applicant_name,
    national_id: r.application.national_id,
    bank_account: r.application.bank_account,
    document_text: r.application.document_text
  }));

  const pendingQueue = existing.filter(
    (r) => r.reviewStatus === 'PENDING'
  ).length;

  const analysis = await callAiEngine('/analyze', 'POST', {
    application,
    existing_records: existingSummary,
    pending_queue: pendingQueue
  });

  const appId =
    meta.appId ||
    `APP-${Date.now().toString(36).toUpperCase()}-${Math.floor(
      Math.random() * 900 + 100
    )}`;

  const fullRecord = {
    appId,
    createdAt: meta.createdAt || new Date().toISOString(),
    reviewStatus: 'PENDING',
    reviewedBy: null,
    reviewedAt: null,
    groundTruthFraud: meta.groundTruthFraud ?? null,
    scenarioType: meta.scenarioType ?? null,
    application,
    analysis
  };

  const bitDoc = encodeRecordToBits(fullRecord);

  await getBitCollection().insertOne(bitDoc);

  // Decode back from bit-packed storage
  const decoded = decodeBitsToRecord(bitDoc);

  return decoded;
}

// ==========================================
// BIT STORAGE STATISTICS
// ==========================================

async function computeBitStorageStats() {
  const docs = await getBitCollection()
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  let totalBits = 0;
  let fixedHeaderBits = 0;
  let payloadBits = 0;
  let rawEquivalentBits = 0;
  let parityFailures = 0;

  const records = docs.map((d) => {
    totalBits += d.bitLength;
    fixedHeaderBits += d.fixedHeaderBits;
    payloadBits += d.payloadBits;
    rawEquivalentBits += d.rawEquivalentBits;

    const decoded = decodeBitsToRecord(d);

    if (!decoded.bitStorageMeta.parityValid) {
      parityFailures += 1;
    }

    return {
      appId: d.appId,
      applicantName: decoded.application.applicant_name,
      schemeCode: decoded.application.scheme_code,
      bitLength: d.bitLength,
      fixedHeaderBits: d.fixedHeaderBits,
      payloadBits: d.payloadBits,
      rawEquivalentBits: d.rawEquivalentBits,
      bitEfficiencyRatio: d.bitEfficiencyRatio,
      parityValid: decoded.bitStorageMeta.parityValid,
      flagsBitmask8b: decoded.bitStorageMeta.flagsBitmask8b,
      qiskitTopState4b: decoded.bitStorageMeta.qiskitTopState4b,
      bitPreview: extractBitString(
        d.packedBitWords,
        d.bitLength,
        256
      ),
      bitSchema: d.bitSchema
    };
  });

  const savedBits = Math.max(
    0,
    rawEquivalentBits - totalBits
  );

  return {
    dbInfo: getDbInfo(),
    recordCount: docs.length,
    totalBitsAllocated: totalBits,
    totalKibibits: Number((totalBits / 1024).toFixed(3)),
    totalMegabits: Number(
      (totalBits / (1024 * 1024)).toFixed(5)
    ),
    fixedHeaderBitsTotal: fixedHeaderBits,
    payloadBitsTotal: payloadBits,
    rawJsonEquivalentBits: rawEquivalentBits,
    bitsSavedByBitPacking: savedBits,
    compressionGainPercent:
      rawEquivalentBits > 0
        ? Number(
            ((savedBits / rawEquivalentBits) * 100).toFixed(2)
          )
        : 0,
    avgBitsPerRecord:
      docs.length > 0
        ? Math.round(totalBits / docs.length)
        : 0,
    parityFailures,
    records: records.slice(0, 25)
  };
}

// ==========================================
// API: HEALTH CHECK
// ==========================================

app.get('/api/health', async (_req, res) => {
  try {
    const aiHealth = await callAiEngine('/health');
    const count = await getBitCollection().countDocuments();

    res.json({
      status: 'online',
      serverPort: PORT,
      db: {
        ...getDbInfo(),
        recordCount: count
      },
      aiEngine: aiHealth
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      error: err.message,
      db: getDbInfo()
    });
  }
});

// ==========================================
// API: GET APPLICATIONS
// ==========================================

app.get('/api/applications', async (req, res) => {
  try {
    const limit = Math.min(
      200,
      Number(req.query.limit || 100)
    );

    const records = await getDecodedApplications(limit);

    res.json({
      count: records.length,
      records
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// API: ANALYZE APPLICATION
// ==========================================

app.post('/api/applications/analyze', async (req, res) => {
  try {
    const decoded = await analyzeAndPersist(
      req.body.application || req.body
    );

    const bitStats = await computeBitStorageStats();

    broadcast('NEW_APPLICATION', {
      record: decoded,
      bitStats
    });

    res.status(201).json({
      record: decoded,
      bitStats
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// API: SIMULATE FRAUD CLAIM
// ==========================================

app.post('/api/applications/simulate', async (req, res) => {
  try {
    const scenario = req.body?.scenario || null;

    const sim = await callAiEngine(
      '/simulate/generate',
      'POST',
      { scenario }
    );

    const decoded = await analyzeAndPersist(
      sim.application,
      {
        groundTruthFraud: sim.ground_truth_is_fraud,
        scenarioType: sim.scenario_type
      }
    );

    const bitStats = await computeBitStorageStats();

    broadcast('NEW_APPLICATION', {
      record: decoded,
      bitStats
    });

    res.status(201).json({
      record: decoded,
      bitStats
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// API: REVIEW APPLICATION
// ==========================================

app.post('/api/applications/:appId/review', async (req, res) => {
  try {
    const { appId } = req.params;

    const {
      reviewStatus,
      officialVerdict,
      reviewedBy
    } = req.body;

    const doc = await getBitCollection().findOne({ appId });

    if (!doc) {
      return res.status(404).json({
        error: 'Application not found in Bit-MongoDB'
      });
    }

    const decoded = decodeBitsToRecord(doc);

    decoded.reviewStatus =
      reviewStatus ||
      (
        officialVerdict === 'FRAUD_CONFIRMED'
          ? 'FLAGGED_FRAUD'
          : 'APPROVED'
      );

    decoded.reviewedBy =
      reviewedBy || 'Senior Audit Officer';

    decoded.reviewedAt = new Date().toISOString();

    // Update Reinforcement Learning Agent
    let rlFeedbackResult = null;

    if (
      officialVerdict === 'FRAUD_CONFIRMED' ||
      officialVerdict === 'LEGIT_CONFIRMED'
    ) {
      rlFeedbackResult = await callAiEngine(
        '/rl/feedback',
        'POST',
        {
          state_id:
            decoded.analysis.rl_decision?.state_id ?? 0,
          action_index:
            decoded.analysis.rl_decision?.action_index ?? 1,
          official_verdict: officialVerdict
        }
      );
    }

    // Re-encode into bit storage
    const reEncoded = encodeRecordToBits(decoded);

    await getBitCollection().replaceOne(
      { appId },
      reEncoded
    );

    const updated = decodeBitsToRecord(reEncoded);

    const bitStats = await computeBitStorageStats();

    broadcast('CASE_UPDATED', {
      record: updated,
      rlFeedbackResult,
      bitStats
    });

    res.json({
      record: updated,
      rlFeedbackResult,
      bitStats
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// API: BIT STORAGE STATISTICS
// ==========================================

app.get('/api/storage/bits', async (_req, res) => {
  try {
    const stats = await computeBitStorageStats();

    res.json(stats);
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// API: MODEL TELEMETRY
// ==========================================

app.get('/api/models/telemetry', async (_req, res) => {
  try {
    const telemetry = await callAiEngine('/models/metrics');

    res.json(telemetry);
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

// ==========================================
// WAIT FOR AI ENGINE
// ==========================================

async function waitForAiEngine(
  retries = 25,
  delayMs = 1000
) {
  for (let i = 0; i < retries; i++) {
    try {
      const h = await callAiEngine('/health');

      if (h.status === 'online') {
        return true;
      }
    } catch {
      // Waiting for FastAPI boot
    }

    await new Promise((r) => setTimeout(r, delayMs));
  }

  return false;
}

// ==========================================
// SEED INITIAL APPLICATION RECORDS
// ==========================================

async function seedInitialRecords() {
  const existingCount =
    await getBitCollection().countDocuments();

  if (existingCount >= 10) {
    return;
  }

  const scenarios = [
    'legit',
    'income_fraud',
    'legit',
    'duplicate',
    'forged_doc',
    'legit',
    'tx_spike',
    'legit',
    'income_fraud',
    'legit',
    'forged_doc',
    'duplicate'
  ];

  const aiReady = await waitForAiEngine(30, 1000);

  if (!aiReady) {
    console.warn(
      '[Seed] AI engine not reachable yet; skipping initial seed.'
    );
    return;
  }

  for (const sc of scenarios) {
    try {
      const sim = await callAiEngine(
        '/simulate/generate',
        'POST',
        { scenario: sc }
      );

      await analyzeAndPersist(sim.application, {
        groundTruthFraud: sim.ground_truth_is_fraud,
        scenarioType: sim.scenario_type
      });
    } catch (err) {
      console.error('[Seed] error:', err.message);
    }
  }

  console.log(
    '[Seed] Seeded initial bit-packed welfare applications into MongoDB.'
  );

  const bitStats = await computeBitStorageStats();

  broadcast('SEED_COMPLETE', {
    bitStats
  });
}

// ==========================================
// START SERVER
// ==========================================

async function start() {
  const { connectionMode } = await connectMongo();

  console.log(
    `[MongoDB] Connected (${connectionMode}) with Bit-Level Storage Engine.`
  );

  server.listen(PORT, () => {
    console.log(
      `[Server] Node.js + WebSocket Gateway running on http://localhost:${PORT}`
    );

    seedInitialRecords().catch((err) => {
      console.error('[Seed] Unexpected seeding failure:', err);
    });
  });
}

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

process.on('SIGINT', async () => {
  await closeMongo();
  process.exit(0);
});

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
