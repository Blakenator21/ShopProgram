// Things every page shares: the real clock, real attached files, and one "are you sure / type a value" window.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const tell = (message: string) => window.dispatchEvent(new CustomEvent('portal-notify', { detail: message }));

/** Put a real entry under the bell. `target` is the page it opens, such as 'inventory:confirmations'. It doesn't email anyone. */
export const postNotice = (title: string, body: string, target: string) => window.dispatchEvent(new CustomEvent('portal-notice', { detail: { title, body, target } }));

/* ---------- clock: this computer's local date and time (not UTC, which is a day ahead in the evening) ---------- */
const two = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const todayISO = () => dayOf(new Date());
export const nowISO = () => { const d = new Date(); return `${dayOf(d)}T${two(d.getHours())}:${two(d.getMinutes())}` };

/* ---------- big lists: only the changes are saved (edits, new and removed records) ---------- */
type Rec = { id: string; [k: string]: string | number | boolean };
/** New records are saved packed: one list of column names, and the words that repeat (job, color, rack, stateâ€¦)
 *  saved once and referred to by number. A real job's thousands of sticks then fit in the browser (about 3x smaller). */
type Packed = { cols: string[]; text: number[]; words: string[]; rows: (string | number | boolean | null)[][] };
export type Diff = { patch: Record<string, Partial<Rec>>; added: Rec[]; removed: string[]; packed?: Packed };
export const emptyDiff = (): Diff => ({ patch: {}, added: [], removed: [] });
function pack(rows: Rec[]): Packed {
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))], text = cols.map((c, i) => rows.every(r => r[c] === undefined || typeof r[c] === 'string') && c !== 'id' ? i : -1).filter(i => i >= 0);
  const words: string[] = [], at = new Map<string, number>(), word = (s: string) => { let n = at.get(s); if (n === undefined) { n = words.length; words.push(s); at.set(s, n) } return n };
  const isText = new Set(text);
  return { cols, text, words, rows: rows.map(r => cols.map((c, i) => r[c] === undefined ? null : isText.has(i) ? word(String(r[c])) : r[c])) };
}
function unpack(p: Packed): Rec[] {
  const isText = new Set(p.text);
  return p.rows.map(v => { const r: Record<string, string | number | boolean> = {}; p.cols.forEach((c, i) => { const x = v[i]; if (x !== null && x !== undefined) r[c] = isText.has(i) ? p.words[x as number] : x }); return r as Rec });
}
export function applyDiff(seed: Rec[], d: Diff): Rec[] { const gone = new Set(d.removed); return [...(d.packed ? unpack(d.packed) : []), ...d.added, ...seed.filter(r => !gone.has(r.id)).map(r => d.patch[r.id] ? { ...r, ...d.patch[r.id] } as Rec : r)] }
export function makeDiff(seed: Rec[], next: Rec[]): Diff {
  const byId = new Map(seed.map(r => [r.id, r])), seen = new Set<string>(), d = emptyDiff(), added: Rec[] = [];
  next.forEach(r => { const o = byId.get(r.id); if (!o) { added.push(r); return } seen.add(r.id); const p: Partial<Rec> = {}; let any = false; for (const k in r) if (r[k] !== o[k]) { p[k] = r[k]; any = true } if (any) d.patch[r.id] = p });
  seed.forEach(r => { if (!seen.has(r.id)) d.removed.push(r.id) });
  if (added.length > 20) d.packed = pack(added); else d.added = added;
  return d;
}
/** Save a big list. If the browser is out of room, nothing is half-saved: the change is refused with a clear message. */
export function saveBig(key: string, value: string) {
  try { localStorage.setItem(key, value) }
  catch (e) {
    window.dispatchEvent(new CustomEvent('portal-notice', { detail: { title: 'Not saved: this browser is out of room', body: 'The inventory records are too big for this browser. Nothing was changed. The shared database fixes this for good.', target: 'data' } }));
    throw e;
  }
}

/* ---------- files: kept in this browser (IndexedDB) until the portal has shared storage ---------- */
// `place` says what the file belongs to, such as "mo:339:Rhino 1350". Misa: swap keepFile and getFile for the server.
const memory = new Map<string, File>();
const keyOf = (place: string, name: string) => `${place}/${name}`;
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('1cg-portal-files', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('files', mode), request = run(tx.objectStore('files'));
      tx.oncomplete = () => { db.close(); resolve(request.result) };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) };
    };
  });
}

/** Keep the real file. Returns false when the browser could only hold it until the page reloads. */
export async function keepFile(place: string, file: File): Promise<boolean> {
  try { await store('readwrite', s => s.put(file, keyOf(place, file.name))); return true }
  catch { memory.set(keyOf(place, file.name), file); tell(`${file.name} couldn't be saved in this browser. It stays open until you reload.`); return false }
}
export async function getFile(place: string, name: string): Promise<File | undefined> {
  const held = memory.get(keyOf(place, name));
  if (held) return held;
  try { return (await store('readonly', s => s.get(keyOf(place, name)))) as File | undefined } catch { return undefined }
}

