// What an MO does to the rest of the portal, like 1CG's Odoo:
// - New MO: the frames come from the job's fab schedule (Projects > Fab schedule), and the MO is linked back to that sequence.
// - Confirming an MO is Odoo's "Confirm & Print Pick List": the QC-passed full sticks of the job, in the job's color, are
//   pulled and marked Consumed at once, oldest stick number first. What can't be found is reported as short.
// - Product on-hand counts (Product Variants, Stock) come from the stick records, so a pull lowers them right away.
import * as D from './inv-odoo-data';
import type { Rec } from './inv-odoo-data';
import { editModel } from './inventory-model-store';
import { jobOf, moDetail, type MO, type MOLine } from './production-data';
import { allLiveMOs } from './production-store';
import { editMO } from './mo-store';
import { allProjects, type Sequence } from './project-data';
import { applyDiff, emptyDiff, type Diff } from './Shared';
import { stickDeltas } from './stock-flow';

const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
function readJSON<T>(k: string, f: T): T { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? f } catch { return f } }

/* ---------- fab schedule ---------- */

/** The job's sequences with the user's edits and imports (same data as the project's Fab schedule tab). */
export function jobSequences(jobId: string): Sequence[] {
  const base = allProjects().find(p => p.id === jobId);
  return readJSON<{ sequences?: Sequence[] }>(`projects.record.${jobId}`, {}).sequences ?? base?.sequencesList ?? [];
}
export function findSequence(jobId: string, name: string) {
  const n = norm(name); return n ? jobSequences(jobId).find(s => norm(s.name) === n) : undefined;
}
/** Put the MO on the sequence, so the fab schedule's MO column and the Sequences page show it. */
export function linkMOToSequence(jobId: string, name: string, ref: string) {
  const seq = findSequence(jobId, name); if (!seq) return false;
  const key = `projects.record.${jobId}`, edits = readJSON<Record<string, unknown> & { sequences?: Sequence[] }>(key, {});
  const list = (edits.sequences ?? jobSequences(jobId)).map(s => s.id === seq.id && !s.mos.some(m => m.ref === ref) ? { ...s, mos: [...s.mos, { id: ref.split('/').pop() || ref, ref }] } : s);
  localStorage.setItem(key, JSON.stringify({ ...edits, sequences: list })); window.dispatchEvent(new Event('projects-edits-change'));
  return true;
}

/** Change one sequence of the job's fab schedule and tell every page. */
function editSequence(jobId: string, name: string, fn: (s: Sequence) => Sequence) {
  const seq = findSequence(jobId, name); if (!seq) return false;
  const key = `projects.record.${jobId}`, edits = readJSON<Record<string, unknown> & { sequences?: Sequence[] }>(key, {});
  const list = (edits.sequences ?? jobSequences(jobId)).map(s => s.id === seq.id ? fn(s) : s);
  localStorage.setItem(key, JSON.stringify({ ...edits, sequences: list })); window.dispatchEvent(new Event('projects-edits-change'));
  return true;
}
const RANK: Sequence['status'][] = ['Not released', 'Fab sheets in review', 'Released', 'In production', 'Shipped', 'Installed'];
const atLeast = (s: Sequence, to: Sequence['status']) => RANK.indexOf(s.status) >= RANK.indexOf(to) ? s.status : to;
/** What the shop does shows on the project's fab schedule, like Odoo's fab.sequence.line:
 *  production started â†’ sequence In production; MO done â†’ its frames are Fabricated (and released). */
export function shopToSchedule(mo: MO, state: MO['state']) {
  if (!mo.sequence || mo.product === 'Aluminum Door Slab') return;
  if (state === 'progress') editSequence(mo.jobId, mo.sequence, s => ({ ...s, status: atLeast(s, 'In production') }));
  if (state === 'done') {
    const names = new Set((mo.frameList ?? []).map(f => norm(f.name.replace(/\s*\(floor .*\)$/, ''))));
    const mine = (e: { name: string }) => names.has(norm(e.name)) || names.has(norm(`${mo.sequence} / ${e.name}`));
    // Like Odoo's fab.sequence.line: a line is Fabricated only once all of its frames were released and built.
    // An MO that made 1 of 6 leaves the line partly done.
    editSequence(mo.jobId, mo.sequence, s => ({ ...s, status: atLeast(s, 'In production'), elevations: s.elevations.map(e => (!names.size || mine(e)) && (e.released ?? e.qty) >= e.qty ? { ...e, fabricated: true } : e) }));
  }
}
const frameKey = (seq: string, name: string) => norm(name.replace(/\s*\(floor .*\)$/, '').replace(new RegExp(`^${seq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*/\\s*`, 'i'), ''));
/** Frames of a schedule line not yet on an MO. Odoo won't release more than the schedule has. */
export const leftToRelease = (e: { qty: number; released?: number }) => Math.max(0, e.qty - (e.released ?? 0));
/** Making the MO releases its frames to the shop: each line counts the MO's frames as released (Odoo's released_qty,
 *  never more than the line's qty, so 1 of 6 shows as partly released), and as having a fab sheet when the prep fab
 *  sheet was attached. The sequence moves to Released if it wasn't further along. */
