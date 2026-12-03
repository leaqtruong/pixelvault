import { useEffect, useState } from 'react';
import { api } from '../api.js';

export function AdminAudit() {
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/admin/auditlogs').then((d) => setRows(d.logs || [])).catch((e) => setErr(e.message));
  }, []);
  if (err) return <p className="err">{err}</p>;
  return (<>
    <h3>Audit trail</h3>
    {!rows.length && <p className="muted">No privileged actions recorded yet.</p>}
    {rows.length > 0 && (
      <table className="ptable">
        <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
        <tbody>{rows.map((l) => (
          <tr key={l._id}>
            <td className="t-genre">{new Date(l.createdAt).toLocaleString()}</td>
            <td className="t-name">@{l.actor?.username || 'system'}</td>
            <td className="t-genre">{l.action}</td>
            <td className="t-genre">{l.entity}{l.entityId ? ` · ${String(l.entityId).slice(-6)}` : ''}</td>
            <td className="t-genre">{Object.keys(l.meta || {}).length ? JSON.stringify(l.meta).slice(0, 120) : '—'}</td>
          </tr>
        ))}</tbody>
      </table>
    )}
  </>);
}
