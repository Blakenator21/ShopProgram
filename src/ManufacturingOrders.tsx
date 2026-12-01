import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Icon, PageHead, Status } from './App';
import { celebrate } from './LiveShop';
import { nextMONumber } from './mo-store';
import { StationTrack, currentStation } from './StationTrack';
import { fmtMinutes, stationTimes, type MOKind } from './standard-times';
import { jobOf, jobs, moDetail, people, personOf, seedMOs, type MO, type MOState, type Product, type SystemType, type Task, type TaskState } from './production-data';
import { nowStamp, pauseTask, startTask } from './production-store';

export interface ManufacturingData {
  mos: MO[];
  extra: MO[];
  setExtra: (next: MO[] | ((current: MO[]) => MO[])) => void;
  states: Record<string, MOState>;
  setStates: (next: Record<string, MOState> | ((current: Record<string, MOState>) => Record<string, MOState>)) => void;
  tasks: Task[];
  saveTask: (task: Task) => void;
  saveTasks: (tasks: Task[]) => void;
}

const stateLabel: Record<MOState, string> = { draft: 'Draft', confirmed: 'Confirmed', planned: 'Planned', progress: 'In progress', done: 'Done', cancelled: 'Cancelled' };
const stateRank: Record<MOState, number> = { draft: 0, confirmed: 1, planned: 2, progress: 3, done: 4, cancelled: 5 };
const steps: MOState[] = ['draft', 'confirmed', 'planned', 'progress', 'done'];
const short = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
const friendly = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

function logEvent(text: string, mo: MO) {
  const key = 'portal.events.v1';
  try {
    const events = JSON.parse(localStorage.getItem(key) || '[]');
    localStorage.setItem(key, JSON.stringify([{ id: crypto.randomUUID(), kind: 'mo', text, jobId: mo.jobId, seq: mo.sequence, moId: mo.id, at: new Date().toISOString() }, ...(Array.isArray(events) ? events : [])]));
    window.dispatchEvent(new Event('portal-events-change'));
  } catch { /* storage may be unavailable */ }
}

function printDocument(title: string, content: string) {
  const popup = window.open('', '_blank', 'noopener,noreferrer');
  if (!popup) return;
  popup.document.write(`<!doctype html><title>${title}</title><style>body{font:14px system-ui;margin:40px;color:#171717}h1{font-size:22px;border-bottom:2px solid #c8252c;padding-bottom:12px}pre{font:13px system-ui;white-space:pre-wrap;line-height:1.7}</style><h1>${title}</h1><pre>${content.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>`);
  popup.document.close();
  popup.print();
}

type SortKey = 'ref' | 'start' | 'job' | 'seq' | 'product' | 'frames' | 'due' | 'state';

