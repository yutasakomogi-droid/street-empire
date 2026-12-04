import type {Car, Controls} from '../physics/car';
import type {Circuit} from './circuit';
import type {Progress} from './progress';

export interface Traffic {car:Car; progress:Progress}
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x));
const turn=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle));

// Бюджет бокового ускорения для расчёта скорости в повороте (px/s²).
// Выше — соперники смелее в поворотах; ниже — осторожнее.
const LAT_ACCEL = 560;

export class RivalDriver {
  private lane:number;
  private targetLane:number;
  private passHold=0;
  private stalled=0;
  private backing=0;
  private lastDistance:number;
  private slowTime=0;
  constructor(private cruise:number, private preferred:number, distance:number, private cornerGrip=LAT_ACCEL) {
    this.targetLane=this.lane=this.preferred;
    this.lastDistance=distance;
  }
  drive(track:Circuit, self:Traffic, field:Traffic[], dt:number):Controls {
    const {car,progress}=self, at=progress.distance, centre=track.sample(at);
    const lateral=(car.y-centre.y)*centre.tx-(car.x-centre.x)*centre.ty;
    const active=field.filter(other=>other!==self && other.progress.finishTime===null);
    const traffic=active.map(other=>{
      const section=track.sample(other.progress.distance);
      return {ahead:track.delta(at,other.progress.distance),
        lane:(other.car.y-section.y)*section.tx-(other.car.x-section.x)*section.ty, speed:other.car.speed};
    });
    this.passHold=Math.max(0,this.passHold-dt);
    const blocker=traffic.filter(p=>p.ahead>0 && p.ahead<100+car.speed*.38 &&
      Math.abs(p.lane-this.targetLane)<43 && p.speed<car.speed+20).sort((a,b)=>a.ahead-b.ahead)[0];
    const limit=track.data.roadWidth/2-48;
    let trafficLimit=this.cruise;
    if(blocker) {
      const choices=[blocker.lane-65,blocker.lane+65].filter(choice=>
        Math.abs(choice)<limit && !traffic.some(p=>p.ahead>-90 && p.ahead<blocker.ahead+80 && Math.abs(choice-p.lane)<43));
      choices.sort((a,b)=>Math.abs(a-lateral)-Math.abs(b-lateral));
      if(choices.length) {this.targetLane=choices[0];this.passHold=1.15;}
      else trafficLimit=Math.max(65,blocker.speed+(blocker.ahead-86)*1.3);
    } else if(this.passHold===0 && !traffic.some(p=>Math.abs(p.ahead)<100 && Math.abs(p.lane-this.preferred)<46)) {
      this.targetLane=this.preferred;
    }
    this.lane+=clamp(this.targetLane-this.lane,-95*dt,95*dt);
    const near=track.sample(at+85+car.speed*.12,this.lane);
    const look=180+car.speed*.42;
    const far=track.sample(at+look);
    const bend=Math.abs(turn(far.heading-centre.heading));
    const steeringError=turn(Math.atan2(near.y-car.y,near.x-car.x)-car.heading);
    // Скорость в повороте ограничена сцеплением: v = sqrt(a_lat / curvature).
    const curvature=bend/look;
    const cornerSpeed=Math.sqrt(this.cornerGrip/Math.max(curvature,1e-4));
    // Обратная связь по отклонению от траектории: замедляемся при сносе, но ограниченно,
    // чтобы не было «ползания» на малой скорости.
    const lineFactor=1+0.45*Math.min(Math.abs(steeringError),1.6);
    const speedGoal=Math.min(trafficLimit,Math.min(this.cruise,cornerSpeed)/lineFactor);
    this.slowTime+=dt;
    if(this.slowTime>=.5) {
      const gain=track.delta(this.lastDistance,at);
      this.stalled=gain<12?this.stalled+this.slowTime:0;
      this.slowTime=0;this.lastDistance=at;
      if(this.stalled>=1 && this.backing<=0)this.backing=.85;
    }
    if(this.stalled>=3) {
      // Rejoin a clear lane behind the current position. Never advance a gate by recovery.
      const rejoin=track.sample(at-120,this.preferred);
      if(!active.some(p=>Math.hypot(p.car.x-rejoin.x,p.car.y-rejoin.y)<100)) {
        car.x=rejoin.x;car.y=rejoin.y;car.heading=rejoin.heading;
        car.vx=car.vy=car.steering=0;
        this.stalled=this.backing=0;this.targetLane=this.lane=this.preferred;
      }
    }
    if(this.backing>0) {
      this.backing-=dt;
      // The brake pedal must be released once at rest to engage reverse.
      return {gas:false,brake:car.speed>6 || car.reverseReady,hand:false,steer:-Math.sign(steeringError)};
    }
    return {gas:car.speed<speedGoal, brake:car.speed>speedGoal+18, hand:false,steer:clamp(steeringError*1.8,-1,1)};
  }
}