export function releaseToShop(mo: MO, fabSheet: boolean) {
  if (!mo.sequence || !mo.frameList?.length) return;
  const qty = new Map<string, number>();
  mo.frameList.forEach(f => { const k = frameKey(mo.sequence, f.name); qty.set(k, (qty.get(k) ?? 0) + (Number(f.qty) || 1)) });
  editSequence(mo.jobId, mo.sequence, s => ({ ...s, status: atLeast(s, 'Released'), elevations: s.elevations.map(e => { const n = qty.get(frameKey(mo.sequence, e.name)); return n ? { ...e, released: Math.min(e.qty, (e.released ?? 0) + n), fabSheet: e.fabSheet || fabSheet } : e }) }));
}
/** A truck load delivered: the sequence is Shipped, with the actual delivery date. */
export function loadToSchedule(jobId: string, sequence: string, status: string, date: string) {
  if (status === 'Delivered') editSequence(jobId, sequence, s => ({ ...s, status: atLeast(s, 'Shipped'), actualDelivery: s.actualDelivery || date }));
}

/* ---------- sticks ---------- */

export const liveSticks = (): Rec[] => applyDiff(D.sticks, readJSON<Diff>('inv1d.sticks', emptyDiff()));
const free = (r: Rec) => r.state === 'Full' && !r.is_drop && !r.mo && r.qc === 'Passed';

export type PickResult = { pulled: number; lines: { code: string; color: string; need: number; got: number }[] };
/** Pull every component still needed on the MO (Odoo's pick list). Already-pulled sticks count toward the need. */
export function pullPickList(mo: MO, components: MOLine[]): PickResult {
  const job = jobOf(mo.jobId).number, out: PickResult = { pulled: 0, lines: [] };
  let taken: Rec[] = [];
  editModel('sticks', D.sticks, rows => {
    const take = new Set<string>();
    const groups = new Map<string, { code: string; color: string; qty: number }>();
    components.filter(c => c.code && c.qty > 0).forEach(c => { const k = `${norm(c.code)}|${norm(c.color)}`, g = groups.get(k); if (g) g.qty += c.qty; else groups.set(k, { code: c.code, color: c.color, qty: c.qty }) });
    groups.forEach(g => {
      const same = (r: Rec) => norm(r.product) === norm(g.code) && norm(r.color) === norm(g.color);
      const have = rows.filter(r => r.mo === mo.ref && same(r)).length, need = Math.max(0, g.qty - have);
      const pick = rows.filter(r => same(r) && free(r) && !take.has(r.id) && String(r.job).startsWith(job))
        .sort((a, b) => (Number(String(a.name).replace(/\D/g, '')) || 0) - (Number(String(b.name).replace(/\D/g, '')) || 0)).slice(0, need);
      pick.forEach(r => take.add(r.id)); out.pulled += pick.length;
      out.lines.push({ code: g.code, color: g.color, need: g.qty, got: have + pick.length });
    });
    taken = rows.filter(r => take.has(r.id));
    return rows.map(r => take.has(r.id) ? { ...r, mo: mo.ref, state: 'Consumed', was_state: r.state, was_remaining: r.remaining, remaining: 0 } as Rec : r);
  });
  stickDeltas(taken, -1);
  return out;
}
/** Cancelling an MO puts the sticks it pulled back in stock as they were (Odoo unreserves a cancelled MO).
 *  A stick a drop was already cut from stays consumed. Waiting MOs of the same job then get first pick. */
