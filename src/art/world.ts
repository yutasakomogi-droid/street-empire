import {canvas, circle, glow, grit, label, line, poly, random, rect, type Brush} from './drawing';
import {container, forklift, hatch, warehouse, yardLamp} from './port';
import {obstacles,roadWidth,route,start,world} from '../game/track';

function trackPath() {
  const p=new Path2D();p.moveTo(route[0].x,route[0].y);
  route.slice(1).forEach(n=>p.lineTo(n.x,n.y));p.closePath();return p;
}
function markings(g:Brush) {
  const {x,y}=start;
  // Staggered grid boxes and the chequered timing line.
  for(let i=0;i<5;i++){
    const a=x-79+(i%2)*140, b=y+144+i*64;
    line(g,a-22,b,a+22,b,'#c7c6ab98',3);
    for(const k of [-22,22])line(g,a+k,b,a+k,b+15,'#c7c6ab98',3);
    label(g,String(i+2).padStart(2,'0'),a+30,b+6,15,'#b3b7a666');
  }
  g.save();g.translate(x,y-9);
  for(let i=0;i<26;i++)for(let j=0;j<2;j++)rect(g,-143+i*11,j*9,11,9,(i+j)%2?'#b8bca9':'#303a3a');
  line(g,-143,-4,143,-4,'#aab0a3aa',1);g.restore();
  g.save();g.translate(x,y-36);g.scale(1.43,1);label(g,'START',0,0,37,'#d7d9c379','center');g.restore();
  for(let i=0;i<3;i++){const px=x-65+i*64,py=y-266;poly(g,[[px-8,py+5],[px,py-4],[px+8,py+5],[px,py+1]],'#d2d7c58c');}
}
function road(g:Brush) {
  const path=trackPath(),w=roadWidth;
  g.lineJoin='round';g.lineCap='butt';
  function stroke(width:number,color:string,dash:number[]=[]) {g.lineWidth=width;g.strokeStyle=color;g.setLineDash(dash);g.stroke(path);g.setLineDash([]);}
  stroke(w+65,'#131e21');stroke(w+57,'#58615c');stroke(w+53,'#344043');
  stroke(w+33,'#171e20');stroke(w+29,'#626962');stroke(w+24,'#242c2c');
  stroke(w+12,'#bdbda9');stroke(w+12,'#b57242',[25,25]);stroke(w,'#272e34');
  // Fine-grained pavement with repaired seams, wet patches and faded rubber arcs.
  g.save();g.lineWidth=w-1;grit(g,51,18000,.095);g.strokeStyle=g.fillStyle;g.stroke(path);
  const rng=random(12);
  for(let i=0;i<route.length-1;i+=2){
    const p=route[i],b=route[i+1],a=Math.atan2(b.y-p.y,b.x-p.x);
    g.save();g.translate(p.x,p.y);g.rotate(a);
    for(let k=0;k<8;k++){const y=(rng()-.5)*(w-40);glow(g,rng()*23,y,rng()*24+5,'12,23,29',rng()*.23,2,.52);}
    if(i%14===0){g.beginPath();g.moveTo(-2,-w/2+6);for(let sy=-145;sy<158;sy+=18)g.lineTo(rng()*6,sy);
      g.strokeStyle='#151f244d';g.lineWidth=1;g.stroke();}
    g.restore();
  }
  stroke(2.1,'#c7ccbb82',[35,32]);
  // Thin edge lines and reflectors follow the actual collision boundary.
  let edgeLeft=new Path2D(),edgeRight=new Path2D();
  for(let i=0;i<route.length-1;i++){
    const p=route[i],b=route[i+1],a=Math.atan2(b.y-p.y,b.x-p.x),dx=-Math.sin(a),dy=Math.cos(a);
    for(const sign of [-1,1]){
      const e=sign===1?edgeLeft:edgeRight,ox=p.x+dx*sign*(w/2-9),oy=p.y+dy*sign*(w/2-9);
      if(!i)e.moveTo(ox,oy);else e.lineTo(ox,oy);
      if(i%4===0){
        g.save();g.translate(p.x+dx*sign*(w/2+14),p.y+dy*sign*(w/2+14));g.rotate(a);
        rect(g,-4,-1,8,2,'#ced4be');g.restore();
      }
    }
  }
  edgeLeft.closePath();edgeRight.closePath();g.lineWidth=2;g.strokeStyle='#d5d3b9b3';g.stroke(edgeLeft);g.stroke(edgeRight);
  // Longitudinal tire wear on the starting straight.
  for(let i=0;i<32;i++){
    const x=488+rng()*240,y=970+rng()*1080;
    g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x-3,y-65,x+19,y-80,x+18,y-127);
    g.lineWidth=1+rng()*3;g.strokeStyle='#141e202c';g.stroke();
  }
  markings(g);g.restore();
}
export function paintWorld() {
  const {g,element}=canvas(world.width,world.height),rng=random(7721);
  rect(g,0,0,world.width,world.height,'#333d3e');
  for(let x=0;x<world.width;x+=87)for(let y=0;y<world.height;y+=120){
    const v=Math.floor(rng()*11)+43;
    rect(g,x+1,y+1,85,118,'rgb('+v+','+(v+9)+','+(v+10)+')');
    line(g,x+1,y+1,x+86,y+1,'#76827c2b');
    if(rng()<.24){line(g,x+8,y+50,x+39,y+72,'#1b262657');line(g,x+39,y+72,x+62,y+67,'#1b262650');}
  }
  grit(g,37,10000,.105);g.fillRect(0,0,world.width,world.height);
  // Rail sidings on the left, safety fencing and freight lanes on the right.
  for(let y=0;y<world.height;y+=13)rect(g,368,y,48,5,'#202727');
  for(const x of [373,407]){rect(g,x,0,5,world.height,'#1c2727');rect(g,x,0,2,world.height,'#8a8b7b');}
  for(let y=0;y<world.height;y+=76){rect(g,840,y,2,46,'#9b986c');rect(g,851,y,1,46,'#737560');}
  for(let i=0;i<5;i++)warehouse(g,-35,390+i*414,377,343,['B-04','P-02','D-07','D-08','H-03'][i],120+i);
  // The illuminated sign is mounted along the warehouse facing the start grid.
  g.save();g.translate(332,1580);g.rotate(-Math.PI/2);
  rect(g,-116,-42,232,44,'#1c2526');rect(g,-111,-40,222,2,'#79c9ba');
  glow(g,0,-18,90,'51,209,175',.18,1.6,.48);
  label(g,'NORTH DOCK',0,-8,32,'#92d8c6','center');g.restore();
  const colors=['teal','rust','blue','olive'] as const;
  for(let row=0;row<8;row++){
    for(let col=0;col<4;col++){
      const x=921+col*87+(row%2)*7,y=875+row*166;
      if((row*3+col)%8===0)continue;
      container(g,x,y,69,147,colors[(row*7+col*3)%4],['SE / 04','NORTHPORT','DX–07','FRGHT'][col]);
    }
  }
  for(const y of [1000,1460,1860,2070]) {
    hatch(g,875,y,22,72);forklift(g,884,y+100,.05+y%3*.5);
  }
  // Customs sheds and loading platforms around the rest of the circuit.
  warehouse(g,1380,1100,310,380,'H-12',62);warehouse(g,867,702,420,130,'A-03',74);
  warehouse(g,980,15,490,192,'N-01',24);warehouse(g,2310,830,325,400,'E-09',50);
  warehouse(g,2250,1510,420,385,'E-12',40);warehouse(g,1000,2560,500,165,'S-06',9);
  for(let i=0;i<7;i++){container(g,1290+i*82,1895,62,132,colors[i%4],'SE–17');}
  for(let i=0;i<4;i++){container(g,1040+i*95,62,68,124,colors[i%4],'NORTH');}
  road(g);
  for(const ob of obstacles){
    circle(g,ob.x+3,ob.y+3,ob.r+1,'#121a1b99');circle(g,ob.x,ob.y,ob.r,'#161c1d');
    for(let r=ob.r-2;r>4;r-=3){g.beginPath();g.arc(ob.x,ob.y,r,0,7);g.strokeStyle='#414748';g.lineWidth=1;g.stroke();}
    circle(g,ob.x,ob.y,ob.r*.43,'#0e1618');
  }
  for(let y=560;y<2150;y+=208){
    yardLamp(g,428,y,1);yardLamp(g,792,y+110,-1);
    // Specular streaks on damp pavement near the lamp.
    for(let i=0;i<40;i++){const x=457+rng()*41,sy=y-23+(rng()-.5)*60;
      line(g,x,sy,x+rng()*16,sy,'rgba(219,192,132,'+rng()*.12+')',1);}
  }
  // Broken pools of reflected strip lighting on the wet racing surface.
  for(let i=0;i<8;i++){
    const side=i%2===0?1:-1,x=side===1?448:772,y=913+i*152;
    const rgb=side===1?'53,203,199':'237,150,79';
    const tint=(a:number)=>'rgba('+rgb+','+a+')';
    glow(g,x+side*25,y,83,rgb,.22,1.35,.55);
    g.save();g.translate(x,y);
    for(let n=0;n<65;n++){
      const along=rng(),reach=along*109,spread=(rng()-.5)*(45-32*along);
      const px=side*reach,py=spread+Math.sin(reach*.034)*3;
      line(g,px,py,px+side*(2+rng()*9),py-.5,tint((1-along)*rng()*.23),.6+rng());
    }
    rect(g,-side*11-1,-14,3,28,tint(.86));glow(g,-side*11,0,27,rgb,.43,.65,1.3);
    g.restore();
  }
  for(let i=0;i<route.length-1;i+=13){const p=route[i],b=route[i+1],a=Math.atan2(b.y-p.y,b.x-p.x);
    if(p.x<650 && p.y>560)continue;
    yardLamp(g,p.x-Math.sin(a)*183,p.y+Math.cos(a)*183,1);
  }
  // Broad pools of industrial night lighting tint the materials beneath them.
  glow(g,385,1460,290,'30,169,160',.24);glow(g,987,1515,260,'215,134,55',.23);
  glow(g,891,1842,210,'45,143,156',.14);glow(g,390,1930,230,'208,144,65',.13);
  return element;
}
