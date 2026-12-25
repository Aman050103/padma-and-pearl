import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ProductCard from '../components/ProductCard';
import { api, errMsg } from '../lib/api';
import { useSite } from '../lib/store';
import type { Product } from '../lib/types';

interface Result { products: Product[]; total: number; page: number; pages: number }

const SORTS = [
  { v: 'popular', l: 'Most popular' },
  { v: 'newest', l: 'Newest' },
  { v: 'price_asc', l: 'Price: low to high' },
  { v: 'price_desc', l: 'Price: high to low' }
];

/** Handles /shop, /collections/:slug and /festive-collection with the same filtering UI. */
export default function Shop({ festive = false }: { festive?: boolean }) {
  const { slug } = useParams();
  const [sp, setSp] = useSearchParams();
  const { categories } = useSite();
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const q = sp.get('q') || '';
  const sort = sp.get('sort') || 'popular';
  const page = Number(sp.get('page') || 1);
  const inStock = sp.get('inStock') === 'true';
  const minPrice = sp.get('min') || '';
  const maxPrice = sp.get('max') || '';
  const category = slug || undefined;
  const current = categories.find((c) => c.slug === category);

  const setParam = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (k !== 'page') n.delete('page');
    setSp(n, { replace: true });
  };

  useEffect(() => {
    let live = true;
    setRes(null); setError('');
    const params = new URLSearchParams({ sort, page: String(page), limit: '12' });
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (festive) params.set('festive', 'true');
    if (inStock) params.set('inStock', 'true');
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    api.get<Result>(`/products?${params}`).then((r) => live && setRes(r)).catch((e) => live && setError(errMsg(e)));
    return () => { live = false; };
  }, [q, sort, page, category, festive, inStock, minPrice, maxPrice]);

  const title = festive ? 'Festive Collection' : q ? `Results for “${q}”` : current?.name || 'Shop All';
  const blurb = festive ? 'Statement pieces for celebrations and special occasions.' : current?.description || (q ? '' : 'The complete Padma & Pearl collection.');

  return (
    <>
      <Seo title={title} description={blurb || undefined} noindex={!!q} />
      <div className="page-head">
        <div className="container">
          <div className="crumbs"><Link to="/">Home</Link> / {category || festive ? <><Link to="/shop">Shop</Link> / </> : null}{title}</div>
          <h1>{title}</h1>
          {blurb && <p>{blurb}</p>}
        </div>
      </div>

      <div className="container shop-layout">
        {open && <div className="nav-scrim" style={{ zIndex: 70 }} onClick={() => setOpen(false)} />}
        <aside className={`filters ${open ? 'open' : ''}`} aria-label="Filters">
          <div className="filter-group">
            <h4>Categories</h4>
            <ul className="filter-list">
              <li><Link to="/shop"><button className={!category && !festive ? 'on' : ''}>All</button></Link></li>
              {categories.map((c) => (<li key={c.id}><Link to={`/collections/${c.slug}`}><button className={category === c.slug ? 'on' : ''}>{c.name} <span className="muted">({c.product_count})</span></button></Link></li>))}
              <li><Link to="/festive-collection"><button className={festive ? 'on' : ''}>Festive Collection</button></Link></li>
            </ul>
          </div>
          <div className="filter-group">
            <h4>Price (₹)</h4>
            <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const n = new URLSearchParams(sp); ['min', 'max'].forEach((k) => { const v = String(f.get(k) || ''); v ? n.set(k, v) : n.delete(k); }); n.delete('page'); setSp(n, { replace: true }); setOpen(false); }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input name="min" type="number" min={0} placeholder="Min" defaultValue={minPrice} aria-label="Minimum price" />
                <input name="max" type="number" min={0} placeholder="Max" defaultValue={maxPrice} aria-label="Maximum price" />
              </div>
              <button className="btn ghost sm" style={{ marginTop: 10 }}>Apply</button>
            </form>
          </div>
          <div className="filter-group">
            <label className="check"><input type="checkbox" checked={inStock} onChange={(e) => setParam('inStock', e.target.checked ? 'true' : null)} /> In stock only</label>
          </div>
          <button className="btn sm block filter-toggle" onClick={() => setOpen(false)}>Show results</button>
        </aside>

        <section aria-live="polite">
          <div className="toolbar">
            <button className="btn ghost sm filter-toggle" onClick={() => setOpen(true)}>Filters</button>
            <span className="muted">{res ? `${res.total} piece${res.total === 1 ? '' : 's'}` : 'Loading…'}</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '.78rem', letterSpacing: '.14em', textTransform: 'uppercase' }}>
              Sort
              <select value={sort} onChange={(e) => setParam('sort', e.target.value)} style={{ width: 'auto', margin: 0 }} aria-label="Sort products">
                {SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
              </select>
            </label>
          </div>

          {error ? <div className="alert">{error}</div> : !res ? (
            <div className="product-grid three">{Array.from({ length: 6 }).map((_, n) => <div key={n} className="skeleton" style={{ aspectRatio: '3/4' }} />)}</div>
          ) : res.products.length === 0 ? (
            <div className="empty"><div className="ornament" /><h3>No pieces found</h3><p className="muted">Try adjusting your filters or search.</p><Link className="btn" to="/shop">View everything</Link></div>
          ) : (
            <div className="product-grid three">{res.products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          )}

          {res && res.pages > 1 && (
            <nav className="pager" aria-label="Pagination">
              <button disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>‹</button>
              {Array.from({ length: res.pages }).map((_, n) => (<button key={n} className={page === n + 1 ? 'on' : ''} onClick={() => setParam('page', String(n + 1))} aria-current={page === n + 1}>{n + 1}</button>))}
              <button disabled={page >= res.pages} onClick={() => setParam('page', String(page + 1))}>›</button>
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
