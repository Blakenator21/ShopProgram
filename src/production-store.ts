import { useEffect, useMemo, useState } from 'react';
import { buildTasks, seedMOs, type Task } from './production-data';

const KEY='production.tasks.v2',EVENT='production-change';
type Changes=Record<string,Task>;
const read=():Changes=>{try{const value=JSON.parse(localStorage.getItem(KEY)||'null');return value&&typeof value==='object'?value:{}}catch{return{}}};
const write=(value:Changes)=>{localStorage.setItem(KEY,JSON.stringify(value));window.dispatchEvent(new Event(EVENT))};
const pad=(n:number)=>String(n).padStart(2,'0');
export const nowStamp=()=>`2026-11-24T${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
export function startTask(task:Task,crew?:number):Task{const now=nowStamp(),count=crew??task.segments.at(-1)?.crew??(task.dept.includes('Assembly')?4:2);return{...task,state:'Running',blocker:undefined,segments:[...task.segments.map(s=>s.end?s:{...s,end:now}),{start:now,crew:count}]}}
export function pauseTask(task:Task):Task{const now=nowStamp();return{...task,state:'Paused',segments:task.segments.map(s=>s.end?s:{...s,end:now})}}
export function useProduction(seed:Task[]=buildTasks(seedMOs)){
  const[changes,setChanges]=useState<Changes>(()=>read()),[now,setNow]=useState('2026-11-24T10:45');
  useEffect(()=>{const sync=()=>setChanges(read()),storage=(e:StorageEvent)=>e.key===KEY&&sync(),timer=setInterval(()=>setNow(nowStamp()),20000);setNow(nowStamp());window.addEventListener('storage',storage);window.addEventListener(EVENT,sync);return()=>{clearInterval(timer);window.removeEventListener('storage',storage);window.removeEventListener(EVENT,sync)}},[]);
  const tasks=useMemo(()=>seed.map(t=>changes[t.id]??t),[seed,changes]);
  const save=(task:Task)=>write({...read(),[task.id]:task}),saveMany=(list:Task[])=>write({...read(),...Object.fromEntries(list.map(t=>[t.id,t]))});
  return{tasks,now,save,saveMany,nowStamp};
}
