import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Recommendation, RecommendationInput } from '../../lib/recommendations';

const empty: RecommendationInput = { authorName: '', authorRole: '', text: '', locale: 'en', linkedinUrl: '', date: '' };

export function RecommendationsPanel() {
  const [items, setItems] = useState<Recommendation[]>([]);
  const [form, setForm] = useState<RecommendationInput>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState('Loading recommendations…');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/recommendations', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load recommendations. Sign in again if your session expired.');
    const data = await response.json() as { recommendations: Recommendation[] };
    setItems(data.recommendations);
    setMessage('');
  }, []);

  useEffect(() => { void load().catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Could not load recommendations.')); }, [load]);

  function startEdit(item: Recommendation) {
    setEditing(item.id);
    setForm({ authorName: item.authorName, authorRole: item.authorRole, text: item.text, locale: item.locale, linkedinUrl: item.linkedinUrl, date: item.date });
    document.getElementById('recommendation-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('Saving…');
    try {
      const response = await fetch(editing ? `/api/admin/recommendations/${editing}` : '/api/admin/recommendations', {
        method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not save this recommendation.');
      setForm(empty); setEditing(null); await load(); setMessage('Recommendation saved.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save this recommendation.'); }
    finally { setBusy(false); }
  }

  async function mutate(id: string, method: 'PATCH' | 'DELETE', body?: unknown) {
    if (method === 'DELETE' && !window.confirm('Delete this recommendation?')) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/recommendations/${id}`, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not update this recommendation.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not update this recommendation.'); }
    finally { setBusy(false); }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setBusy(true);
    try {
      const response = await fetch('/api/admin/recommendations/reorder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: reordered.map((item) => item.id) }) });
      const data = await response.json() as { recommendations?: Recommendation[]; error?: string };
      if (!response.ok || !data.recommendations) throw new Error(data.error || 'Could not reorder recommendations.');
      setItems(data.recommendations);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not reorder recommendations.'); }
    finally { setBusy(false); }
  }

  function field<K extends keyof RecommendationInput>(key: K, value: RecommendationInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return <section className="recommendation-admin">
    <h1>Recommendations</h1>
    <p>Manage text, original language, LinkedIn source, visibility and order.</p>
    {message && <p role="status">{message}</p>}
    <form id="recommendation-form" onSubmit={save}>
      <h2>{editing ? 'Edit recommendation' : 'Add recommendation'}</h2>
      <label>Author name<input required maxLength={140} value={form.authorName} onChange={(event) => field('authorName', event.target.value)} /></label>
      <label>Role and company (optional)<input maxLength={240} value={form.authorRole ?? ''} onChange={(event) => field('authorRole', event.target.value)} /></label>
      <div className="rec-grid">
        <label>Original language<select value={form.locale} onChange={(event) => field('locale', event.target.value as RecommendationInput['locale'])}><option value="en">English</option><option value="ru">Russian</option><option value="es">Spanish</option></select></label>
        <label>Date (optional)<input type="date" value={form.date ?? ''} onChange={(event) => field('date', event.target.value || null)} /></label>
      </div>
      <label>LinkedIn recommendation URL<input required type="url" placeholder="https://www.linkedin.com/..." value={form.linkedinUrl} onChange={(event) => field('linkedinUrl', event.target.value)} /></label>
      <label>Recommendation text<textarea required rows={7} maxLength={15000} value={form.text} onChange={(event) => field('text', event.target.value)} /></label>
      {form.text && <div className="rec-preview"><h3>Preview</h3><blockquote>{form.text}</blockquote><strong>{form.authorName || 'Author name'}</strong></div>}
      <div className="rec-actions"><button disabled={busy} type="submit">{editing ? 'Save changes' : 'Add recommendation'}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</button>}</div>
    </form>
    <h2>All recommendations</h2>
    <ol className="rec-list">{items.map((item, index) => <li key={item.id}>
      <div><strong>{item.authorName}</strong> <span>({item.locale.toUpperCase()}, {item.visible ? 'visible' : 'hidden'})</span>{item.authorRole && <p>{item.authorRole}</p>}<blockquote>{item.text}</blockquote></div>
      <div className="rec-actions">
        <button disabled={busy || index === 0} onClick={() => void move(index, -1)} aria-label={`Move ${item.authorName} up`}>Move up</button>
        <button disabled={busy || index === items.length - 1} onClick={() => void move(index, 1)} aria-label={`Move ${item.authorName} down`}>Move down</button>
        <button disabled={busy} onClick={() => startEdit(item)}>Edit</button>
        <button disabled={busy} onClick={() => void mutate(item.id, 'PATCH', { visible: !item.visible })}>{item.visible ? 'Hide' : 'Show'}</button>
        <button disabled={busy} onClick={() => void mutate(item.id, 'DELETE')}>Delete</button>
      </div>
    </li>)}</ol>
    <style>{`
      .recommendation-admin { width:min(100% - 32px,1000px); margin:40px auto 80px; color:#e7f0eb; font-family:Inter,ui-sans-serif,system-ui,sans-serif; }
      .recommendation-admin form,.recommendation-admin li { margin:26px 0; padding:24px; border:1px solid #33444a; border-radius:14px; background:#1b272d; }
      .recommendation-admin label { display:grid; gap:7px; min-width:0; margin:0 0 16px; font-weight:650; }
      .recommendation-admin input,.recommendation-admin select,.recommendation-admin textarea { box-sizing:border-box; width:100%; min-width:0; min-height:44px; margin:0; padding:10px 12px; border:1px solid #52676b; border-radius:7px; background:#10171c; color:inherit; font:inherit; font-weight:400; }
      .recommendation-admin input,.recommendation-admin select { height:44px; }
      .recommendation-admin :is(input,select,textarea,button):focus-visible { outline:2px solid #8ce1ba; outline-offset:2px; }
      .recommendation-admin textarea { resize:vertical; }
      .recommendation-admin button { min-height:40px; padding:0 13px; border:1px solid #52676b; border-radius:7px; background:#1b272d; color:inherit; font:inherit; cursor:pointer; }
      .recommendation-admin button:disabled { opacity:.5; cursor:default; }
      .rec-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; }
      .rec-actions { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
      .rec-preview { padding:18px; border-radius:9px; background:#10171c; white-space:pre-wrap; }
      .rec-list { padding-left:24px; }
      .rec-list blockquote { margin:12px 0; white-space:pre-wrap; }
      @media(max-width:600px) { .recommendation-admin form,.recommendation-admin li { padding:18px; } .rec-grid { grid-template-columns:minmax(0,1fr); gap:0; } }
    `}</style>
  </section>;
}
