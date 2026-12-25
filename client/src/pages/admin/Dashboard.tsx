import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../../lib/api';
import { inr } from '../../lib/format';

interface Stats {
  totals: { revenue: number; paid_orders: number; all_orders: number; open_orders: number; refunds_due: number; customers: number; unread: number };
  lowStock: { id: string; name: string; stock: number }[];
  daily: { day: string; revenue: number; orders: number }[];
  top: { name: string; units: number; revenue: number }[];
  integrations: { razorpay: boolean; shiprocket: boolean };
}

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get<Stats>('/admin/stats').then(setS).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <div className="alert">{err}</div>;
  if (!s) return <div className="loader" />;
  const max = Math.max(1, ...s.daily.map((d) => d.revenue));
  const t = s.totals;
  return (
    <>
      <div className="admin-bar"><div><h1>Dashboard</h1><span className="muted">Last 30 days at a glance</span></div></div>
      {!s.integrations.razorpay && <div className="alert info">Razorpay is not connected yet, so customers cannot pay online. Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to the server environment, or enable Cash on Delivery in <Link className="link" to="/admin/settings">Shipping &amp; Payments</Link>.</div>}
      <div className="kpis">
        <div className="kpi"><small>Revenue (paid)</small><b>{inr(Number(t.revenue))}</b></div>
        <div className="kpi"><small>Paid orders</small><b>{t.paid_orders}</b></div>
        <div className="kpi"><small>Open orders</small><b>{t.open_orders}</b></div>
        <div className="kpi"><small>Refunds due</small><b>{t.refunds_due}</b></div>
        <div className="kpi"><small>Customers</small><b>{t.customers}</b></div>
        <div className="kpi"><small>Unread enquiries</small><b>{t.unread}</b></div>
      </div>
      <div className="panel">
        <h3>Daily revenue</h3>
        <div className="bars" role="img" aria-label="Daily revenue for the last 30 days">
          {s.daily.map((d) => (<div key={d.day} style={{ height: `${(d.revenue / max) * 100}%` }}><span>{d.day}: {inr(Number(d.revenue))} · {d.orders} orders</span></div>))}
        </div>
      </div>
      <div className="grid-2">
        <div className="panel"><h3>Top products</h3>
          {s.top.length === 0 ? <p className="muted">No sales yet.</p> : <table className="t"><tbody>{s.top.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num">{p.units} sold</td><td className="num">{inr(Number(p.revenue))}</td></tr>)}</tbody></table>}
        </div>
        <div className="panel"><h3>Low stock</h3>
          {s.lowStock.length === 0 ? <p className="muted">All stocked up.</p> : <table className="t"><tbody>{s.lowStock.map((p) => <tr key={p.id}><td><Link className="link" to={`/admin/products/${p.id}`}>{p.name}</Link></td><td className="num">{p.stock === 0 ? 'Sold out' : `${p.stock} left`}</td></tr>)}</tbody></table>}
        </div>
      </div>
    </>
  );
}
