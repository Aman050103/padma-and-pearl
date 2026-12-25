import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useAuth } from '../../lib/store';
import { api } from '../../lib/api';
import Dashboard from './Dashboard';
import { ProductEdit, ProductList } from './Products';
import { OrderDetail, OrderList } from './Orders';
import { CustomerDetail, CustomerList } from './Customers';
import { BannersAdmin, CategoriesAdmin, OffersAdmin, ContentAdmin, SettingsAdmin } from './Site';
import Inbox from './Inbox';
import Reports from './Reports';
import { AuthForm } from '../Auth';

const LINKS = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/customers', label: 'Customers' },
  { to: '/admin/reports', label: 'Sales Reports' },
  { to: '/admin/banners', label: 'Homepage Banners' },
  { to: '/admin/collections', label: 'Collections' },
  { to: '/admin/offers', label: 'Offers' },
  { to: '/admin/content', label: 'Brand & Content' },
  { to: '/admin/settings', label: 'Shipping & Payments' },
  { to: '/admin/inbox', label: 'Inbox', badge: true }
];

export default function AdminApp() {
  const { user, ready, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const nav = useNavigate();

  useEffect(() => {
    if (user?.role === 'admin') api.get<{ totals: { unread: number } }>('/admin/stats').then((r) => setUnread(r.totals.unread)).catch(() => {});
  }, [user]);

  if (!ready) return <div className="loader" />;
  // Role check is enforced by the API on every request; this just routes people to the right screen.
  if (!user) return <><Helmet><meta name="robots" content="noindex" /><title>Admin sign in</title></Helmet><AuthForm mode="login" /></>;
  if (user.role !== 'admin') return <Navigate to="/account" replace />;

  return (
    <div className="admin">
      <Helmet><meta name="robots" content="noindex,nofollow" /><title>Admin | Padma & Pearl</title></Helmet>
      <div className="admin-mobile-bar"><button onClick={() => setOpen(true)} aria-label="Open menu">☰ Menu</button><strong>Padma &amp; Pearl Admin</strong></div>
      <aside className={`admin-side ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
        <span className="logo">PADMA &amp; PEARL</span>
        <small>Admin dashboard</small>
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            {l.label}{l.badge && unread > 0 && <span className="dot">{unread}</span>}
          </NavLink>
        ))}
        <Link to="/" style={{ marginTop: 18 }}>← View storefront</Link>
        <a href="#signout" onClick={async (e) => { e.preventDefault(); await logout(); nav('/'); }}>Sign out</a>
      </aside>
      <main className="admin-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<OrderList />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="products" element={<ProductList />} />
          <Route path="products/new" element={<ProductEdit />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="customers" element={<CustomerList />} />
          <Route path="customers/:id" element={<CustomerDetail />} />
          <Route path="reports" element={<Reports />} />
          <Route path="banners" element={<BannersAdmin />} />
          <Route path="collections" element={<CategoriesAdmin />} />
          <Route path="offers" element={<OffersAdmin />} />
          <Route path="content" element={<ContentAdmin />} />
          <Route path="settings" element={<SettingsAdmin />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}
