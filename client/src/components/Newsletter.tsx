import { useState, type FormEvent } from 'react';
import { api, errMsg } from '../lib/api';
import { useToast } from '../lib/store';

export default function Newsletter() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { toast } = useToast();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await api.post('/newsletter', { email }); setDone(true); setEmail(''); }
    catch (err) { toast(errMsg(err), 'error'); }
    finally { setBusy(false); }
  };

  return (
    <section className="section newsletter" aria-labelledby="nl-h">
      <div className="container narrow">
        <span className="eyebrow">Stay in touch</span>
        <h2 id="nl-h">Be the first to know</h2>
        <p style={{ color: '#ecd9d4' }}>Receive news of new collections, launches and studio stories from Padma &amp; Pearl.</p>
        {done ? (
          <p role="status" style={{ fontFamily: 'var(--serif)', fontSize: '1.4rem' }}>Thank you – you are on the list.</p>
        ) : (
          <form onSubmit={submit}>
            <label className="sr-only" htmlFor="nl-email">Email address</label>
            <input id="nl-email" type="email" required placeholder="Your email address" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginTop: 0 }} />
            <button className="btn" disabled={busy}>{busy ? 'Subscribing…' : 'Subscribe'}</button>
          </form>
        )}
      </div>
    </section>
  );
}