export type KeptFile = { key: string; place: string; file: File };
/** Every file kept in this browser. */
export async function allFiles(): Promise<KeptFile[]> {
  const keys = (await store('readonly', s => s.getAllKeys())) as string[], files = (await store('readonly', s => s.getAll())) as File[];
  return keys.map((key, i) => ({ key, place: key.slice(0, key.lastIndexOf('/')), file: files[i] }));
}
/** Used by Restore only. */
export const putRawFile = (key: string, file: File) => store('readwrite', s => s.put(file, key));

/** Ask the person for one file. Nothing comes back if they cancel. */
export const pickFile = (accept: string) => new Promise<File | undefined>(resolve => {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = accept;
  input.onchange = () => resolve(input.files?.[0]);
  input.oncancel = () => resolve(undefined);
  input.click();
});

/** Open the kept file. PDFs, pictures and text open in a tab; anything else downloads. */
export async function openFile(place: string, name: string) {
  const file = await getFile(place, name);
  if (!file) { tell(`${name} is only a name here. The file itself hasn't been uploaded in this browser.`); return }
  const url = URL.createObjectURL(file);
  if (/^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain)$/.test(file.type)) window.open(url, '_blank', 'noopener,noreferrer');
  else { const a = document.createElement('a'); a.href = url; a.download = name; a.click() }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- ask: one window instead of the browser's own pop-ups ---------- */
export type Question = { title: string; text?: string; ok?: string; label?: string; value?: string; type?: 'text' | 'number'; /** Pick one of these instead of typing. */ options?: string[]; check?: (value: string) => string | undefined };
type Pending = Question & { answer: (value: string | null) => void };
let show: ((question: Pending) => void) | null = null;

/** Null means cancelled. Without a label it only asks yes or no, and yes gives back ''. */
export const ask = (question: Question) => new Promise<string | null>(resolve => { if (show) show({ ...question, answer: resolve }); else resolve(null) });
// When the safety check below has just asked about this click, a page's own yes/no question isn't asked a second time.
let guardOkAt = 0;
export const sure = async (title: string, text?: string, ok = 'Remove') => Date.now() - guardOkAt < 2500 ? true : (await ask({ title, text, ok })) !== null;