export function OrdersView({ data, onOpen, onNew }: { data: ManufacturingData; onOpen: (id: string) => void; onNew: () => void }) {
  const [view, setViewState] = useState<'list' | 'board'>(() => localStorage.getItem('mo.view') === 'board' ? 'board' : 'list');
  const [filters, setFilters] = useState({ ref: '', job: '', seq: '', state: '', from: '', to: '' });
  const [sort, setSort] = useState<{ key: SortKey; direction: 1 | -1 }>({ key: 'start', direction: -1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null);
  const setView = (next: 'list' | 'board') => { setViewState(next); localStorage.setItem('mo.view', next); };
  const visible = useMemo(() => {
    const filtered = data.mos.filter(mo =>
      (!filters.ref || mo.ref.toLowerCase().includes(filters.ref.trim().toLowerCase())) &&
      (!filters.job || mo.jobId === filters.job) &&
      (!filters.seq || mo.sequence.toLowerCase() === filters.seq.trim().toLowerCase()) &&
      (!filters.state || mo.state === filters.state) &&
      (!filters.from || mo.start >= filters.from) &&
      (!filters.to || mo.start <= filters.to));
    const value = (mo: MO): string | number => sort.key === 'job' ? jobOf(mo.jobId).name : sort.key === 'frames' ? mo.frames : sort.key === 'state' ? stateRank[mo.state] : mo[sort.key];
    return [...filtered].sort((a, b) => (value(a) > value(b) ? 1 : value(a) < value(b) ? -1 : 0) * sort.direction);
  }, [data.mos, filters, sort]);
  const clear = () => setFilters({ ref: '', job: '', seq: '', state: '', from: '', to: '' });
  const move = (mo: MO, state: MOState) => {
    const previous = data.states;
    data.setStates({ ...data.states, [mo.id]: state });
    logEvent(`${mo.ref} moved to ${stateLabel[state]}`, mo);
    setNotice({ text: `${mo.ref} moved to ${stateLabel[state]}`, undo: () => data.setStates(previous) });
  };
  const bulkPlan = () => {
    const previous = data.states;
    const next = { ...data.states };
    let count = 0;
    data.mos.forEach(mo => {
      if (selected.has(mo.id) && (mo.state === 'draft' || mo.state === 'confirmed')) { next[mo.id] = 'planned'; count++; }
    });
    data.setStates(next);
    setSelected(new Set());
    setNotice(count ? { text: `Planned ${count} order${count === 1 ? '' : 's'}`, undo: () => data.setStates(previous) } : { text: 'Nothing changed. Only draft or confirmed orders can be planned.' });
  };
  const sortBy = (key: SortKey) => setSort(current => ({ key, direction: current.key === key ? (current.direction === 1 ? -1 : 1) : 1 }));
  const allSelected = visible.length > 0 && visible.every(mo => selected.has(mo.id));
  return <div className="page production-page mo-orders">
    <PageHead title="Manufacturing orders" subtitle="Filter, open and manage every fabrication order." actions={<Button icon="plus" onClick={onNew}>New</Button>} />
    <div className="mo-list-top"><span>{visible.length === data.mos.length ? `1–${data.mos.length} / ${data.mos.length}` : `${visible.length} of ${data.mos.length} shown`}</span><div className="view-switch" role="group" aria-label="View"><button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} title="List">List</button><button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')} title="Board">Board</button></div></div>
    <div className="mo-filter-grid">
      <Filter label="Reference"><input value={filters.ref} onChange={e => setFilters({ ...filters, ref: e.target.value })} placeholder="WH/MO/00332" /></Filter>
      <Filter label="Job"><select value={filters.job} onChange={e => setFilters({ ...filters, job: e.target.value })}><option value="">All jobs</option>{jobs.map(job => <option value={job.id} key={job.id}>{job.number} - {job.name}</option>)}</select></Filter>
      <Filter label="Seq"><input value={filters.seq} onChange={e => setFilters({ ...filters, seq: e.target.value })} placeholder="5A" /></Filter>
      <Filter label="State"><select value={filters.state} onChange={e => setFilters({ ...filters, state: e.target.value })}><option value="">All states</option>{Object.entries(stateLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Filter>
      <Filter label="Start date"><span className="date-range"><input type="date" value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })} aria-label="Start date from" /><i>to</i><input type="date" value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })} aria-label="Start date to" /></span></Filter>
      {Object.values(filters).some(Boolean) && <button className="clear-filters" onClick={clear}>× Clear filters</button>}
    </div>
    {notice && <div className="mo-inline-notice"><span>{notice.text}</span>{notice.undo && <button onClick={() => { notice.undo?.(); setNotice(null); }}>Undo</button>}<button aria-label="Dismiss" onClick={() => setNotice(null)}>×</button></div>}
    {view === 'board' ? <MOBoard rows={visible} onOpen={onOpen} onMove={move} /> : <section className="table-panel mo-list-table"><div className="table-wrap"><table><thead><tr>
      <th><input type="checkbox" checked={allSelected} onChange={e => setSelected(e.target.checked ? new Set(visible.map(m => m.id)) : new Set())} aria-label="Select all" /></th>
      {([['ref', 'Reference'], ['start', 'Start date'], ['job', 'Job'], ['seq', 'Seq'], ['product', 'Product'], ['frames', 'Frames']] as [SortKey, string][]).map(([key, label]) => <th key={key}><button onClick={() => sortBy(key)}>{label}{sort.key === key ? (sort.direction === 1 ? ' ↑' : ' ↓') : ''}</button></th>)}<th>Responsible</th>{([['due', 'Deadline'], ['state', 'State']] as [SortKey, string][]).map(([key, label]) => <th key={key}><button onClick={() => sortBy(key)}>{label}{sort.key === key ? (sort.direction === 1 ? ' ↑' : ' ↓') : ''}</button></th>)}
    </tr></thead><tbody>{visible.map(mo => <tr key={mo.id} className={selected.has(mo.id) ? 'selected' : ''} onClick={() => onOpen(mo.id)}>
      <td onClick={e => e.stopPropagation()}><input type="checkbox" checked={selected.has(mo.id)} onChange={() => setSelected(current => { const next = new Set(current); next.has(mo.id) ? next.delete(mo.id) : next.add(mo.id); return next; })} aria-label={`Select ${mo.ref}`} /></td>
      <td><MOPeek mo={mo} data={data} onOpen={onOpen}><strong>{mo.ref}</strong></MOPeek></td><td>{short(mo.start)}</td><td><strong>{jobOf(mo.jobId).number}</strong> {jobOf(mo.jobId).name}</td><td><strong>{mo.sequence}</strong></td><td>{mo.product}</td><td>{mo.frames}</td><td>{personOf(mo.assignee)}</td><td className={mo.due < '2026-11-24' && !['done', 'cancelled'].includes(mo.state) ? 'late' : ''}>{short(mo.due)}</td><td><Status>{stateLabel[mo.state]}</Status></td>
    </tr>)}</tbody></table></div>
      {!visible.length && <div className="empty-tab"><strong>No manufacturing orders match these filters</strong><button onClick={clear}>Clear filters</button></div>}
      {!!selected.size && <div className="bulk-bar"><strong>{selected.size} selected</strong><button onClick={bulkPlan}>Plan</button><button onClick={() => printDocument(`Pick lists, ${selected.size} orders`, data.mos.filter(m => selected.has(m.id)).map(m => `${m.ref} · ${jobOf(m.jobId).number} seq ${m.sequence} · ${m.product}\n${moDetail(m).components.map(component => `  ${component.code} · ${component.description} · ${component.color} · ____ / ${component.qty}`).join('\n')}`).join('\n\n'))}>Print pick lists</button><button onClick={() => setSelected(new Set())} aria-label="Clear selection">×</button></div>}
    </section>}
  </div>;
}

function Filter({ label, children }: { label: string; children: ReactNode }) { return <label className="prod-field"><span>{label}</span>{children}</label>; }

