import { useEffect, useState, type FormEvent } from 'react';
import { api, errMsg } from '../../lib/api';
import { inr } from '../../lib/format';
import { useToast } from '../../lib/store';
import type { Banner, Category } from '../../lib/types';

/** Image field: paste a URL or upload a file (uploaded via the server's configured storage). */
function ImageField({ value, onChange, labelText = 'Image' }: { value: string; onChange: (v: string) => void; labelText?: string }) {
  const { toast } = useToast();
  const up = async (file?: File) => {
    if (!file) return;
    const form = new FormData(); form.append('image', file);
    try { const r = await api.upload<{ url: string }>('/admin/upload', form); onChange(r.url); toast('Image uploaded'); } catch (e) { toast(errMsg(e), 'error'); }
  };
  return (
    <div className="field">{labelText}
      {value && <img src={value} alt="" style={{ width: 120, aspectRatio: '3/4', objectFit: 'cover', margin: '8px 0', background: 'var(--beige)' }} />}
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder="/path or https://…" />
      <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => up(e.target.files?.[0])} style={{ marginTop: 6 }} />
    </div>
  );
}

// ---------------- Banners ----------------
export function BannersAdmin() {
  const [list, setList] = useState<Banner[] | null>(null);
  const [edit, setEdit] = useState<Partial<Banner> | null>(null);
  const { toast } = useToast();
  const load = () => api.get<{ banners: Banner[] }>('/admin/banners').then((r) => setList(r.banners));
  useEffect(() => { load().catch((e) => toast(errMsg(e), 'error')); /* eslint-disable-next-line */ }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try { const { id, ...b } = edit as any; const body = { ...b, sort_order: Number(b.sort_order || 0), is_active: b.is_active !== false }; if (id) await api.put(`/admin/banners/${id}`, body); else await api.post('/admin/banners', body); setEdit(null); toast('Banner saved'); load(); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const set = (k: string) => (e: any) => setEdit((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  if (edit) return (
    <form className="panel" onSubmit={save}>
      <h1 style={{ fontSize: '1.8rem' }}>{edit.id ? 'Edit banner' : 'New banner'}</h1>
      <label className="field">Heading<input type="text" required value={edit.title || ''} onChange={set('title')} /></label>
      <label className="field">Subheading<input type="text" value={edit.subtitle || ''} onChange={set('subtitle')} /></label>
      <label className="field">Description<textarea style={{ minHeight: 70 }} value={edit.description || ''} onChange={set('description')} /></label>
      <ImageField value={edit.image_url || ''} onChange={(v) => setEdit((s) => ({ ...s, image_url: v }))} labelText="Background image (wide, landscape works best)" />
      <div className="form-grid"><label className="field">Button label<input type="text" value={edit.cta_label || ''} onChange={set('cta_label')} /></label><label className="field">Button link<input type="text" value={edit.cta_link || ''} onChange={set('cta_link')} placeholder="/shop" /></label>
        <label className="field">Order<input type="number" value={edit.sort_order ?? 0} onChange={set('sort_order')} /></label></div>
      <label className="check"><input type="checkbox" checked={edit.is_active !== false} onChange={set('is_active')} /> Show on homepage</label>
      <button className="btn">Save</button> <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
    </form>
  );
  return (
    <>
      <div className="admin-bar"><div><h1>Homepage Banners</h1><span className="muted">Rotating hero slides on the homepage.</span></div><button className="btn" onClick={() => setEdit({ is_active: true, sort_order: (list?.length || 0) })}>Add banner</button></div>
      {!list ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t"><thead><tr><th></th><th>Heading</th><th>Subheading</th><th>Active</th><th></th></tr></thead><tbody>
          {list.length === 0 && <tr><td colSpan={5} className="muted">No banners – the homepage uses the default hero text.</td></tr>}
          {list.map((b) => (<tr key={b.id}><td>{b.image_url && <img className="thumb" src={b.image_url} alt="" />}</td><td>{b.title}</td><td>{b.subtitle}</td><td>{b.is_active ? 'Yes' : 'No'}</td>
            <td><button className="btn ghost sm" onClick={() => setEdit(b)}>Edit</button> <button className="btn ghost sm" onClick={async () => { if (confirm('Delete this banner?')) { await api.del(`/admin/banners/${b.id}`); load(); } }}>Delete</button></td></tr>))}
        </tbody></table></div>
      )}
    </>
  );
}

// ---------------- Collections (categories) ----------------
export function CategoriesAdmin() {
  const [list, setList] = useState<Category[] | null>(null);
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const { toast } = useToast();
  const load = () => api.get<{ categories: Category[] }>('/admin/categories').then((r) => setList(r.categories));
  useEffect(() => { load().catch((e) => toast(errMsg(e), 'error')); /* eslint-disable-next-line */ }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try { const { id, ...c } = edit as any; const body = { name: c.name, description: c.description, image_url: c.image_url, sort_order: Number(c.sort_order || 0), is_active: c.is_active !== false, is_featured: c.is_featured !== false }; if (id) await api.put(`/admin/categories/${id}`, body); else await api.post('/admin/categories', body); setEdit(null); toast('Collection saved'); load(); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const set = (k: string) => (e: any) => setEdit((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  if (edit) return (
    <form className="panel" onSubmit={save}>
      <h1 style={{ fontSize: '1.8rem' }}>{edit.id ? 'Edit collection' : 'New collection'}</h1>
      <label className="field">Name<input type="text" required value={edit.name || ''} onChange={set('name')} /></label>
      <label className="field">Description<input type="text" value={edit.description || ''} onChange={set('description')} /></label>
      <ImageField value={edit.image_url || ''} onChange={(v) => setEdit((s) => ({ ...s, image_url: v }))} labelText="Card image (portrait)" />
      <label className="field">Display order<input type="number" value={edit.sort_order ?? 0} onChange={set('sort_order')} /></label>
      <label className="check"><input type="checkbox" checked={edit.is_active !== false} onChange={set('is_active')} /> Active</label>
      <label className="check"><input type="checkbox" checked={edit.is_featured !== false} onChange={set('is_featured')} /> Featured on the homepage</label>
      <button className="btn">Save</button> <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
    </form>
  );
  return (
    <>
      <div className="admin-bar"><div><h1>Collections</h1><span className="muted">Product categories and the homepage “Featured Collections” cards.</span></div><button className="btn" onClick={() => setEdit({ is_active: true, is_featured: true, sort_order: list?.length || 0 })}>Add collection</button></div>
      {!list ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t"><thead><tr><th></th><th>Name</th><th>Active</th><th>Featured</th><th></th></tr></thead><tbody>
          {list.map((c) => (<tr key={c.id}><td>{c.image_url && <img className="thumb" src={c.image_url} alt="" />}</td><td>{c.name}</td><td>{c.is_active ? 'Yes' : 'No'}</td><td>{c.is_featured ? 'Yes' : 'No'}</td>
            <td><button className="btn ghost sm" onClick={() => setEdit(c)}>Edit</button> <button className="btn ghost sm" onClick={async () => { if (confirm('Delete this collection? Its products stay but become uncategorised.')) { await api.del(`/admin/categories/${c.id}`); load(); } }}>Delete</button></td></tr>))}
        </tbody></table></div>
      )}
    </>
  );
}

// ---------------- Offers ----------------
export function OffersAdmin() {
  const [list, setList] = useState<any[] | null>(null);
  const [edit, setEdit] = useState<any | null>(null);
  const { toast } = useToast();
  const load = () => api.get<{ offers: any[] }>('/admin/offers').then((r) => setList(r.offers));
  useEffect(() => { load().catch((e) => toast(errMsg(e), 'error')); /* eslint-disable-next-line */ }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const o = edit;
    const body = {
      code: o.code, description: o.description || '', type: o.type, value: o.type === 'percent' ? Number(o.value) : Math.round(Number(o.value) * 100),
      min_order: Math.round(Number(o.min_order || 0) * 100), max_discount: o.max_discount ? Math.round(Number(o.max_discount) * 100) : null,
      starts_at: o.starts_at ? new Date(o.starts_at).toISOString() : null, ends_at: o.ends_at ? new Date(o.ends_at).toISOString() : null,
      usage_limit: o.usage_limit ? Number(o.usage_limit) : null, is_active: o.is_active !== false
    };
    try { if (o.id) await api.put(`/admin/offers/${o.id}`, body); else await api.post('/admin/offers', body); setEdit(null); toast('Offer saved'); load(); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const startEdit = (o: any) => setEdit({ ...o, value: o.type === 'percent' ? o.value : o.value / 100, min_order: o.min_order / 100, max_discount: o.max_discount ? o.max_discount / 100 : '', starts_at: o.starts_at ? o.starts_at.slice(0, 16) : '', ends_at: o.ends_at ? o.ends_at.slice(0, 16) : '' });
  const set = (k: string) => (e: any) => setEdit((s: any) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  if (edit) return (
    <form className="panel" onSubmit={save}>
      <h1 style={{ fontSize: '1.8rem' }}>{edit.id ? 'Edit offer' : 'New offer'}</h1>
      <div className="form-grid">
        <label className="field">Code<input type="text" required value={edit.code || ''} onChange={set('code')} /></label>
        <label className="field">Type<select value={edit.type} onChange={set('type')}><option value="percent">Percentage off</option><option value="flat">Flat amount off</option></select></label>
        <label className="field">{edit.type === 'percent' ? 'Percent (1–100)' : 'Amount (₹)'}<input type="number" required min={1} step={edit.type === 'percent' ? 1 : 0.01} value={edit.value ?? ''} onChange={set('value')} /></label>
        <label className="field">Minimum order (₹)<input type="number" min={0} value={edit.min_order ?? 0} onChange={set('min_order')} /></label>
        {edit.type === 'percent' && <label className="field">Maximum discount (₹)<input type="number" min={0} value={edit.max_discount ?? ''} onChange={set('max_discount')} /></label>}
        <label className="field">Usage limit<input type="number" min={1} value={edit.usage_limit ?? ''} onChange={set('usage_limit')} /></label>
        <label className="field">Starts<input type="datetime-local" value={edit.starts_at || ''} onChange={set('starts_at')} /></label>
        <label className="field">Ends<input type="datetime-local" value={edit.ends_at || ''} onChange={set('ends_at')} /></label>
        <label className="field full">Description<input type="text" value={edit.description || ''} onChange={set('description')} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={edit.is_active !== false} onChange={set('is_active')} /> Active</label>
      <button className="btn">Save</button> <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
    </form>
  );
  return (
    <>
      <div className="admin-bar"><div><h1>Offers</h1><span className="muted">Promo codes customers can enter at checkout.</span></div><button className="btn" onClick={() => setEdit({ type: 'percent', is_active: true, min_order: 0 })}>Add offer</button></div>
      {!list ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t"><thead><tr><th>Code</th><th>Discount</th><th>Min order</th><th>Used</th><th>Active</th><th></th></tr></thead><tbody>
          {list.length === 0 && <tr><td colSpan={6} className="muted">No offers.</td></tr>}
          {list.map((o) => (<tr key={o.id}><td><strong>{o.code}</strong><br /><small className="muted">{o.description}</small></td><td>{o.type === 'percent' ? `${o.value}%` : inr(o.value)}</td><td>{inr(o.min_order)}</td><td>{o.used_count}{o.usage_limit ? ` / ${o.usage_limit}` : ''}</td><td>{o.is_active ? 'Yes' : 'No'}</td>
            <td><button className="btn ghost sm" onClick={() => startEdit(o)}>Edit</button> <button className="btn ghost sm" onClick={async () => { if (confirm('Delete this offer?')) { await api.del(`/admin/offers/${o.id}`); load(); } }}>Delete</button></td></tr>))}
        </tbody></table></div>
      )}
    </>
  );
}

// ---------------- Brand & content ----------------
type Settings = Record<string, any>;
const lines = (a: string[]) => a.join('\n\n');
const unlines = (s: string) => s.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);

function SaveBar({ onSave, busy }: { onSave: () => void; busy: boolean }) {
  return <button type="button" className="btn" disabled={busy} onClick={onSave}>{busy ? 'Saving…' : 'Save changes'}</button>;
}

export function ContentAdmin() {
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState('');
  const { toast } = useToast();
  useEffect(() => { api.get<{ settings: Settings }>('/admin/settings').then((r) => setS(r.settings)).catch((e) => toast(errMsg(e), 'error')); /* eslint-disable-next-line */ }, []);
  const save = async (key: string) => { setBusy(key); try { await api.put(`/admin/settings/${key}`, s![key]); toast('Saved – live on the website now'); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); } };
  if (!s) return <div className="loader" />;
  const upd = (key: string, patch: object) => setS((cur) => ({ ...cur!, [key]: { ...cur![key], ...patch } }));
  const inp = (key: string, field: string, lbl: string, type = 'text') => (
    <label className="field">{lbl}<input type={type} value={s[key][field] ?? ''} onChange={(e) => upd(key, { [field]: e.target.value })} /></label>
  );
  const area = (key: string, field: string, lbl: string, h = 100) => (
    <label className="field">{lbl}<textarea style={{ minHeight: h }} value={s[key][field] ?? ''} onChange={(e) => upd(key, { [field]: e.target.value })} /></label>
  );

  return (
    <>
      <div className="admin-bar"><div><h1>Brand &amp; Content</h1><span className="muted">Everything here is shown on the public website. Leave a blank line between paragraphs.</span></div></div>

      <div className="panel"><h3>Brand information</h3>
        <div className="form-grid">{inp('brand', 'name', 'Brand name')}{inp('brand', 'tagline', 'Tagline')}{inp('brand', 'email', 'Contact email', 'email')}{inp('brand', 'phone', 'Phone')}{inp('brand', 'instagram', 'Instagram URL')}{inp('brand', 'facebook', 'Facebook URL')}{inp('brand', 'whatsapp', 'WhatsApp link')}{inp('brand', 'address', 'Studio address')}</div>
        {area('brand', 'description', 'Short brand description')}
        <SaveBar busy={busy === 'brand'} onSave={() => save('brand')} />
      </div>

      <div className="panel"><h3>Announcement bar</h3>
        <label className="check"><input type="checkbox" checked={!!s.announcement.enabled} onChange={(e) => upd('announcement', { enabled: e.target.checked })} /> Show announcement bar</label>
        {inp('announcement', 'text', 'Text')}
        <SaveBar busy={busy === 'announcement'} onSave={() => save('announcement')} />
      </div>

      <div className="panel"><h3>Homepage hero (fallback text)</h3>
        <p className="muted">Used when no banners are active. Banners themselves are managed under Homepage Banners.</p>
        {inp('hero', 'heading', 'Heading')}{inp('hero', 'subheading', 'Subheading')}{area('hero', 'description', 'Description', 70)}
        <SaveBar busy={busy === 'hero'} onSave={() => save('hero')} />
      </div>

      <div className="panel"><h3>Founder story</h3>
        <div className="form-grid">{inp('founder', 'name', 'Founder name')}{inp('founder', 'title', 'Title')}</div>
        <ImageField value={s.founder.image || ''} onChange={(v) => upd('founder', { image: v })} labelText="Portrait photo" />
        {area('founder', 'story', 'Story', 160)}{area('founder', 'quote', 'Pull quote', 60)}
        <SaveBar busy={busy === 'founder'} onSave={() => save('founder')} />
      </div>

      <div className="panel"><h3>The Ajrakh story (homepage &amp; heritage page)</h3>
        <p className="muted">Describe Ajrakh and your own sourcing accurately. Avoid claims you cannot support (certifications, artisan partnerships, handmade processes) unless true.</p>
        {inp('ajrakh_story', 'title', 'Title')}{inp('ajrakh_story', 'intro', 'Introduction')}
        <label className="field">Paragraphs<textarea style={{ minHeight: 220 }} value={lines(s.ajrakh_story.paragraphs)} onChange={(e) => upd('ajrakh_story', { paragraphs: unlines(e.target.value) })} /></label>
        {inp('ajrakh_story', 'note', 'Footnote (optional)')}
        <SaveBar busy={busy === 'ajrakh_story'} onSave={() => save('ajrakh_story')} />
      </div>

      <div className="panel"><h3>Our Story page</h3>
        <label className="field">Paragraphs<textarea style={{ minHeight: 200 }} value={lines(s.about_page.body)} onChange={(e) => upd('about_page', { body: unlines(e.target.value) })} /></label>
        <SaveBar busy={busy === 'about_page'} onSave={() => save('about_page')} />
      </div>

      <div className="panel"><h3>Instagram gallery</h3>
        {inp('instagram_gallery', 'handle', 'Handle')}
        <label className="field">Image URLs <span className="hint">one per line (up to 6 shown)</span><textarea value={s.instagram_gallery.images.join('\n')} onChange={(e) => upd('instagram_gallery', { images: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></label>
        <SaveBar busy={busy === 'instagram_gallery'} onSave={() => save('instagram_gallery')} />
      </div>

      <div className="panel"><h3>Policies</h3>
        <p className="muted">One point per paragraph. These are starter templates – have them reviewed for your business before launch.</p>
        {(['shipping', 'returns', 'privacy', 'terms'] as const).map((k) => (
          <label className="field" key={k}>{k === 'returns' ? 'Return & refund' : k[0].toUpperCase() + k.slice(1)}
            <textarea style={{ minHeight: 160 }} value={lines(s.policies[k])} onChange={(e) => upd('policies', { [k]: unlines(e.target.value) })} /></label>
        ))}
        <SaveBar busy={busy === 'policies'} onSave={() => save('policies')} />
      </div>
    </>
  );
}

// ---------------- Shipping & payments ----------------
export function SettingsAdmin() {
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState('');
  const { toast } = useToast();
  const [integ, setInteg] = useState<{ razorpay: boolean; shiprocket: boolean } | null>(null);
  useEffect(() => {
    api.get<{ settings: Settings }>('/admin/settings').then((r) => setS(r.settings)).catch((e) => toast(errMsg(e), 'error'));
    api.get<{ integrations: any }>('/admin/stats').then((r) => setInteg(r.integrations)).catch(() => {});
    // eslint-disable-next-line
  }, []);
  if (!s) return <div className="loader" />;
  const sh = s.shipping, pay = s.payment;
  // Amounts are shown in rupees, stored in paise
  const rs = (p: number) => String(p / 100);
  const upd = (key: string, patch: object) => setS((cur) => ({ ...cur!, [key]: { ...cur![key], ...patch } }));
  const save = async (key: string) => { setBusy(key); try { await api.put(`/admin/settings/${key}`, s[key]); toast('Settings saved'); } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(''); } };
  const money = (key: string, field: string, lbl: string) => (
    <label className="field">{lbl}<input type="number" min={0} step="0.01" value={rs(s[key][field])} onChange={(e) => upd(key, { [field]: Math.round(Number(e.target.value || 0) * 100) })} /></label>
  );
  return (
    <>
      <div className="admin-bar"><div><h1>Shipping &amp; Payments</h1></div></div>
      <div className="panel"><h3>Shipping</h3>
        <div className="form-grid">
          {money('shipping', 'flat_rate', 'Flat shipping charge (₹)')}
          {money('shipping', 'free_above', 'Free shipping above (₹) – 0 to disable')}
          <label className="field">Delivery estimate – minimum days<input type="number" min={0} value={sh.estimated_days_min} onChange={(e) => upd('shipping', { estimated_days_min: Number(e.target.value) })} /></label>
          <label className="field">Delivery estimate – maximum days<input type="number" min={0} value={sh.estimated_days_max} onChange={(e) => upd('shipping', { estimated_days_max: Number(e.target.value) })} /></label>
          <label className="field">Dispatch within (hours) <span className="hint">in-stock items</span><input type="number" min={1} value={sh.dispatch_hours ?? 24} onChange={(e) => upd('shipping', { dispatch_hours: Number(e.target.value) })} /></label>
          <label className="field">Free return window (days) <span className="hint">0 to hide</span><input type="number" min={0} value={sh.return_days ?? 7} onChange={(e) => upd('shipping', { return_days: Number(e.target.value) })} /></label>
          <label className="field full">Ships to<input type="text" value={sh.ships_to} onChange={(e) => upd('shipping', { ships_to: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={sh.shiprocket_enabled} onChange={(e) => upd('shipping', { shiprocket_enabled: e.target.checked })} /> Use Shiprocket <span className="muted">(server credentials: {integ?.shiprocket ? 'connected' : 'not set – you can still enter courier details manually on each order'})</span></label>
        <SaveBar busy={busy === 'shipping'} onSave={() => save('shipping')} />
      </div>
      <div className="panel"><h3>Payments</h3>
        <div className={`alert ${integ?.razorpay ? 'ok' : 'info'}`}>Razorpay keys on the server: <strong>{integ ? (integ.razorpay ? 'connected' : 'not configured') : '…'}</strong>. {!integ?.razorpay && 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server environment (keys are never entered or stored here).'}</div>
        <label className="check"><input type="checkbox" checked={pay.razorpay_enabled} onChange={(e) => upd('payment', { razorpay_enabled: e.target.checked })} /> Accept online payments via Razorpay</label>
        <label className="check"><input type="checkbox" checked={pay.cod_enabled} onChange={(e) => upd('payment', { cod_enabled: e.target.checked })} /> Accept Cash on Delivery</label>
        <div className="form-grid">{money('payment', 'cod_fee', 'COD handling fee (₹)')}{money('payment', 'cod_max_order', 'Maximum COD order value (₹) – 0 for no limit')}</div>
        <SaveBar busy={busy === 'payment'} onSave={() => save('payment')} />
      </div>
    </>
  );
}
