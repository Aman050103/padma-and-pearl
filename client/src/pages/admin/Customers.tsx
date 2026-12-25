import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg } from '../../lib/api';
import { fmtDate, inr } from '../../lib/format';
import { useToast } from '../../lib/store';
import { Status } from '../../components/OrderView';

export function CustomerList() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[] | null>(null);
  const { toast } = useToast();
  useEffect(() => { const t = setTimeout(() => api.get<{ customers: any[] }>(`/admin/customers?q=${encodeURIComponent(q)}`).then((r) => setRows(r.customers)).catch((e) => toast(errMsg(e), 'error')), 200); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [q]);
  return (
    <>
      <div className="admin-bar"><div><h1>Customers</h1><span className="muted">Registered accounts. Guest buyers appear in Orders.</span></div></div>
      <input type="search" placeholder="Search name or email…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 16, maxWidth: 360 }} aria-label="Search customers" />
      {!rows ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th className="num">Orders</th><th className="num">Spent</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted">No customers yet.</td></tr>}
            {rows.map((c) => (<tr key={c.id}><td><Link className="link" to={`/admin/customers/${c.id}`}>{c.name}</Link>{!c.is_active && <> <span className="status bad">Disabled</span></>}</td><td>{c.email}</td><td>{c.phone || '—'}</td><td>{fmtDate(c.created_at)}</td><td className="num">{c.order_count}</td><td className="num">{inr(Number(c.total_spent))}</td></tr>))}
          </tbody>
        </table></div>
      )}
    </>
  );
}

export function CustomerDetail() {
  const { id } = useParams();
  const { toast } = useToast();
  const [d, setD] = useState<any>(null);
  const load = () => api.get<any>(`/admin/customers/${id}`).then(setD).catch((e) => toast(errMsg(e), 'error'));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);
  if (!d) return <div className="loader" />;
  const c = d.customer;
  const toggle = async () => { try { await api.patch(`/admin/customers/${id}`, { is_active: !c.is_active }); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <>
      <div className="admin-bar"><div><h1>{c.name}</h1><span className="muted">{c.email} · {c.phone || 'no phone'} · joined {fmtDate(c.created_at)}</span></div><Link className="btn ghost sm" to="/admin/customers">← All customers</Link></div>
      <div className="panel">
        <h3>Order history</h3>
        {d.orders.length === 0 ? <p className="muted">No orders yet.</p> : (
          <table className="t"><thead><tr><th>Order</th><th>Date</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>
            {d.orders.map((o: any) => <tr key={o.id}><td><Link className="link" to={`/admin/orders/${o.id}`}>{o.order_number}</Link></td><td>{fmtDate(o.created_at)}</td><td className="num">{inr(o.total)}</td><td><Status s={o.payment_status} /></td><td><Status s={o.order_status} /></td></tr>)}
          </tbody></table>
        )}
      </div>
      <div className="panel">
        <h3>Saved addresses</h3>
        {d.addresses.length === 0 ? <p className="muted">None.</p> : d.addresses.map((a: any) => <p key={a.id} className="muted">{a.full_name}, {a.line1}, {a.city}, {a.state} {a.pincode}</p>)}
      </div>
      <button className="btn ghost" onClick={toggle}>{c.is_active ? 'Disable account' : 'Re-enable account'}</button>
    </>
  );
}