function MOBoard({ rows, onOpen, onMove }: { rows: MO[]; onOpen: (id: string) => void; onMove: (mo: MO, state: MOState) => void }) {
  const [drag, setDrag] = useState<MO | null>(null);
  const [over, setOver] = useState<MOState | null>(null);
  return <div className="mo-board">{steps.map(state => {
    const column = rows.filter(mo => mo.state === state);
    return <section key={state} className={over === state ? 'over' : ''} onDragOver={event => { if (drag && drag.state !== state) { event.preventDefault(); setOver(state); } }} onDragLeave={() => setOver(null)} onDrop={event => { event.preventDefault(); if (drag && drag.state !== state) onMove(drag, state); setDrag(null); setOver(null); }}>
      <header><Status>{stateLabel[state]}</Status><span>{column.length} MOs · {column.reduce((sum, mo) => sum + mo.frames, 0)} frames</span></header>
      <div>{column.map(mo => <article key={mo.id} draggable onDragStart={() => setDrag(mo)} onDragEnd={() => { setDrag(null); setOver(null); }} role="button" tabIndex={0} onClick={() => onOpen(mo.id)} onKeyDown={event => event.key === 'Enter' && onOpen(mo.id)}>
        <p><strong>{mo.ref}</strong><span className={mo.due < '2026-11-24' && mo.state !== 'done' ? 'late' : ''}>Due {friendly(mo.due).replace(/^[A-Za-z]+, /, '')}</span></p>
        <h3>{jobOf(mo.jobId).number} {jobOf(mo.jobId).name}</h3><small>Seq {mo.sequence} · {mo.frames} frames <i>{personOf(mo.assignee).split(' ')[0]}</i></small>
      </article>)}{!column.length && <div className="board-empty">Drop an MO here</div>}</div>
    </section>;
  })}</div>;
}

type DetailTab = 'components' | 'workorders' | 'frames' | 'worksheets' | 'misc' | 'takeoff' | 'sticks';

