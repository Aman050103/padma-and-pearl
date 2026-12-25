import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import OrderView from '../components/OrderView';
import { api, ApiError, errMsg } from '../lib/api';
import { INDIAN_STATES } from '../lib/format';
import { useAuth, useToast } from '../lib/store';
import type { Address, Order } from '../lib/types';

function Orders() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const { toast } = useToast();
  const load = () => api.get<{ orders: Order[] }>('/orders/mine').then((r) => setOrders(r.orders)).catch((e) => toast(errMsg(e), 'error'));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);
  const cancel = async (o: Order) => {
    if (!confirm(`Cancel order ${o.order_number}?`)) return;
    try { await api.post(`/orders/${o.order_number}/cancel`, {}); toast('Order cancelled'); load(); } catch (e) { toast(errMsg(e), 'error'); }
  };
  if (!orders) return <div className="loader" />;
  if (!orders.length) return <div className="empty"><div className="ornament" /><h3>No orders yet</h3><Link className="btn" to="/shop">Start Shopping</Link></div>;
  return <>{orders.map((o) => <OrderView key={o.id} o={o} onCancel={() => cancel(o)} />)}</>;
}

const blank = { label: 'Home', full_name: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '', is_default: false };

function Addresses() {
  const [list, setList] = useState<Address[] | null>(null);
  const [edit, setEdit] = useState<(typeof blank & { id?: string }) | null>(null);
  const [err, setErr] = useState('');
  const { toast } = useToast();
  const load = () => api.get<{ addresses: Address[] }>('/addresses').then((r) => setList(r.addresses));
  useEffect(() => { load().catch(() => setList([])); }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr('');
    try {
      const { id, ...body } = edit!;
      if (id) await api.put(`/addresses/${id}`, body); else await api.post('/addresses', body);
      setEdit(null); toast('Address saved'); load();
    } catch (x) { setErr(x instanceof ApiError ? x.message : errMsg(x)); }
  };
  const del = async (id: string) => { if (confirm('Delete this address?')) { await api.del(`/addresses/${id}`); load(); } };
  const set = (k: string) => (e: any) => setEdit((s) => ({ ...s!, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  if (edit) return (
    <form className="card" onSubmit={save}>
      <h3>{edit.id ? 'Edit address' : 'New address'}</h3>
      {err && <div className="alert">{err}</div>}
      <div className="form-grid">
        <label className="field">Label<input type="text" value={edit.label} onChange={set('label')} /></label>
        <label className="field">Full name<input type="text" required value={edit.full_name} onChange={set('full_name')} /></label>
        <label className="field">Phone<input type="tel" required value={edit.phone} onChange={set('phone')} /></label>
        <label className="field">PIN code<input type="text" required maxLength={6} value={edit.pincode} onChange={set('pincode')} /></label>
        <label className="field full">Address line 1<input type="text" required value={edit.line1} onChange={set('line1')} /></label>
        <label className="field full">Address line 2<input type="text" value={edit.line2 || ''} onChange={set('line2')} /></label>
        <label className="field">City<input type="text" required value={edit.city} onChange={set('city')} /></label>
        <label className="field">State<select required value={edit.state} onChange={set('state')}><option value="">Select</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
      </div>
      <label className="check"><input type="checkbox" checked={edit.is_default} onChange={set('is_default')} /> Make this my default address</label>
      <button className="btn">Save address</button> <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
    </form>
  );
  if (!list) return <div className="loader" />;
  return (
    <>
      <div className="address-grid">
        {list.map((a) => (
          <div className="card" key={a.id}>
            <strong>{a.label}</strong> {a.is_default && <span className="status good">Default</span>}
            <p className="muted" style={{ margin: '8px 0 14px' }}>{a.full_name}<br />{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
            <button className="btn ghost sm" onClick={() => setEdit({ ...blank, ...a, line2: a.line2 || '' })}>Edit</button> <button className="btn ghost sm" onClick={() => del(a.id)}>Delete</button>
          </div>
        ))}
      </div>
      {list.length === 0 && <p className="muted">You have no saved addresses.</p>}
      <p style={{ marginTop: 20 }}><button className="btn" onClick={() => setEdit({ ...blank })}>Add new address</button></p>
    </>
  );
}

function Profile() {
  const { user, setUser, logout } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [pw, setPw] = useState({ current: '', next: '' });
  const saveProfile = async (e: FormEvent) => { e.preventDefault(); try { const r = await api.patch<{ user: any }>('/auth/me', { name, phone }); setUser(r.user); toast('Profile updated'); } catch (x) { toast(errMsg(x), 'error'); } };
  const changePw = async (e: FormEvent) => { e.preventDefault(); try { await api.post('/auth/change-password', pw); setPw({ current: '', next: '' }); toast('Password changed'); } catch (x) { toast(errMsg(x), 'error'); } };
  return (
    <div className="grid-2">
      <form className="card" onSubmit={saveProfile}>
        <h3>Your details</h3>
        <label className="field">Name<input type="text" required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Email<input type="email" value={user?.email} disabled /></label>
        <label className="field">Phone<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <button className="btn">Save</button>
      </form>
      <div>
        <form className="card" onSubmit={changePw}>
          <h3>Change password</h3>
          <label className="field">Current password<input type="password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></label>
          <label className="field">New password<input type="password" required minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></label>
          <button className="btn">Update password</button>
        </form>
        <p style={{ marginTop: 20 }}><button className="btn ghost" onClick={logout}>Sign out</button></p>
      </div>
    </div>
  );
}

export default function Account() {
  const { user, ready } = useAuth();
  const { tab = 'orders' } = useParams();
  if (!ready) return <div className="loader" />;
  if (!user) return <Navigate to="/login" state={{ from: '/account' }} replace />;
  const tabs = [{ k: 'orders', l: 'My Orders' }, { k: 'addresses', l: 'Addresses' }, { k: 'profile', l: 'Profile' }];
  return (
    <>
      <Seo title="My Account" noindex />
      <div className="page-head"><div className="container"><h1>My Account</h1><p>Welcome, {user.name.split(' ')[0]}.</p></div></div>
      <div className="container" style={{ padding: '36px 24px 90px' }}>
        <div className="tabs">
          {tabs.map((t) => <NavLink key={t.k} to={`/account/${t.k}`} className={tab === t.k ? 'on' : ''}>{t.l}</NavLink>)}
          <NavLink to="/wishlist">Wishlist</NavLink>
          {user.role === 'admin' && <NavLink to="/admin">Admin dashboard</NavLink>}
        </div>
        {tab === 'orders' && <Orders />}
        {tab === 'addresses' && <Addresses />}
        {tab === 'profile' && <Profile />}
      </div>
    </>
  );
}
