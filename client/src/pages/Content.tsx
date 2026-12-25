import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { api, errMsg } from '../lib/api';
import { useSite, useToast } from '../lib/store';

const Head = ({ title, sub }: { title: string; sub?: string }) => (
  <div className="page-head"><div className="container"><h1>{title}</h1>{sub && <p>{sub}</p>}</div></div>
);

export function About() {
  const { site } = useSite();
  const a = site!.about_page;
  return (
    <>
      <Seo title={a.title} description={a.body[0]} />
      <Head title={a.title} sub={site!.brand.tagline} />
      <div className="prose">
        {a.body.map((t, n) => <p key={n} className={n === 0 ? 'drop' : ''}>{t}</p>)}
        <div className="ornament" />
        <p className="center"><Link className="btn" to="/shop">Explore the Collection</Link> <Link className="btn ghost" to="/founder-story">Meet the Founder</Link></p>
      </div>
    </>
  );
}

export function Founder() {
  const { site } = useSite();
  const f = site!.founder;
  return (
    <>
      <Seo title="Founder Story" description={f.story.slice(0, 160)} />
      <Head title="Founder Story" />
      <section className="section">
        <div className="container split">
          <div className="split-media"><img src={f.image} alt={`Portrait of ${f.name}`} /></div>
          <div>
            <h2>{f.name}</h2>
            <p className="muted" style={{ letterSpacing: '.14em', textTransform: 'uppercase', fontSize: '.78rem' }}>{f.title}</p>
            {f.story.split('\n').map((t, n) => <p key={n}>{t}</p>)}
            {f.quote && <blockquote className="pull-quote">{f.quote}</blockquote>}
            <Link className="btn" to="/shop">Shop the Collection</Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function Heritage() {
  const { site } = useSite();
  const h = site!.heritage_page;
  const s = site!.ajrakh_story;
  return (
    <>
      <Seo title={h.title} description={s.intro} />
      <Head title={h.title} sub={s.intro} />
      <div className="prose">
        {s.paragraphs.map((t, n) => <p key={n} className={n === 0 ? 'drop' : ''}>{t}</p>)}
        {h.sections.map((x) => (<section key={x.heading}><h2>{x.heading}</h2><p>{x.body}</p></section>))}
        {s.note && <p className="muted" style={{ fontSize: '.88rem', fontStyle: 'italic' }}>{s.note}</p>}
        <div className="ornament" />
        <p className="center"><Link className="btn" to="/shop">Shop Ajrakh-inspired Fashion</Link></p>
      </div>
    </>
  );
}

export function Collections() {
  const { categories } = useSite();
  return (
    <>
      <Seo title="All Collections" description="Browse every Padma & Pearl collection." />
      <Head title="All Collections" sub="Sarees, suits, dupattas, dresses and more." />
      <section className="section"><div className="container">
        <div className="collection-grid">
          {categories.map((c) => (
            <Link key={c.id} to={`/collections/${c.slug}`} className="collection-card">
              {c.image_url && <img src={c.image_url} alt="" loading="lazy" />}
              <div className="cap"><h3>{c.name}</h3><span>{c.product_count} piece{c.product_count === 1 ? '' : 's'}</span></div>
            </Link>
          ))}
        </div>
      </div></section>
    </>
  );
}

export function CustomDesigns() {
  const { toast } = useToast();
  const [f, setF] = useState({ name: '', email: '', phone: '', occasion: '', budget: '', details: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/custom-requests', f); setDone(true); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <Seo title="Custom Designs" description="Commission a designer outfit created around you." />
      <Head title="Custom Designs" sub="An outfit designed around you, your occasion and your style." />
      <div className="container" style={{ padding: '56px 24px 90px', maxWidth: 820 }}>
        <p className="center" style={{ fontSize: '1.1rem' }}>Share your idea with us – the occasion, the silhouette you imagine, and any preferences. We will respond by email to discuss design, fabric, timeline and pricing before anything is confirmed.</p>
        <div className="ornament" />
        {done ? (
          <div className="alert ok" role="status">Thank you – we have received your enquiry and will be in touch soon.</div>
        ) : (
          <form className="card" onSubmit={submit}>
            <div className="form-grid">
              <label className="field">Name<input type="text" required value={f.name} onChange={set('name')} /></label>
              <label className="field">Email<input type="email" required value={f.email} onChange={set('email')} /></label>
              <label className="field">Phone <span className="hint">(optional)</span><input type="tel" value={f.phone} onChange={set('phone')} /></label>
              <label className="field">Occasion<input type="text" value={f.occasion} onChange={set('occasion')} placeholder="Wedding, festival, everyday…" /></label>
              <label className="field full">Budget <span className="hint">(optional)</span><input type="text" value={f.budget} onChange={set('budget')} /></label>
              <label className="field full">Tell us about your outfit<textarea required minLength={10} value={f.details} onChange={set('details')} /></label>
            </div>
            <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send Enquiry'}</button>
          </form>
        )}
      </div>
    </>
  );
}

export function Contact() {
  const { site } = useSite();
  const { toast } = useToast();
  const b = site!.brand;
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/contact', f); setDone(true); } catch (x) { toast(errMsg(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <Seo title="Contact Us" description="Get in touch with Padma & Pearl." />
      <Head title="Contact Us" sub="We would love to hear from you." />
      <div className="container split" style={{ padding: '56px 24px 90px', alignItems: 'start' }}>
        <div>
          <h3>Studio</h3>
          <p>{b.address}</p>
          <p>Email: <a className="link" href={`mailto:${b.email}`}>{b.email}</a><br />Phone: {b.phone}</p>
          {b.instagram && <p><a className="link" href={b.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></p>}
          <p className="muted">Order questions? <Link className="link" to="/track-order">Track your order</Link> or read our <Link className="link" to="/shipping-policy">shipping</Link> and <Link className="link" to="/return-refund-policy">returns</Link> policies.</p>
        </div>
        {done ? <div className="alert ok" role="status">Thank you – your message has been sent.</div> : (
          <form className="card" onSubmit={submit}>
            <label className="field">Name<input type="text" required value={f.name} onChange={set('name')} /></label>
            <label className="field">Email<input type="email" required value={f.email} onChange={set('email')} /></label>
            <label className="field">Phone <span className="hint">(optional)</span><input type="tel" value={f.phone} onChange={set('phone')} /></label>
            <label className="field">Message<textarea required minLength={5} value={f.message} onChange={set('message')} /></label>
            <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send Message'}</button>
          </form>
        )}
      </div>
    </>
  );
}

const POLICY_TITLES = { shipping: 'Shipping Policy', returns: 'Return & Refund Policy', privacy: 'Privacy Policy', terms: 'Terms & Conditions' } as const;

export function Policy({ kind }: { kind: keyof typeof POLICY_TITLES }) {
  const { site } = useSite();
  const p = site!.policies;
  const title = POLICY_TITLES[kind];
  return (
    <>
      <Seo title={title} />
      <Head title={title} />
      <div className="prose">
        {kind === 'shipping' && (
          <div className="alert info">
            Shipping: {site!.shipping.flat_rate ? `flat rate ₹${site!.shipping.flat_rate / 100}` : 'free'}
            {site!.shipping.free_above > 0 && `, free above ₹${(site!.shipping.free_above / 100).toLocaleString('en-IN')}`}. Estimated delivery {site!.shipping.estimated_days_min}–{site!.shipping.estimated_days_max} days. Ships to: {site!.shipping.ships_to}.
          </div>
        )}
        <ul>{p[kind].map((t, n) => <li key={n}>{t}</li>)}</ul>
        {p.disclaimer && <p className="muted" style={{ fontSize: '.85rem', fontStyle: 'italic' }}>{p.disclaimer}</p>}
      </div>
    </>
  );
}

export function NotFound() {
  return (<div className="empty container"><div className="ornament" /><h1>Page not found</h1><p className="muted">The page you are looking for does not exist.</p><Link className="btn" to="/">Back to Home</Link></div>);
}
