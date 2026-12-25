import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg } from '../../lib/api';
import { fmtDate, fmtDateTime, inr, label } from '../../lib/format';
import { useToast } from '../../lib/store';
import { Status } from '../../components/OrderView';
import type { Order } from '../../lib/types';

const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned'];
const PAYMENTS = ['pending', 'paid', 'failed', 'cod_pending', 'refund_pending', 'refunded', 'partially_refunded'];

export function OrderList() {
  const [status, setStatus] = useState('');
  const [payment, setPayment] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ orders: (Order & { item_count: number })[]; total: number; pages: number } | null>(null);
  const { toast } = useToast();
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams({ page: String(page) });
      if (status) p.set('status', status); if (payment) p.set('payment', payment); if (q) p.set('q', q);
      api.get<any>(`/admin/orders?${p}`).then(setData).catch((e) => toast(errMsg(e), 'error'));
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [status, payment, q, page]);
  return (
    <>
      <div className="admin-bar"><div><h1>Orders</h1><span className="muted">{data ? `${data.total} orders` : ''}</span></div></div>
      <div className="panel" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: 16 }}>
        <input type="search" placeholder="Order no., name, email, phone…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ maxWidth: 300, margin: 0 }} aria-label="Search orders" />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} style={{ width: 'auto', margin: 0 }} aria-label="Order status"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
        <select value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }} style={{ width: 'auto', margin: 0 }} aria-label="Payment status"><option value="">All payments</option>{PAYMENTS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
      </div>
      {!data ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
          <tbody>
            {data.orders.length === 0 && <tr><td colSpan={6} className="muted">No orders found.</td></tr>}
            {data.orders.map((o) => (
              <tr key={o.id}>
                <td><Link className="link" to={`/admin/orders/${o.id}`}>{o.order_number}</Link></td>
                <td>{fmtDate(o.created_at)}</td>
                <td>{o.shipping_address.full_name}<br /><small className="muted">{o.email}</small></td>
                <td className="num">{inr(o.total)}</td>
                <td><Status s={o.payment_status} /><br /><small className="muted">{o.payment_method === 'cod' ? 'COD' : 'Razorpay'}</small></td>
                <td><Status s={o.order_status} /></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {data && data.pages > 1 && <div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button><button className="on">{page} / {data.pages}</button><button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>›</button></div>}
    </>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { toast } = useToast();
  const [o, setO] = useState<Order | null>(null);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [ship, setShip] = useState({ courier_name: '', tracking_number: '', tracking_url: '', estimated_delivery: '' });
  const [refund, setRefund] = useState({ amount: '', reason: '', method: 'manual' as 'manual' | 'razorpay' });
  const load = () => api.get<{ order: Order }>(`/admin/orders/${id}`).then(({ order }) => {
    setO(order); setStatus(order.order_status);
    setShip({ courier_name: order.courier_name || '', tracking_number: order.tracking_number || '', tracking_url: order.tracking_url || '', estimated_delivery: order.estimated_delivery ? order.estimated_delivery.slice(0, 10) : '' });
    setRefund((r) => ({ ...r, method: order.payment_method === 'razorpay' ? 'razorpay' : 'manual', amount: String(order.total / 100) }));
  }).catch((e) => toast(errMsg(e), 'error'));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  const updateStatus = (e: FormEvent) => { e.preventDefault(); run(() => api.patch(`/admin/orders/${id}/status`, { status, note: note || undefined }), 'Status updated').then(() => setNote('')); };
  const saveShip = (markShipped: boolean) => run(() => api.patch(`/admin/orders/${id}/shipping`, { ...ship, estimated_delivery: ship.estimated_delivery || null, markShipped }), markShipped ? 'Marked as shipped – customer notified' : 'Shipping details saved');
  const doRefund = (e: FormEvent) => { e.preventDefault(); if (!confirm(`Issue a refund of ₹${refund.amount}?`)) return; run(() => api.post(`/admin/orders/${id}/refunds`, { amount: Math.round(Number(refund.amount) * 100), reason: refund.reason || undefined, method: refund.method }), 'Refund recorded'); };

  if (!o) return <div className="loader" />;
  const a = o.shipping_address;
  const refundable = ['paid', 'partially_refunded', 'refund_pending'].includes(o.payment_status);
  return (
    <>
      <div className="admin-bar"><div><h1>Order {o.order_number}</h1><span className="muted">{fmtDateTime(o.created_at)}</span></div><Link className="btn ghost sm" to="/admin/orders">← All orders</Link></div>
      {o.payment_status === 'refund_pending' && <div className="alert info">This order was paid and then cancelled (or lapsed). A refund is due – use the Refund panel below.</div>}
      <div className="grid-2">
        <div className="panel">
          <h3>Customer</h3>
          <p>{a.full_name}<br />{o.email} · {o.phone}</p>
          <strong style={{ fontWeight: 500 }}>Delivery address</strong>
          <p className="muted">{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
          {(o as any).notes && <p><strong style={{ fontWeight: 500 }}>Customer note:</strong> {(o as any).notes}</p>}
          <p><Status s={o.order_status} /> <Status s={o.payment_status} /> <small className="muted">{o.payment_method === 'cod' ? 'Cash on Delivery' : `Razorpay${(o as any).razorpay_payment_id ? ` · ${(o as any).razorpay_payment_id}` : ''}`}</small></p>
        </div>
        <div className="panel">
          <h3>Items</h3>
          <table className="t"><tbody>
            {o.items.map((i) => <tr key={i.id}><td>{i.name}<br /><small className="muted">{[i.size, i.colour].filter(Boolean).join(' · ')}</small></td><td className="num">× {i.quantity}</td><td className="num">{inr(i.unit_price * i.quantity)}</td></tr>)}
            <tr><td colSpan={2}>Subtotal</td><td className="num">{inr(o.subtotal)}</td></tr>
            {o.discount > 0 && <tr><td colSpan={2}>Discount {o.offer_code}</td><td className="num">−{inr(o.discount)}</td></tr>}
            <tr><td colSpan={2}>Shipping</td><td className="num">{inr(o.shipping_fee)}</td></tr>
            {o.cod_fee > 0 && <tr><td colSpan={2}>COD fee</td><td className="num">{inr(o.cod_fee)}</td></tr>}
            <tr><td colSpan={2}><strong>Total</strong></td><td className="num"><strong>{inr(o.total)}</strong></td></tr>
          </tbody></table>
        </div>
      </div>

      <div className="grid-2">
        <form className="panel" onSubmit={updateStatus}>
          <h3>Order status</h3>
          <label className="field">Status<select value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
          <label className="field">Note to customer <span className="hint">optional, included in the email</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {status === 'cancelled' && o.order_status !== 'cancelled' && <p className="muted" style={{ fontSize: '.88rem' }}>Cancelling returns stock to inventory{o.payment_status === 'paid' ? ' and flags a refund as due' : ''}.</p>}
          <button className="btn" disabled={status === o.order_status}>Update status</button>
        </form>
        <div className="panel">
          <h3>Shipping</h3>
          <div className="form-grid">
            <label className="field">Courier<input type="text" value={ship.courier_name} onChange={(e) => setShip({ ...ship, courier_name: e.target.value })} /></label>
            <label className="field">Tracking number<input type="text" value={ship.tracking_number} onChange={(e) => setShip({ ...ship, tracking_number: e.target.value })} /></label>
            <label className="field full">Tracking link<input type="url" value={ship.tracking_url} onChange={(e) => setShip({ ...ship, tracking_url: e.target.value })} placeholder="https://" /></label>
            <label className="field full">Estimated delivery<input type="date" value={ship.estimated_delivery} onChange={(e) => setShip({ ...ship, estimated_delivery: e.target.value })} /></label>
          </div>
          <button className="btn ghost" onClick={() => saveShip(false)}>Save</button>{' '}
          {!['shipped', 'delivered', 'cancelled'].includes(o.order_status) && <button className="btn" onClick={() => saveShip(true)}>Save &amp; mark shipped</button>}{' '}
          <button className="btn ghost" onClick={() => run(() => api.post(`/admin/orders/${id}/shiprocket`), 'Sent to Shiprocket')} title="Requires Shiprocket credentials on the server">Send to Shiprocket</button>
        </div>
      </div>

      <div className="panel">
        <h3>Refunds</h3>
        {o.refunds && o.refunds.length > 0 && (
          <table className="t" style={{ marginBottom: 16 }}><thead><tr><th>Date</th><th className="num">Amount</th><th>Status</th><th>Reason</th><th></th></tr></thead><tbody>
            {o.refunds.map((r) => (
              <tr key={r.id}><td>{fmtDate(r.created_at)}</td><td className="num">{inr(r.amount)}</td><td><Status s={r.status} /></td><td>{r.reason || '—'}</td>
                <td>{r.status === 'pending' && <><button className="btn ghost sm" onClick={() => run(() => api.patch(`/admin/refunds/${r.id}`, { status: 'processed' }), 'Marked processed')}>Mark processed</button> <button className="btn ghost sm" onClick={() => run(() => api.patch(`/admin/refunds/${r.id}`, { status: 'failed' }), 'Marked failed')}>Failed</button></>}</td></tr>
            ))}
          </tbody></table>
        )}
        {refundable ? (
          <form onSubmit={doRefund}>
            <div className="form-grid">
              <label className="field">Amount (₹)<input type="number" step="0.01" min={1} required value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></label>
              <label className="field">Method<select value={refund.method} onChange={(e) => setRefund({ ...refund, method: e.target.value as any })}>{o.payment_method === 'razorpay' && <option value="razorpay">Refund via Razorpay</option>}<option value="manual">Recorded manually (refunded outside the site)</option></select></label>
              <label className="field full">Reason<input type="text" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></label>
            </div>
            <button className="btn">Issue refund</button>
          </form>
        ) : <p className="muted">Refunds can be issued once an order has been paid.</p>}
      </div>

      <div className="panel"><h3>Timeline</h3>
        <ul className="timeline">{[...(o.events || [])].reverse().map((e, n) => <li key={n}>{label(e.status)}{e.note && <> – {e.note}</>}<small>{fmtDateTime(e.created_at)}</small></li>)}</ul>
      </div>
    </>
  );
}
