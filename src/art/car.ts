import {canvas,glow,line,poly,rect} from './drawing';

export function paintCar(paintHue = 0) {
  const {element,g}=canvas(160,268);g.scale(2.5,2.5);g.translate(32,54);
  const pts=(s:string)=>s.split(' ').map(p=>p.split(',').map(Number));
  const draw=(s:string,c:string,b?:string)=>poly(g,pts(s),c,b);
  g.shadowColor='#080c11';g.shadowBlur=6;g.shadowOffsetX=4;g.shadowOffsetY=6;
  draw('-14,-37 -8,-41 9,-41 16,-36 18,-24 18,34 14,40 -14,40 -18,34 -18,-24','#111719');
  g.shadowBlur=0;g.shadowOffsetX=0;g.shadowOffsetY=0;
  for(const x of [-19,15])for(const y of [-27,17])rect(g,x,y,5,15,'#0c1114');
  draw('-13,-40 -6,-42 7,-42 14,-40 18,-33 19,-22 17,-11 16,13 19,25 18,34 14,40 -14,40 -18,34 -19,25 -16,12 -16,-10 -19,-22 -18,-33','#c75917','#482e1f');
  draw('-13,-38 -7,-40 9,-40 15,-36 17,-26 14,-13 12,12 16,26 15,33 11,37 -12,37 -16,32 -16,24 -13,12 -14,-13 -17,-27','#ed8125');
  draw('-12,-33 -8,-36 9,-36 13,-33 12,-19 7,-16 -9,-16 -13,-20','#ff9b37');
  draw('-8,-36 -6,-33 -9,-21 -12,-19','#ffd487');
  draw('9,-36 12,-34 12,-20 9,-24','#bd581c');
  draw('-4,-38 0,-38 0,-18 -4,-18','#33393a');
  draw('2,-38 3,-38 3,-18 2,-18','#57412d');
  // Tinted windshield and its reflected strip lights.
  draw('-13,-18 -8,-20 9,-20 14,-17 11,-4 8,-2 -8,-2 -12,-5','#18292f','#ab6024');
  draw('-11,-16 -7,-18 9,-18 12,-16 10,-9 -11,-7','#38545e');
  draw('-10,-16 -7,-17 0,-17 -9,-8 -11,-8','#698389');
  line(g,-8,-4,8,-5,'#7c8b87',.65);
  draw('-11,-2 -7,-4 8,-4 11,-1 11,11 8,15 -8,15 -11,10','#eb7f22');
  draw('-9,-1 -7,-3 7,-3 9,-1 9,10 7,12 -8,12','#ffad43');
  rect(g,-4,-3,4,16,'#282e2d');rect(g,2,-3,1,16,'#655337');
  draw('-14,-14 -12,-5 -12,11 -15,18 -15,-6','#193139');
  draw('14,-14 15,-7 15,17 12,11 12,-5','#17272e');
  draw('-8,15 8,15 12,22 12,27 -12,27 -12,23','#1b2b30','#b76121');
  for(let y=18;y<26;y+=2)line(g,-9-(y-18)*.23,y,9+(y-18)*.23,y,'#486069',.7);
  draw('-17,28 -10,29 10,29 17,27 15,34 11,36 -12,36 -16,33','#dd6c1a');
  for(const s of [-1,1]){
    draw(`${s*14},-37 ${s*16},-34 ${s*16},-31 ${s*9},-34`,'#ebf3e7');
    line(g,s*10,-35,s*15,-34,'#fffada',1.3);
    draw(`${s*16},-11 ${s*22},-12 ${s*21},-8 ${s*16},-7`,'#f39838');
    line(g,s*17,-21,s*16,-12,'#ffd3a0',1);line(g,s*16,-3,s*16,13,'#784a29',1);
    line(g,s*17,23,s*17,30,'#ffb554',1.5);
    rect(g,s*11-1,31,2,7,'#242b2c');
  }
  rect(g,-19,32,38,4,'#1b2529');rect(g,-19,32,38,1,'#697475');
  rect(g,-20,31,2,6,'#293337');rect(g,18,31,2,6,'#293337');
  line(g,-14,37,-7,38,'#ff4034',2.2);line(g,7,38,14,37,'#ff4034',2.2);
  rect(g,-4,38,8,2,'#b3bbae');rect(g,-6,-40,12,1.3,'#222d2f');
  if(paintHue) {
    // Replace only the warm bodywork. Preserve its value range, glass, lamps and carbon.
    const pixels=g.getImageData(0,0,element.width,element.height);
    const data=pixels.data;
    const channel=(offset:number)=>Math.max(0,Math.min(1,Math.abs((paintHue/60+offset)%6-3)-1));
    const tint=[channel(0),channel(4),channel(2)];
    for(let i=0;i<data.length;i+=4){
      const r=data[i],green=data[i+1],b=data[i+2];
      if(r<=green*1.14 || green<=b*1.16 || green/r<.31)continue;
      for(let c=0;c<3;c++)data[i+c]=b+(r-b)*tint[c];
    }
    g.putImageData(pixels,0,0);
  }
  return element;
}

export function paintLights(){
  const {g,element}=canvas(280,340);g.translate(140,257);
  for(const side of [-1,1]){
    g.save();g.translate(side*13,-37);g.rotate(side*.065);
    const beam=g.createRadialGradient(0,0,1,0,-12,177);
    beam.addColorStop(0,'rgba(249,249,210,.43)');beam.addColorStop(.4,'rgba(215,230,202,.13)');beam.addColorStop(1,'rgba(198,223,203,0)');
    g.fillStyle=beam;g.beginPath();g.moveTo(-2,0);g.bezierCurveTo(-9,-25,-31,-80,-49,-191);g.lineTo(47,-191);g.bezierCurveTo(32,-80,10,-22,2,0);g.fill();
    glow(g,0,-12,17,'255,248,206',.53,.62,1.8);g.restore();
    glow(g,side*12,39,22,'255,49,26',.49,.78,1.3);
  }
  const soft=canvas(element.width,element.height);
  soft.g.filter='blur(3px)';soft.g.drawImage(element,0,0);
  return soft.element;
}
