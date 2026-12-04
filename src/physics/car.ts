import {carConfig as c} from './config';
import type {Circuit} from '../game/circuit';
export interface Controls { gas: boolean; brake: boolean; hand: boolean; steer: number }
export class Car {
  x:number; y:number; heading:number; vx=0; vy=0; steering=0; slip=0; forward=0;
  constructor(readonly track:Circuit, distance:number, lane:number) {
    const spawn=track.sample(distance,lane);
    this.x=spawn.x; this.y=spawn.y; this.heading=spawn.heading;
  }
  reverseReady=false;
  get speed() { return Math.hypot(this.vx,this.vy); }
  get kmh() { return Math.round(this.speed / c.pixelsPerMetre * 3.6); }
  step(input:Controls, dt:number) {
    const fx=Math.cos(this.heading), fy=Math.sin(this.heading);
    let forward=this.vx*fx+this.vy*fy;
    const lateral=-this.vx*fy+this.vy*fx;
    if (!input.brake) this.reverseReady=Math.abs(forward)<8;
    this.steering+=(input.steer-this.steering)*(1-Math.exp(-c.steerResponse*dt));
    if (input.gas) forward+= (forward < -4 ? c.braking : c.acceleration*(1-0.44*Math.max(0,forward)/c.topSpeed))*dt;
    if (input.brake) {
      if (forward > 5 || (!this.reverseReady && forward >= 0)) {
        forward = Math.max(0, forward - c.braking * dt);
      } else {
        forward -= c.reverseAcceleration * dt;
      }
    }
    const drag=(c.rollingDrag+c.airDrag*forward*forward+(input.hand?68:0))*dt;
    forward=Math.sign(forward)*Math.max(0,Math.abs(forward)-drag);
    forward=Math.min(c.topSpeed,Math.max(-c.reverseLimit,forward));
    this.forward=forward;
    this.heading+=this.steering*c.steerRate*Math.min(1,Math.abs(forward)/120)*Math.sign(forward)
      *(1-0.47*Math.min(1,Math.abs(forward)/c.topSpeed))*(input.hand?1.32:1)*dt;
    // Rotate the body first. Tire grip then pulls the existing world velocity towards the new heading.
    this.vx=fx*forward-fy*lateral; this.vy=fy*forward+fx*lateral;
    const hx=Math.cos(this.heading), hy=Math.sin(this.heading);
    const side=-this.vx*hy+this.vy*hx;
    const correction=side*(1-Math.exp(-(input.hand?c.driftGrip:c.grip)*dt));
    this.vx+=hy*correction; this.vy-=hx*correction; this.slip=Math.abs(side);
    this.x+=this.vx*dt; this.y+=this.vy*dt;
    this.resolveTrack();
  }
  resolveTrack() {
    const hx=Math.cos(this.heading), hy=Math.sin(this.heading);
    const {roadWidth,obstacles}=this.track.data;
    // Two circle contacts keep both ends of the body clear of the walls.
    for (const axle of [-18,18]) {
      const px=this.x+hx*axle, py=this.y+hy*axle;
      const edge=this.track.project(px,py), limit=roadWidth/2-c.collisionRadius;
      if (edge.offset>limit) this.push((edge.x-px)/edge.offset,(edge.y-py)/edge.offset,edge.offset-limit);
      for (const ob of obstacles) {
        const dx=px-ob.x,dy=py-ob.y,d=Math.hypot(dx,dy),depth=c.collisionRadius+ob.r-d;
        if(depth>0 && d>0) this.push(dx/d,dy/d,depth);
      }
    }
  }
  private push(nx:number,ny:number,depth:number) {
    this.x+=nx*depth;this.y+=ny*depth;
    const impact=this.vx*nx+this.vy*ny;
    if(impact<0) { this.vx-=nx*impact*1.17; this.vy-=ny*impact*1.17; }
  }
}
