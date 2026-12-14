import { stampNow } from './today';
import { useEffect, useMemo, useState } from 'react';
import { buildTasks, seedMOs, type MO, type Task } from './production-data';

const KEY='production.tasks.v2',EVENT='production-change';
type Changes=Record<string,Task>;
const read=():Changes=>{try{const value=JSON.parse(localStorage.getItem(KEY)||'null');return value&&typeof value==='object'?value:{}}catch{return{}}};
const write=(value:Changes)=>{localStorage.setItem(KEY,JSON.stringify(value));window.dispatchEvent(new Event(EVENT))};
export const nowStamp=stampNow;
export function startTask(task:Task,crew?:number):Task{const now=nowStamp(),count=crew??task.segments.at(-1)?.crew??task.crew??(task.dept.includes('Assembly')?4:2);return{...task,state:'Running',blocker:undefined,segments:[...task.segments.map(s=>s.end?s:{...s,end:now}),{start:now,crew:count}]}}
export function pauseTask(task:Task):Task{const now=nowStamp();return{...task,state:'Paused',segments:task.segments.map(s=>s.end?s:{...s,end:now})}}
/** Like Odoo's work order dependencies: a Planned step turns Ready as soon as every earlier step of the same order is Complete.
 *  A step held in QC (Awaiting QC) still holds up the next one. */
export function withReadiness(tasks:Task[]):Task[]{
  const byOrder=new Map<string,Task[]>();tasks.forEach(t=>byOrder.set(t.order,[...(byOrder.get(t.order)||[]),t]));
  return tasks.map(t=>{
    if(t.state!=='Planned')return t;
    const earlier=(byOrder.get(t.order)||[]).filter(x=>x.step<t.step&&x.state!=='Canceled');
    return earlier.length&&earlier.every(x=>x.state==='Complete')?{...t,state:'Ready'}:t;
  });
}
function readJSON<T>(k:string,f:T):T{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}}
/** Every MO as the portal sees it: built-in + created here, with edits and stage changes. */
export function allLiveMOs():MO[]{
  const extra=readJSON<MO[]>('mo.extra.v1',[]),states=readJSON<Record<string,MO['state']>>('mo.state.v1',{}),edits=readJSON<Record<string,Partial<MO>>>('mo.edits.v1',{});
  return [...seedMOs,...extra].map(m=>({...m,...edits[m.id],state:states[m.id]||m.state}));
}
/** Work orders. With no seed given, they come from every MO (new ones too), so Home, My work and Truck loads see them. */
export function useProduction(given?:Task[]){
  const seed=useMemo(()=>given??buildTasks(allLiveMOs()),[given]);
  const[changes,setChanges]=useState<Changes>(()=>read()),[now,setNow]=useState(nowStamp);
  useEffect(()=>{const sync=()=>setChanges(read()),storage=(e:StorageEvent)=>e.key===KEY&&sync(),timer=setInterval(()=>setNow(nowStamp()),20000);setNow(nowStamp());window.addEventListener('storage',storage);window.addEventListener(EVENT,sync);return()=>{clearInterval(timer);window.removeEventListener('storage',storage);window.removeEventListener(EVENT,sync)}},[]);
  const tasks=useMemo(()=>withReadiness(seed.map(t=>changes[t.id]?{...changes[t.id],crew:t.crew,plannedHours:t.plannedHours}:t)),[seed,changes]);
  const save=(task:Task)=>write({...read(),[task.id]:task}),saveMany=(list:Task[])=>write({...read(),...Object.fromEntries(list.map(t=>[t.id,t]))});
  return{tasks,now,save,saveMany,nowStamp};
}
