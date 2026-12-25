import { useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { fmtDateTime, label } from '../../lib/format';
import { useToast } from '../../lib/store';

export default function Inbox() {
  const [d, setD] = useState<{ messages: any[]; customRequests: any[] } | null>(null);
  const [subs, setSubs] = useState<any[] | null>(null);
  const { toast } = useToast();
  const load = () => api.get<any>('/admin/messages').then(setD).catch((e) => toast(errMsg(e), 'error'));
  useEffect(() => { load(); api.get<{ subscribers: any[] }>('/admin/newsletter').then((r) => setSubs(r.subscribers)).catch(() => setSubs([])); /* eslint-disable-next-line */ }, []);
  if (!d) return <div className="loader" />;
  const csv = () => {
    const blob = new Blob(['Email,Subscribed\n' + (subs || []).map((s) => `${s.email},${s.created_at}`).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'subscribers.csv'; a.click();
  };
  return (
    <>
      <div className="admin-bar"><div><h1>Inbox</h1></div></div>
      <div className="panel"><h3>Custom design enquiries</h3>
        {d.customRequests.length === 0 ? <p className="muted">None yet.</p> : d.customRequests.map((r) => (
          <div key={r.id} style={{ borderBottom: '1px solid var(--line)', padding: '14px 0' }}>
            <strong>{r.name}</strong> · <a className="link" href={`mailto:${r.email}`}>{r.email}</a> {r.phone && `· ${r.phone}`} <small className="muted">· {fmtDateTime(r.created_at)}</small>
            <p style={{ margin: '6px 0' }}>{r.details}</p>
            <small className="muted">Occasion: {r.occasion || '—'} · Budget: {r.budget || '—'}</small>{' '}
            <select value={r.status} style={{ width: 'auto', margin: 0, padding: 6 }} aria-label="Enquiry status" onChange={async (e) => { await api.patch(`/admin/custom-requests/${r.id}`, { status: e.target.value }); load(); }}>
              {['new', 'in_progress', 'quoted', 'closed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="panel"><h3>Contact messages</h3>
        {d.messages.length === 0 ? <p className="muted">None yet.</p> : d.messages.map((m) => (
          <div key={m.id} style={{ borderBottom: '1px solid var(--line)', padding: '14px 0', opacity: m.is_read ? .65 : 1 }}>
            <strong>{m.name}</strong> · <a className="link" href={`mailto:${m.email}`}>{m.email}</a> {m.phone && `· ${m.phone}`} <small className="muted">· {fmtDateTime(m.created_at)}</small>
            <p style={{ margin: '6px 0' }}>{m.message}</p>
            {!m.is_read && <button className="btn ghost sm" onClick={async () => { await api.patch(`/admin/messages/${m.id}`, {}); load(); }}>Mark read</button>}
          </div>
        ))}
      </div>
      <div className="panel"><h3>Newsletter subscribers {subs && `(${subs.length})`}</h3>
        <button className="btn ghost sm" onClick={csv} disabled={!subs?.length}>Download CSV</button>
      </div>
    </>
  );
}
