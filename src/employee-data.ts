import { useEffect, useMemo, useState } from 'react';

export type Company='1st Choice Glass'|'Junior'|'A&S'|'MRT';
export type Department='Shipping & Receiving'|'Cutting & Programming'|'Assembly'|'Specialty'|'Doors'|'ACM'|'CMF'|'Office';
export interface Employee{id:string;name:string;initials:string;company:Company;dept:Department;title:string;hired:string;today:{status:'In'|'Out'|'Late'|'Missing'|'Off';in?:string;out?:string;job?:string;costCode?:string};missed:number;late:number;lastMissed?:string;vacationAllowed:number;vacationUsed:number;saturdays:number;lastSaturday?:string;lastEval?:string;nextEval:string;rating?:number;rate:number;rateEffective:string}
export interface Punch{id:string;empId:string;date:string;in:string;out?:string;job:string;task:string;costCode:string;location:'Warehouse'|'MRT';timesheet:'Draft'|'Approved';edited?:string;inMode?:'Kiosk'|'Systray'|'Manual';outMode?:'Kiosk'|'Systray'|'Manual';overtime?:'To Approve'|'Approved'|'Refused';extraOk?:number}
export const TODAY='2026-11-24';
export const JOBS=['L01513 - ODU New Biology Building','L01583 - MUSC Clemson Medical Office','S01376 - HUB Raleigh','S01547 - MUSC MOB Indian Land','L01610 - Wake Tech RTP Hall B','Shop - General'];
export const DEPARTMENTS:Department[]=['Shipping & Receiving','Cutting & Programming','Assembly','Specialty','Doors','ACM','CMF','Office'];
export const COST_CODES:Record<Department,string>={'Shipping & Receiving':'Fabrication 1002','Cutting & Programming':'Fabrication 1003',Assembly:'Fabrication 1004',Specialty:'Fabrication 1005',Doors:'Fabrication 1006',ACM:'Fabrication 1007',CMF:'Fabrication 1008',Office:'Fabrication 1001'};
export const COMPANY_HOLIDAYS=[['01/01/2026',"New Year's Day"],['05/25/2026','Memorial Day'],['07/03/2026','Independence Day (observed)'],['09/07/2026','Labor Day'],['11/26/2026','Thanksgiving'],['11/27/2026','Day after Thanksgiving'],['12/24/2026','Christmas Eve'],['12/25/2026','Christmas Day']];
const names=['Silvia Torres','Mariano Cruz','Jamal Pierce','Marcus Webb','Luis Ortega','Hector Ruiz','Omar Haddad','Rafael Soto','Carlos Mendez','Andre Coleman','Tyler Barnes','Miguel Flores','Derrick Hayes','Juan Rivera','Kevin Long','Antonio Castillo','Brandon Reed','Jose Morales','Terrell Bell','Victor Navarro','Cody Price','Ramon Vega','Darius Ward','Eduardo Delgado','Shawn Ross','Pedro Herrera','Travis Gray','Isaac Ramos','Malik Jenkins','Javier Cruz','Dustin Foster','Oscar Ortiz','Reggie Brooks','Hugo Silva','Corey Hughes','Ivan Simmons','Desmond Romero','Angel Murphy','Wes Aguilar','Mario Butler','Trey Medina'];
const deptCounts:[Department,number,string[]][]=[['Shipping & Receiving',5,['Receiver','Driver','Material handler']],['Cutting & Programming',6,['Saw operator','CNC operator','Programmer']],['Assembly',14,['Assembler','Assembly lead']],['Specialty',4,['Vinyl and bundling','Specialty tech']],['Doors',4,['Door fabricator','Hardware tech']],['ACM',4,['ACM fabricator','Router operator']],['CMF',4,['Brake operator','CMF fabricator']]];
let cursor=0;
export const seedEmployees:Employee[]=deptCounts.flatMap(([dept,count,titles],di)=>Array.from({length:count},(_,i)=>{
  const name=names[cursor]||`Employee ${cursor+1}`,id=`e${cursor++}`,status:Employee['today']['status']=dept==='Assembly'&&i>=count-3?'Missing':i===1&&di%2===0?'Late':'In',company:Company=id==='e1'?'Junior':i===3?'A&S':i===4?'MRT':'1st Choice Glass',inTime=status==='Late'?'7:08 AM':`6:${String(20+(i%11)).padStart(2,'0')} AM`;
  return {id,name,initials:name.split(' ').map(x=>x[0]).join('').slice(0,2),company,dept,title:titles[i%titles.length],hired:`0${(i%9)+1}/0${(i%7)+1}/202${i%6}`,today:status==='Missing'?{status}:{status,in:inTime,job:JOBS[(i+di)%5].replace(' - ',' '),costCode:COST_CODES[dept].split(' ')[1]},missed:i%6,late:i%8,lastMissed:i%6?`Nov ${3+i}`:undefined,vacationAllowed:i%3===0?15:10,vacationUsed:i%7,saturdays:i%9,lastSaturday:i%9?'Nov 21':undefined,lastEval:i%4?'05/24/2026':undefined,nextEval:i%5===0?'11/30/2026':'05/24/2027',rating:i%4?(2+i%4):undefined,rate:18+(i%9)*.75,rateEffective:'03/01/2026'} as Employee;
}));
seedEmployees.push({id:'emp-anthony',name:'Anthony',initials:'A',company:'1st Choice Glass',dept:'Office',title:'Documentation admin',hired:'03/02/2026',today:{status:'Off'},missed:0,late:0,vacationAllowed:5,vacationUsed:1,saturdays:0,nextEval:'03/02/2027',rate:22,rateEffective:'03/02/2026'});
const hh=(t:string)=>{const m=t.match(/(\d+):(\d+) (AM|PM)/);if(!m)return'06:30';let h=Number(m[1])%12+(m[3]==='PM'?12:0);return `${String(h).padStart(2,'0')}:${m[2]}`};
const dates=['2026-11-16','2026-11-17','2026-11-18','2026-11-19','2026-11-20','2026-11-21','2026-11-23'];
export const seedPunches:Punch[]=seedEmployees.filter(e=>e.dept!=='Office').flatMap((e,ei)=>{
  const past=dates.filter((_,i)=>i<5||(i===5&&e.saturdays>4)||(i===6&&ei%13!==0)).map((date,i)=>({id:`p-${e.id}-${date}`,empId:e.id,date,in:`06:${String(20+(ei+i)%18).padStart(2,'0')}`,out:i===6&&ei%17===4?undefined:`15:${String((ei*3+i)%20).padStart(2,'0')}`,job:JOBS[ei%5],task:`${e.dept.split(' ')[0]} - Sequence ${(ei%5)+1}`,costCode:COST_CODES[e.dept],location:e.company==='MRT'?'MRT':'Warehouse',timesheet:date<'2026-11-23'?'Approved':'Draft'} as Punch));
  if((e.today.status==='In'||e.today.status==='Late')&&e.today.in)past.push({id:`p-${e.id}-today`,empId:e.id,date:TODAY,in:hh(e.today.in),job:JOBS[ei%5],task:`${e.dept.split(' ')[0]} - Sequence ${(ei%5)+1}`,costCode:COST_CODES[e.dept],location:e.company==='MRT'?'MRT':'Warehouse',timesheet:'Draft'});
  return past;
});