export function MODetailView({ mo, data, onBack, onDuplicate }: { mo: MO; data: ManufacturingData; onBack: () => void; onDuplicate: (id: string) => void }) {
  const base = moDetail(mo);
  const tasks = data.tasks.filter(task => task.moId === mo.id && task.operation !== 'Load to deliver');
  const [tab, setTab] = useState<DetailTab>('components');
  const [components, setComponents] = useState(base.components.map(component => ({ ...component, consumed: mo.state === 'done' ? component.qty : 0 })));
  const [worksheets, setWorksheets] = useState(base.worksheets);
  const [takeoffFile, setTakeoffFile] = useState('');
  const [more, setMore] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [frameOpen, setFrameOpen] = useState<(typeof base.frames)[number] | null>(null);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState([
    { id: 'h1', who: 'Anthony', when: 'Today, 9:14 AM', kind: 'change', text: `${mo.ref} opened for ${jobOf(mo.jobId).name}, sequence ${mo.sequence}` },
    { id: 'h2', who: 'Chase', when: 'Yesterday, 3:42 PM', kind: 'note', text: 'Verify the finish against Job Tracking before releasing material.' },
  ]);
  const mismatch = components.filter(component => component.color !== jobOf(mo.jobId).color || !component.size).length;
  const missingSheets = worksheets.filter(sheet => !sheet.file).length;
  const standardTimes = stationTimes({ kind: mo.product.includes('PP & FC') ? 'pbfc' : mo.system === 'Curtainwall' ? 'curtainwall' : 'storefront', stockLengths: mo.stockLengths, horizontals: mo.horizontals, joints: mo.joints, vinylFeet: mo.vinylFeet });
  const plannedMinutes = standardTimes.reduce((sum, time) => sum + time.minutes, 0);
  const actualMinutes = tasks.reduce((sum, task) => sum + task.segments.reduce((total, segment) => total + Math.max(0, (new Date(`${segment.end ?? nowStamp()}:00`).getTime() - new Date(`${segment.start}:00`).getTime()) / 60000), 0), 0);
  const blocked = mo.state === 'draft' && (mismatch > 0 || missingSheets > 0);
  const addHistory = (text: string, kind = 'change') => setHistory(current => [{ id: crypto.randomUUID(), who: 'Anthony', when: 'Just now', kind, text }, ...current]);
  const next: Partial<Record<MOState, { state: MOState; label: string }>> = { draft: { state: 'confirmed', label: 'Confirm' }, confirmed: { state: 'planned', label: 'Plan' }, planned: { state: 'progress', label: 'Start production' }, progress: { state: 'done', label: 'Mark as done' } };
  const advance = () => {
    const target = next[mo.state]; if (!target) return;
    data.setStates(current => ({ ...current, [mo.id]: target.state }));
    if (target.state === 'planned' && tasks[0]?.state === 'Planned') data.saveTask({ ...tasks[0], state: 'Ready' });
    if (target.state === 'progress' && tasks[0] && tasks[0].state !== 'Complete') data.saveTask(startTask(tasks[0]));
    if (target.state === 'done') {
      data.saveTasks(data.tasks.filter(task => task.moId === mo.id).map(task => task.operation === 'Load to deliver' ? { ...task, state: task.state === 'Complete' ? task.state : 'Ready' } : { ...task, state: 'Complete' as TaskState, done: task.required, passed: task.qc ? task.required - task.held : task.passed, segments: task.segments.map(segment => segment.end ? segment : { ...segment, end: nowStamp() }) }));
      setComponents(current => current.map(component => ({ ...component, consumed: component.qty })));
      celebrate(`${mo.ref} done`);
    }
    addHistory(`State changed to ${stateLabel[target.state]}`);
    logEvent(`${mo.ref} ${stateLabel[target.state].toLowerCase()}`, mo);
  };
  const setTask = (task: Task, action: 'start' | 'pause' | 'done') => {
    const changed = action === 'start' ? startTask(task) : action === 'pause' ? pauseTask(task) : { ...task, state: task.qc ? 'Awaiting QC' as TaskState : 'Complete' as TaskState, done: task.required, segments: task.segments.map(segment => segment.end ? segment : { ...segment, end: nowStamp() }) };
    data.saveTask(changed);
    addHistory(`${action === 'start' ? 'Started' : action === 'pause' ? 'Paused' : 'Finished'} ${task.operation}`);
    if (action === 'start' && mo.state !== 'progress') data.setStates(current => ({ ...current, [mo.id]: 'progress' }));
  };
  const sticks = mo.state === 'draft' ? [] : components.map((component, index) => ({ id: `ST-${mo.id}-${index + 1}`, product: component.code, color: component.color, original: 24, used: Math.min(23.5, 12 + index * 2.7), location: index % 2 ? 'Drop rack A-2' : 'Rhino 1350', qc: mo.state === 'done' ? 'Passed' : 'Pending', state: mo.state === 'done' ? 'Consumed' : 'Reserved' }));
  return <div className="page production-page mo-detail-page">
    <div className="detail-back"><button onClick={onBack}>Manufacturing orders</button><Icon name="arrow" size={12} /><span>{mo.ref}</span></div>
    <div className="mo-actionbar">
      {next[mo.state] && <Button onClick={advance} disabled={blocked}>{next[mo.state]?.label}</Button>}
      <Button secondary onClick={() => printDocument(`Pick list ${mo.ref}`, components.map(component => `${component.code} · ${component.description} · ${component.color} · ____ / ${component.qty}`).join('\n'))}>Print pick list</Button>
      <div className="detail-more"><Button secondary onClick={() => setMore(!more)}>More</Button>{more && <div className="detail-more-menu"><button onClick={() => { setMore(false); onDuplicate(mo.id); }}>Duplicate</button><button onClick={() => printDocument(`Frame labels ${mo.ref}`, base.frames.map(frame => `${jobOf(mo.jobId).number}-${frame.name.replaceAll(' ', '')} · ${jobOf(mo.jobId).color}`).join('\n'))}>Print frame labels</button><button className="danger" onClick={() => { setMore(false); setConfirmCancel(true); }}>Cancel order</button></div>}</div>
      <span className="spacer" />
      {mo.state === 'cancelled' ? <Status>Cancelled</Status> : <ol className="mo-statebar">{steps.map((state, index) => <li className={mo.state === state ? 'current' : steps.indexOf(mo.state) > index ? 'done' : ''} key={state}>{steps.indexOf(mo.state) > index && '✓ '}{stateLabel[state]}</li>)}</ol>}
    </div>
    <div className="mo-detail-layout"><article className="mo-sheet">
      {mo.state === 'draft' && (mismatch > 0 || missingSheets > 0) && <div className="mo-warnings">
        {mismatch > 0 && <div><span>!</span><p><strong>{mismatch} components still have the takeoff color or no size.</strong> Job Tracking says {jobOf(mo.jobId).color}.</p><button onClick={() => { setComponents(current => current.map(component => ({ ...component, color: jobOf(mo.jobId).color, size: component.size || '24' }))); addHistory(`Set Color/Finish to ${jobOf(mo.jobId).color} and size 24 on ${components.length} components`); }}>Set all to {jobOf(mo.jobId).color}, size 24</button></div>}
        {missingSheets > 0 && <div><span>!</span><p><strong>{missingSheets} station worksheets are missing.</strong> S&amp;R needs the takeoff. Rhino and Assembly need the prep fab sheet.</p><button onClick={() => setTab('worksheets')}>Add worksheets</button></div>}
      </div>}
      <div className="smart-buttons">
        <button onClick={() => setTab('workorders')}><b>{tasks.length}</b><span>Work orders</span></button>
        <button onClick={() => setTab('frames')}><b>{base.frames.length}</b><span>Frames</span></button>
        <button onClick={() => setTab('sticks')}><b>{sticks.length}</b><span>Sticks</span></button>
        <button onClick={() => setTab('worksheets')}><b>{worksheets.length - missingSheets}</b><span>Worksheets</span></button>
      </div>
      <div className="mo-title"><span>MANUFACTURING ORDER</span><h1>{mo.ref}</h1></div>
      <div className="mo-detail-fields">
        <dl><dt>Product</dt><dd>{mo.product}</dd><dt>System type</dt><dd>{mo.system === 'Curtainwall' ? 'Curtain wall' : 'Storefront'}</dd><dt>Job</dt><dd>{jobOf(mo.jobId).number} - {jobOf(mo.jobId).name}</dd><dt>Sequence #</dt><dd>{mo.sequence} <button onClick={() => setFrameOpen(base.frames[0])}>Open in Projects</button></dd><dt>Color / Finish</dt><dd>{jobOf(mo.jobId).color}</dd></dl>
        <dl><dt>Scheduled date</dt><dd>{friendly(mo.start)}</dd><dt>Deadline</dt><dd>{friendly(mo.due)}</dd><dt>Responsible</dt><dd>{personOf(mo.assignee)}</dd><dt>Components from</dt><dd>HQ/Stock</dd><dt>Finished to</dt><dd>HQ/Post-Production</dd></dl>
      </div>
      <div className="shop-progress"><p><strong>Progress through the shop</strong><span>{fmtMinutes(Math.round(actualMinutes))} worked of {fmtMinutes(plannedMinutes)} planned</span></p><StationTrack tasks={tasks} size="lg" /></div>
      <nav className="tabs mo-tabs">{([['components', 'Components'], ['workorders', 'Work Orders'], ['frames', 'Frames'], ['worksheets', 'Station Worksheets'], ['misc', 'Miscellaneous'], ['takeoff', 'Takeoff Import'], ['sticks', 'CNC Sticks']] as [DetailTab, string][]).map(([value, label]) => <button className={tab === value ? 'active' : ''} onClick={() => setTab(value)} key={value}>{label}</button>)}</nav>
      <div className="mo-tab">
        {tab === 'components' && <DataTable heads={['Product', 'Description', 'Color / Finish', 'Size', 'To consume', 'Consumed']} rows={components.map(component => [component.code, component.description, <span className={component.color !== jobOf(mo.jobId).color ? 'warning-text' : ''}>{component.color}</span>, component.size ? `${component.size} ft` : <span className="warning-text">Not set</span>, component.qty, component.consumed])} />}
        {tab === 'workorders' && <div className="table-wrap"><table><thead><tr><th>Operation</th><th>Expected</th><th>Actual</th><th>Status</th><th /></tr></thead><tbody>{tasks.map((task, index) => {
          const standard = standardTimes[index];
          const actual = task.segments.reduce((sum, segment) => sum + Math.max(0, (new Date(`${segment.end ?? nowStamp()}:00`).getTime() - new Date(`${segment.start}:00`).getTime()) / 60000), 0);
          return <tr key={task.id}><td><strong>{index + 1}. {task.operation}</strong><small className="cell-sub">{task.dept} · {task.segments.at(-1)?.crew ?? (task.dept.includes('Assembly') ? 4 : 2)} workers</small></td><td><strong>{fmtMinutes(standard?.minutes ?? Math.round(task.plannedHours * 60))}</strong><small className="cell-sub">{standard?.formula}</small></td><td className={actual > (standard?.minutes ?? Infinity) ? 'late' : ''}>{actual ? fmtMinutes(Math.round(actual)) : ''}</td><td><Status>{task.state}</Status></td><td>{['planned', 'progress'].includes(mo.state) && task.state === 'Ready' && <button className="row-action" onClick={() => setTask(task, 'start')}>Start</button>}{task.state === 'Running' && <><button className="row-action" onClick={() => setTask(task, 'pause')}>Pause</button> <button className="row-action" onClick={() => setTask(task, 'done')}>Done</button></>}</td></tr>;
        })}</tbody><tfoot><tr><td>Cut, route and assembly include a 20% cushion, rounded up. Shipping and receiving is a flat 120 min.</td><td><strong>{fmtMinutes(plannedMinutes)} total</strong></td><td colSpan={3} /></tr></tfoot></table></div>}
        {tab === 'frames' && <div className="table-wrap"><table><thead><tr><th>Frame (seq / elevation)</th><th>Qty</th><th>Panels</th><th>Rows</th><th>Where it is</th><th /></tr></thead><tbody>{base.frames.map(frame => <tr key={frame.id} onClick={() => setFrameOpen(frame)}><td><strong>{frame.name}</strong></td><td>{frame.qty}</td><td>{frame.panels}</td><td>{frame.rows}</td><td><Status>{frame.stage}</Status></td><td><button className="row-action" onClick={() => setFrameOpen(frame)}>Open in Projects</button></td></tr>)}</tbody></table></div>}
        {tab === 'worksheets' && <div className="worksheet-grid">{worksheets.map((sheet, index) => <article key={`${sheet.center}-${index}`}><header><strong>{sheet.center}</strong><small>{sheet.name}</small></header>{sheet.file ? <button onClick={() => printDocument(sheet.file, `Attached to ${mo.ref}\nStation: ${sheet.center}\nDocument status: Available`)}><Icon name="file" /><span><strong>{sheet.file}</strong><small>PDF document</small></span></button> : <label><Icon name="plus" /><span>Upload {sheet.name.toLowerCase()}</span><small>PDF from the Teams sequence folder</small><input type="file" accept=".pdf" onChange={event => { const file = event.target.files?.[0]; if (file) { setWorksheets(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, file: file.name } : item)); addHistory(`Attached ${file.name}`, 'note'); } }} /></label>}</article>)}</div>}
        {tab === 'misc' && <dl className="misc-fields"><dt>Job name</dt><dd>{jobOf(mo.jobId).name}</dd><dt>Source</dt><dd>{jobOf(mo.jobId).number} - {jobOf(mo.jobId).name} | Seq {mo.sequence}</dd><dt>Component location</dt><dd>HQ/Stock</dd><dt>Finished product location</dt><dd>HQ/Post-Production</dd><dt>General contractor</dt><dd>{jobOf(mo.jobId).gc}</dd><dt>Company</dt><dd>1st Choice Glass</dd></dl>}
        {tab === 'takeoff' && <div className="takeoff-grid"><label className="takeoff-drop"><Icon name="file" /><strong>{takeoffFile || 'Drop the takeoff CSV from Chase here'}</strong><small>or click to choose a file. Colors in the CSV are ignored.</small><input type="file" accept=".csv" onChange={event => setTakeoffFile(event.target.files?.[0]?.name || '')} /></label><section><h3>Last import</h3>{mo.state === 'draft' ? <p>Nothing imported yet.</p> : <dl><dt>File</dt><dd>{jobOf(mo.jobId).number}_Seq_{mo.sequence}_Takeoff.csv</dd><dt>Components</dt><dd>{components.length}</dd><dt>Imported</dt><dd>Nov 23, 2026 by Chase</dd></dl>}<Button disabled={!takeoffFile} onClick={() => { addHistory(`Imported components from ${takeoffFile}`, 'system'); setTakeoffFile(''); }}>Import components from CSV</Button></section></div>}
        {tab === 'sticks' && (!sticks.length ? <div className="empty-tab"><strong>No sticks pulled yet</strong><p>Sticks show up here when cutting starts and the pick list is printed.</p></div> : <><p className="tab-summary">{sticks.length} sticks, {sticks.reduce((sum, stick) => sum + stick.used, 0).toFixed(1)} of {sticks.reduce((sum, stick) => sum + stick.original, 0)} ft used. Drops over 2 ft go back to the rack.</p><DataTable heads={['Stick', 'Product', 'Color / Finish', 'Footage used', 'Location', 'QC', 'State']} rows={sticks.map(stick => [stick.id, stick.product, stick.color, `${stick.used} / ${stick.original} ft`, stick.location, stick.qc, stick.state])} /></>)}
      </div>
    </article>
    <aside className="mo-chatter"><header>History and notes</header><div className="chatter-compose"><textarea value={note} onChange={event => setNote(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && note.trim()) { addHistory(note.trim(), 'note'); setNote(''); } }} placeholder="Log a note for the shop…" /><p><span>Ctrl + Enter to post</span><button disabled={!note.trim()} onClick={() => { addHistory(note.trim(), 'note'); setNote(''); }}>Log note</button></p></div><ol>{history.map(entry => <li key={entry.id}><span className="avatar">{entry.who.slice(0, 2).toUpperCase()}</span><div><p><strong>{entry.who}</strong><small>{entry.when}</small></p><span className={entry.kind === 'note' ? 'note' : ''}>{entry.text}</span></div></li>)}</ol></aside></div>
    {confirmCancel && <Modal title="Cancel manufacturing order" onClose={() => setConfirmCancel(false)}><p>This removes {mo.ref} from active production queues. Its history remains available.</p><div className="modal-actions"><Button secondary onClick={() => setConfirmCancel(false)}>Keep order</Button><button className="danger-button" onClick={() => { data.setStates(current => ({ ...current, [mo.id]: 'cancelled' })); data.saveTasks(data.tasks.filter(task => task.moId === mo.id).map(task => ({ ...task, state: 'Canceled' }))); addHistory('Cancelled the order'); setConfirmCancel(false); }}>Cancel order</button></div></Modal>}
    {frameOpen && <Modal title={frameOpen.name} onClose={() => setFrameOpen(null)}><dl className="frame-record"><dt>Job</dt><dd>{jobOf(mo.jobId).number} - {jobOf(mo.jobId).name}</dd><dt>Sequence / elevation</dt><dd>{frameOpen.name}</dd><dt>Quantity</dt><dd>{frameOpen.qty}</dd><dt>Panels</dt><dd>{frameOpen.panels}</dd><dt>Rows</dt><dd>{frameOpen.rows}</dd><dt>Current stage</dt><dd><Status>{frameOpen.stage}</Status></dd></dl></Modal>}
  </div>;
}

