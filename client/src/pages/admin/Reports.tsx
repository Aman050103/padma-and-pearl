import { useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { inr } from '../../lib/format';

interface Row { period: string; orders: number; subtotal: number; discounts: number; shipping: number; total: number }

export default function Reports() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10));
  const [to, setTo] = useState(today);
  const [group, setGroup] = useState<'day' | 'month'>('day');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const q = `from=${from}&to=${to}&group=${group}`;
  useEffect(() => { setRows(null); api.get<{ rows: Row[] }>(`/admin/reports/sales?${q}`).then((r) => setRows(r.rows)).catch((e) => setErr(errMsg(e))); }, [q]);
  const sum = (k: keyof Row) => (rows || []).reduce((n, r) => n + Number(r[k]), 0);
  return (
    <>
      <div className="admin-bar"><div><h1>Sales Reports</h1><span className="muted">Counts paid online orders and delivered COD orders; cancelled orders are excluded.</span></div>
        <a className="btn ghost sm" href={`/api/admin/reports/sales?${q}&format=csv`}>Download CSV</a></div>
      <div className="panel" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'end' }}>
        <label className="field" style={{ margin: 0 }}>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field" style={{ margin: 0 }}>To<input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="field" style={{ margin: 0 }}>Group by<select value={group} onChange={(e) => setGroup(e.target.value as any)}><option value="day">Day</option><option value="month">Month</option></select></label>
      </div>
      {err && <div className="alert">{err}</div>}
      {!rows ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Period</th><th className="num">Orders</th><th className="num">Subtotal</th><th className="num">Discounts</th><th className="num">Shipping</th><th className="num">Total</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted">No sales in this period.</td></tr>}
            {rows.map((r) => (<tr key={r.period}><td>{r.period}</td><td className="num">{r.orders}</td><td className="num">{inr(Number(r.subtotal))}</td><td className="num">{inr(Number(r.discounts))}</td><td className="num">{inr(Number(r.shipping))}</td><td className="num">{inr(Number(r.total))}</td></tr>))}
            {rows.length > 0 && <tr><td><strong>Total</strong></td><td className="num"><strong>{sum('orders')}</strong></td><td className="num"><strong>{inr(sum('subtotal'))}</strong></td><td className="num"><strong>{inr(sum('discounts'))}</strong></td><td className="num"><strong>{inr(sum('shipping'))}</strong></td><td className="num"><strong>{inr(sum('total'))}</strong></td></tr>}
          </tbody>
        </table></div>
      )}
    </>
  );
}
