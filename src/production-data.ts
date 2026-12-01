export type MOState = 'draft' | 'confirmed' | 'planned' | 'progress' | 'done' | 'cancelled';
export type TaskState = 'Planned' | 'Ready' | 'Running' | 'Paused' | 'Blocked' | 'Awaiting QC' | 'Complete' | 'Canceled';
export type Product = 'CW Frame Fabrication' | 'SF Frame Fabrication' | 'CW Frames Fabrication PP & FC' | 'Cassette Unit Fabrication';
export type SystemType = 'Curtainwall' | 'Storefront';

export interface Job { id:string; number:string; name:string; color:string; gc:string }
export interface MO {
  id:string; ref:string; product:Product; system:SystemType; jobId:string; sequence:string; state:MOState;
  frames:number; stockLengths:number; horizontals:number; joints:number; vinylFeet:number; progress:number;
  start:string; due:string; assignee:string; workCenter:string;
}
export interface Segment { start:string; end?:string; crew:number }
export interface Task {
  id:string; order:string; moId?:string; jobId:string; sequence:string; dept:string; operation:string; item:string;
  required:number; unit:string; done:number; passed:number; held:number; qc:boolean; state:TaskState; due:string;
  plannedHours:number; segments:Segment[]; rank?:number; blocker?:string; worksheet?:string;
}