function DataTable({ heads, rows }: { heads: string[]; rows: ReactNode[][] }) {
  return <div className="table-wrap"><table><thead><tr>{heads.map(head => <th key={head}>{head}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cellIndex === 0 ? <strong>{cell}</strong> : cell}</td>)}</tr>)}</tbody></table></div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const key = (event: KeyboardEvent) => event.key === 'Escape' && onClose(); window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  return createPortal(<div className="overlay mo-modal" onMouseDown={onClose}><div role="dialog" aria-modal="true" aria-label={title} onMouseDown={event => event.stopPropagation()}><header><h2>{title}</h2><button onClick={onClose} aria-label="Close">×</button></header>{children}</div></div>, document.body);
}

export function NewMOForm({ data, copyId, onCancel, onSaved, onOpen }: { data: ManufacturingData; copyId?: string | null; onCancel: () => void; onSaved: (id: string) => void; onOpen: (id: string) => void }) {
  const copy = [...seedMOs, ...data.extra].find(mo => mo.id === copyId);
  const [product, setProduct] = useState<Product>(copy?.product ?? 'CW Frame Fabrication');
  const [system, setSystem] = useState<SystemType>(copy?.system ?? 'Curtainwall');
  const [jobId, setJobId] = useState(copy?.jobId ?? jobs[1]?.id ?? '');
  const [sequence, setSequence] = useState(copy?.sequence ?? '');
  const [responsible, setResponsible] = useState(copy?.assignee ?? 'p1');
  const [frames, setFrames] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState({ takeoff: '', fab: '', csv: '' });
  const [numbers, setNumbers] = useState({ stockLengths: copy?.stockLengths ?? 18, horizontals: copy?.horizontals ?? 12, joints: copy?.joints ?? 34, vinylFeet: copy?.vinylFeet ?? 0, frontSet: false });
  const [formError, setFormError] = useState('');
  const job = jobOf(jobId);
  const duplicate = data.mos.find(mo => mo.jobId === jobId && mo.sequence.toLowerCase() === sequence.trim().toLowerCase() && mo.product === product && mo.id !== copy?.id);
  const kind: MOKind = product === 'CW Frames Fabrication PP & FC' ? 'pbfc' : system === 'Curtainwall' ? 'curtainwall' : numbers.frontSet ? 'frontset' : 'storefront';
  const times = stationTimes({ kind, ...numbers });
  const total = times.reduce((sum, time) => sum + time.minutes, 0);
  const scheduleFrames = sequence.trim() ? ['B10', 'B11', 'B12', 'B13', 'C3', 'C4'].map(frame => `${sequence.replace(/\D/g, '') || sequence} / ${frame}`) : [];
  const checks = [
    { ok: !!job && !!sequence.trim() && !duplicate, label: 'Job and sequence set, no existing MO' },
    { ok: frames.size > 0, label: 'Frames added from the fab schedule' },
    { ok: !!files.takeoff && (product === 'CW Frames Fabrication PP & FC' || !!files.fab), label: 'Station worksheets attached' },
    { ok: !!files.csv, label: 'Takeoff CSV ready to import' },
  ];
  const save = (confirm: boolean) => {
    if (!sequence.trim()) { setFormError('Pick a job and enter the sequence first.'); return; }
    setFormError('');
    const id = nextMONumber(data.extra);
    const due = new Date('2026-11-24T12:00:00'); due.setDate(due.getDate() + 7);
    const mo: MO = { id, ref: `WH/MO/${id}`, product, system, jobId, sequence: sequence.trim(), state: confirm ? 'confirmed' : 'draft', frames: Math.max(1, frames.size), stockLengths: numbers.stockLengths, horizontals: numbers.horizontals, joints: numbers.joints, vinylFeet: numbers.vinylFeet, progress: 0, start: '2026-11-24', due: due.toISOString().slice(0, 10), assignee: responsible, workCenter: 'Shipping and Receiving' };
    data.setExtra(current => [...current, mo]);
    logEvent(`${mo.ref} ${confirm ? 'created and confirmed' : 'saved as draft'} for ${job.name}, sequence ${sequence.trim()}`, mo);
    celebrate(confirm ? `${mo.ref} confirmed` : `${mo.ref} saved`);
    onSaved(id);
  };
  const products: { value: Product; hint: string }[] = [
    { value: 'CW Frame Fabrication', hint: 'Back members, or back members with PB/FC' },
    { value: 'SF Frame Fabrication', hint: 'Storefront frames' },
    { value: 'CW Frames Fabrication PP & FC', hint: 'Only pressure bar and face cap' },
    { value: 'Cassette Unit Fabrication', hint: 'Cassette units' },
  ];
  return <div className="page production-page new-mo-page"><PageHead title="New manufacturing order" subtitle="Use the takeoff PDF, prep fab sheet and CSV from Chase's email. Save them to the Teams sequence folder first." />
    <div className="new-mo-layout"><main className="new-mo-form">
      <FormSection n="1" title="Order" description="Pick the product from what is being made. System type comes from the email.">
        <div className="product-options">{products.map(option => <button className={product === option.value ? 'active' : ''} key={option.value} onClick={() => { setProduct(option.value); if (option.value === 'SF Frame Fabrication') setSystem('Storefront'); if (option.value !== 'SF Frame Fabrication' && option.value !== 'CW Frame Fabrication') setSystem('Curtainwall'); }}><strong>{option.value}</strong><small>{option.hint}</small></button>)}</div>
        <div className="form-grid"><Filter label="Job"><select value={jobId} onChange={event => setJobId(event.target.value)}>{jobs.map(item => <option value={item.id} key={item.id}>{item.number} - {item.name}</option>)}</select></Filter><Filter label="Sequence #"><input value={sequence} onChange={event => setSequence(event.target.value)} placeholder="5A" /></Filter></div>
        {duplicate && <div className="duplicate-warning"><span>!</span><p>{duplicate.ref} already exists for this job and sequence.</p><button onClick={() => onOpen(duplicate.id)}>Open it</button></div>}{formError && <div className="duplicate-warning"><span>!</span><p>{formError}</p></div>}
        <div className="form-grid"><Filter label="System type"><div className="segmented">{(['Curtainwall', 'Storefront'] as SystemType[]).map(value => <button className={system === value ? 'active' : ''} key={value} onClick={() => setSystem(value)}>{value === 'Curtainwall' ? 'Curtain wall' : value}</button>)}</div></Filter><Filter label="Responsible"><select value={responsible} onChange={event => setResponsible(event.target.value)}>{people.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}</select></Filter></div>
        <p className="job-color-note">Job Tracking color for this job: <strong>{job.color}</strong>. Components will use this, not the takeoff color.</p>
      </FormSection>
      <FormSection n="2" title="Frames" description="Add the frames from the fabrication schedule. Names match the elevations on the fab sheets.">
        {!scheduleFrames.length ? <div className="empty-tab">Enter a sequence to load its frames.</div> : <div className="frame-options"><header><span>Fab schedule for sequence {sequence}</span><button onClick={() => setFrames(frames.size === scheduleFrames.length ? new Set() : new Set(scheduleFrames))}>{frames.size === scheduleFrames.length ? 'Clear' : 'Add all'}</button></header><div>{scheduleFrames.map(frame => <label key={frame}><input type="checkbox" checked={frames.has(frame)} onChange={() => setFrames(current => { const next = new Set(current); next.has(frame) ? next.delete(frame) : next.add(frame); return next; })} />{frame}</label>)}</div></div>}
      </FormSection>
      <FormSection n="3" title="Files" description="Station worksheets go to the stations. The CSV fills in the components.">
        <div className="file-grid"><FileDrop label="Takeoff PDF (Shipping and Receiving)" accept=".pdf" value={files.takeoff} onChange={value => setFiles(current => ({ ...current, takeoff: value }))} />{product !== 'CW Frames Fabrication PP & FC' && <FileDrop label="Prep fab sheet (Rhino 1350 and Assembly)" accept=".pdf" value={files.fab} onChange={value => setFiles(current => ({ ...current, fab: value }))} />}<FileDrop label="Takeoff CSV" accept=".csv" value={files.csv} onChange={value => setFiles(current => ({ ...current, csv: value }))} /></div>
      </FormSection>
      <FormSection n="4" title="Work order times" description="Enter the counts from the fab sheet. Minutes are figured from the 1CG standard times.">
        <div className="form-grid four"><NumberField label="Stock lengths" value={numbers.stockLengths} onChange={value => setNumbers(current => ({ ...current, stockLengths: value }))} />{kind === 'curtainwall' && <NumberField label="Horizontals" hint="Heads and sills" value={numbers.horizontals} onChange={value => setNumbers(current => ({ ...current, horizontals: value }))} />}<NumberField label={kind === 'pbfc' ? 'Vinyl (linear ft)' : 'Joints'} value={kind === 'pbfc' ? numbers.vinylFeet : numbers.joints} onChange={value => setNumbers(current => kind === 'pbfc' ? { ...current, vinylFeet: value } : { ...current, joints: value })} />{system === 'Storefront' && kind !== 'pbfc' && <label className="front-set"><input type="checkbox" checked={numbers.frontSet} onChange={event => setNumbers(current => ({ ...current, frontSet: event.target.checked }))} /> Front set</label>}</div>
        <DataTable heads={['Operation', 'Work center', 'Workers', 'Figured as', 'Minutes']} rows={times.map(time => [time.operation, time.workCenter, time.workers, time.formula, time.minutes])} /><div className="time-total">Total <strong>{fmtMinutes(total)}</strong></div>
      </FormSection>
    </main>
    <aside className="new-summary"><h2>Summary</h2><dl><dt>Job</dt><dd>{job.name}</dd><dt>Sequence</dt><dd>{sequence || 'Not set'}</dd><dt>Frames</dt><dd>{frames.size}</dd><dt>Planned time</dt><dd><strong>{fmtMinutes(total)}</strong></dd></dl><h2>Before you confirm</h2><ul>{checks.map(check => <li className={check.ok ? 'done' : ''} key={check.label}><span>{check.ok ? '✓' : ''}</span>{check.label}</li>)}</ul><div className="summary-actions"><Button disabled={!checks.every(check => check.ok)} onClick={() => save(true)}>Save and confirm</Button><Button secondary onClick={() => save(false)}>Save as draft</Button><button onClick={onCancel}>Cancel</button></div></aside></div>
  </div>;
}

