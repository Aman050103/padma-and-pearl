import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import ProductCard from '../components/ProductCard';
import { api } from '../lib/api';
import { useAuth, useWishlist } from '../lib/store';
import type { Product } from '../lib/types';

export default function Wishlist() {
  const { user, ready } = useAuth();
  const { ids } = useWishlist();
  const [items, setItems] = useState<Product[] | null>(null);

  useEffect(() => {
    if (!user) return;
    api.get<{ products: Product[] }>('/wishlist').then((r) => setItems(r.products)).catch(() => setItems([]));
  }, [user]);

  if (!ready) return <div className="loader" />;
  const shown = items?.filter((p) => ids.has(p.id));
  return (
    <>
      <Seo title="Wishlist" noindex />
      <div className="page-head"><div className="container"><h1>Wishlist</h1></div></div>
      <div className="container" style={{ padding: '44px 24px 90px' }}>
        {!user ? (
          <div className="empty"><div className="ornament" /><h3>Sign in to see your wishlist</h3><p className="muted">Save the pieces you love and return to them anytime.</p><Link className="btn" to="/login" state={{ from: '/wishlist' }}>Sign In</Link></div>
        ) : !shown ? <div className="loader" /> : shown.length === 0 ? (
          <div className="empty"><div className="ornament" /><h3>Your wishlist is empty</h3><Link className="btn" to="/shop">Discover the collection</Link></div>
        ) : <div className="product-grid">{shown.map((p) => <ProductCard key={p.id} p={p} />)}</div>}
      </div>
    </>
  );
}
