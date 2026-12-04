import {drivers, type ClassifiedResult} from './race';

export interface RecordEntry extends ClassifiedResult { id:string; date:number }
const prefix='street-empire.finish.v1.';
const validTime=(time:unknown)=>time===null || (typeof time==='number' && Number.isFinite(time) && time>0);
function isRecord(value:unknown):value is RecordEntry {
  if(!value || typeof value!=='object')return false;
  const r=value as RecordEntry;
  return typeof r.id==='string' && typeof r.trackName==='string' && typeof r.trackId==='string'
    && Number.isFinite(r.date) && Number.isFinite(r.reward) && r.reward>=0
    && (r.mode==='race' || r.mode==='trial') && Array.isArray(r.rows)
    && r.rows.length===(r.mode==='race'?4:1) && r.rows.some(row=>row.id==='player' && row.time!==null)
    && r.rows.every(row=>drivers.some(d=>d.id===row.id) && validTime(row.time) && validTime(row.best));
}
export class Records {
  private entries=new Map<string,RecordEntry>();
  saved=true;
  constructor(private storage?:Storage){
    if(!storage)return;
    try {
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(!key?.startsWith(prefix))continue;
        try {
          const value:unknown=JSON.parse(storage.getItem(key)??'null');
          if(isRecord(value))this.entries.set(value.id,value);
        } catch { /* An incomplete entry must not hide other finishes. */ }
      }
    } catch {this.saved=false;}
  }
  get balance(){return [...this.entries.values()].reduce((sum,r)=>sum+r.reward,0);}
  get latest(){return [...this.entries.values()].sort((a,b)=>b.date-a.date)[0];}
  save(id:string,result:ClassifiedResult) {
    const entry={...result,id,date:this.entries.get(id)?.date??Date.now()};
    this.entries.set(id,entry);
    try {
      this.storage?.setItem(prefix+id,JSON.stringify(entry));
      this.saved=Boolean(this.storage);
    } catch {this.saved=false;}
    return entry;
  }
  // Начисление игровой валюты (например, приз за победу в дуэли).
  credit(amount:number) {
    if(amount<=0)return null;
    const id='duel-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
    const entry:RecordEntry={id,date:Date.now(),mode:'trial',trackId:'docklands',trackName:'Дуэль',rows:[{id:'player',time:1,best:1}],reward:amount};
    this.entries.set(id,entry);
    try {
      this.storage?.setItem(prefix+id,JSON.stringify(entry));
      this.saved=Boolean(this.storage);
    } catch {this.saved=false;}
    return entry;
  }
}
export function localRecords(){
  try{return new Records(window.localStorage);}catch{return new Records();}
}