function FormSection({ n, title, description, children }: { n: string; title: string; description: string; children: ReactNode }) { return <section className="form-section"><header><span>{n}</span><div><h2>{title}</h2><p>{description}</p></div></header><div>{children}</div></section>; }
function NumberField({ label, hint, value, onChange }: { label: string; hint?: string; value: number; onChange: (value: number) => void }) { return <label className="prod-field"><span>{label}</span><input type="number" min="0" value={value} onChange={event => onChange(+event.target.value)} />{hint && <small>{hint}</small>}</label>; }
function FileDrop({ label, accept, value, onChange }: { label: string; accept: string; value: string; onChange: (value: string) => void }) { return <label className="file-drop"><Icon name="file" /><span><strong>{label}</strong><small>{value || 'Choose file'}</small></span>{value && <b>✓</b>}<input type="file" accept={accept} onChange={event => event.target.files?.[0] && onChange(event.target.files[0].name)} /></label>; }

export function MOPeek({ mo, data, onOpen, children }: { mo: MO; data: ManufacturingData; onOpen: (id: string) => void; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const show = () => { clearTimeout(closeTimer.current); openTimer.current = setTimeout(() => { const rect = ref.current?.getBoundingClientRect(); if (rect) { const left = Math.max(8, Math.min(rect.left, window.innerWidth - 308)); setPosition(rect.bottom > window.innerHeight * .62 ? { left, bottom: window.innerHeight - rect.top + 6 } : { left, top: rect.bottom + 6 }); } }, 350); };
  const hide = () => { clearTimeout(openTimer.current); closeTimer.current = setTimeout(() => setPosition(null), 160); };
  useEffect(() => () => { clearTimeout(openTimer.current); clearTimeout(closeTimer.current); }, []);
  const tasks = data.tasks.filter(task => task.moId === mo.id);
  const current = currentStation(tasks);
  return <><span ref={ref} className="peek-trigger" tabIndex={0} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onKeyDown={event => event.key === 'Escape' && setPosition(null)}>{children}</span>{position && createPortal(<div className="mo-peek" role="dialog" style={position} onMouseEnter={() => clearTimeout(closeTimer.current)} onMouseLeave={hide} onClick={event => event.stopPropagation()}><header><span><strong>{mo.ref}</strong><small>{jobOf(mo.jobId).number} {jobOf(mo.jobId).name}, seq {mo.sequence}</small></span><Status>{stateLabel[mo.state]}</Status></header><dl><dt>Product</dt><dd>{mo.product}</dd><dt>Frames</dt><dd>{mo.frames}</dd><dt>Dates</dt><dd>{friendly(mo.start)} to {friendly(mo.due)}</dd><dt>Work orders</dt><dd>{tasks.filter(task => task.state === 'Complete').length} of {tasks.length} done</dd>{current && <><dt>Now at</dt><dd>{current.dept}</dd></>}</dl><footer><button onClick={() => { setPosition(null); onOpen(mo.id); }}>Open MO →</button></footer></div>, document.body)}</>;
}
