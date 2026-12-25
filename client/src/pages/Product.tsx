import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Seo from '../components/Seo';
import ProductCard, { Price } from '../components/ProductCard';
import { HeartIcon } from '../components/Icons';
import { api, ApiError } from '../lib/api';
import { inr, isAvailable, unitPrice } from '../lib/format';
import { useCart, useSite, useToast, useWishlist } from '../lib/store';
import type { Product } from '../lib/types';

export default function ProductPage() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { site } = useSite();
  const { add, setDrawerOpen } = useCart();
  const { ids, toggle } = useWishlist();
  const { toast } = useToast();

  const [p, setP] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [img, setImg] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [size, setSize] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [needs, setNeeds] = useState(false);

  useEffect(() => {
    setP(null); setNotFound(false); setImg(0); setQty(1); setNeeds(false);
    api.get<{ product: Product; related: Product[] }>(`/products/${slug}`)
      .then((r) => {
        setP(r.product); setRelated(r.related);
        setSize(r.product.sizes.length === 1 ? r.product.sizes[0] : null);
        setColour(r.product.colours.length === 1 ? r.product.colours[0] : null);
      })
      .catch((e) => { if (e instanceof ApiError && e.status === 404) setNotFound(true); else toast('Could not load this product', 'error'); });
  }, [slug]);

  if (notFound) return (<div className="empty container"><h2>This piece could not be found</h2><p className="muted">It may no longer be available.</p><Link className="btn" to="/shop">Back to shop</Link></div>);
  if (!p) return <div className="loader" />;

  const available = isAvailable(p);
  const maxQty = p.made_to_order ? 10 : Math.min(10, p.stock);
  const wished = ids.has(p.id);
  const est = site?.shipping.estimate;
  const images = p.images.length ? p.images : [{ id: 'none', url: '', alt: p.name, is_sample: false }];

  const choose = () => {
    if ((p.sizes.length > 1 && !size) || (p.colours.length > 1 && !colour)) { setNeeds(true); toast('Please select your size and colour', 'error'); return false; }
    add(p, { size: size ?? p.sizes[0] ?? null, colour: colour ?? p.colours[0] ?? null, quantity: qty });
    return true;
  };

  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description,
    image: images.map((i) => (i.url.startsWith('http') ? i.url : window.location.origin + i.url)),
    category: p.category_name,
    offers: { '@type': 'Offer', priceCurrency: 'INR', price: (unitPrice(p) / 100).toFixed(2), availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: window.location.href }
  };

  return (
    <>
      <Seo title={p.name} description={p.description.slice(0, 160)} image={images[0].url} type="product" jsonLd={ld} />
      <div className="container">
        <div className="crumbs" style={{ paddingTop: 22 }}>
          <Link to="/">Home</Link> / <Link to="/shop">Shop</Link>{p.category_slug && <> / <Link to={`/collections/${p.category_slug}`}>{p.category_name}</Link></>} / {p.name}
        </div>
        <div className="pdp">
          <div className="gallery">
            <div className="thumbs" role="tablist" aria-label="Product images">
              {images.map((im, n) => (<button key={im.id} className={n === img ? 'on' : ''} onClick={() => { setImg(n); setZoom(false); }} aria-label={`Image ${n + 1}`}>{im.url && <img src={im.url} alt="" />}</button>))}
            </div>
            <div className={`main-img ${zoom ? 'zoom' : ''}`} onClick={() => setZoom((z) => !z)}>
              {images[img].url ? <img src={images[img].url} alt={images[img].alt || p.name} /> : <div className="skeleton" style={{ height: '100%' }} />}
            </div>
          </div>

          <div>
            {p.category_name && <span className="eyebrow">{p.category_name}</span>}
            <h1>{p.name}</h1>
            <Price p={p} />
            {p.is_sample && <div className="sample-note"><strong>Sample listing.</strong> This is a placeholder product with sample imagery, shown until real inventory and photography are added. It is not available for purchase as shown.</div>}
            <p>{p.description}</p>

            {p.sizes.length > 0 && (
              <>
                <div className="opt-label"><span>Size{size ? `: ${size}` : ''}</span></div>
                <div className="chips" role="radiogroup" aria-label="Size">
                  {p.sizes.map((s) => (<button key={s} role="radio" aria-checked={size === s} className={`chip ${size === s ? 'on' : ''}`} onClick={() => { setSize(s); setNeeds(false); }}>{s}</button>))}
                </div>
                {needs && !size && p.sizes.length > 1 && <p style={{ color: 'var(--danger)', fontSize: '.85rem', marginTop: 8 }}>Please select a size</p>}
              </>
            )}
            {p.colours.length > 0 && (
              <>
                <div className="opt-label"><span>Colour{colour ? `: ${colour}` : ''}</span></div>
                <div className="chips" role="radiogroup" aria-label="Colour">
                  {p.colours.map((c) => (<button key={c} role="radio" aria-checked={colour === c} className={`chip ${colour === c ? 'on' : ''}`} onClick={() => { setColour(c); setNeeds(false); }}>{c}</button>))}
                </div>
                {needs && !colour && p.colours.length > 1 && <p style={{ color: 'var(--danger)', fontSize: '.85rem', marginTop: 8 }}>Please select a colour</p>}
              </>
            )}

            <div className="opt-label"><span>Quantity</span>
              {p.made_to_order ? <span className="stock-ok">Made to order</span> : p.stock === 0 ? <span className="stock-out">Out of stock</span> : p.stock <= 3 ? <span className="stock-low">Only {p.stock} left</span> : <span className="stock-ok">In stock</span>}
            </div>
            <div className="qty" aria-label="Quantity">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1 || !available} aria-label="Decrease quantity">−</button>
              <span aria-live="polite">{qty}</span>
              <button onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty || !available} aria-label="Increase quantity">+</button>
            </div>

            <div className="buy-row">
              <button className="btn" disabled={!available} onClick={() => { if (choose()) { setDrawerOpen(true); } }}>{available ? 'Add to Cart' : 'Sold Out'}</button>
              <button className="btn gold" disabled={!available} onClick={() => { if (choose()) nav('/checkout'); }}>Buy Now</button>
              <button className="btn ghost" aria-pressed={wished} aria-label="Wishlist" style={{ flex: '0 0 auto', minWidth: 0, padding: '0 18px' }}
                onClick={async () => { const r = await toggle(p.id); if (r === 'login') { toast('Please sign in to save items'); nav('/login', { state: { from: `/product/${p.slug}` } }); } else toast(r === 'added' ? 'Saved to wishlist' : 'Removed from wishlist'); }}>
                <HeartIcon filled={wished} width={20} height={20} />
              </button>
            </div>
            {est && (
              <div className="delivery-note" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <span>{p.made_to_order ? 'Made to order – timeline confirmed after you enquire.' : `Dispatched within ${site!.shipping.dispatch_hours ?? 24} hours.`} Estimated delivery in {est.min}–{est.max} days within India.{site!.shipping.free_above > 0 && ` Free shipping above ${inr(site!.shipping.free_above)}.`}</span>
                {!p.made_to_order && (site!.shipping.return_days ?? 7) > 0 && <span>Free returns within {site!.shipping.return_days ?? 7} days. <Link className="link" to="/return-refund-policy">Details</Link></span>}
              </div>
            )}

            <div className="accordion" style={{ marginTop: 30 }}>
              <details open><summary>Fabric &amp; details</summary><p>{p.fabric || 'Details to be confirmed.'}</p></details>
              <details><summary>Care instructions</summary><p>{p.care || 'Care instructions to be confirmed.'}</p></details>
              <details><summary>Shipping &amp; returns</summary><p>{site?.policies.shipping[0]} <Link className="link" to="/return-refund-policy">Return &amp; refund policy</Link></p></details>
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section style={{ padding: '20px 0 90px' }}>
            <div className="section-head" style={{ marginBottom: 32 }}><h2>You May Also Like</h2><div className="ornament" /></div>
            <div className="product-grid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
          </section>
        )}
      </div>
    </>
  );
}
