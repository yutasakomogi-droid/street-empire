export type Point = { x: number; y: number };
type Obstacle = Point & { r: number };
export interface TrackDefinition {
  id: string;
  name: string;
  number: string;
  route: Point[]; // Closed polyline, beginning and ending at the timing line.
  roadWidth: number;
  obstacles: Obstacle[];
  grid: { distance: number; lane: number }[];
  checkpoints: number; // Equally spaced transverse gates, including the timing line.
}

export class Circuit {
  readonly lengths = [0];
  readonly length: number;
  readonly gates: ReturnType<Circuit['sample']>[];
  constructor(readonly data: TrackDefinition) {
    for (let i = 1; i < data.route.length; i++) {
      const a = data.route[i-1], b = data.route[i];
      this.lengths.push(this.lengths[i-1] + Math.hypot(b.x-a.x, b.y-a.y));
    }
    this.length = this.lengths[this.lengths.length-1];
    this.gates = Array.from({length: data.checkpoints}, (_, i) => this.sample(i*this.length/data.checkpoints));
  }
  delta(from: number, to: number) {
    const d = to-from;
    return d > this.length/2 ? d-this.length : d < -this.length/2 ? d+this.length : d;
  }
  sample(distance: number, lane = 0) {
    const at = ((distance % this.length) + this.length) % this.length;
    let lo = 1, hi = this.lengths.length-1;
    while (lo < hi) {
      const mid = (lo+hi) >>> 1;
      if (this.lengths[mid] <= at) lo = mid+1; else hi = mid;
    }
    const a = this.data.route[lo-1], b = this.data.route[lo];
    const len = this.lengths[lo]-this.lengths[lo-1];
    const tx = (b.x-a.x)/len, ty = (b.y-a.y)/len, along = at-this.lengths[lo-1];
    return {x:a.x+tx*along-ty*lane, y:a.y+ty*along+tx*lane, tx, ty, heading:Math.atan2(ty,tx)};
  }
  project(x: number, y: number) {
    let nearest = Infinity, nx=0, ny=0, distance=0;
    const nodes = this.data.route;
    for (let i=1;i<nodes.length;i++) {
      const a=nodes[i-1], b=nodes[i], dx=b.x-a.x, dy=b.y-a.y, len=this.lengths[i]-this.lengths[i-1];
      const t=Math.max(0, Math.min(1, ((x-a.x)*dx + (y-a.y)*dy)/(len*len)));
      const px=a.x+dx*t, py=a.y+dy*t, d=(x-px)**2+(y-py)**2;
      if (d<nearest) { nearest=d; nx=px; ny=py; distance=this.lengths[i-1]+len*t; }
    }
    return {x:nx,y:ny,offset:Math.sqrt(nearest),distance};
  }
}
