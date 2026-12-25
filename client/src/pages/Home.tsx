import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import ProductCard from '../components/ProductCard';
import Newsletter from '../components/Newsletter';
import { Glyph } from '../components/Icons';
import { api } from '../lib/api';
import { useSite } from '../lib/store';
import type { Product } from '../lib/types';

function Hero() {
  const { site } = useSite();
  const banners = site?.banners ?? [];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % banners.length), 7000);
    return () => clearInterval(t);
  }, [banners.length]);

  const b = banners[i];
  const h = site!.hero;
  // Fall back to the editable hero copy if no banners are configured
  const title = b?.title || h.heading;
  const sub = b?.subtitle || h.subheading;
  const desc = b?.description || h.description;

  return (
    <section className="hero" aria-label="Featured">
      {banners.map((x, n) => (
        <div key={x.id} className={`hero-slide ${n === i ? 'active' : ''}`} style={x.image_url ? { backgroundImage: `url(${x.image_url})` } : undefined} aria-hidden="true" />
      ))}
      <div className="container">
        <div className="hero-inner" key={i}>
          <h1>{title}</h1>
          <p className="sub">{sub}</p>
          <p className="desc">{desc}</p>
          <div className="hero-actions">
            <Link className="btn gold" to={b?.cta_link || '/shop'}>{b?.cta_label || 'Shop Collection'}</Link>
            <Link className="btn light" to="/our-story">Discover Our Story</Link>
          </div>
        </div>
      </div>
      {banners.length > 1 && (
        <div className="hero-dots">
          {banners.map((x, n) => (<button key={x.id} className={n === i ? 'active' : ''} aria-label={`Show slide ${n + 1}`} onClick={() => setI(n)} />))}
        </div>
      )}
      <div className="strip" />
    </section>
  );
}

export default function Home() {
  const { site, categories } = useSite();
  const [best, setBest] = useState<Product[] | null>(null);
  useEffect(() => {
    api.get<{ products: Product[] }>('/products?featured=true&limit=8&sort=popular').then((r) => setBest(r.products)).catch(() => setBest([]));
  }, []);
  if (!site) return null;
  const story = site.ajrakh_story;
  const f = site.founder;
  const featured = categories.filter((c) => c.is_featured);

  return (
    <>
      <Seo description={site.brand.description} image={site.banners[0]?.image_url || undefined} />
      <Hero />

      {/* B. Featured collections */}
      <section className="section" aria-labelledby="coll-h">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Shop by category</span>
            <h2 id="coll-h">Featured Collections</h2>
            <div className="ornament" />
          </div>
          <div className="collection-grid">
            {featured.map((c) => (
              <Link key={c.id} to={`/collections/${c.slug}`} className="collection-card">
                {c.image_url && <img src={c.image_url} alt="" loading="lazy" />}
                <div className="cap"><h3>{c.name}</h3><span>Explore</span></div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* C. Best sellers */}
      <section className="section beige" aria-labelledby="best-h">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Most loved</span>
            <h2 id="best-h">Best Sellers</h2>
            <div className="ornament" />
          </div>
          {best === null ? <div className="loader" /> : best.length === 0 ? <p className="center muted">New pieces arriving soon.</p> : (
            <div className="product-grid">{best.map((p) => <ProductCard key={p.id} p={p} />)}</div>
          )}
          <div className="center" style={{ marginTop: 48 }}><Link className="btn ghost" to="/shop">View All Products</Link></div>
        </div>
      </section>

      {/* D. The Ajrakh story */}
      <section className="section" aria-labelledby="ajr-h">
        <div className="container split">
          <div className="split-media"><img src="/samples/story.svg" alt="Sample artwork inspired by Ajrakh patterns" loading="lazy" /></div>
          <div>
            <span className="eyebrow">Heritage</span>
            <h2 id="ajr-h">{story.title}</h2>
            <p style={{ fontFamily: 'var(--serif)', fontSize: '1.35rem', fontStyle: 'italic', color: 'var(--maroon)' }}>{story.intro}</p>
            {story.paragraphs.slice(0, 2).map((t, n) => <p key={n}>{t}</p>)}
            <Link className="btn ghost" to="/ajrakh-heritage">Explore Ajrakh Heritage</Link>
          </div>
        </div>
      </section>

      {/* E. Philosophy */}
      <section className="section indigo" aria-labelledby="phil-h" style={{ backgroundImage: 'var(--lattice)' }}>
        <div className="container">
          <div className="section-head"><span className="eyebrow">What guides us</span><h2 id="phil-h">Our Philosophy</h2></div>
          <div className="philosophy-grid">
            {site.philosophy.map((p) => (
              <div className="philosophy-item" key={p.title}><Glyph name={p.title} /><h3>{p.title}</h3><p>{p.text}</p></div>
            ))}
          </div>
        </div>
      </section>

      {/* F. Founder story */}
      <section className="section" aria-labelledby="fnd-h">
        <div className="container split rev">
          <div className="split-media"><img src={f.image} alt={`Portrait placeholder of ${f.name}`} loading="lazy" /></div>
          <div>
            <span className="eyebrow">The designer</span>
            <h2 id="fnd-h">{f.name}</h2>
            <p className="muted" style={{ letterSpacing: '.14em', textTransform: 'uppercase', fontSize: '.78rem' }}>{f.title}</p>
            <p>{f.story}</p>
            {f.quote && <blockquote className="pull-quote">{f.quote}</blockquote>}
            <Link className="btn ghost" to="/founder-story">Read Her Story</Link>
          </div>
        </div>
      </section>

      {/* G. Instagram gallery */}
      <section className="section beige" aria-labelledby="ig-h">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Follow along</span>
            <h2 id="ig-h">On Instagram</h2>
            <p className="muted">{site.instagram_gallery.handle}</p>
          </div>
          <div className="insta-grid">
            {site.instagram_gallery.images.slice(0, 6).map((src, n) => (
              <a key={n} href={site.brand.instagram || '#'} target="_blank" rel="noopener noreferrer" aria-label="View on Instagram">
                <img src={src} alt="" loading="lazy" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* H. Newsletter */}
      <Newsletter />
    </>
  );
}
