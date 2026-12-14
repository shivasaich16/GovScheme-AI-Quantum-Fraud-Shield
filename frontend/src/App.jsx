
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Activity,
  Atom,
  Brain,
  Cpu,
  PlusCircle,
  Radio,
  Sparkles,
} from 'lucide-react';

import OverviewTab from './components/OverviewTab.jsx';
import AuditSandboxTab from './components/AuditSandboxTab.jsx';
import AiLabTab from './components/AiLabTab.jsx';
import QuantumLabTab from './components/QuantumLabTab.jsx';
import BitMemoryTab from './components/BitMemoryTab.jsx';

// Production backend URL is supplied through VITE_API_URL.
// If empty, the local Vite proxy is used.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const apiUrl = (path) => `${API_BASE}${path}`;

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [records, setRecords] = useState([]);
  const [bitStats, setBitStats] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [autoStream, setAutoStream] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState('');

  const wsRef = useRef(null);

  // Load dashboard data
  const loadAll = useCallback(async () => {
    try {
      const [appsRes, bitsRes, telRes] = await Promise.all([
        fetch(apiUrl('/api/applications?limit=200')),
        fetch(apiUrl('/api/storage/bits')),
        fetch(apiUrl('/api/models/telemetry')),
      ]);

      if (!appsRes.ok) {
        throw new Error(`Applications API failed: HTTP ${appsRes.status}`);
      }

      if (!bitsRes.ok) {
        throw new Error(`Storage API failed: HTTP ${bitsRes.status}`);
      }

      if (!telRes.ok) {
        throw new Error(`Telemetry API failed: HTTP ${telRes.status}`);
      }

      const [appsJson, bitsJson, telJson] = await Promise.all([
        appsRes.json(),
        bitsRes.json(),
        telRes.json(),
      ]);

      const loadedRecords = Array.isArray(appsJson.records)
        ? appsJson.records
        : [];

      setRecords(loadedRecords);
      setSelectedRecord((prev) => {
        if (!prev) return loadedRecords[0] || null;

        return loadedRecords.find((r) => r.appId === prev.appId) || loadedRecords[0] || null;
      });

      setBitStats(bitsJson);
      setTelemetry(telJson);

      setBanner('');
      console.log('[Dashboard] Loaded records:', loadedRecords.length);
    } catch (err) {
      console.error('[Dashboard] Loading failed:', err);
      setBanner(`Backend connection notice: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // WebSocket connection
  useEffect(() => {
    let isActive = true;

    const wsProto =
      window.location.protocol === 'https:' ? 'wss' : 'ws';

    const wsBase = API_BASE
      ? API_BASE.replace(/^http/, 'ws')
      : `${wsProto}://${window.location.hostname}:4000`;

    const ws = new WebSocket(wsBase);
    wsRef.current = ws;

    ws.onopen = () => {
      if (isActive) {
        setWsConnected(true);
        console.log('[WebSocket] Connected:', wsBase);
      }
    };

    ws.onclose = (event) => {
      if (isActive) {
        setWsConnected(false);
        console.log(
          '[WebSocket] Disconnected:',
          event.code,
          event.reason
        );
      }
    };

    ws.onerror = (error) => {
      if (isActive) {
        setWsConnected(false);
        console.error('[WebSocket] Connection error:', error);
      }
    };

    ws.onmessage = (evt) => {
      if (!isActive) return;

      try {
        const msg = JSON.parse(evt.data);

        if (msg.type === 'NEW_APPLICATION') {
          const newRec = msg.payload.record;

          setRecords((prev) => [
            newRec,
            ...prev.filter((r) => r.appId !== newRec.appId),
          ]);

          setSelectedRecord(newRec);

          if (msg.payload.bitStats) {
            setBitStats(msg.payload.bitStats);
          }
        }

        else if (msg.type === 'CASE_UPDATED') {
          const upd = msg.payload.record;

          setRecords((prev) =>
            prev.map((r) => (r.appId === upd.appId ? upd : r))
          );

          setSelectedRecord((prev) =>
            prev?.appId === upd.appId ? upd : prev
          );

          if (msg.payload.bitStats) {
            setBitStats(msg.payload.bitStats);
          }

          if (msg.payload.rlFeedbackResult?.telemetry) {
            setTelemetry((prev) => ({
              ...(prev || {}),
              rl_agent: msg.payload.rlFeedbackResult.telemetry,
            }));
          }
        }

        else if (msg.type === 'SEED_COMPLETE') {
          loadAll();
        }
      } catch (err) {
        console.error('[WebSocket] Invalid message:', err);
      }
    };

    return () => {
      isActive = false;

      ws.onopen = null;
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;

      if (ws.readyState === WebSocket.CONNECTING) {
        ws.addEventListener(
          'open',
          () => ws.close(1000, 'React component cleanup'),
          { once: true }
        );
      } else if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'React component cleanup');
      }

      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  }, [loadAll]);

  // Simulate a new welfare application
  const handleSimulate = useCallback(async (scenario = null) => {
    setBusy(true);
    setBanner('');

    try {
      const res = await fetch(apiUrl('/api/applications/simulate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ scenario }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || `HTTP ${res.status}`);
      }

      const data = await res.json();

      setBanner(
        `Live audited ${data.record.application.applicant_name} (${data.record.analysis.risk_tier} ${data.record.analysis.risk_percent}%) & stored in ${data.record.bitStorageMeta.totalBits} bits.`
      );

      await loadAll();
    } catch (err) {
      setBanner(`Simulation error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }, [loadAll]);

  // Automatic live application stream
  useEffect(() => {
    if (!autoStream) return undefined;

    const timer = setInterval(() => {
      handleSimulate(null);
    }, 4500);

    return () => clearInterval(timer);
  }, [autoStream, handleSimulate]);

  // Submit a welfare application for analysis
  const handleSubmitApplication = async (payload) => {
    setBusy(true);
    setBanner('');

    try {
      const res = await fetch(apiUrl('/api/applications/analyze'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || `HTTP ${res.status}`);
      }

      const data = await res.json();

      setSelectedRecord(data.record);
      setActiveTab('overview');

      setBanner(
        `Audited ${data.record.application.applicant_name}: ${data.record.analysis.risk_tier} (${data.record.analysis.risk_percent}%) — Qiskit top state |${data.record.bitStorageMeta.qiskitTopState4b}⟩.`
      );

      await loadAll();
    } catch (err) {
      setBanner(`Analysis error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  // Review an application
  const handleReview = async (appId, reviewStatus, officialVerdict) => {
    setBusy(true);
    setBanner('');

    try {
      const res = await fetch(
        apiUrl(`/api/applications/${encodeURIComponent(appId)}/review`),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            reviewStatus,
            officialVerdict,
            reviewedBy: 'District Welfare Auditor',
          }),
        }
      );

      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || `HTTP ${res.status}`);
      }

      const data = await res.json();

      setBanner(
        `Case ${appId} marked ${reviewStatus}. RL Q-Agent updated online (reward ${data.rlFeedbackResult?.update?.reward ?? 0}).`
      );

      await loadAll();
    } catch (err) {
      setBanner(`Review update failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <ShieldCheck size={24} />
          </div>

          <div>
            <h1>GovScheme AI + Quantum Fraud Shield</h1>

            <p>
              React &bull; Node.js WebSockets &bull; Bit-Packed MongoDB
              &bull; FastAPI (ML, NLP, CNN, RNN, RL)
              &bull; Live Qiskit Simulator
            </p>
          </div>
        </div>

        <div className="top-actions">
          <span className={`pill ${wsConnected ? 'live' : 'offline'}`}>
            <span className="dot" />
            {wsConnected ? 'WebSocket Live' : 'Reconnecting'}
          </span>

          <button
            className={`btn ${autoStream ? 'danger' : ''}`}
            onClick={() => setAutoStream((v) => !v)}
          >
            <Radio size={15} />
            {autoStream ? 'Stop Live Stream' : 'Start Live Stream'}
          </button>

          <button
            className="btn primary"
            disabled={busy}
            onClick={() => handleSimulate(null)}
          >
            <Sparkles size={15} />
            Simulate Live Claim
          </button>
        </div>
      </header>

      {banner && (
        <div
          className="card"
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderColor: 'rgba(34, 211, 238, 0.45)',
            fontSize: '0.84rem',
            color: '#a5f3fc',
          }}
        >
          {banner}
        </div>
      )}

      <nav className="nav-tabs">
        <button
          className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Activity size={16} />
          Live Fraud Dashboard ({records.length})
        </button>

        <button
          className={`tab-btn ${activeTab === 'sandbox' ? 'active' : ''}`}
          onClick={() => setActiveTab('sandbox')}
        >
          <PlusCircle size={16} />
          Submit & Audit Claim
        </button>

        <button
          className={`tab-btn ${activeTab === 'ailab' ? 'active' : ''}`}
          onClick={() => setActiveTab('ailab')}
        >
          <Brain size={16} />
          AI / DL (CNN, RNN) & RL Lab
        </button>

        <button
          className={`tab-btn ${activeTab === 'quantum' ? 'active' : ''}`}
          onClick={() => setActiveTab('quantum')}
        >
          <Atom size={16} />
          Live Qiskit Quantum Lab
        </button>

        <button
          className={`tab-btn ${activeTab === 'bitdb' ? 'active' : ''}`}
          onClick={() => setActiveTab('bitdb')}
        >
          <Cpu size={16} />
          Bit-Level MongoDB ({(bitStats?.totalBitsAllocated || 0).toLocaleString()} bits)
        </button>
      </nav>

      {activeTab === 'overview' && (
        <OverviewTab
          records={records}
          bitStats={bitStats}
          selectedRecord={selectedRecord}
          onSelectRecord={setSelectedRecord}
          onReview={handleReview}
          onSimulate={handleSimulate}
          busy={busy}
        />
      )}

      {activeTab === 'sandbox' && (
        <AuditSandboxTab
          onSubmitApplication={handleSubmitApplication}
          busy={busy}
        />
      )}

      {activeTab === 'ailab' && (
        <AiLabTab
          telemetry={telemetry}
          selectedRecord={selectedRecord}
        />
      )}

      {activeTab === 'quantum' && (
        <QuantumLabTab selectedRecord={selectedRecord} />
      )}

      {activeTab === 'bitdb' && (
        <BitMemoryTab bitStats={bitStats} />
      )}
    </div>
  );
}
