import { useEffect, useState } from 'react';
import { api } from '../api.js';

export function AdminMedia() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/admin/media').then((d) => { setRows(d.media || []); setTotal(d.total || 0); }).catch((e) => setErr(e.message));
  }, []);
  if (err) return <p className="err">{err}</p>;
  return (<>
    <h3>Media assets · {total}</h3>
    {!rows.length && <p className="muted">No media indexed yet.</p>}
    <div className="card-grid">
      {rows.map((m) => (
        <div key={m._id} className="gcard">
          {m.url ? <img src={m.url} loading="lazy" alt="" /> : <div className="empty"><p className="tiny">GridFS asset</p></div>}
          <div className="gmeta">
            <b className="tiny">{m.kind || 'image'}</b>
            <span className="tiny">{m.refId || m.gridFsId || '—'}</span>
            <span className="tiny">{m.contentType || ''} {m.length ? `· ${Math.round(m.length / 1024)} KB` : ''}</span>
          </div>
        </div>
      ))}
    </div>
  </>);
}
