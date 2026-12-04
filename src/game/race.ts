import type {Circuit} from './circuit';
import {Car, type Controls} from '../physics/car';
import {resolveContact} from '../physics/contact';
import {RivalDriver} from './ai';
import {Progress} from './progress';

export type Mode='race'|'trial';
export const drivers=[
  {id:'player',name:'Вы',color:'#ff9b37',hue:0},
  {id:'flux',name:'FLUX',color:'#4ee0de',hue:176},
  {id:'vex',name:'VEX',color:'#ac88ff',hue:259},
  {id:'nova',name:'NOVA',color:'#ff6495',hue:340}
] as const;
export type DriverId=typeof drivers[number]['id'];
export const neutral:Controls={gas:false,brake:false,steer:0,hand:false};
export interface Entrant {
  identity:typeof drivers[number];
  car:Car;
  progress:Progress;
  ai?:RivalDriver;
}
export interface FinishRow {
  id:DriverId; time:number|null; best:number|null;
}
export interface ClassifiedResult {
  mode:Mode; trackId:string; trackName:string; rows:FinishRow[]; reward:number;
}
export const prizes=[1500,1000,600,300] as const;

export class Race {
  readonly field:Entrant[];
  readonly player:Entrant;
  phase:'grid'|'countdown'|'racing'|'complete'='grid';
  countdown=3;
  clock=0;
  constructor(readonly track:Circuit, readonly mode:Mode) {
    this.field=(mode==='race'?drivers:drivers.slice(0,1)).map((identity,i)=>{
      const slot=track.data.grid[i===0?3:i-1];
      const distance=mode==='trial'?-83:slot.distance;
      const car=new Car(track,distance,mode==='trial'?0:slot.lane);
      const progress=new Progress(track,distance);
      const ai=i===0?undefined:new RivalDriver([0,700,740,770][i],[-1,-28,20,-7][i],progress.distance,[0,500,550,600][i]);
      return {identity,car,progress,ai};
    });
    this.player=this.field[0];
  }
  start() {
    if(this.phase==='grid')this.phase=this.mode==='race'?'countdown':'racing';
  }
  get standings() {
    return [...this.field].sort((a,b)=>{
      const ta=a.progress.finishTime, tb=b.progress.finishTime;
      if(ta!==null || tb!==null)return (ta??Infinity)-(tb??Infinity);
      return b.progress.score-a.progress.score;
    });
  }
  step(input:Controls,dt:number) {
    if(this.phase==='complete')return;
    if(this.phase==='grid' && (input.gas || this.mode==='trial' && input.brake))this.start();
    if(this.phase==='grid')return;
    if(this.phase==='countdown') {
      this.countdown=Math.max(0,this.countdown-dt);
      if(this.countdown<.000001)this.phase='racing';
      return;
    }
    this.clock+=dt;
    const racing=this.field.filter(r=>r.progress.finishTime===null);
    const previous=racing.map(r=>({x:r.car.x,y:r.car.y}));
    const controls=racing.map(r=>r.ai?r.ai.drive(this.track,r,this.field,dt):input);
    racing.forEach((r,i)=>r.car.step(controls[i],dt));
    // Iterate when a car is sandwiched between another car and the verge.
    for(let pass=0;pass<3;pass++) {
      let contact=false;
      for(let i=0;i<racing.length;i++)for(let j=i+1;j<racing.length;j++) {
        const a=racing[i].car,b=racing[j].car;
        if(resolveContact(a,b)){a.resolveTrack();b.resolveTrack();contact=true;}
      }
      if(!contact)break;
    }
    racing.forEach((r,i)=>r.progress.update(previous[i],r.car,this.clock,dt));
    if(this.field.every(r=>r.progress.finishTime!==null))this.phase='complete';
  }
  result():ClassifiedResult {
    const rows=this.standings.map(({identity,progress})=>({
      id:identity.id,time:progress.finishTime,best:progress.laps.length?Math.min(...progress.laps):null
    }));
    const place=rows.findIndex(r=>r.id==='player');
    return {mode:this.mode,trackId:this.track.data.id,trackName:this.track.data.name,rows,
      reward:this.mode==='race' && this.player.progress.finishTime!==null?prizes[place]:0};
  }
}
