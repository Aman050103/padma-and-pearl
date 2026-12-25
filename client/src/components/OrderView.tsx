import { Link } from 'react-router-dom';
import type { Order } from '../lib/types';
import { fmtDate, fmtDateTime, inr, label } from '../lib/format';

export const statusTone = (s: string) =>
  ['delivered', 'paid', 'confirmed', 'refunded', 'processed'].includes(s) ? 'good'
  : ['cancelled', 'failed', 'returned'].includes(s) ? 'bad'
  : ['pending', 'cod_pending', 'refund_pending', 'partially_refunded', 'return_requested'].includes(s) ? 'warn' : '';

export const Status = ({ s }: { s: string }) => <span className={`status ${statusTone(s)}`}>{label(s)}</span>;

const STEPS = [
  { k: 'confirmed', l: 'Confirmed' },
  { k: 'processing', l: 'Preparing' },
  { k: 'shipped', l: 'Shipped' },
  { k: 'delivered', l: 'Delivered' }
];
const RANK: Record<string, number> = { pending: -1, confirmed: 0, processing: 1, shipped: 2, delivered: 3 };

export function OrderProgress({ o }: { o: Order }) {
  if (['cancelled', 'returned', 'return_requested'].includes(o.order_status)) return <p><Status s={o.order_status} /></p>;
  const r = RANK[o.order_status] ?? -1;
  return <div className="progress" aria-label={`Order status: ${label(o.order_status)}`}>{STEPS.map((s, i) => <div key={s.k} className={i <= r ? 'done' : ''}>{s.l}</div>)}</div>;
}

export default function OrderView({ o, onCancel }: { o: Order; onCancel?: () => void }) {
  const a = o.shipping_address;
  const canCancel = ['pending', 'confirmed'].includes(o.order_status);
  return (
    <div className="card order-card">
      <div className="order-head">
        <div><strong style={{ fontFamily: 'var(--serif)', fontSize: '1.4rem' }}>Order {o.order_number}</strong><br /><small className="muted">Placed {fmtDate(o.created_at)}</small></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><Status s={o.order_status} /><Status s={o.payment_status} /></div>
      </div>
      <OrderProgress o={o} />
      {o.items.map((i) => (
        <div className="order-item" key={i.id}>
          {i.image_url ? <img src={i.image_url} alt="" /> : <div className="skeleton" style={{ width: 56, aspectRatio: '3/4' }} />}
          <span>{i.name}<br /><small className="muted">{[i.size, i.colour].filter(Boolean).join(' · ')} × {i.quantity}</small></span>
          <span>{inr(i.unit_price * i.quantity)}</span>
        </div>
      ))}
      <div className="grid-2" style={{ marginTop: 18 }}>
        <div>
          <strong style={{ fontWeight: 500 }}>Delivering to</strong>
          <p className="muted" style={{ margin: '4px 0 0' }}>{a.full_name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
          {o.estimated_delivery && !['delivered', 'cancelled'].includes(o.order_status) && <p style={{ marginTop: 10 }}><small>Estimated delivery by <strong>{fmtDate(o.estimated_delivery)}</strong></small></p>}
          {(o.courier_name || o.tracking_number) && (
            <p style={{ marginTop: 10 }}><small>Courier: <strong>{o.courier_name || '—'}</strong><br />Tracking no.: <strong>{o.tracking_number || '—'}</strong>{o.tracking_url && <> · <a className="link" href={o.tracking_url} target="_blank" rel="noopener noreferrer">Track shipment</a></>}</small></p>
          )}
        </div>
        <div>
          <div className="sum-row"><span>Subtotal</span><span>{inr(o.subtotal)}</span></div>
          {o.discount > 0 && <div className="sum-row"><span>Discount {o.offer_code && `(${o.offer_code})`}</span><span>−{inr(o.discount)}</span></div>}
          <div className="sum-row"><span>Shipping</span><span>{o.shipping_fee ? inr(o.shipping_fee) : 'Free'}</span></div>
          {o.cod_fee > 0 && <div className="sum-row"><span>COD fee</span><span>{inr(o.cod_fee)}</span></div>}
          <div className="sum-row total"><span>Total</span><span>{inr(o.total)}</span></div>
          <small className="muted">{o.payment_method === 'cod' ? 'Cash on Delivery' : 'Paid online via Razorpay'}</small>
        </div>
      </div>
      {o.events && o.events.length > 0 && (
        <details style={{ marginTop: 18 }}>
          <summary style={{ cursor: 'pointer', fontSize: '.76rem', letterSpacing: '.2em', textTransform: 'uppercase' }}>Order history</summary>
          <ul className="timeline">{[...o.events].reverse().map((e, n) => (<li key={n}>{label(e.status)}{e.note && <> – {e.note}</>}<small>{fmtDateTime(e.created_at)}</small></li>))}</ul>
        </details>
      )}
      <div style={{ marginTop: 18, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {onCancel && canCancel && <button className="btn ghost sm" onClick={onCancel}>Cancel order</button>}
        <Link className="btn ghost sm" to="/contact">Need help?</Link>
      </div>
    </div>
  );
}
