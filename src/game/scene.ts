import Phaser from 'phaser';
import type {TrackPack} from './tracks';
import {carConfig} from '../physics/config';
import {localRecords} from './records';
import {paintCar,paintLights} from '../art/car';
import {canvas,glow} from '../art/drawing';
import {DriverInput} from './input';
import {Race,drivers,neutral,type Mode} from './race';
import {Hud} from '../ui/hud';
import {connectDuelSocket} from '../net';

export class RacingScene extends Phaser.Scene {
  private race:Race;
  private records=localRecords();
  private runId='';
  private savedFinishCount=0;
  private get car(){return this.race.player.car;}
  private driver!:DriverInput;
  private hud!:Hud;
  private views:{body:Phaser.GameObjects.Image; lamps:Phaser.GameObjects.Image; tag:Phaser.GameObjects.Text}[]=[];
  constructor(private pack:TrackPack) {
    super('race');
    this.race=new Race(pack.circuit,'race');
  }
  private smoke!:Phaser.GameObjects.Particles.ParticleEmitter;
  private rubber:Phaser.GameObjects.Image[]=[];private rubberIndex=0;
  private previousWheels:{x:number;y:number}[]=[];
  private paused=false;private accumulator=0;private hudClock=0;
  private focus={x:0,y:0};
  private duelSocket:WebSocket|null=null;
  private remote:{car:{x:number;y:number;heading:number};body:Phaser.GameObjects.Image;tag:Phaser.GameObjects.Text}|null=null;
  private stateClock=0;
  create(){
    const surface=this.pack.paint(),tileSize=1024;
    for(let y=0;y<surface.height;y+=tileSize)for(let x=0;x<surface.width;x+=tileSize){
      const w=Math.min(tileSize,surface.width-x),h=Math.min(tileSize,surface.height-y),t=canvas(w,h);
      t.g.drawImage(surface,x,y,w,h,0,0,w,h);
      const key='port-'+x+'-'+y;this.textures.addCanvas(key,t.element);
      this.add.image(x,y,key).setOrigin(0);
    }
    surface.width=1;surface.height=1;
    for(const d of drivers)this.textures.addCanvas(d.id,paintCar(d.hue));
    this.textures.addCanvas('beams',paintLights());
    const mist=canvas(48,48);glow(mist.g,24,24,24,'185,195,193',.5);this.textures.addCanvas('mist',mist.element);
    const trace=canvas(8,8);trace.g.fillStyle='#101719';trace.g.fillRect(0,1,8,6);this.textures.addCanvas('rubber',trace.element);
    for(let i=0;i<360;i++)this.rubber.push(this.add.image(0,0,'rubber').setOrigin(0,.5).setDepth(1).setVisible(false));
    this.views=drivers.map(d=>({
      lamps:this.add.image(0,0,'beams').setOrigin(.5,257/340).setDepth(2).setBlendMode(Phaser.BlendModes.ADD),
      body:this.add.image(0,0,d.id).setDepth(3).setScale(.4).setOrigin(.5,135/268),
      tag:this.add.text(0,0,d.name.toUpperCase(),{fontFamily:'Barlow, Arial',fontSize:'11px',color:d.color,
        backgroundColor:'#151f23',padding:{x:5,y:2}}).setResolution(2).setOrigin(.5).setRotation(-.48).setDepth(5)
    }));
    this.remote={car:{x:0,y:0,heading:0},
      body:this.add.image(0,0,'flux').setDepth(3).setScale(.4).setOrigin(.5,135/268).setVisible(false),
      tag:this.add.text(0,0,'',{fontFamily:'Barlow, Arial',fontSize:'11px',color:'#4ee0de',backgroundColor:'#151f23',padding:{x:5,y:2}}).setResolution(2).setOrigin(.5).setRotation(-.48).setDepth(5).setVisible(false)};
    this.smoke=this.add.particles(0,0,'mist',{
      lifespan:{min:420,max:800},scale:{start:.18,end:.87},alpha:{start:.53,end:0},
      speed:{min:6,max:23},frequency:-1,maxAliveParticles:72,emitting:false
    }).setDepth(4);
    this.driver=new DriverInput(()=>this.pauseRace());
    this.hud=new Hud(this.pack.circuit,this.records,()=>this.pauseRace(),mode=>this.resetRace(mode),()=>this.race.start(),{start:(id,name)=>this.startDuelRace(id,name),leave:()=>this.leaveDuel()});
    this.scale.on('resize',()=>this.layout());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.autoPause();});
    window.addEventListener('blur',()=>this.autoPause());
    this.layout();this.resetRace('race');
  }
  private layout(){
    const {width:w,height:h}=this.scale,short=Math.min(w,h);
    this.cameras.main.setZoom(Phaser.Math.Clamp(short/570,.72,1.52)).setRotation(.48);
    this.position(true);
  }
  private autoPause(){
    this.driver.clear();
    if(this.race.phase!=='grid' && !this.paused && this.race.player.progress.finishTime===null)this.pauseRace();
  }
  private pauseRace(){
    if(this.race.player.progress.finishTime!==null)return;
    this.paused=!this.paused;this.driver.active=!this.paused;this.driver.clear();this.accumulator=0;
    if(this.paused){this.hud.openPause();this.smoke.pause();}
    else{this.hud.menu.close();this.smoke.resume();}
    this.hud.draw(this.car,this.race,false,this.paused);
  }
  private resetRace(mode:Mode){
    this.race=new Race(this.pack.circuit,mode);
    this.runId=Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
    this.savedFinishCount=0;
    this.accumulator=0;this.previousWheels=[];this.paused=false;
    this.hud.bind(this.race);
    this.driver.active=true;this.driver.clear();this.hud.menu.close();
    this.rubber.forEach(r=>r.setVisible(false));this.smoke.killAll();this.smoke.resume();this.position(true);
    this.hud.draw(this.car,this.race,false,false);
  }
  private startDuelRace(duelId:string,opponentName:string){
    this.leaveDuel();
    this.resetRace('trial');
    if(this.remote){
      this.remote.tag.setText(opponentName.toUpperCase());
      this.remote.body.setVisible(true);this.remote.tag.setVisible(true);
    }
    this.duelSocket=connectDuelSocket(duelId,m=>this.onDuelMessage(m));
    this.race.start();
  }
  private onDuelMessage(m:any){
    if(m && m.type==='state' && this.remote){
      this.remote.car.x=Number(m.x)||0;
      this.remote.car.y=Number(m.y)||0;
      this.remote.car.heading=Number(m.heading)||0;
    }
  }
  private leaveDuel(){
    if(this.duelSocket){try{this.duelSocket.close();}catch{/* noop */}this.duelSocket=null;}
    if(this.remote){this.remote.body.setVisible(false);this.remote.tag.setVisible(false);}
  }
  private renderRemote(){
    if(!this.remote || !this.remote.body.visible)return;
    this.remote.body.setPosition(this.remote.car.x,this.remote.car.y).setRotation(this.remote.car.heading+Math.PI/2);
    this.remote.tag.setPosition(this.remote.car.x+23,this.remote.car.y+43);
  }
  private sendDuelState(delta:number){
    if(!this.duelSocket || this.duelSocket.readyState!==1)return;
    if(this.race.player.progress.finishTime!==null)return;
    this.stateClock+=delta;
    if(this.stateClock<1/20)return;
    this.stateClock=0;
    const c=this.car;
    this.duelSocket.send(JSON.stringify({type:'state',x:c.x,y:c.y,heading:c.heading}));
  }
  private position(snap=false,dt=0){
    const c=this.car,cam=this.cameras.main;
    const onGrid=this.race.phase==='grid' || this.race.phase==='countdown';
    this.views.forEach((v,i)=>{
      const r=this.race.field[i];
      const visible=Boolean(r && (r===this.race.player || r.progress.finishTime===null));
      v.body.setVisible(visible);v.lamps.setVisible(visible);v.tag.setVisible(visible && onGrid && this.race.mode==='race');
      if(!visible)return;
      const car=r.car,rotation=car.heading+Math.PI/2;
      v.body.setPosition(car.x,car.y).setRotation(rotation);
      v.lamps.setPosition(car.x,car.y).setRotation(rotation);
      v.tag.setPosition(car.x+23,car.y+43);
    });
    const lead=onGrid && this.race.mode==='race'?90:38;
    const tx=c.x+c.vx*.19,ty=c.y+c.vy*.19-lead;
    const t=snap?1:1-Math.exp(-7*dt);
    this.focus.x+=(tx-this.focus.x)*t;this.focus.y+=(ty-this.focus.y)*t;cam.centerOn(this.focus.x,this.focus.y);
  }
  private driftEffects(drifting:boolean){
    if(!drifting){this.previousWheels=[];return;}
    const c=this.car,hx=Math.cos(c.heading),hy=Math.sin(c.heading);
    const wheels=[-13,13].map(side=>({x:c.x-hx*25-hy*side,y:c.y-hy*25+hx*side}));
    wheels.forEach((b,i)=>{
      const a=this.previousWheels[i];
      if(!a)return;
      const len=Math.hypot(b.x-a.x,b.y-a.y);
      if(len<.1)return;
      this.rubber[this.rubberIndex++%this.rubber.length].setPosition(a.x,a.y).setRotation(Math.atan2(b.y-a.y,b.x-a.x)).setDisplaySize(len+1,4).setAlpha(.53).setVisible(true);
    });
    this.previousWheels=wheels;
    if(this.game.loop.frame%2===0)this.smoke.emitParticleAt(wheels[0].x,wheels[0].y,1);
    if(this.game.loop.frame%2===1)this.smoke.emitParticleAt(wheels[1].x,wheels[1].y,1);
  }
  update(_time:number,delta:number){
    this.renderRemote();
    this.sendDuelState(Math.min(.075,delta/1000));
    if(!this.driver || this.paused || this.race.phase==='complete' && this.savedFinishCount===this.race.field.length)return;
    if(this.race.player.progress.finishTime!==null){
      // Classify the remaining finishers with the same physics, in short frame-budgeted batches.
      const deadline=performance.now()+5;
      do {this.race.step(neutral,carConfig.fixedStep);}
      while(this.race.phase!=='complete' && performance.now()<deadline);
      this.publishResults();
      return;
    }
    const dt=Math.min(.075,delta/1000),input=this.driver.read();
    this.accumulator+=dt;
    while(this.accumulator>=carConfig.fixedStep && this.race.player.progress.finishTime===null){
      this.race.step(input,carConfig.fixedStep);
      this.accumulator-=carConfig.fixedStep;
    }
    this.position(false,dt);
    this.driftEffects(this.car.speed>70 && (this.car.slip>78 || input.hand && this.car.slip>12));
    this.hudClock+=dt;
    const finished=this.race.player.progress.finishTime!==null;
    if(this.hudClock>=1/25 || finished){this.hudClock=0;this.hud.draw(this.car,this.race,input.gas,finished);}
    if(finished){this.driver.active=false;this.driver.clear();this.publishResults();}
  }
  private publishResults(){
    const count=this.race.field.filter(r=>r.progress.finishTime!==null).length;
    if(this.savedFinishCount===count)return;
    this.savedFinishCount=count;
    const record=this.records.save(this.runId,this.race.result());
    this.hud.results(record);
  }
}