type AttendanceChanges={added:Punch[];changed:Record<string,Partial<Punch>>;removed:string[]};
const ATTENDANCE_KEY='attendance.changes.v1',ATTENDANCE_EVENT='attendance-change',EMPTY:AttendanceChanges={added:[],changed:{},removed:[]};
function readChanges():AttendanceChanges{try{const v=JSON.parse(localStorage.getItem(ATTENDANCE_KEY)||'null');return v&&Array.isArray(v.added)?v:EMPTY}catch{return EMPTY}}
function applyChanges(c:AttendanceChanges){const gone=new Set(c.removed);return [...seedPunches,...c.added].filter(x=>!gone.has(x.id)).map(x=>c.changed[x.id]?{...x,...c.changed[x.id]}:x)}
function commit(fn:(x:AttendanceChanges)=>AttendanceChanges){localStorage.setItem(ATTENDANCE_KEY,JSON.stringify(fn(readChanges())));window.dispatchEvent(new Event(ATTENDANCE_EVENT))}
export function useAttendance(){
  const [changes,setChanges]=useState<AttendanceChanges>(()=>readChanges());
  useEffect(()=>{const sync=()=>setChanges(readChanges()),storage=(e:StorageEvent)=>e.key===ATTENDANCE_KEY&&sync();window.addEventListener(ATTENDANCE_EVENT,sync);window.addEventListener('storage',storage);return()=>{window.removeEventListener(ATTENDANCE_EVENT,sync);window.removeEventListener('storage',storage)}},[]);
  const punches=useMemo(()=>applyChanges(changes),[changes]);
  return {punches,add:(p:Omit<Punch,'id'>)=>{const id=`n${Date.now()}`;commit(c=>({...c,added:[...c.added,{...p,id}]}));return id},update:(id:string,patch:Partial<Punch>)=>commit(c=>({...c,changed:{...c.changed,[id]:{...c.changed[id],...patch}}})),remove:(ids:string[])=>commit(c=>({...c,removed:[...new Set([...c.removed,...ids])]}))};
}
export function useEmployees(){
  const key='employees.changes.v1',[changes,setChanges]=useState<Record<string,Partial<Employee>>>(()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return{}}});
  const change=(id:string,patch:Partial<Employee>)=>setChanges(old=>{const next={...old,[id]:{...old[id],...patch}};localStorage.setItem(key,JSON.stringify(next));return next});
  return {all:seedEmployees.map(e=>({...e,...changes[e.id]})),change};
}
export const toMin=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3));
export const worked=(p:Punch,now='10:45')=>{const end=p.out||(p.date===TODAY?now:undefined);if(!end)return 0;const raw=Math.max(0,(toMin(end)-toMin(p.in))/60);return raw>6?raw-.5:raw};
export const fmtTime=(t?:string)=>{if(!t)return'';const m=toMin(t),h=Math.floor(m/60);return `${((h+11)%12)+1}:${String(m%60).padStart(2,'0')} ${h<12?'AM':'PM'}`};
export const currentTime=()=>`${String(new Date().getHours()).padStart(2,'0')}:${String(new Date().getMinutes()).padStart(2,'0')}`;
export const hoursToday=(punches:Punch[],empId:string)=>punches.filter(p=>p.empId===empId&&p.date===TODAY).reduce((a,p)=>a+worked(p,currentTime()),0);
