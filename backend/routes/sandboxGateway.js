/* A stand-in for the gateway's own payment page, served by this server.
 *
 * It exists so the full flow can be walked through on a machine with no
 * merchant account. It deliberately mimics a real hosted checkout: the shopper
 * is redirected away from the store, confirms here, and is redirected back
 * with signed parameters that the store verifies before delivering anything.
 *
 * It moves no money and says so on the page. */
const express = require('express');
const gateway = require('../lib/paymentGateway');

const router = express.Router();

const page = (body, title) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  :root { --ink:#1c1a17; --dim:#6b6459; --faint:#8d8578; --line:#ddd6c9; --bg:#f7f4ee; --card:#fff; --accent:#b5761f; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:15px/1.6 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
         display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
  .box { width:100%; max-width:520px; background:var(--card); border:1px solid var(--line); border-radius:4px; }
  .head { border-bottom:1px solid var(--line); padding:16px 22px; }
  .head b { font-size:15px; letter-spacing:.02em; }
  .badge { display:inline-block; margin-top:6px; padding:3px 8px; border:1px solid #d9a441;
           border-radius:3px; background:#fdf6e6; color:#8a5d10; font-size:11px; font-weight:700;
           letter-spacing:.06em; text-transform:uppercase; }
  .pad { padding:22px; }
  dl { display:grid; grid-template-columns:auto 1fr; gap:8px 16px; margin:0 0 20px; font-size:13.5px; }
  dt { color:var(--faint); }
  dd { margin:0; font-family:Consolas,Menlo,monospace; word-break:break-all; }
  .amount { border-top:1px solid var(--line); border-bottom:1px solid var(--line);
            padding:14px 0; margin:0 0 20px; display:flex; justify-content:space-between; align-items:baseline; }
  .amount span { color:var(--dim); font-size:13px; }
  .amount b { font-family:Consolas,Menlo,monospace; font-size:26px; }
  .btns { display:flex; gap:10px; }
  .lbl { display:block; font-size:12px; color:var(--dim); margin:0 0 6px; }
  .sel { width:100%; font:inherit; font-size:14px; padding:11px 12px; border-radius:3px;
         border:1px solid var(--line); background:#fff; color:var(--ink); }
  button { flex:1; font:inherit; font-size:14px; font-weight:600; padding:12px; cursor:pointer;
           border-radius:3px; border:1px solid var(--line); background:#fff; color:var(--ink); }
  button.ok { background:var(--accent); border-color:var(--accent); color:#fff; }
  button:hover { filter:brightness(1.06); }
  .note { margin:18px 0 0; padding:11px 13px; background:#fdf6e6; border-left:3px solid #d9a441;
          font-size:12.5px; color:#6d5518; line-height:1.55; }
</style></head><body><div class="box">
<div class="head"><b>Payment gateway — simulation</b><br><span class="badge">Sandbox · no real money moves</span></div>
<div class="pad">${body}</div>
</div></body></html>`;

const money = (n) => new Intl.NumberFormat('en-US').format(Number(n)) + ' ₫';
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Carry every signed parameter through the form as hidden fields, so adding a
 * bank code cannot disturb the signature the store is about to check. */
/* Every parameter the store signed travels back with the form, including the
 * signature itself. Without the signature in the POST there is nothing to
 * check, and the confirmation below could not tell a request this gateway
 * served from one an attacker wrote by hand. */
const hidden = (q) => Object.entries(q)
  .filter(([k, v]) => k !== 'act' && k !== 'vnp_BankCode')
  .map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">`)
  .join('\n      ');

/* The page a redirected shopper lands on. */
router.get('/sandbox-gateway', (req, res) => {
  const q = req.query;
  const txnRef = String(q.vnp_TxnRef || '');
  const amount = Number(q.vnp_Amount || 0);
  const returnUrl = String(q.vnp_ReturnUrl || '/');

  if (!txnRef || !amount || !returnUrl) {
    return res.status(400).send(page('<p>Invalid payment request.</p>', 'Payment'));
  }

  // verifyCallback strips vnp_SecureHash itself, so it must be passed the full
  // query — handing it an already-stripped object means it finds no signature
  // to compare and rejects every request
  if (!gateway.verifyCallback(q)) {
    return res.status(400).send(page(
      '<p>Invalid request signature. The gateway refused to process it.</p>', 'Payment'));
  }

  const back = (status) => {
    const signed = gateway.sandboxResponse({ txnRef, amount, status });
    res.redirect(302, `${returnUrl}?${gateway.queryOf(signed)}`);
  };

  res.send(page(`
    <dl>
      <dt>Order ID</dt><dd>${esc(txnRef)}</dd>
      <dt>Description</dt><dd>${esc(q.vnp_OrderInfo)}</dd>
      <dt>Gateway</dt><dd>${esc(q.vnp_TmnCode)}</dd>
      <dt>Timestamp</dt><dd>${esc(q.vnp_CreateDate)}</dd>
    </dl>
    <div class="amount"><span>Amount</span><b>${money(amount / 100)}</b></div>
    <form method="POST" action="/sandbox-gateway/result">
      ${hidden(q)}
      <label class="lbl" for="bank">Bank / method</label>
      <select class="sel" id="bank" name="vnp_BankCode">
        <option value="">— Choose later, no restriction —</option>
        ${String(q.vnp_BankCode || '') ? `<option value="${String(q.vnp_BankCode)}" selected>${String(q.vnp_BankCode)}</option>` : ''}
      </select>
      <div class="btns" style="margin-top:16px">
        <button class="ok" type="submit" name="act" value="ok">Pay</button>
        <button type="submit" name="act" value="fail">Cancel</button>
      </div>
    </form>
    <p class="note">
      This is a simulated payment gateway for coursework. <b>No real money is transferred.</b>
      Clicking "Pay" signs with HMAC-SHA512 exactly the way the real gateway signs, then redirects
      back to the store — where the signature is checked before a key is delivered.
      Once <code>VNP_TMN_CODE</code> and <code>VNP_HASH_SECRET</code> are configured, the store
      switches to the real VNPay gateway without changing a line here.
    </p>`, 'Payment'));
});

/* Confirm / cancel. The store's signature is re-checked first: this handler
 * signs whatever it is given, so trusting it blindly would let anyone edit the
 * amount by hand. Re-signing here is also wrong — the store would reject a
 * callback it did not sign. */
/* Confirm / cancel.
 *
 * The store's signature is re-checked first: this handler signs whatever it is
 * given, so trusting it blindly would let anyone edit the amount by hand.
 *
 * The outcome travels in the request body, never the query string: every query
 * parameter is covered by the signature, so appending act=ok to the URL would
 * invalidate it and the payment could never be completed. A form POST keeps the
 * signed parameters untouched. */
function handleResult(req, res) {
  const act = String((req.body && req.body.act) || '');
  /* Signed parameters can arrive two ways: the gateway's confirm form posts
   * them as hidden fields, while the payment suite replays the original query
   * string. Accept either, and drop the fields that were added after signing
   * (`act`, the bank the shopper picked) before checking the hash. */
  const carryQuery = Object.keys(req.query || {}).length > 0;
  const signed = { ...(carryQuery ? req.query : (req.body || {})) };
  delete signed.act;
  delete signed.vnp_BankCode;
  if (!gateway.verifyCallback(signed)) {
    return res.status(400).send(page(
      '<p>Invalid request signature. The gateway refused to process it.</p>', 'Payment'));
  }
  const txnRef = String(signed.vnp_TxnRef || '');
  const amount = Number(signed.vnp_Amount || 0);
  const returnUrl = String(signed.vnp_ReturnUrl || '');
  if (!txnRef || !amount || !returnUrl) return res.status(400).send(page('<p>Invalid request.</p>', 'Payment'));

  const signedOut = gateway.sandboxResponse({
    txnRef, amount,
    status: act === 'ok' ? 'ok' : 'fail',
    bankCode: (req.body && req.body.vnp_BankCode) || signed.vnp_BankCode,
  });
  res.redirect(302, `${returnUrl}?${gateway.queryOf(signedOut)}`);
}

router.post('/sandbox-gateway/result', handleResult);
router.get('/sandbox-gateway/result', (req, res) => {
  res.status(405).send(page(
    '<p>The gateway requires confirmation via POST. The parameters in the URL are signed, so nothing can be appended to them.</p>',
    'Payment'));
});

module.exports = router;
