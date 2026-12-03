import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useToast, ImageUpload } from '../components.jsx';

export function Community() {
  const [d, setD] = useState(null);
  const [board, setBoard] = useState('');
  useEffect(() => {
    api('/community' + (board ? '?board=' + encodeURIComponent(board) : ''))
      .then(setD).catch(() => setD({ posts: [], boards: [] }));
  }, [board]);
  if (!d) return <p className="muted">Loading…</p>;
  return (<><h1>Community</h1>
    {(d.boards || []).length > 0 && (
      <div className="chips" style={{ marginBottom: 12 }}>
        {(d.boards || []).map((b) => (
          <button key={b.slug} className={'chip' + (board === b.slug ? ' on' : '')}
            onClick={() => setBoard(board === b.slug ? '' : b.slug)}>
            {b.name}{b.postCount ? ` (${b.postCount})` : ''}
          </button>
        ))}
      </div>
    )}
    {(d.posts || []).map((p) => <Link key={p._id} className="thread" to={`/community/p/${p._id}`}><b>{p.title}</b><span>@{p.author?.username} · {(p.replies || []).length} replies</span></Link>)}
    <p><Link className="ghost-btn" to="/community/new">+ New post</Link></p></>);
}
