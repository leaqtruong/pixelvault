const B = 'http://127.0.0.1:3000';
let ck = '';
async function j(u, o = {}) {
  const r = await fetch(B + u, { headers: { 'Content-Type': 'application/json', Cookie: ck }, ...o });
  const setCookies = r.headers.getSetCookie ? r.headers.getSetCookie() : (r.headers.get('set-cookie') ? [r.headers.get('set-cookie')] : []);
  if (setCookies.length) ck = setCookies.map((c) => c.split(';')[0]).join('; ');
  return { s: r.status, d: await r.json().catch(() => ({})) };
}
(async () => {
  let r = await j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'gamer@vault.gg', password: 'password123' }) });
  console.log('LOGIN', r.s, JSON.stringify(r.d.user));
  r = await j('/api/games?limit=50');
  const lib = await j('/api/library');
  const owned = new Set((lib.d.user?.library || []).map((e) => String(e.game?._id || e.game)));
  const g = r.d.games.find((x) => x.price > 0 && !owned.has(String(x._id)));
  if (!g) throw new Error('no unowned paid game found for the cart test');
  console.log('GAME', g.title);
  r = await j('/api/cart/add', { method: 'POST', body: JSON.stringify({ gameId: g._id }) });
  console.log('ADD', r.s);
  r = await j('/api/cart');
  console.log('CART', r.d.items.length, r.d.subtotal);
  r = await j('/api/checkout/place', { method: 'POST', body: JSON.stringify({}) });
  console.log('PLACE', r.s, r.d.orderId || r.d.error);
  if (r.d.orderId) {
    const o = await j('/api/orders/' + r.d.orderId);
    console.log('ORDER_ITEMS', o.d.order.items.length, 'KEYS=', Object.keys(o.d.plainById).length);
  }
})();
