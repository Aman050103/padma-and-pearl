import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Seo from '../components/Seo';
import { api, ApiError, errMsg } from '../lib/api';
import { INDIAN_STATES, inr } from '../lib/format';
import { useAuth, useCart, useSite, useToast } from '../lib/store';
import type { Address, Order } from '../lib/types';

declare global { interface Window { Razorpay?: any } }

interface Quote { subtotal: number; discount: number; offer: { code: string; description: string } | null; shipping_fee: number; cod_fee: number; total: number; estimate: { min: number; max: number } }
interface PaymentInit { keyId: string; razorpayOrderId: string; amount: number; currency: string }

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

const empty = { full_name: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' };

export default function Checkout() {
  const { lines, clear } = useCart();
  const { user } = useAuth();
  const { site } = useSite();
  const { toast } = useToast();
  const nav = useNavigate();

  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [addr, setAddr] = useState({ ...empty, full_name: user?.name || '' });
  const [saved, setSaved] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState<string>('new');
  const [saveAddress, setSaveAddress] = useState(true);
  const [method, setMethod] = useState<'razorpay' | 'cod'>('razorpay');
  const [promo, setPromo] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string[]>>({});

  const pay = site?.payment;
  const methods = useMemo(() => {
    const m: ('razorpay' | 'cod')[] = [];
    if (pay?.razorpay_available) m.push('razorpay');
    if (pay?.cod_enabled) m.push('cod');
    return m;
  }, [pay]);

  useEffect(() => { if (methods.length && !methods.includes(method)) setMethod(methods[0]); }, [methods, method]);

  useEffect(() => {
    if (!user) return;
    setEmail((e) => e || user.email);
    api.get<{ addresses: Address[] }>('/addresses').then((r) => {
      setSaved(r.addresses);
      const def = r.addresses.find((a) => a.is_default) || r.addresses[0];
      if (def) setAddressId(def.id);
    }).catch(() => {});
  }, [user]);

  const items = useMemo(() => lines.map((l) => ({ productId: l.productId, quantity: l.quantity, size: l.size, colour: l.colour })), [lines]);

  useEffect(() => {
    if (!items.length) return;
    let live = true;
    setQuoteErr('');
    api.post<Quote>('/orders/quote', { items, offerCode: appliedCode || undefined, paymentMethod: method })
      .then((q) => live && setQuote(q))
      .catch((e) => { if (live) { setQuote(null); setQuoteErr(errMsg(e)); if (appliedCode && e instanceof ApiError && e.status === 400) setAppliedCode(''); } });
    return () => { live = false; };
  }, [items, appliedCode, method]);

  if (lines.length === 0) return (
    <div className="empty container"><div className="ornament" /><h2>Your bag is empty</h2><Link className="btn" to="/shop">Continue Shopping</Link></div>
  );

  const applyPromo = async () => {
    if (!promo.trim()) return;
    try {
      const q = await api.post<Quote>('/orders/quote', { items, offerCode: promo.trim(), paymentMethod: method });
      setAppliedCode(promo.trim()); setQuote(q); setPromoMsg({ ok: true, text: `${q.offer?.code} applied – you save ${inr(q.discount)}` });
    } catch (e) { setPromoMsg({ ok: false, text: errMsg(e) }); }
  };

  const verifyAndFinish = async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
    try {
      const v = await api.post<{ order: Order }>('/orders/verify-payment', r);
      clear();
      nav(`/order-confirmation?order=${v.order.order_number}&token=${v.order.tracking_token}`, { replace: true });
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setFieldErr({});
    if (!methods.length) { setError('No payment method is currently available. Please contact us to place your order.'); return; }
    setBusy(true);
    try {
      const body: any = { items, offerCode: appliedCode || undefined, paymentMethod: method, email, phone };
      if (user && addressId !== 'new') body.addressId = addressId;
      else { body.address = { ...addr, line2: addr.line2 || undefined }; body.saveAddress = !!user && saveAddress; }
      const r = await api.post<{ order: Order; payment?: PaymentInit }>('/orders', body);

      if (method === 'cod' || !r.payment) {
        clear();
        nav(`/order-confirmation?order=${r.order.order_number}&token=${r.order.tracking_token}`, { replace: true });
        return;
      }
      const ok = await loadRazorpay();
      if (!ok) throw new Error('Could not load the secure payment window. Please check your connection and try again.');
      const p = r.payment;
      const rz = new window.Razorpay({
        key: p.keyId, amount: p.amount, currency: p.currency, order_id: p.razorpayOrderId,
        name: 'Padma & Pearl', description: `Order ${r.order.order_number}`,
        prefill: { name: addr.full_name || user?.name, email, contact: phone },
        theme: { color: '#702D32' },
        handler: verifyAndFinish,
        modal: { ondismiss: () => { setBusy(false); setError(`Payment was not completed. Your order ${r.order.order_number} is held for 30 minutes – you can try again below.`); } }
      });
      rz.on('payment.failed', (resp: any) => {
        api.post('/orders/payment-failed', { razorpay_order_id: p.razorpayOrderId, reason: resp?.error?.description }).catch(() => {});
        setError(resp?.error?.description ? `Payment failed: ${resp.error.description}` : 'Payment failed. Please try again.');
        setBusy(false);
      });
      rz.open();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setFieldErr(err.fields);
      setError(errMsg(err));
      toast(errMsg(err), 'error');
      setBusy(false);
    }
  };

  const f = (k: keyof typeof empty) => ({
    value: addr[k], onChange: (e: any) => setAddr((a) => ({ ...a, [k]: e.target.value })), 'aria-invalid': !!fieldErr[k]
  });
  const err = (k: string) => fieldErr[k]?.[0] && <span style={{ color: 'var(--danger)', fontSize: '.8rem', textTransform: 'none', letterSpacing: 0 }}>{fieldErr[k][0]}</span>;

  return (
    <>
      <Seo title="Checkout" noindex />
      <div className="page-head"><div className="container"><h1>Checkout</h1></div></div>
      <div className="container">
        <form className="cart-layout" onSubmit={submit} noValidate={false}>
          <div>
            {!user && <div className="alert info">Checking out as a guest. <Link className="link" to="/login" state={{ from: '/checkout' }}>Sign in</Link> or <Link className="link" to="/register" state={{ from: '/checkout' }}>create an account</Link> to save addresses and view order history.</div>}
            {error && <div className="alert" role="alert">{error}</div>}

            <h3>Contact</h3>
            <div className="form-grid">
              <label className="field">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />{err('email')}</label>
              <label className="field">Phone<input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="10-digit mobile number" />{err('phone')}</label>
            </div>

            <h3 style={{ marginTop: 20 }}>Delivery address</h3>
            {saved.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                {saved.map((a) => (
                  <label key={a.id} className={`radio-card ${addressId === a.id ? 'on' : ''}`}>
                    <input type="radio" name="addr" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
                    <span><strong>{a.full_name} · {a.label}</strong><small>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.pincode} · {a.phone}</small></span>
                  </label>
                ))}
                <label className={`radio-card ${addressId === 'new' ? 'on' : ''}`}>
                  <input type="radio" name="addr" checked={addressId === 'new'} onChange={() => setAddressId('new')} />
                  <span><strong>Use a new address</strong></span>
                </label>
              </div>
            )}
            {addressId === 'new' && (
              <div className="form-grid">
                <label className="field">Full name<input type="text" required {...f('full_name')} autoComplete="name" />{err('full_name')}</label>
                <label className="field">Phone for delivery<input type="tel" required {...f('phone')} autoComplete="tel" />{err('phone')}</label>
                <label className="field full">Address line 1<input type="text" required {...f('line1')} autoComplete="address-line1" />{err('line1')}</label>
                <label className="field full">Address line 2 <span className="hint">(optional)</span><input type="text" {...f('line2')} autoComplete="address-line2" /></label>
                <label className="field">City<input type="text" required {...f('city')} autoComplete="address-level2" />{err('city')}</label>
                <label className="field">State
                  <select required {...f('state')}><option value="">Select state</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>{err('state')}
                </label>
                <label className="field">PIN code<input type="text" inputMode="numeric" maxLength={6} required {...f('pincode')} autoComplete="postal-code" />{err('pincode')}</label>
                {user && <label className="check full" style={{ alignSelf: 'end' }}><input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} /> Save this address</label>}
              </div>
            )}

            <h3 style={{ marginTop: 20 }}>Payment</h3>
            {methods.length === 0 ? (
              <div className="alert">Online ordering is not open yet because no payment method has been enabled. Please <Link className="link" to="/contact">contact us</Link>.</div>
            ) : methods.map((m) => (
              <label key={m} className={`radio-card ${method === m ? 'on' : ''}`}>
                <input type="radio" name="pay" checked={method === m} onChange={() => setMethod(m)} />
                {m === 'razorpay'
                  ? <span><strong>Pay online</strong><small>UPI, cards, net banking and wallets – processed securely by Razorpay. We never see your card details.</small></span>
                  : <span><strong>Cash on Delivery</strong><small>Pay when your order arrives{pay && pay.cod_fee > 0 ? ` (${inr(pay.cod_fee)} handling fee)` : ''}.</small></span>}
              </label>
            ))}
          </div>

          <aside className="summary">
            <h3>Order Summary</h3>
            {lines.map((l) => (
              <div className="sum-row" key={l.key} style={{ gap: 12 }}>
                <span>{l.name}<br /><small className="muted">{[l.size, l.colour].filter(Boolean).join(' · ')} × {l.quantity}</small></span>
                <span>{inr(l.unitPrice * l.quantity)}</span>
              </div>
            ))}
            <div className="promo">
              <input type="text" placeholder="Offer code" value={promo} onChange={(e) => setPromo(e.target.value)} aria-label="Offer code" />
              <button type="button" className="btn ghost sm" onClick={applyPromo}>Apply</button>
            </div>
            {promoMsg && <p style={{ fontSize: '.85rem', color: promoMsg.ok ? 'var(--ok)' : 'var(--danger)' }}>{promoMsg.text}</p>}
            {quoteErr && <div className="alert">{quoteErr}</div>}
            {quote && (
              <>
                <div className="sum-row"><span>Subtotal</span><span>{inr(quote.subtotal)}</span></div>
                {quote.discount > 0 && <div className="sum-row" style={{ color: 'var(--ok)' }}><span>Discount</span><span>−{inr(quote.discount)}</span></div>}
                <div className="sum-row"><span>Shipping</span><span>{quote.shipping_fee ? inr(quote.shipping_fee) : 'Free'}</span></div>
                {quote.cod_fee > 0 && <div className="sum-row"><span>COD fee</span><span>{inr(quote.cod_fee)}</span></div>}
                <div className="sum-row total"><span>Total</span><span>{inr(quote.total)}</span></div>
                <p className="muted" style={{ fontSize: '.84rem' }}>Estimated delivery in {quote.estimate.min}–{quote.estimate.max} days.</p>
              </>
            )}
            <button className="btn block" disabled={busy || !quote || methods.length === 0}>{busy ? 'Please wait…' : method === 'cod' ? 'Place Order' : 'Pay Securely'}</button>
            <p className="muted" style={{ fontSize: '.78rem', marginTop: 12, textAlign: 'center' }}>By placing your order you agree to our <Link className="link" to="/terms-and-conditions">Terms</Link> and <Link className="link" to="/return-refund-policy">Return Policy</Link>.</p>
          </aside>
        </form>
      </div>
    </>
  );
}
