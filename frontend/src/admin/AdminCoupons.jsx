import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../components.jsx';
import { useMeta } from '../useMeta.js';

const EMPTY = { code: '', type: '', value: '', minSubtotal: '', maxUses: '', expiresAt: '', active: true };

export function AdminCoupons() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [edit, setEdit] = useState(null);
  const meta = useMeta();
  const toast = useToast();
  const load = () => api('/admin/coupons').then((d) => setRows(d.coupons || [])).catch((e) => toast(e.message, 'err'));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!form.type && meta?.couponTypes?.length) setForm((f) => ({ ...f, type: meta.couponTypes[0].value }));
  }, [meta, form.type]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    const body = {
      ...form,
      value: Number(form.value),
      minSubtotal: Number(form.minSubtotal) || 0,
      maxUses: Number(form.maxUses) || 0,
    };
    try {
      if (edit) await api('/admin/coupons/' + edit, { method: 'POST', body });
      else await api('/admin/coupons', { method: 'POST', body });
      toast(edit ? 'Coupon updated' : 'Coupon created');
      setForm(EMPTY); setEdit(null); load();
    } catch (er) { toast(er.message, 'err'); }
  };
  const editRow = (c) => {
    setEdit(c._id);
    setForm({
      code: c.code, type: c.type, value: c.value, minSubtotal: c.minSubtotal || '',
      maxUses: c.maxUses || '', expiresAt: c.expiresAt ? String(c.expiresAt).slice(0, 10) : '', active: c.active,
    });
  };
  const toggle = async (c) => {
    try { await api('/admin/coupons/' + c._id, { method: 'POST', body: { ...c, active: !c.active } }); load(); }
    catch (e) { toast(e.message, 'err'); }
  };
  const del = async (c) => {
    if (!window.confirm(`Delete coupon ${c.code}?`)) return;
    try { await api('/admin/coupons/' + c._id, { method: 'DELETE' }); toast('Coupon deleted'); load(); }
    catch (e) { toast(e.message, 'err'); }
  };
  return (<>
    <form className="panel" onSubmit={save} style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
      <h3>{edit ? 'Edit coupon' : 'New coupon'}</h3>
      <div className="row">
        <input value={form.code} onChange={set('code')} placeholder="CODE" required />
        <select value={form.type} onChange={set('type')}>
          {meta?.couponTypes?.length
            ? meta.couponTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)
            : <option value="">Loading…</option>}
        </select>
        <input value={form.value} onChange={set('value')} type="number" step="0.01" min="0.01" placeholder={form.type === 'percent' ? 'Percent' : 'Amount'} required />
      </div>
      <div className="row">
        <input value={form.minSubtotal} onChange={set('minSubtotal')} type="number" step="0.01" min="0" placeholder="Min subtotal" />
        <input value={form.maxUses} onChange={set('maxUses')} type="number" min="0" placeholder="Max uses (0 = unlimited)" />
        <input value={form.expiresAt} onChange={set('expiresAt')} type="date" />
      </div>
      <label className="tiny"><input type="checkbox" checked={form.active} onChange={set('active')} /> Active</label>
      <div className="row">
        <button className="cta-btn sm" disabled={!form.type}>{edit ? 'Save coupon' : 'Create coupon'}</button>
        {edit && <button type="button" className="ghost-btn sm" onClick={() => { setEdit(null); setForm(EMPTY); }}>Cancel</button>}
      </div>
    </form>
    <table className="ptable">
      <thead><tr><th>Code</th><th>Value</th><th>Min</th><th>Uses</th><th>Expires</th><th>Status</th><th /></tr></thead>
      <tbody>{rows.map((c) => (
        <tr key={c._id}>
          <td className="t-name">{c.code}</td>
          <td className="t-now">{c.type === 'percent' ? `${c.value}%` : `$${Number(c.value).toFixed(2)}`}</td>
          <td className="t-genre">${Number(c.minSubtotal || 0).toFixed(2)}</td>
          <td className="t-genre">{c.usedCount || 0}{c.maxUses ? ` / ${c.maxUses}` : ''}</td>
          <td className="t-genre">{c.expiresAt ? String(c.expiresAt).slice(0, 10) : '—'}</td>
          <td className="t-genre">{c.active ? 'active' : 'off'}</td>
          <td>
            <div className="row" style={{ gap: 4 }}>
              <button className="ghost-btn sm" onClick={() => editRow(c)}>Edit</button>
              <button className="ghost-btn sm" onClick={() => toggle(c)}>{c.active ? 'Disable' : 'Enable'}</button>
              <button className="ghost-btn sm" onClick={() => del(c)}>Delete</button>
            </div>
          </td>
        </tr>
      ))}</tbody>
    </table>
  </>);
}