export function returnMOSticks(mo: MO): { returned: number; note: string } {
  const back: Rec[] = [];
  editModel('sticks', D.sticks, rows => {
    const cut = new Set(rows.filter(r => r.is_drop && r.source_mo === mo.ref).map(r => String(r.parent)));
    return rows.map(r => {
      if (r.mo !== mo.ref || r.state !== 'Consumed' || r.drop_made || cut.has(String(r.name))) return r;
      const b = { ...r, mo: '', state: String(r.was_state || 'Full'), remaining: Number(r.was_remaining) || Number(r.original), was_state: '', was_remaining: '' } as Rec;
      back.push(b); return b;
    });
  });
  stickDeltas(back, 1);
  return { returned: back.length, note: back.length ? fillWaitingMOs(jobOf(mo.jobId).number, mo.id) : '' };
}
/** Odoo reserves arriving stock for MOs that are waiting on it. After a receipt for a job, every open MO of that job
 *  pulls what it is still short. Returns a line for the receipt's history, or '' when nothing was waiting. */
export function fillWaitingMOs(jobNumber: string, skipId = ''): string {
  const open = allLiveMOs().filter(m => m.id !== skipId && ['confirmed', 'planned', 'progress'].includes(m.state) && jobOf(m.jobId).number === jobNumber && m.product !== 'Aluminum Door Slab');
  const done: string[] = [];
  open.forEach(m => {
    const comps = moDetail(m).components, rows = liveSticks();
    if (!comps.some(c => c.code && consumedBy(m.ref, rows, c.code, c.color) < c.qty)) return;
    const r = pullPickList(m, comps); if (!r.pulled) return;
    done.push(`${m.ref} got ${r.pulled} (${shortText(r)})`);
    editMO(m.id, { history: [{ id: crypto.randomUUID(), who: 'Anthony', when: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), kind: 'change', text: `Received stock reserved: ${r.pulled} sticks pulled. ${shortText(r)}` }, ...(m.history ?? [])] });
  });
  return done.length ? ` Reserved for waiting MOs: ${done.join('; ')}.` : '';
}
/** What an MO is still missing ("2 WW-122, 1 WW-2660"), or '' when every component has been pulled. An MO can't be finished while this isn't empty. */
export function shortFor(moId: string): string {
  const m = allLiveMOs().find(x => x.id === moId); if (!m || m.product === 'Aluminum Door Slab') return '';
  const rows = liveSticks();
  return moDetail(m).components.filter(c => c.code && c.qty > 0).map(c => ({ c, miss: c.qty - consumedBy(m.ref, rows, c.code, c.color) })).filter(x => x.miss > 0).map(x => `${x.miss} ${x.c.code}`).join(', ');
}
export const shortText =(r: PickResult) => { const s = r.lines.filter(l => l.got < l.need); return s.length ? `Short: ${s.map(l => `${l.need - l.got} ${l.code}`).join(', ')}` : 'Every component is pulled' };

/** Sticks pulled for each component of an MO, for the Components tab's "Consumed" column. */
export function consumedBy(moRef: string, rows: Rec[], code: string, color: string) {
  return rows.filter(r => r.mo === moRef && norm(r.product) === norm(code) && norm(r.color) === norm(color)).length;
}

/* ---------- product on-hand ---------- */

/** On hand per product from the stick records: full sticks and drops in stock, not pulled for an MO. */
export function stickCounts(rows: Rec[] = liveSticks()) {
  const m = new Map<string, number>();
  rows.forEach(r => { if ((r.state === 'Full' || r.state === 'Drop / Remnant') && !r.mo) { const k = String(r.product).trim(); m.set(k, (m.get(k) ?? 0) + 1) } });
  return m;
}
/** Product Variants / Stock: extrusions get their on-hand from the sticks; forecast takes off what open MOs still need. */
export function withStickStock(rows: Rec[], needs: Map<string, number> = new Map()): Rec[] {
  const counts = stickCounts(), seen = new Set<string>();
  const out = rows.map(r => { const k = String(r.code).trim(); if (!/Extrusion/i.test(String(r.category)) && !counts.has(k)) return r; seen.add(k); const on = counts.get(k) ?? 0; return { ...r, on_hand: on, forecast: on - (needs.get(norm(k)) ?? 0) } });
  // Every stick product not yet listed as a variant gets its own row, like Odoo shows every stocked product.
  counts.forEach((on, k) => { if (!seen.has(k) && k) out.push({ id: `pv-stk-${norm(k)}`, code: k, name: k, category: 'All / Aluminum Extrusion', type: 'Goods', on_hand: on, forecast: on - (needs.get(norm(k)) ?? 0), unit: 'Units' } as Rec) });
  return out;
}
