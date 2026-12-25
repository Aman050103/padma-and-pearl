import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/Seo';
import OrderView from '../components/OrderView';
import { api, errMsg } from '../lib/api';
import { useToast } from '../lib/store';
import type { Order } from '../lib/types';

export function TrackOrder() {
  const [sp] = useSearchParams();
  const [order, setOrder] = useState(sp.get('order') || '');
  const [email, setEmail] = useState('');
  const token = sp.get('token') || '';
  const [res, setRes] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  const lookup = async (q: URLSearchParams) => {
    setBusy(true); setError('');
    try { setRes((await api.get<{ order: Order }>(`/orders/track?${q}`)).order); }
    catch (e) { setRes(null); setError(errMsg(e)); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (order && token) lookup(new URLSearchParams({ order, token })); /* eslint-disable-next-line */ }, []);

  const submit = (e: FormEvent) => { e.preventDefault(); lookup(new URLSearchParams({ order: order.trim(), email: email.trim() })); };
  const cancel = async () => {
    if (!res || !confirm(`Cancel order ${res.order_number}?`)) return;
    try { const r = await api.post<{ order: Order }>(`/orders/${res.order_number}/cancel`, { token: res.tracking_token }); setRes(r.order); toast('Order cancelled'); } catch (e) { toast(errMsg(e), 'error'); }
  };

  return (
    <>
      <Seo title="Track Your Order" noindex />
      <div className="page-head"><div className="container"><h1>Track Your Order</h1><p>Enter your order number and the email used at checkout.</p></div></div>
      <div className="container" style={{ padding: '40px 24px 90px', maxWidth: 860 }}>
        {!(res && token) && (
          <form className="card" onSubmit={submit} style={{ marginBottom: 28 }}>
            <div className="form-grid">
              <label className="field">Order number<input type="text" required placeholder="e.g. PP1001" value={order} onChange={(e) => setOrder(e.target.value)} /></label>
              <label className="field">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            </div>
            <button className="btn" disabled={busy}>{busy ? 'Searching…' : 'Track Order'}</button>
          </form>
        )}
        {error && <div className="alert">{error}</div>}
        {busy && !res && <div className="loader" />}
        {res && <OrderView o={res} onCancel={cancel} />}
      </div>
    </>
  );
}

export function OrderConfirmation() {
  const [sp] = useSearchParams();
  const order = sp.get('order') || '';
  const token = sp.get('token') || '';
  const [res, setRes] = useState<Order | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!order || !token) return;
    api.get<{ order: Order }>(`/orders/track?${new URLSearchParams({ order, token })}`).then((r) => setRes(r.order)).catch((e) => setError(errMsg(e)));
  }, [order, token]);
  return (
    <>
      <Seo title="Order Confirmed" noindex />
      <div className="container" style={{ padding: '56px 24px 90px', maxWidth: 860 }}>
        <div className="center" style={{ marginBottom: 32 }}>
          <div className="ornament" />
          <span className="eyebrow">Thank you</span>
          <h1>Your order is placed</h1>
          <p className="muted">A confirmation has been emailed to you. Keep your order number handy: <strong>{order}</strong></p>
        </div>
        {error && <div className="alert">{error}</div>}
        {!res && !error && <div className="loader" />}
        {res && <OrderView o={res} />}
        <p className="center" style={{ marginTop: 28 }}><Link className="btn" to="/shop">Continue Shopping</Link></p>
      </div>
    </>
  );
}
