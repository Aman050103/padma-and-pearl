import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useCart, useSite, useWishlist } from '../lib/store';
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from './Icons';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/shop', label: 'Shop All' },
  { to: '/collections/sarees', label: 'Sarees' },
  { to: '/collections/suits-kurtas', label: 'Suits & Kurtas' },
  { to: '/collections/dupattas-stoles', label: 'Dupattas & Stoles' },
  { to: '/collections/dresses', label: 'Dresses' },
  { to: '/festive-collection', label: 'Festive Collection' },
  { to: '/custom-designs', label: 'Custom Designs' },
  { to: '/our-story', label: 'Our Story' },
  { to: '/ajrakh-heritage', label: 'Ajrakh Heritage' },
  { to: '/contact', label: 'Contact Us' }
];

export default function Header() {
  const { site } = useSite();
  const { user } = useAuth();
  const { count, setDrawerOpen } = useCart();
  const { ids } = useWishlist();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => { setMenu(false); setSearch(false); }, [loc.pathname, loc.search]);
  useEffect(() => {
    document.body.style.overflow = menu ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menu]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) nav(`/shop?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <>
      {site?.announcement?.enabled && site.announcement.text && <div className="announce">{site.announcement.text}</div>}
      <header className="header">
        <div className="container header-top">
          <div className="header-left">
            <button className="icon-btn menu-toggle" aria-label="Open menu" onClick={() => setMenu(true)}><MenuIcon /></button>
            <button className="icon-btn" aria-label="Search" aria-expanded={search} onClick={() => setSearch((s) => !s)}><SearchIcon /></button>
          </div>
          <Link to="/" className="brand" aria-label="Padma & Pearl – home">
            <span className="name">PADMA &amp; PEARL</span>
            <span className="tag">Tradition Woven Into Timeless Elegance</span>
          </Link>
          <div className="header-icons">
            <Link to="/wishlist" className="icon-btn" aria-label="Wishlist">
              <HeartIcon />
              {ids.size > 0 && <span className="badge-count">{ids.size}</span>}
            </Link>
            <Link to={user ? (user.role === 'admin' ? '/admin' : '/account') : '/login'} className="icon-btn" aria-label={user ? 'My account' : 'Sign in'}><UserIcon /></Link>
            <button className="icon-btn" aria-label={`Shopping bag, ${count} items`} onClick={() => setDrawerOpen(true)}>
              <BagIcon />
              {count > 0 && <span className="badge-count">{count}</span>}
            </button>
          </div>
        </div>

        {menu && <div className="nav-scrim" onClick={() => setMenu(false)} />}
        <nav className={`nav ${menu ? 'open' : ''}`} aria-label="Main">
          <button className="icon-btn nav-close" aria-label="Close menu" onClick={() => setMenu(false)}><CloseIcon /></button>
          <div className="container">
            <ul>
              {NAV.map((n) => (
                <li key={n.to}><NavLink to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>{n.label}</NavLink></li>
              ))}
            </ul>
          </div>
        </nav>

        {search && (
          <div className="search-bar">
            <div className="container">
              <form onSubmit={submit} role="search">
                <input type="search" autoFocus placeholder="Search sarees, kurtas, dupattas…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" style={{ margin: 0 }} />
                <button className="btn" type="submit">Search</button>
              </form>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
