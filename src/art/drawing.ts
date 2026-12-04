export type Brush = CanvasRenderingContext2D;
export function canvas(w:number,h:number) {
  const element=document.createElement('canvas');element.width=w;element.height=h;
  const g=element.getContext('2d')!;
  return {element,g};
}
export function random(seed:number) {
  return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function rect(g:Brush,x:number,y:number,w:number,h:number,c:string) {
  g.fillStyle=c;g.fillRect(x,y,w,h);
}
export function poly(g:Brush, points:number[][],color:string,stroke?:string) {
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();
  g.fillStyle=color;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
}
export function line(g:Brush, x:number,y:number,ex:number,ey:number,c:string,w=1) {
  g.beginPath();g.moveTo(x,y);g.lineTo(ex,ey);g.strokeStyle=c;g.lineWidth=w;g.stroke();
}
export function circle(g:Brush,x:number,y:number,r:number,c:string) {
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();
}
export function glow(g:Brush,x:number,y:number,r:number,rgb:string,alpha:number,sx=1,sy=1) {
  g.save();g.translate(x,y);g.scale(sx,sy);
  const a=g.createRadialGradient(0,0,0,0,0,r);
  a.addColorStop(0,'rgba('+rgb+','+alpha+')');a.addColorStop(0.35,'rgba('+rgb+','+(alpha*.45)+')');a.addColorStop(1,'rgba('+rgb+',0)');
  g.fillStyle=a;g.fillRect(-r,-r,2*r,2*r);g.restore();
}
export function label(g:Brush,s:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign='left') {
  g.font='italic 800 '+size+'px "Barlow Condensed", Impact, sans-serif';g.textAlign=align;g.fillStyle=color;g.fillText(s,x,y);
}
export function grit(g:Brush,seed:number,amount:number,alpha:number) {
  const {g:t,element}=canvas(192,192),rng=random(seed);
  for(let i=0;i<amount;i++){const a=rng()*alpha;t.fillStyle=rng()>.48?'rgba(255,255,255,'+a+')':'rgba(0,0,0,'+a+')';t.fillRect(rng()*192,rng()*192,rng()*2+.4,rng()+.5);}
  g.fillStyle=g.createPattern(element,'repeat')!;
}