/* ---------- safety check: "are you sure?" before anything big, on every page (like Odoo) ---------- */
type Rule = { test: RegExp; title: (what: string) => string; text: string; ok: string };
const RULES: Rule[] = [
  { test: /^(delete\b.*|remove|archive)$/i, title: w => `Delete ${w}?`, text: 'It comes off this page and every list that shows it. Ctrl+Z right after brings it back.', ok: 'Delete' },
  { test: /^remove\b/i, title: w => `Remove ${w}?`, text: 'Ctrl+Z right after brings it back.', ok: 'Remove' },
  { test: /^cancel (order|production|mo|transfer|receipt|load|po|rfq)/i, title: w => `Cancel ${w}?`, text: 'Its work stops and it moves to Cancelled. Its history stays.', ok: 'Cancel it' },
  { test: /^validate/i, title: w => `Validate ${w}?`, text: 'Stock, stick records and the purchase order are updated with these quantities.', ok: 'Validate' },
  { test: /^(mark as done|close production|produce all)$/i, title: w => `Mark ${w} done?`, text: 'Every open work order is closed and its frames count as finished on the job\'s fab schedule.', ok: 'Mark done' },
  { test: /^confirm( order)?$/i, title: w => `Confirm ${w}?`, text: 'Once confirmed it goes to the next step (a purchase order becomes a receipt; an MO pulls its sticks).', ok: 'Confirm' },
  { test: /^receive all now$/i, title: w => `Receive everything on ${w}?`, text: 'Every line is received in full and the sticks are created. Use Receive products to count first.', ok: 'Receive all' },
  { test: /^(mark loaded|truck left|mark delivered)$/i, title: w => `${'Update'} ${w}?`, text: 'The frames and doors on this truck move with it, and the job\'s fab schedule is updated.', ok: 'Yes, update' },
  { test: /^scrap/i, title: w => `Scrap ${w}?`, text: 'It leaves stock as scrap.', ok: 'Scrap' },
  { test: /reset demo data|^clear all$|^discard( changes)?$|^restore backup/i, title: () => 'Are you sure?', text: 'This replaces what is there now.', ok: 'Yes' },
];
const labelOf = (el: HTMLElement) => (el.getAttribute('aria-label') || el.textContent || el.title || '').replace(/\s+/g, ' ').trim();
/** What the button acts on: the selection, the row, or the record the page shows. */
function whatOf(el: HTMLElement) {
  const named = (el.closest('[data-what]') as HTMLElement | null)?.dataset.what; if (named) return named;
  const bulk = el.closest('.po-bulk, .seq-bar')?.querySelector('strong')?.textContent; if (bulk) return bulk.trim();
  const row = el.closest('tr'); if (row) { const cell = row.querySelector('strong, input[aria-label="Elevation"], td'); const v = cell instanceof HTMLInputElement ? cell.value : cell?.textContent; if (v?.trim()) return v.trim().slice(0, 60) }
  const head = document.querySelector('.main h1, .main .mo-title span, .pr-crumbs strong, .main h2');
  return head?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) || 'this';
}
export function SafetyGuard() {
  useEffect(() => {
    let passing = false;
    const click = async (ev: MouseEvent) => {
      if (passing) return;
      const el = (ev.target as HTMLElement | null)?.closest('button, a, [role="menuitem"]') as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled || el.dataset.safe !== undefined) return;
      if (el.closest('[role="dialog"], .modal, .overlay, .undo-pill')) return; // the question itself, and forms
      const label = labelOf(el); if (!label || label.length > 90) return;
      // A plain "Cancel" on a record page (PO, receipt) cancels the record; in forms it only closes them.
      const rule = label === 'Cancel' && !el.closest('form, .new-mo-page, .summary-actions, .modal-actions') ? RULES[2] : RULES.find(r => r.test.test(label)); if (!rule) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      const what = whatOf(el);
      // A button can give its own wording: data-confirm="what happens".
      const yes = (await ask({ title: rule.title(what), text: el.dataset.confirm || (el.closest('[data-confirm]') as HTMLElement | null)?.dataset.confirm || rule.text, ok: rule.ok })) !== null;
      if (!yes || !el.isConnected) return;
      guardOkAt = Date.now(); passing = true;
      try { el.click() } finally { passing = false }
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, []);
  return null;
}

export function AskHost() {
  const [question, setQuestion] = useState<Pending | null>(null), [value, setValue] = useState('');
  useEffect(() => { show = next => { setQuestion(old => { old?.answer(null); return next }); setValue(next.value ?? '') }; return () => { show = null } }, []);
  if (!question) return null;
  const problem = question.label ? (value.trim() ? question.check?.(value.trim()) : 'empty') : undefined;
  const close = (answer: string | null) => { setQuestion(null); question.answer(answer) };
  return createPortal(<div className="overlay" onMouseDown={() => close(null)}>
    <form className="modal" role="dialog" aria-modal="true" aria-label={question.title} onMouseDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(null) } }} onSubmit={e => { e.preventDefault(); if (!problem) close(value.trim()) }}>
      <div className="modal-head"><h2>{question.title}</h2></div>
      <div className="form">{question.text && <p>{question.text}</p>}{question.label && <label><span>{question.label}</span>{question.options ? <select autoFocus value={value} onChange={e => setValue(e.target.value)}>{!question.value && <option value="">Choose</option>}{question.options.map(o => <option key={o}>{o}</option>)}</select> : <input autoFocus type={question.type ?? 'text'} step="any" value={value} onChange={e => setValue(e.target.value)} />}{problem && problem !== 'empty' && <small role="alert">{problem}</small>}</label>}</div>
      <div className="modal-actions"><button type="button" className="button secondary" autoFocus={!question.label} onClick={() => close(null)}>Cancel</button><button type="submit" className="button" disabled={!!problem}>{question.ok ?? 'OK'}</button></div>
    </form></div>, document.body);
}

/* ---------- number fields, everywhere: clicking in selects what's there, so typing 10 over a 0 gives 10, not 010 ---------- */
export function NumberFieldFix() {
  useEffect(() => {
    let fresh: HTMLInputElement | null = null;
    const isNum = (el: EventTarget | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'number' && !el.readOnly && !el.disabled;
    const focus = (e: FocusEvent) => { if (!isNum(e.target)) return; fresh = e.target; e.target.select() };
    // The click that focused the field would put the cursor back and undo the selection; skip that one mouseup.
    const up = (e: MouseEvent) => { if (fresh && e.target === fresh) { e.preventDefault(); fresh = null } };
    const wheel = (e: WheelEvent) => { if (isNum(e.target) && document.activeElement === e.target) (e.target as HTMLInputElement).blur() }; // scrolling the page must not change a number
    // Text cut off with "..." shows in full on hover, anywhere in the app.
    const over = (e: MouseEvent) => { const el = e.target instanceof HTMLElement ? e.target : null; if (!el || el.title || el.children.length > 2 || el.closest('[title]')) return; if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis') el.title = (el.textContent || '').trim() };
    document.addEventListener('focusin', focus); document.addEventListener('mouseup', up, true); document.addEventListener('wheel', wheel, { passive: true }); document.addEventListener('mouseover', over);
    return () => { document.removeEventListener('focusin', focus); document.removeEventListener('mouseup', up, true); document.removeEventListener('wheel', wheel); document.removeEventListener('mouseover', over) };
  }, []);
  return null;
}

/** Drop-down menus close on Esc or a click anywhere outside them. Put data-menu on the element that holds the button and the menu. */
export function useDismiss(active: boolean, close: () => void) {
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() };
    const down = (e: MouseEvent) => { if (!(e.target instanceof Element) || !e.target.closest('[data-menu]')) close() };
    document.addEventListener('keydown', key); document.addEventListener('mousedown', down);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', down) };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}
