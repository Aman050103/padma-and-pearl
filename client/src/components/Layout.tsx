import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import CartDrawer from './CartDrawer';
import { useSite } from '../lib/store';

export default function Layout() {
  const { pathname } = useLocation();
  const { error, reload, loading, site } = useSite();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);

  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <Header />
      <main id="main">
        {loading && !site ? <div className="loader" aria-label="Loading" /> : error && !site ? (
          <div className="empty container">
            <h2>We could not load the store</h2>
            <p className="muted">Please check your connection and try again.</p>
            <button className="btn" onClick={reload}>Try again</button>
          </div>
        ) : <Outlet />}
      </main>
      <Footer />
      <CartDrawer />
    </>
  );
}
