import { useEffect, useState, useCallback } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '';

function getStateTone(state, fault) {
  if (fault || /unknown|stopped/i.test(state)) return 'err';
  if (/obstacle|turning/i.test(state)) return 'warn';
  return 'ok';
}

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString();
}

function formatDistance(d) {
  if (d === null || d === undefined) return '—';
  return d >= 900 ? '> 400 cm' : `${d} cm`;
}

export default function App() {
  const [health, setHealth] = useState({ status: 'checking', database: 'disconnected' });
  const [latest, setLatest] = useState({
    trolleyId: 'TROLLEY_001',
    department: 'Starting Point',
    state: 'Waiting for Trolley',
    rfidUid: '',
    direction: 'STRAIGHT',
    fault: false,
    distance: null,
    timestamp: null,
  });
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({
    totalEvents: 0,
    obstacleCount: 0,
    faultCount: 0,
    departmentVisits: [],
  });
  const [deptFilter, setDeptFilter] = useState('All');

  const fetchAll = useCallback(async () => {
    try {
      const [hRes, lRes, logsRes, sRes] = await Promise.all([
        fetch(`${API_BASE}/api/health`),
        fetch(`${API_BASE}/api/status/latest`),
        fetch(`${API_BASE}/api/logs?department=${encodeURIComponent(deptFilter)}&limit=50`),
        fetch(`${API_BASE}/api/stats`),
      ]);

      if (hRes.ok) setHealth(await hRes.json());
      if (lRes.ok) setLatest(await lRes.json());
      if (logsRes.ok) setLogs(await logsRes.json());
      if (sRes.ok) setStats(await sRes.json());
    } catch {
      setHealth({ status: 'offline', database: 'disconnected' });
    }
  }, [deptFilter]);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 1500);
    return () => clearInterval(id);
  }, [fetchAll]);

  const handleClearLogs = async () => {
    if (!window.confirm('Clear all trolley logs from MongoDB?')) return;
    await fetch(`${API_BASE}/api/logs`, { method: 'DELETE' });
    fetchAll();
  };

  const stateTone = getStateTone(latest.state, latest.fault);
  const dbOnline = health.status === 'ok' && health.database === 'connected';

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1 className="title">Sewing Line Trolley Monitor</h1>
          <p className="subtitle">
            ESP32 Automated Material Transport ({latest.trolleyId || 'TROLLEY_001'}) — Live MongoDB Dashboard
          </p>
        </div>
        <div className="header-actions">
          <span className="pill">
            <span className={`dot ${dbOnline ? 'ok' : 'err'}`} />
            {dbOnline ? 'Backend & MongoDB Connected' : 'Backend / DB Disconnected'}
          </span>
          <button className="btn danger" onClick={handleClearLogs}>
            Clear Logs
          </button>
        </div>
      </header>

      <section className="grid-4">
        <div className="card">
          <div className="card-label">Current Department</div>
          <div className="card-value">{latest.department}</div>
        </div>
        <div className="card">
          <div className="card-label">Trolley State</div>
          <div className={`card-value ${stateTone}`}>{latest.state}</div>
        </div>
        <div className="card">
          <div className="card-label">Direction &amp; Distance</div>
          <div className="card-value" style={{ fontSize: 18 }}>
            {latest.direction || 'STRAIGHT'} · {formatDistance(latest.distance)}
          </div>
        </div>
        <div className="card">
          <div className="card-label">Last RFID UID</div>
          <div className="card-value mono">{latest.rfidUid || 'None'}</div>
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <div className="card-label">Session Summary</div>
          <div className="stats-row">
            <div className="stat-box">
              <div className="card-label">Total Events</div>
              <div className="stat-num">{stats.totalEvents}</div>
            </div>
            <div className="stat-box">
              <div className="card-label">Obstacles</div>
              <div className="stat-num" style={{ color: 'var(--amber)' }}>
                {stats.obstacleCount}
              </div>
            </div>
            <div className="stat-box">
              <div className="card-label">RFID Faults</div>
              <div className="stat-num" style={{ color: 'var(--red)' }}>
                {stats.faultCount}
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-label">Department Checkpoints Reached</div>
          {stats.departmentVisits.length === 0 ? (
            <div className="empty" style={{ padding: '14px 0' }}>
              No department checkpoints recorded yet.
            </div>
          ) : (
            <div className="dept-list">
              {stats.departmentVisits.map((item) => (
                <div className="dept-item" key={item.department}>
                  <span>{item.department}</span>
                  <strong>{item.visits}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="table-header">
          <div className="card-label" style={{ marginBottom: 0 }}>
            Event History (MongoDB) — Last Update: {formatTime(latest.timestamp)}
          </div>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="All">All Departments</option>
            <option value="Starting Point">Starting Point</option>
            <option value="Cutting">Cutting</option>
            <option value="Stitching">Stitching</option>
            <option value="Finishing">Finishing</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Trolley</th>
                <th>Department</th>
                <th>State</th>
                <th>Direction</th>
                <th>Distance</th>
                <th>RFID UID</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan="8" className="empty">
                    No events logged yet. Waiting for ESP32 updates...
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const tone = getStateTone(log.state, log.fault);
                  return (
                    <tr key={log._id}>
                      <td>{formatTime(log.timestamp)}</td>
                      <td className="mono">{log.trolleyId || 'TROLLEY_001'}</td>
                      <td>{log.department}</td>
                      <td>{log.state}</td>
                      <td>{log.direction || '—'}</td>
                      <td>{formatDistance(log.distance)}</td>
                      <td className="mono">{log.rfidUid || '—'}</td>
                      <td>
                        <span className={`badge ${tone}`}>
                          {log.fault ? 'FAULT' : tone === 'warn' ? 'ALERT' : 'OK'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