export const jobs:Job[] = [
  {id:'j1',number:'L01583',name:'MUSC Clemson Medical Office',gc:'Brasfield & Gorrie',color:'Class I Clear Anodized'},
  {id:'j2',number:'L01513',name:'ODU New Biology Building',gc:'Whiting-Turner',color:'Sunstorm Pewter'},
  {id:'j3',number:'S01376',name:'HUB Raleigh',gc:'Clancy & Theys',color:'Black Anodized'},
  {id:'j4',number:'S01547',name:'MUSC MOB Indian Land',gc:'Rodgers Builders',color:'Kynar Bone White'},
  {id:'j5',number:'L01610',name:'Wake Tech RTP Hall B',gc:'Barnhill Contracting',color:'Champagne Anodized'},
  {id:'j7',number:'L01598',name:'Atrium Pineville Tower',gc:'Turner Construction',color:'Class I Clear Anodized'},
  {id:'j8',number:'S01645',name:'Durham County Library SW',gc:'Skanska',color:'Black Anodized'},
];
export const people = [
  {id:'p1',name:'Anthony'},{id:'p2',name:'Luis Ortega'},{id:'p3',name:'Marcus Webb'},{id:'p4',name:'Chase'},
  {id:'p5',name:'Silvia'},{id:'p7',name:'Omar Haddad'},{id:'p8',name:'Cameron'},{id:'p9',name:'Rafael Soto'},
];
const mo=(x:Omit<MO,'ref'>):MO=>({...x,ref:`WH/MO/${x.id}`});
export const seedMOs:MO[] = [
  mo({id:'00339',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j1',sequence:'4',state:'draft',frames:12,stockLengths:57,horizontals:24,joints:44,vinylFeet:0,progress:0,start:'2026-12-01',due:'2026-12-05',assignee:'p1',workCenter:'Shipping and Receiving'}),
  mo({id:'00338',product:'SF Frame Fabrication',system:'Storefront',jobId:'j5',sequence:'2',state:'planned',frames:8,stockLengths:26,horizontals:16,joints:32,vinylFeet:0,progress:0,start:'2026-11-25',due:'2026-11-27',assignee:'p9',workCenter:'Shipping and Receiving'}),
  mo({id:'00337',product:'SF Frame Fabrication',system:'Storefront',jobId:'j4',sequence:'1',state:'draft',frames:6,stockLengths:18,horizontals:12,joints:24,vinylFeet:0,progress:0,start:'2026-11-30',due:'2026-12-03',assignee:'p1',workCenter:'Shipping and Receiving'}),
  mo({id:'00336',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j2',sequence:'6',state:'confirmed',frames:7,stockLengths:34,horizontals:14,joints:28,vinylFeet:0,progress:0,start:'2026-11-26',due:'2026-12-02',assignee:'p8',workCenter:'Shipping and Receiving'}),
  mo({id:'00335',product:'CW Frames Fabrication PP & FC',system:'Curtainwall',jobId:'j1',sequence:'3',state:'planned',frames:14,stockLengths:38,horizontals:0,joints:0,vinylFeet:520,progress:0,start:'2026-11-25',due:'2026-11-26',assignee:'p3',workCenter:'Rhino 1350'}),
  mo({id:'00334',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j1',sequence:'3',state:'progress',frames:14,stockLengths:62,horizontals:28,joints:48,vinylFeet:0,progress:.75,start:'2026-11-20',due:'2026-11-25',assignee:'p2',workCenter:'Assembly Team 1'}),
  mo({id:'00333',product:'SF Frame Fabrication',system:'Storefront',jobId:'j4',sequence:'3',state:'progress',frames:5,stockLengths:21,horizontals:10,joints:20,vinylFeet:0,progress:.34,start:'2026-11-23',due:'2026-11-26',assignee:'p3',workCenter:'Rhino 1350'}),
  mo({id:'00332',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j2',sequence:'5A',state:'progress',frames:2,stockLengths:18,horizontals:12,joints:34,vinylFeet:0,progress:.75,start:'2026-11-19',due:'2026-11-27',assignee:'p2',workCenter:'Assembly Team 1'}),
  mo({id:'00331',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j2',sequence:'2',state:'progress',frames:9,stockLengths:41,horizontals:18,joints:32,vinylFeet:0,progress:.25,start:'2026-11-18',due:'2026-11-24',assignee:'p3',workCenter:'Rhino 1350'}),
  mo({id:'00330',product:'Cassette Unit Fabrication',system:'Curtainwall',jobId:'j2',sequence:'2',state:'confirmed',frames:9,stockLengths:22,horizontals:0,joints:36,vinylFeet:0,progress:0,start:'2026-11-27',due:'2026-12-01',assignee:'p2',workCenter:'Shipping and Receiving'}),
  mo({id:'00329',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j7',sequence:'9',state:'done',frames:5,stockLengths:20,horizontals:10,joints:16,vinylFeet:0,progress:1,start:'2026-11-12',due:'2026-11-19',assignee:'p2',workCenter:'Assembly Team 1'}),
  mo({id:'00328',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j3',sequence:'6',state:'planned',frames:10,stockLengths:48,horizontals:20,joints:38,vinylFeet:0,progress:0,start:'2026-11-26',due:'2026-12-02',assignee:'p7',workCenter:'Shipping and Receiving'}),
  mo({id:'00327',product:'CW Frame Fabrication',system:'Curtainwall',jobId:'j3',sequence:'5',state:'progress',frames:11,stockLengths:54,horizontals:22,joints:40,vinylFeet:0,progress:.5,start:'2026-11-17',due:'2026-11-24',assignee:'p7',workCenter:'Rhino 1350'}),
  mo({id:'00326',product:'CW Frames Fabrication PP & FC',system:'Curtainwall',jobId:'j3',sequence:'5',state:'done',frames:11,stockLengths:30,horizontals:0,joints:0,vinylFeet:440,progress:1,start:'2026-11-14',due:'2026-11-21',assignee:'p9',workCenter:'Specialty'}),
];

export function jobOf(id:string){return jobs.find(j=>j.id===id) || jobs[0]}
export function personOf(id:string){return people.find(p=>p.id===id)?.name || 'Unassigned'}
export const deptInfo:Record<string,{lead:string}> = {
  'Shipping and Receiving':{lead:'Silvia'},'Rhino 1350':{lead:'Marcus Webb'},'Assembly Team 1':{lead:'Luis Ortega'},Specialty:{lead:'Dustin Hughes'}
};

export type MOKind='curtainwall'|'storefront'|'frontset'|'pbfc';
export interface StationTime {key:string;operation:string;workCenter:string;workers:number;base:number;minutes:number;formula:string}
const cush=(n:number)=>Math.ceil(n*1.2);
export function stationTimes(i:{kind:MOKind;stockLengths:number;horizontals:number;joints:number;vinylFeet?:number}):StationTime[]{
  const out:StationTime[]=[{key:'sr',operation:'Complete Take Off',workCenter:'Shipping and Receiving',workers:2,base:120,minutes:120,formula:'Flat 120 min, no cushion'}];
  const rate=i.kind==='curtainwall'?9:6, cut=i.stockLengths*rate;
  out.push({key:'cut',operation:i.kind==='curtainwall'?'Cut Curtain Wall Material':i.kind==='pbfc'?'Cut Pressure Bar & Face Cap':'Cut Storefront',workCenter:'Rhino 1350',workers:2,base:cut,minutes:cush(cut),formula:`${i.stockLengths} stock lengths × ${rate} min + 20%`});
  if(i.kind==='curtainwall'){const n=i.horizontals*5;out.push({key:'route',operation:'End Mill',workCenter:'Rhino 1350',workers:2,base:n,minutes:cush(n),formula:`${i.horizontals} horizontals × 5 min + 20%`})}
  if(i.kind!=='pbfc'){const r=i.kind==='curtainwall'?20:i.kind==='frontset'?12:10,n=i.joints*r;out.push({key:'assembly',operation:i.kind==='curtainwall'?'Assemble Curtain Wall':'Assemble Storefronts',workCenter:'Assembly Team 1',workers:4,base:n,minutes:cush(n),formula:`${i.joints} joints × ${r} min + 20%`})}
  else {const n=(i.vinylFeet||0)*.5;out.push({key:'vinyl',operation:'Vinyl & Bundling',workCenter:'Specialty',workers:2,base:n,minutes:cush(n),formula:`${i.vinylFeet||0} lf of vinyl × 0.5 min + 20%`})}
  return out;
}
export function fmtMinutes(m:number){const h=Math.floor(m/60),r=Math.round(m%60);return h?(r?`${h}h ${r}m`:`${h}h`):`${r}m`}

export function buildTasks(mos:MO[]):Task[]{
  return mos.filter(m=>m.state!=='cancelled').flatMap(m=>{
    const kind:MOKind=m.product.includes('PP & FC')?'pbfc':m.system==='Curtainwall'?'curtainwall':'storefront';
    return stationTimes({kind,stockLengths:m.stockLengths,horizontals:m.horizontals,joints:m.joints,vinylFeet:m.vinylFeet}).map((s,i,all)=>{
      const complete=m.state==='done'||(m.state==='progress'&&i<Math.floor(m.progress*all.length));
      const running=m.state==='progress'&&i===Math.floor(m.progress*all.length);
      const required=s.key==='sr'?6:s.key==='cut'?m.stockLengths:s.key==='route'?m.horizontals:s.key==='vinyl'?m.vinylFeet:m.frames;
      const state:TaskState=complete?'Complete':running?'Running':m.state==='planned'&&i===0?'Ready':'Planned';
      const done=complete?required:running?Math.max(1,Math.floor(required*.45)):0;
      return {id:`WO-${m.id}-${i+1}`,order:m.ref,moId:m.id,jobId:m.jobId,sequence:m.sequence,dept:s.workCenter,operation:s.operation,item:`${m.frames} frames, ${m.product}`,required,unit:s.key==='cut'?'sticks':s.key==='route'?'pieces':s.key==='vinyl'?'lf':s.key==='sr'?'lines':'frames',done,passed:complete&&i===all.length-1?required:0,held:0,qc:i===all.length-1,state,due:m.due,plannedHours:Math.round(s.minutes*s.workers/6)/10,segments:running?[{start:'2026-11-24T07:15',crew:s.workers}]:complete?[{start:'2026-11-23T06:30',end:'2026-11-23T09:10',crew:s.workers}]:[],worksheet:i?`${m.ref.replace('WH/MO/','FAB-')} rev 1`:undefined};
    })
  })
}

export function moDetail(m:MO){
  const job=jobOf(m.jobId),kind:MOKind=m.product.includes('PP & FC')?'pbfc':m.system==='Curtainwall'?'curtainwall':'storefront';
  const times=stationTimes({kind,stockLengths:m.stockLengths,horizontals:m.horizontals,joints:m.joints,vinylFeet:m.vinylFeet});
  const parts=kind==='storefront'?[['451T-005','Jamb, 2 x 4-1/2',.3],['451T-001','Head, 2 x 4-1/2',.25],['451T-002','Sill, 2 x 4-1/2',.25],['451T-011','Intermediate vertical',.2]]:[['WW-2660','Mullion, 2-1/2 x 6',.34],['WW-122','Horizontal, 2-1/2 x 6',.3],['WW-2661','Jamb mullion',.18],['WW-500','Pressure plate',.1]];
  return {
    components:parts.map((p,i)=>({id:`c${i}`,code:String(p[0]),description:String(p[1]),color:m.state==='draft'?'Clear':job.color,size:m.state==='draft'&&i%2===0?'':'24',qty:Math.max(1,Math.round(m.stockLengths*Number(p[2])))})),
    frames:Array.from({length:m.frames},(_,i)=>({id:`f${i}`,name:`${m.sequence} / ${'ABCDE'[i%5]}${i+1}`,qty:i%5===0?2:1,panels:2+i%4,rows:1+i%3,stage:m.state==='done'?'Shipping':m.state==='progress'?'Assembly':'Inventory'})),
    worksheets:[{center:'Shipping and Receiving',name:'Take Off',file:m.id==='00337'?'':`${job.number} Seq ${m.sequence} Takeoff.pdf`},{center:'Rhino 1350',name:'Prepped Fab Sheets',file:m.id==='00337'?'':`${job.number} Seq ${m.sequence} Prep Fab Sheet.pdf`},{center:'Assembly Team 1',name:'Prepped Fab Sheets',file:m.id==='00337'?'':`${job.number} Seq ${m.sequence} Prep Fab Sheet.pdf`}],
    times
  };
}
