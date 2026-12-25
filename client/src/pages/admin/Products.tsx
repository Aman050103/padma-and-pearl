import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errMsg } from '../../lib/api';
import { inr } from '../../lib/format';
import { useToast } from '../../lib/store';
import type { Category, Product } from '../../lib/types';

export function ProductList() {
  const [items, setItems] = useState<Product[] | null>(null);
  const [q, setQ] = useState('');
  const { toast } = useToast();
  const load = () => api.get<{ products: Product[] }>(`/admin/products?q=${encodeURIComponent(q)}`).then((r) => setItems(r.products)).catch((e) => toast(errMsg(e), 'error'));
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); /* eslint-disable-next-line */ }, [q]);

  const patch = async (id: string, body: object) => { try { await api.patch(`/admin/products/${id}`, body); load(); } catch (e) { toast(errMsg(e), 'error'); } };
  const del = async (p: Product) => { if (!confirm(`Delete “${p.name}” permanently? Past orders keep their details. Consider deactivating instead.`)) return; try { await api.del(`/admin/products/${p.id}`); toast('Product deleted'); load(); } catch (e) { toast(errMsg(e), 'error'); } };

  return (
    <>
      <div className="admin-bar"><div><h1>Products</h1><span className="muted">{items ? `${items.length} products` : ''}</span></div><Link className="btn" to="/admin/products/new">Add product</Link></div>
      <input type="search" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 16, maxWidth: 360 }} aria-label="Search products" />
      {!items ? <div className="loader" /> : (
        <div className="table-wrap"><table className="t">
          <thead><tr><th></th><th>Name</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th>Active</th><th></th></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={7} className="muted">No products yet.</td></tr>}
            {items.map((p) => (
              <tr key={p.id}>
                <td>{p.images[0] ? <img className="thumb" src={p.images[0].url} alt="" /> : null}</td>
                <td><Link className="link" to={`/admin/products/${p.id}`}>{p.name}</Link> {p.is_sample && <span className="status warn">Sample</span>}</td>
                <td>{p.category_name || '—'}</td>
                <td className="num">{p.discount_price != null ? <><s className="muted">{inr(p.price)}</s> {inr(p.discount_price)}</> : inr(p.price)}</td>
                <td className="num">{p.made_to_order ? 'Made to order' : <input type="number" min={0} defaultValue={p.stock} style={{ width: 80, margin: 0, padding: 6 }} aria-label={`Stock for ${p.name}`} onBlur={(e) => Number(e.target.value) !== p.stock && patch(p.id, { stock: Number(e.target.value) })} />}</td>
                <td><input type="checkbox" checked={p.is_active} onChange={(e) => patch(p.id, { is_active: e.target.checked })} aria-label={`Active: ${p.name}`} /></td>
                <td><Link className="btn ghost sm" to={`/admin/products/${p.id}`}>Edit</Link> <button className="btn ghost sm" onClick={() => del(p)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </>
  );
}

const blank = { name: '', description: '', category_id: '' as string | null, price: 0, discount_price: null as number | null, sizes: '', colours: '', fabric: '', care: '', stock: 0, is_active: true, is_festive: false, is_featured: false, is_sample: false, made_to_order: false };

export function ProductEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useToast();
  const [cats, setCats] = useState<Category[]>([]);
  const [f, setF] = useState(blank);
  // Prices are edited in rupees and stored in paise
  const [price, setPrice] = useState('');
  const [disc, setDisc] = useState('');
  const [images, setImages] = useState<Product['images']>([]);
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const loadProduct = () => api.get<{ product: any }>(`/admin/products/${id}`).then(({ product: p }) => {
    setF({ ...blank, ...p, category_id: p.category_id || '', sizes: p.sizes.join(', '), colours: p.colours.join(', ') });
    setPrice(String(p.price / 100)); setDisc(p.discount_price != null ? String(p.discount_price / 100) : ''); setImages(p.images);
  });
  useEffect(() => {
    api.get<{ categories: Category[] }>('/admin/categories').then((r) => setCats(r.categories));
    if (id) loadProduct().catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
    // eslint-disable-next-line
  }, [id]);

  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const set = (k: keyof typeof blank) => (e: any) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    const body = {
      name: f.name, description: f.description, category_id: f.category_id || null,
      price: Math.round(Number(price) * 100), discount_price: disc.trim() === '' ? null : Math.round(Number(disc) * 100),
      sizes: list(f.sizes), colours: list(f.colours), fabric: f.fabric, care: f.care, stock: Number(f.stock),
      is_active: f.is_active, is_festive: f.is_festive, is_featured: f.is_featured, is_sample: f.is_sample, made_to_order: f.made_to_order
    };
    try {
      if (id) { await api.put(`/admin/products/${id}`, body); toast('Product saved'); }
      else { const r = await api.post<{ id: string }>('/admin/products', body); toast('Product created – now add photographs'); nav(`/admin/products/${r.id}`, { replace: true }); }
    } catch (x) { setErr(errMsg(x)); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setBusy(false); }
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length || !id) return;
    const form = new FormData();
    Array.from(files).forEach((x) => form.append('images', x));
    try { await api.upload(`/admin/products/${id}/images`, form); toast('Photos uploaded'); await loadProduct(); } catch (x) { toast(errMsg(x), 'error'); }
  };
  const removeImg = async (imgId: string) => { if (!confirm('Remove this photo?')) return; await api.del(`/admin/products/${id}/images/${imgId}`); loadProduct(); };
  const move = async (i: number, d: number) => {
    const next = [...images]; const j = i + d; if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]]; setImages(next);
    await api.put(`/admin/products/${id}/images/order`, { ids: next.map((x) => x.id) });
  };

  if (loading) return <div className="loader" />;
  return (
    <>
      <div className="admin-bar"><div><h1>{id ? 'Edit product' : 'New product'}</h1></div><Link className="btn ghost sm" to="/admin/products">← All products</Link></div>
      {err && <div className="alert" role="alert">{err}</div>}
      <form onSubmit={save}>
        <div className="panel">
          <h3>Details</h3>
          <label className="field">Name<input type="text" required value={f.name} onChange={set('name')} /></label>
          <label className="field">Description<textarea value={f.description} onChange={set('description')} /></label>
          <div className="form-grid">
            <label className="field">Category<select value={f.category_id || ''} onChange={set('category_id')}><option value="">— None —</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field">Stock quantity<input type="number" min={0} value={f.stock} onChange={set('stock')} /></label>
            <label className="field">Price (₹)<input type="number" min={0} step="0.01" required value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label className="field">Discounted price (₹) <span className="hint">leave blank for none</span><input type="number" min={0} step="0.01" value={disc} onChange={(e) => setDisc(e.target.value)} /></label>
            <label className="field">Sizes <span className="hint">comma separated, e.g. S, M, L</span><input type="text" value={f.sizes} onChange={set('sizes')} /></label>
            <label className="field">Colours <span className="hint">comma separated</span><input type="text" value={f.colours} onChange={set('colours')} /></label>
          </div>
          <label className="field">Fabric information<textarea style={{ minHeight: 80 }} value={f.fabric} onChange={set('fabric')} /></label>
          <label className="field">Care instructions<textarea style={{ minHeight: 80 }} value={f.care} onChange={set('care')} /></label>
        </div>
        <div className="panel">
          <h3>Visibility</h3>
          <label className="check"><input type="checkbox" checked={f.is_active} onChange={set('is_active')} /> Active (visible in the shop)</label>
          <label className="check"><input type="checkbox" checked={f.is_featured} onChange={set('is_featured')} /> Show in Best Sellers on the homepage</label>
          <label className="check"><input type="checkbox" checked={f.is_festive} onChange={set('is_festive')} /> Include in Festive Collection</label>
          <label className="check"><input type="checkbox" checked={f.made_to_order} onChange={set('made_to_order')} /> Made to order (stock is not tracked)</label>
          <label className="check"><input type="checkbox" checked={f.is_sample} onChange={set('is_sample')} /> Sample / placeholder listing <span className="muted">(shows a “Sample” label – untick for real inventory)</span></label>
        </div>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
      </form>

      {id && (
        <div className="panel" style={{ marginTop: 22 }}>
          <h3>Photographs</h3>
          <p className="muted">The first photo is the main image. Upload JPEG, PNG, WebP or AVIF (max 6 MB each). Sample images carry a “Sample image” label until you replace them.</p>
          <div className="img-manager">
            {images.map((im, i) => (
              <figure key={im.id}>
                <img src={im.url} alt="" />
                {im.is_sample && <figcaption style={{ fontSize: '.65rem', textAlign: 'center' }} className="muted">sample</figcaption>}
                <button type="button" className="x" aria-label="Remove photo" onClick={() => removeImg(im.id)}>×</button>
                <span className="mv"><button type="button" onClick={() => move(i, -1)} aria-label="Move earlier">‹</button><button type="button" onClick={() => move(i, 1)} aria-label="Move later">›</button></span>
              </figure>
            ))}
          </div>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </div>
      )}
    </>
  );
}
