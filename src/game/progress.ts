import type {Circuit, Point} from './circuit';

export const lapsPerRace = 3;
export class Progress {
  readonly laps:number[]=[];
  nextGate=0;
  distance:number;
  score:number;
  finishTime:number|null=null;
  private lapStart=0;
  constructor(private track:Circuit, gridDistance:number) {
    this.distance=(track.length+gridDistance)%track.length;
    this.score=gridDistance;
  }
  get lap() {return Math.min(lapsPerRace,this.laps.length+1);}
  elapsed(now:number) {return this.finishTime===null ? now-this.lapStart : this.laps[this.laps.length-1];}
  update(from:Point, to:Point, now:number, dt:number) {
    if(this.finishTime!==null)return;
    const road=this.track.project(to.x,to.y);
    const step=this.track.delta(this.distance,road.distance);
    this.distance=road.distance;
    const count=this.track.gates.length, spacing=this.track.length/count;
    const gate=this.track.gates[this.nextGate%count];
    const side=(p:Point)=>(p.x-gate.x)*gate.tx+(p.y-gate.y)*gate.ty;
    const before=side(from), after=side(to);
    if(before<0 && after>=0 && Math.hypot(to.x-from.x,to.y-from.y)<20) {
      const t=-before/(after-before);
      const x=from.x+(to.x-from.x)*t-gate.x, y=from.y+(to.y-from.y)*t-gate.y;
      if(Math.abs(x*gate.ty-y*gate.tx)<=this.track.data.roadWidth/2) {
        const crossing=now-dt+dt*t;
        if(this.nextGate>0 && this.nextGate%count===0) {
          this.laps.push(crossing-this.lapStart);
          this.lapStart=crossing;
          if(this.laps.length===lapsPerRace)this.finishTime=crossing;
        }
        this.score=this.nextGate*spacing+this.track.delta((this.nextGate%count)*spacing,road.distance);
        this.nextGate++;
        return;
      }
    }
    // A missed gate caps classification, including after a reset or shortcut.
    this.score=Math.min(this.nextGate*spacing-.001,this.score+step);
  }
}
