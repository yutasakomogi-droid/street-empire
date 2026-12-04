import type {Car} from './car';

const halfLength = 38, halfWidth = 17;

// Separating-axis contact for two oriented car bodies of equal mass.
export function resolveContact(a:Car, b:Car) {
  const dx = b.x-a.x, dy = b.y-a.y;
  if (dx*dx+dy*dy > 4*(halfLength**2+halfWidth**2)) return false;
  const ax=Math.cos(a.heading), ay=Math.sin(a.heading);
  const bx=Math.cos(b.heading), by=Math.sin(b.heading);
  let overlap=Infinity, nx=0, ny=0;
  for (const [x,y] of [[ax,ay],[-ay,ax],[bx,by],[-by,bx]]) {
    const radius = halfLength*(Math.abs(x*ax+y*ay)+Math.abs(x*bx+y*by))
      + halfWidth*(Math.abs(y*ax-x*ay)+Math.abs(y*bx-x*by));
    const gap = dx*x+dy*y, depth = radius-Math.abs(gap);
    if (depth <= 0) return false;
    if (depth < overlap) {
      overlap=depth;
      const sign=gap<0?-1:1;
      nx=x*sign; ny=y*sign;
    }
  }
  a.x-=nx*overlap/2; a.y-=ny*overlap/2;
  b.x+=nx*overlap/2; b.y+=ny*overlap/2;
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  if (closing>0) {
    const impulse=closing*.56;
    a.vx-=nx*impulse; a.vy-=ny*impulse;
    b.vx+=nx*impulse; b.vy+=ny*impulse;
  }
  return true;
}
