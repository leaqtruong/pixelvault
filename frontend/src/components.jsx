import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useEffect, useState, createContext, useContext, useRef } from 'react';
import { api, priceOf } from './api.js';
import { BUILD } from './version.js';

const IMG_FALLBACK = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="616" height="353" viewBox="0 0 616 353">' +
  '<rect width="616" height="353" fill="#10151f"/>' +
  '<rect x="1" y="1" width="614" height="351" fill="none" stroke="#2a3446" stroke-width="2"/>' +
  '<text x="308" y="184" fill="#f0a23c" font-family="monospace" font-size="22" font-weight="700" text-anchor="middle" letter-spacing="4">PIXELVAULT</text>' +
  '<text x="308" y="214" fill="#7f8ca3" font-family="monospace" font-size="12" text-anchor="middle" letter-spacing="2">IMAGE UNAVAILABLE</text>' +
  '</svg>'
);

function imgFallback(e) {
  const el = e.currentTarget;
  if (el.dataset.fallback) return;
  el.dataset.fallback = '1';
  el.src = IMG_FALLBACK;
}

/* Fetches once on mount, so a page opened before a deployment finished
   importing kept claiming the catalogue was empty. Poll slowly instead. */
function ApiStatus() {
  const [s, setS] = useState(null);
  useEffect(() => {
    let alive = true;
    const read = () =>
      api('/stats').then((d) => { if (alive) setS(`${d.games} games · ${d.toys} toys`); })
        .catch(() => { if (alive) setS('API offline'); });
    read();
    const id = setInterval(read, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return <span className="tiny"> · API: {s || '…'}</span>;
}

/* ---------- toast host: one instance in App, reached via useToast() ---------- */
const ToastCtx = createContext(() => {});
export function ToastHost({ children }) {
  const [items, setItems] = useState([]);
  const push = (msg, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setItems((xs) => [...xs.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3200);
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-host" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={'toast ' + t.kind}>{t.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* Direct image upload. The browser sends the file as the raw request body;
   the server stores it in GridFS and returns /api/media/<id>, which the
   hidden input carries into the surrounding form. */
export function ImageUpload({ name, defaultValue = '', kind = 'avatar', label = 'Upload image' }) {
  const [url, setUrl] = useState(defaultValue || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setErr('PNG, JPG, WebP or GIF only.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErr('Max 5 MB.');
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/media?kind=${kind}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Upload failed.');
      setUrl(data.url);
    } catch (x) {
      setErr(x.message || 'Upload failed.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={'upload-box ' + (kind === 'cover' ? 'upload-cover' : 'upload-avatar')}>
      <div className="upload-preview">
        {url ? <img src={url} alt="" /> : <span>{kind === 'cover' ? 'No cover' : 'No avatar'}</span>}
      </div>
      <div className="upload-body">
        <div className="upload-actions">
          <button type="button" className="ghost-btn sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? 'Uploading…' : (url ? 'Replace image' : label)}
          </button>
          {url && <button type="button" className="ghost-btn sm" onClick={() => setUrl('')}>Remove</button>}
        </div>
        <p className={'tiny' + (err ? ' err' : '')}>{err || 'PNG, JPG, WebP or GIF · max 5 MB'}</p>
      </div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={onFile} />
      <input type="hidden" name={name} value={url} />
    </div>
  );
}

/* ===================================================================
   SIDEBAR — hairline ledger of sections, not a stack of brown boxes
   =================================================================== */
function Sidebar({ me, theme, onTheme, collapsed, onToggle, cartCount = 0 }) {
  const loc = useLocation();
  /* The login and register pages already contain the sign-in / join form.
     Showing the guest CTA in the rail as well would repeat those two buttons. */
  const authPage = loc.pathname === '/login' || loc.pathname === '/register';
  const [mature, setMature] = useState(null);
  const [wishCount, setWishCount] = useState(0);
  const [recent, setRecent] = useState([]);
  const [notes, setNotes] = useState([]);
  const [unread, setUnread] = useState(0);
  const [deals, setDeals] = useState([]);

  useEffect(() => {
    if (!me) { setMature(null); setWishCount(0); return; }
    api('/users/' + me.username)
      .then((d) => {
        setMature(!!d.user?.preferences?.matureFilter);
        setWishCount((d.user?.wishlist || []).length + (d.user?.toyWishlist || []).length);
      })
      .catch(() => {});
  }, [me]);

  useEffect(() => {
    let alive = true;
    const read = async () => {
      let saved = [];
      try { saved = JSON.parse(localStorage.getItem('pv:recent') || '[]') || []; } catch { saved = []; }
      saved = saved.filter((x) => x && x.slug).slice(0, 3);
      if (!saved.length) { if (alive) setRecent([]); return; }
      // Resolve the current cover from MongoDB instead of trusting the URL
      // snapshotted in localStorage when the game was last viewed.
      const fresh = await Promise.all(saved.map((x) =>
        api('/games/' + encodeURIComponent(x.slug)).then((d) => d.game).catch(() => null)));
      if (!alive) return;
      const next = fresh.filter(Boolean).map((g) => ({ slug: g.slug, title: g.title, coverImage: g.coverImage }));
      try { localStorage.setItem('pv:recent', JSON.stringify(next)); } catch {}
      setRecent(next);
    };
    read();
    window.addEventListener('pv:recent', read);
    return () => { alive = false; window.removeEventListener('pv:recent', read); };
  }, [loc.pathname]);

  useEffect(() => {
    if (!me) { setNotes([]); setUnread(0); return undefined; }
    let alive = true;
    api('/notifications').then((d) => {
      if (!alive) return;
      setNotes(d.notifications || []);
      setUnread(d.unread || 0);
    }).catch(() => {});
    return () => { alive = false; };
  }, [me, loc.pathname]);

  const markRead = async (n) => {
    if (n.read) return;
    try {
      const r = await api('/notifications/read', { method: 'POST', body: { id: n._id } });
      setUnread(r.unread || 0);
      setNotes((xs) => xs.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
    } catch {}
  };

  useEffect(() => {
    api('/deals?limit=2').then((d) => setDeals(d.deals || [])).catch(() => {});
  }, []);

  const flipMature = async () => {
    try {
      await api('/users/me', { method: 'POST', body: { matureFilter: !mature } });
      setMature(!mature);
    } catch {}
  };
  return (
    <aside className="side-rail" aria-label="Account and settings">
      <div className="side-clip">
        <div className="side-in">
          {me ? (
            <div className="rail-sec">
              <Link className="rail-user" to={`/users/${me.username}`}>
                <span className="avatar-chip lg">{me.avatar ? <img src={me.avatar} alt="" /> : (me.username || '?')[0].toUpperCase()}</span>
                <div><b>{me.username}</b><br /><span className="tiny">{me.role}</span></div>
              </Link>
              <div className="rail-links">
                <Link to="/library">My Library</Link>
                <Link to="/orders">Orders</Link>
                <Link to="/settings">Settings</Link>
                {me.role === 'admin' && <Link to="/admin">Admin desk</Link>}
              </div>
              <div className="rail-pair">
                <Link to="/library?tab=wishlist">Wishlist{wishCount ? ` (${wishCount})` : ''}</Link>
                <Link to="/cart">Cart{cartCount ? ` (${cartCount})` : ''}</Link>
              </div>
            </div>
          ) : authPage ? (
            <div className="rail-sec">
              <h3>Why join</h3>
              <p className="tiny">One account keeps your library, orders, wishlist and forum posts together.</p>
              <div className="rail-links">
                <Link to="/community">Community forum</Link>
                <Link to="/games">Browse the catalog</Link>
              </div>
            </div>
          ) : (
            <div className="rail-sec">
              <h3>Browsing as guest</h3>
              <p className="tiny">Keys, collectibles and order tracking unlock when you join.</p>
              <div className="rail-links">
                <Link to="/cart">Cart{cartCount ? ` (${cartCount})` : ''}</Link>
                <Link to="/register">Why join?</Link>
              </div>
              <div className="rail-cta">
                <Link className="cta-btn sm" to="/register">Join free</Link>
                <Link className="ghost-btn sm" to="/login">Log in</Link>
              </div>
            </div>
          )}

          {recent.length > 0 && (
            <div className="rail-sec">
              <h3>Recently viewed</h3>
              <div className="rail-recent">
                {recent.map((g) => (
                  <Link key={g.slug} className="rail-thumb" to={'/games/' + g.slug} title={g.title}>
                    <img src={g.coverImage || IMG_FALLBACK} alt={g.title} loading="lazy" onError={imgFallback} />
                    <span>{g.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {notes.length > 0 && (
            <div className="rail-sec">
              <h3>Notifications{unread ? ` (${unread})` : ''}</h3>
              <div className="rail-links">
                {notes.slice(0, 4).map((n) => (
                  <Link key={n._id} to={n.link || '/'} onClick={() => markRead(n)}
                    style={{ fontWeight: n.read ? 400 : 700 }}>
                    {n.title}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {deals.length > 0 && (
            <div className="rail-sec">
              <h3><Link to="/games?onSale=1">Today's deals</Link></h3>
              <div className="rail-deals">
                {deals.map((g) => (
                  <Link key={g.slug} className="rail-deal" to={'/games/' + g.slug}>
                    <span className="rail-deal-t">{g.title}</span>
                    <span className="rail-deal-b">-{g.discountPct}%</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="rail-sec">
            <h3>Appearance</h3>
            <div className="row">
              <button className={'ghost-btn sm' + (theme === 'dark' ? ' current' : '')} onClick={() => onTheme('dark')}>Dark</button>
              <button className={'ghost-btn sm' + (theme === 'light' ? ' current' : '')} onClick={() => onTheme('light')}>Light</button>
            </div>
            {me && (
              <button className={'ghost-btn sm' + (mature ? ' current' : '')} onClick={flipMature}
                title="Hides only titles rated M or AO. Titles without an age rating stay visible."
                style={{ marginTop: 8 }}>
                {mature ? 'Mature titles hidden' : 'Mature titles shown'}
              </button>
            )}
            <div className="rail-links" style={{ marginTop: 'var(--s3)' }}>
              <Link to="/support">Support &amp; refunds</Link>
            </div>
          </div>

        </div>
      </div>
      <button className="side-edge" title={collapsed ? 'Show panel' : 'Hide panel'}
        aria-expanded={!collapsed} aria-label={collapsed ? 'Show panel' : 'Hide panel'} onClick={onToggle}>
        {collapsed ? '›' : '‹'}
      </button>
    </aside>
  );
}

/* ===================================================================
   LAYOUT — one masthead in two tiers, one nav row. No duplicate bars.
   =================================================================== */
export function Layout({ me, onLogout, theme, onTheme, children }) {
  const nav = useNavigate();
  const loc = useLocation();
  const [cartN, setCartN] = useState(0);
  const [menu, setMenu] = useState(false);
  const [hideSide, setHideSide] = useState(() => {
    try { return localStorage.getItem('pv-side') === 'hide'; } catch { return false; }
  });
  useEffect(() => {
    api('/cart').then((d) => setCartN((d.items || []).reduce((s, i) => s + i.qty, 0))).catch(() => {});
  }, [loc.pathname]);
  useEffect(() => { setMenu(false); }, [loc.pathname]);
  useEffect(() => { try { localStorage.setItem('pv-side', hideSide ? 'hide' : 'show'); } catch {} }, [hideSide]);
  const on = (to) => (loc.pathname === to ? 'active' : '');
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); onLogout(); nav('/'); };

  return (
    <>
      <header className="topbar">
        {/* tier 1 — identity and account */}
        <div className="masthead">
          <button className="menu-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button>
          <Link className="logo" to="/">PIXEL<span>VAULT</span></Link>
          <div className="top-actions">
            <form className="store_search head-search" onSubmit={(e) => {
              e.preventDefault();
              nav('/games?q=' + encodeURIComponent(e.target.q.value));
            }}>
              <input name="q" placeholder="Search the catalog" aria-label="Search games" />
              <button>Go</button>
            </form>
            <Link className="action-btn" to="/cart">Cart{cartN > 0 && <span className="cart-badge">{cartN}</span>}</Link>
            {me ? (
              <>
                <Link className="avatar-chip" to={`/users/${me.username}`} title={me.username}>
                  {me.avatar ? <img src={me.avatar} alt="" /> : (me.username || '?')[0].toUpperCase()}
                </Link>
                <button className="ghost-btn sm" onClick={logout}>Log out</button>
              </>
            ) : (
              <>
                {loc.pathname !== '/login' && <Link className="ghost-btn sm" to="/login">Log in</Link>}
                {loc.pathname !== '/register' && <Link className="install-btn" to="/register">Join free</Link>}
              </>
            )}
          </div>
        </div>
        {/* tier 2 — the single navigation row */}
        <div className="navbar">
          <nav className="navbar_inner" aria-label="Primary">
            <Link className={on('/games')} to="/games">Store</Link>
            <Link className={on('/toys')} to="/toys">Toys</Link>
            <Link className={on('/community')} to="/community">Community</Link>
            <Link className={on('/dev')} to="/dev">Dev Portal</Link>
            {me?.role === 'admin' && <Link className={on('/admin')} to="/admin">Admin</Link>}
          </nav>
        </div>
      </header>

      <div className={'shell' + (menu ? ' menu-open' : '') + (hideSide ? ' no-side' : '')}>
        {menu && <div className="scrim" onClick={() => setMenu(false)} />}
        <Sidebar me={me} theme={theme} onTheme={onTheme}
          collapsed={hideSide} onToggle={() => setHideSide(!hideSide)} cartCount={cartN} />
        <div className="shell-main">
          <main className="wrap page-enter" key={loc.pathname + loc.search}>{children}</main>
          <footer className="footer">
            PixelVault demo storefront — coursework project. Game data stored in MongoDB,
            merch via official brand stores. Delivered keys are DEMO placeholders.<br />
            <span className="tiny">build {BUILD}</span><ApiStatus /> · <Link to="/support" className="tiny">Support &amp; refunds</Link>
          </footer>
        </div>
      </div>
    </>
  );
}

/* ---------- shared atoms ---------- */
export function Price({ g }) {
  if ((g.price || 0) <= 0) return <div className="price_row"><span className="free_tag">Free To Play</span></div>;
  if (g.discountPct > 0) return (
    <div className="price_row"><div className="discount_block">
      <div className="discount_pct">-{g.discountPct}%</div>
      <div className="discount_prices">
        <div className="discount_original_price">${g.price.toFixed(2)}</div>
        <div className="discount_final_price">${priceOf(g).toFixed(2)}</div>
      </div>
    </div></div>
  );
  return <div className="price_row"><span className="plain_price">${g.price.toFixed(2)}</span></div>;
}

export function Pager({ total, totalPages, page, base, query }) {
  if (totalPages <= 1) return null;
  const link = (p) => `${base}?${new URLSearchParams({ ...query, page: p }).toString()}`;
  const win = 2;
  const start = Math.max(1, page - win);
  const end = Math.min(totalPages, page + win);
  const nums = [];
  for (let p = start; p <= end; p++) nums.push(p);
  return (
    <nav className="pager" aria-label="Pagination">
      {page > 1
        ? <Link className="ghost-btn sm" to={link(page - 1)}>Prev</Link>
        : <span className="ghost-btn sm disabled">Prev</span>}
      <span className="pager_nums">
        {start > 1 ? <Link className="ghost-btn sm" to={link(1)}>1</Link> : null}
        {start > 2 ? <span className="tiny">…</span> : null}
        {nums.map((p) => p === page
          ? <span key={p} className="ghost-btn sm current" aria-current="page">{p}</span>
          : <Link key={p} className="ghost-btn sm" to={link(p)}>{p}</Link>)}
        {end < totalPages - 1 ? <span className="tiny">…</span> : null}
        {end < totalPages ? <Link className="ghost-btn sm" to={link(totalPages)}>{totalPages}</Link> : null}
      </span>
      {page < totalPages
        ? <Link className="ghost-btn sm" to={link(page + 1)}>Next</Link>
        : <span className="ghost-btn sm disabled">Next</span>}
      <span className="tiny">Page {page} of {totalPages} · {total} items</span>
    </nav>
  );
}

export function GameCard({ g, i }) {
  const c = g.stats.reviewCount || 0;
  const avg = c ? g.stats.reviewSum / c : 0;
  return (
    <Link className="gcard card-enter" style={i !== undefined ? { animationDelay: `${Math.min(i, 11) * 35}ms` } : undefined}
      to={`/games/${g.slug}`}>
      <img src={g.coverImage || IMG_FALLBACK} loading="lazy" alt="" onError={imgFallback} />
      <div className="gmeta">
        <b>{g.title}</b>
        <span className="genres">{(g.genres || []).map((x) => x.name || x).slice(0, 2).join(' · ')}</span>
        <span className="tiny">
          {c ? `${avg.toFixed(1)}/5 · ${c} reviews` : 'No user reviews'}
          {(g.price || 0) > 0 ? ' · key on payment' : ''}
        </span>
        <Price g={g} />
      </div>
    </Link>
  );
}

export function ToyCard({ t, i }) {
  const out = (t.stock || 0) <= 0;
  return (
    <Link className="gcard toy card-enter" style={i !== undefined ? { animationDelay: `${Math.min(i, 11) * 35}ms` } : undefined}
      to={`/toys/${t.slug}`}>
      <img src={t.coverImage || IMG_FALLBACK} loading="lazy" alt="" onError={imgFallback} />
      <div className="gmeta">
        <b>{t.title}</b>
        <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 800, letterSpacing: '.1em' }}>
          {(t.category || 'MERCH').toUpperCase()}
        </span>
        <span className="genres">{t.brand}</span>
        <span className="tiny" style={out ? { color: 'var(--ember)' } : undefined}>
          {out ? 'Sold out' : `${t.stock} in stock`}
        </span>
        <div className="price_row"><span className="plain_price">${t.price.toFixed(2)}</span></div>
      </div>
    </Link>
  );
}