import {circle,glow,label,line,poly,random,rect,type Brush} from './drawing';

function fan(g:Brush,x:number,y:number,size:number) {
  g.save();g.translate(x,y);g.scale(size/24,size/24);
  rect(g,-30,-29,66,66,'#101819');rect(g,-32,-32,64,64,'#455150');rect(g,-31,-31,62,2,'#64706a');
  rect(g,-27,-27,54,54,'#2c3736');circle(g,0,0,24,'#131d1e');circle(g,0,0,21,'#303a39');
  for(let i=0;i<7;i++){g.rotate(Math.PI*2/7);poly(g,[[2,-3],[10,-18],[18,-12],[14,-3],[5,4]],'#152123');}
  for(let r=5;r<23;r+=4){g.beginPath();g.arc(0,0,r,0,7);g.strokeStyle='#505b55';g.lineWidth=1;g.stroke();}
  for(let i=0;i<6;i++){g.rotate(Math.PI/3);line(g,0,0,0,-23,'#717a6b',.8);}
  circle(g,0,0,4,'#61685c');g.restore();
}

export function warehouse(g:Brush,x:number,y:number,w:number,h:number,mark:string,seed:number) {
  const rng=random(seed);g.save();g.translate(x,y);
  rect(g,10,16,w+7,h+7,'#11191acc');poly(g,[[0,h],[w,h],[w+7,h+13],[9,h+13]],'#182224');
  rect(g,0,0,w,h,'#67716c');rect(g,3,3,w-7,h-8,'#202d30');rect(g,10,10,w-21,h-22,'#384549');
  for(let k=13;k<w-15;k+=7){
    const c=39+Math.floor(rng()*15);
    rect(g,k,12,4,h-26,'rgb('+c+','+(c+13)+','+(c+16)+')');rect(g,k+4,12,1,h-25,'#4e595971');
  }
  for(let k=20;k<h-15;k+=73){rect(g,10,k,w-23,3,'#222c2e');rect(g,10,k+3,w-23,1,'#76827c66');}
  for(let k=14;k<w-16;k+=79){rect(g,k,8,2,h-15,'#65716a70');}
  rect(g,0,0,w,3,'#878d77');rect(g,w-5,0,5,h,'#182529');
  for(let k=24;k<h-9;k+=34){rect(g,w-2,k,3,13,'#738078');}
  // Rooftop ductwork, service rails and exhaust housings.
  rect(g,32,28,21,h*.45,'#1c2929');rect(g,30,25,17,h*.45,'#61706c');
  for(let k=28;k<h*.45+24;k+=12) rect(g,29,k,19,2,'#374644');
  fan(g,84,66,22);fan(g,84,128,22);
  if(w>245){fan(g,w-68,h-70,27);fan(g,w-138,h-70,27);}
  rect(g,w-50,22,25,62,'#1c282b');rect(g,w-53,19,25,62,'#586461');
  for(let k=24;k<78;k+=5)rect(g,w-50,k,19,2,'#2b3637');
  label(g,mark,w*.53,h*.49,Math.min(w*.24,79),'#a6afa756','center');
  for(let k=16;k<h-36;k+=94){
    rect(g,w-4,k,4,43,'#0e262b');rect(g,w-3,k+3,3,33,'#89e7d5');
    glow(g,w+4,k+18,66,'45,198,177',.27,1,.75);
  }
  for(let i=0;i<100;i++){const px=rng()*w,py=rng()*h;rect(g,px,py,1+rng()*6,1,'#0a11152b');}
  g.restore();
}

const palettes = {
  teal:['#235152','#396b67','#507974','#19393e'],
  rust:['#713f33','#985b43','#ad7256','#422f2c'],
  blue:['#2e464e','#465f66','#61777b','#22363c'],
  olive:['#615f43','#777553','#969471','#414530']
};
export function container(g:Brush,x:number,y:number,w:number,h:number,color:keyof typeof palettes,id:string) {
  const p=palettes[color];g.save();g.translate(x,y);
  rect(g,8,11,w+2,h+2,'#10191be6');poly(g,[[0,h-4],[w,h-4],[w+4,h+7],[4,h+7]],p[3]);
  rect(g,0,0,w,h,p[0]);rect(g,3,2,w-6,h-5,p[1]);
  // Raised corrugations and cast shadows on the container lids.
  for(let j=8;j<h-9;j+=8){rect(g,6,j,w-12,3,p[0]);rect(g,7,j+3,w-14,1,p[2]);}
  rect(g,2,2,2,h-3,p[2]);rect(g,w-5,2,3,h-4,p[3]);
  for(const a of [2,w-8]) for(const b of [1,h-7]){rect(g,a,b,6,6,p[2]);rect(g,a+1,b+2,3,2,'#233032');}
  g.save();g.translate(w*.57,h*.65);g.rotate(-Math.PI/2);
  label(g,id,0,0,Math.min(22,w*.24),'#e3e3bf91','center');
  rect(g,-h*.19,5,h*.38,1,'#e1e0ca88');g.restore();
  g.restore();
}
export function hatch(g:Brush,x:number,y:number,w:number,h:number) {
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
  rect(g,x,y,w,h,'#a78e3b');
  for(let k=-h;k<w;k+=15)poly(g,[[x+k,y],[x+k+8,y],[x+k+h+8,y+h],[x+k+h,y+h]],'#272e2c');
  g.restore();
}
export function forklift(g:Brush,x:number,y:number,a:number) {
  g.save();g.translate(x,y);g.rotate(a);
  rect(g,-13,-22,35,54,'#172024bb');
  for(const k of [-16,9]){rect(g,k,-17,8,13,'#11191a');rect(g,k,14,8,10,'#11191a');}
  rect(g,-13,-20,26,47,'#ae8540');rect(g,-11,11,22,12,'#d0a145');
  rect(g,-11,-16,22,26,'#1d292b');rect(g,-8,-14,16,19,'#48524a');
  for(let k=-10;k<11;k+=7)rect(g,k,-17,2,26,'#ac8f50');
  rect(g,-15,-24,30,7,'#52605b');rect(g,-12,-46,3,23,'#97a399');rect(g,9,-46,3,23,'#97a399');
  g.restore();
}
export function yardLamp(g:Brush,x:number,y:number,side:number) {
  g.save();g.translate(x,y);g.scale(side,1);
  glow(g,18,0,87,'240,184,80',.18,1.3,1);
  glow(g,22,0,31,'255,195,102',.34);
  rect(g,-5,2,16,9,'#182021');rect(g,-4,-4,9,10,'#60685f');
  line(g,0,0,15,-18,'#181e20',5);line(g,0,-2,15,-20,'#929286',2);
  rect(g,11,-24,14,7,'#374747');rect(g,13,-24,10,3,'#ffe5a0');
  glow(g,18,-22,21,'255,201,101',.53);g.restore();
}
