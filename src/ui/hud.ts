import type {Car} from '../physics/car';
import {drivers,type Race,type Mode,type ClassifiedResult} from '../game/race';
import type {Circuit} from '../game/circuit';
import type {Records} from '../game/records';
import {EngineAudio} from './sound';
import {submitLap,loadLeaderboard,loadMe,myId,buyDuelPass,createDuel,joinDuel,getDuelState,startDuel,finishDuel,cancelDuel,launchDuelCode,duelShareUrl,type DuelState} from '../net';

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const two=(n:number)=>String(n).padStart(2,'0');
export function formatTime(s:number){
  const ms=Math.floor(s*1000);
  return two(Math.floor(ms/60000))+':'+two(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
}
export interface DuelRaceApi {
  start:(duelId:string,opponentName:string)=>void;
  leave:()=>void;
}
export class Hud {
  menu=el<HTMLDialogElement>('menu');
  audio=new EngineAudio();
  private sound=el<HTMLButtonElement>('sound');
  private map=el<HTMLCanvasElement>('map');
  private routeLayer=document.createElement('canvas');
  private bars:HTMLElement[]=[];
  private speed=el('speed');private gear=el('gear');private lap=el('lap');private time=el('timer');
  private mapCoords:(x:number,y:number)=>{x:number;y:number};
  private scaleX:number;
  private scaleY:number;
  private race!:Race;
  private countdownText='';
  private history=false;
  private duel:DuelState|null=null;
  private duelRole:'creator'|'joiner'|null=null;
  private duelPoll:number|null=null;
  private duelRewarded=false;
  private duelFinishReported=false;
  private duelRaceStarted=false;
  private restartRace:(mode:Mode)=>void;
  constructor(track:Circuit,private records:Records,toggle:()=>void,restart:(mode:Mode)=>void,start:()=>void,private duelApi:DuelRaceApi){
    this.restartRace=restart;
    const {route,name,number}=track.data, startLine=route[0];
    const xs=route.map(p=>p.x),ys=route.map(p=>p.y);
    const left=Math.min(...xs),top=Math.min(...ys);
    this.scaleX=(this.map.width-46)/(Math.max(...ys)-top);
    this.scaleY=(this.map.height-56)/(Math.max(...xs)-left);
    this.mapCoords=(x,y)=>({x:23+(y-top)*this.scaleX,y:this.map.height-30-(x-left)*this.scaleY});
    document.querySelector('.map-name')!.lastChild!.textContent=' '+name.toUpperCase();
    document.querySelector('.circuit b')!.textContent=number;
    el('stage').setAttribute('aria-label','Гоночная трасса '+name);
    document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button=>{
      button.onclick=()=>{const mode=button.dataset.mode as Mode;if(mode!==this.race.mode){this.duelApi.leave();restart(mode);}button.blur();};
    });
    el('grid-start').onclick=()=>{start();el('grid-start').blur();};
    const g=this.routeLayer.getContext('2d')!;
    this.routeLayer.width=this.map.width;this.routeLayer.height=this.map.height;
    const path=new Path2D();route.forEach((p,i)=>{const a=this.mapCoords(p.x,p.y);if(i===0)path.moveTo(a.x,a.y);else path.lineTo(a.x,a.y);});
    g.lineJoin='round';g.lineCap='round';g.strokeStyle='#0e1518';g.lineWidth=12;g.stroke(path);g.strokeStyle='#85918a';g.lineWidth=6;g.stroke(path);
    const s=this.mapCoords(startLine.x,startLine.y);g.fillStyle='#dedfd5';g.fillRect(s.x-1,s.y-8,3,16);
    for(let i=0;i<24;i++){const b=document.createElement('i');b.style.height=(6+i*.44)+'px';el('rpm').append(b);this.bars.push(b);}
    this.sound.onclick=()=>{this.audio.toggle();this.soundIcon();this.sound.blur();};this.soundIcon();
    el('pause').onclick=toggle;
    el('resume').onclick=()=>this.history?this.openPause():toggle();
    el('restart').onclick=()=>{this.duelApi.leave();restart(this.race.mode);};
    el('change-mode').onclick=()=>restart(this.race.mode==='race'?'trial':'race');
    el('last-result').onclick=()=>{if(this.records.latest)this.results(this.records.latest,true);};
    el('rating').onclick=()=>{void this.openLeaderboard();};
    el('board-close').onclick=()=>el<HTMLDialogElement>('leaderboard').close();
    el('duel').onclick=()=>{void this.openDuel();};
    el('duel-close').onclick=()=>el<HTMLDialogElement>('duel').close();
    el('duel-buy').onclick=()=>{void this.buyPass();};
    el('duel-create').onclick=()=>{void this.createDuelAction();};
    el('duel-join').onclick=()=>{void this.joinDuelAction();};
    el('duel-start').onclick=()=>{void this.startDuelAction();};
    el('duel-cancel').onclick=()=>{void this.cancelDuelAction();};
    el('duel-share').onclick=()=>{void this.shareDuel();};
    el('duel-code-input').addEventListener('input',()=>{const i=el<HTMLInputElement>('duel-code-input');i.value=i.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);});
    this.menu.addEventListener('keydown',e=>{
      if(this.history && e.key==='Escape'){e.preventDefault();e.stopPropagation();this.openPause();}
    });
    this.menu.addEventListener('cancel',e=>{e.preventDefault();if(this.history)this.openPause();else if(this.race.player.progress.finishTime===null)toggle();});
    this.menu.addEventListener('close',()=>el<HTMLButtonElement>('pause').blur());
    void this.maybeAutoJoin();
  }
  private soundIcon(){
    const on=this.audio.enabled;
    this.sound.setAttribute('aria-label',on?'Выключить звук':'Включить звук');this.sound.title=this.sound.getAttribute('aria-label')!;
    this.sound.setAttribute('aria-pressed',String(on));
    this.sound.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="'+(on?'M16 8q5 4 0 8m3-11q8 7 0 14':'M17 9l5 6m0-6-5 6')+'"/></svg>';
  }
  bind(race:Race) {
    this.race=race;
    this.history=false;
    this.menu.close();
    el('balance').textContent=this.records.balance.toLocaleString('ru-RU');
    el('position-panel').hidden=race.mode==='trial';
    el('change-mode').textContent=race.mode==='race'?'Перейти в Time Trial':'Перейти в Race';
    document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===race.mode)));
  }
  openPause(){
    this.history=false;
    const r=this.race;
    el('event-title').textContent=r.track.data.name.toUpperCase()+' / '+(r.mode==='race'?'RACE':'TIME TRIAL');
    el('menu-title').textContent='Пауза';
    el('menu-stat').textContent='Круг '+r.player.progress.lap+' / 3  ·  '+formatTime(r.player.progress.elapsed(r.clock));
    el('classification').hidden=true;
    el('resume').hidden=false;el('resume').textContent='Продолжить';
    el('restart').textContent='Начать заново';
    el<HTMLButtonElement>('restart').disabled=false;el<HTMLButtonElement>('change-mode').disabled=false;
    el('last-result').hidden=!this.records.latest;
    if(!this.menu.open)this.menu.showModal();
  }
  results(record:ClassifiedResult,history=false) {
    this.history=history;
    const position=record.rows.findIndex(row=>row.id==='player')+1;
    const playerRow=record.rows.find(row=>row.id==='player');
    if(!history && playerRow && playerRow.best!==null && playerRow.best>0)void submitLap(Math.round(playerRow.best*1000));
    if(!history && this.duel && this.duel.status==='racing' && !this.duelFinishReported && playerRow && playerRow.time!==null){
      this.duelFinishReported=true;
      void finishDuel(this.duel.id,Math.round(playerRow.time*1000));
    }
    el('menu-title').textContent=record.mode==='race'?position+' место':'Финиш';
    el('event-title').textContent=record.trackName.toUpperCase()+' / '+(record.mode==='race'?'RACE':'TIME TRIAL');
    el('menu-stat').textContent=history?'Последний заезд':'Итоги заезда';
    el('classification').hidden=false;
    const rows=el('finish-rows');rows.replaceChildren();
    record.rows.forEach((row,i)=>{
      const driver=drivers.find(d=>d.id===row.id)!;
      const tr=document.createElement('tr');tr.classList.toggle('player-row',row.id==='player');
      for(const value of [two(i+1),driver.name,row.time===null?'На трассе':formatTime(row.time),row.best===null?'—':formatTime(row.best)]){
        const td=document.createElement('td');td.textContent=value;tr.append(td);
      }
      tr.style.setProperty('--livery',driver.color);rows.append(tr);
    });
    el('prize').textContent=record.mode==='race'?'Приз  +$'+record.reward:'';
    el('funds').textContent='Баланс  $'+this.records.balance.toLocaleString('ru-RU');
    el('balance').textContent=this.records.balance.toLocaleString('ru-RU');
    if(!this.records.saved)el('menu-stat').textContent+=' · Данные доступны только в этой вкладке';
    el('resume').hidden=!history;el('resume').textContent='Назад';
    el('restart').textContent='Повторить заезд';
    const waiting=!history && record.rows.some(row=>row.time===null);
    el<HTMLButtonElement>('restart').disabled=waiting;
    el<HTMLButtonElement>('change-mode').disabled=waiting;
    el('last-result').hidden=true;
    if(!this.menu.open)this.menu.showModal();
  }
  private async openLeaderboard(){
    const dlg=el<HTMLDialogElement>('leaderboard');
    if(!dlg.open)dlg.showModal();
    const rows=el('board-rows');rows.replaceChildren();
    const [top,me]=await Promise.all([loadLeaderboard(50),loadMe()]);
    const my=el('my-lap');
    my.textContent=me.bestLapMs!=null
      ?'Твой лучший круг: '+formatTime(me.bestLapMs/1000)+(me.rank!=null?' · место #'+me.rank:'')
      :'Пока нет заездов — пройди гонку, чтобы попасть в рейтинг.';
    if(!top.length){
      const tr=document.createElement('tr'),td=document.createElement('td');
      td.colSpan=3;td.textContent='Рейтинг пуст — стань первым!';tr.append(td);rows.append(tr);
      return;
    }
    const meId=myId(),medals=['🥇','🥈','🥉'];
    for(const row of top){
      const tr=document.createElement('tr');
      tr.classList.toggle('player-row',row.id===meId);
      const badge=medals[row.rank-1]||String(row.rank);
      for(const value of [badge,row.name,formatTime(row.bestLapMs/1000)]){
        const td=document.createElement('td');td.textContent=String(value);tr.append(td);
      }
      rows.append(tr);
    }
  }
  private async openDuel(){
    const dlg=el<HTMLDialogElement>('duel');
    if(!dlg.open)dlg.showModal();
    await this.refreshPasses();
    if(this.duel)this.startPolling();
    this.renderDuel();
  }
  private renderDuel(){
    const has=Boolean(this.duel);
    el('duel-idle').hidden=has;
    el('duel-active').hidden=!has;
    const status=el('duel-status'),codebox=el('duel-codebox');
    const startBtn=el<HTMLButtonElement>('duel-start'),cancelBtn=el<HTMLButtonElement>('duel-cancel'),shareBtn=el<HTMLButtonElement>('duel-share');
    if(!has){
      status.textContent='';codebox.hidden=true;startBtn.hidden=true;cancelBtn.hidden=true;shareBtn.hidden=true;
      return;
    }
    const d=this.duel!;
    if(this.duelRole==='creator'){codebox.hidden=false;codebox.innerHTML='Код для друга: <b>'+d.code+'</b>';}
    else codebox.hidden=true;
    const text={waiting:'Ожидание соперника…',ready:'Оба игрока готовы!',racing:'Заезд идёт…',done:'Заезд завершён'}[d.status]||d.status;
    let extra='';
    if(d.status==='done' && d.winnerId)extra=d.winnerId===myId()?'\n🏆 Ты победил! +$'+d.reward:'\n😞 Победил соперник';
    status.textContent=text+extra;
    shareBtn.hidden=!(d.status==='waiting' && this.duelRole==='creator');
    startBtn.hidden=!(d.status==='ready' && this.duelRole==='creator');
    cancelBtn.hidden=!(d.status==='waiting' && this.duelRole==='creator');
  }
  private async createDuelAction(){
    const res=await createDuel();
    if(!res.ok||!res.duel){el('duel-status').textContent='❌ '+(res.error||'Нет пропусков — купи 5 дуэлей');return;}
    this.duel=res.duel;this.duelRole='creator';this.duelRewarded=false;this.duelFinishReported=false;this.duelRaceStarted=false;
    await this.refreshPasses();
    this.renderDuel();this.startPolling();
  }
  private async joinDuelAction(){
    const code=el<HTMLInputElement>('duel-code-input').value.trim();
    if(!code){el('duel-status').textContent='Введи код дуэли';return;}
    const res=await joinDuel(code);
    if(!res.ok||!res.duel){el('duel-status').textContent='❌ '+(res.error||'Дуэль не найдена');return;}
    this.duel=res.duel;this.duelRole='joiner';this.duelRewarded=false;this.duelFinishReported=false;this.duelRaceStarted=false;
    this.renderDuel();this.startPolling();
  }
  private async startDuelAction(){
    if(!this.duel)return;
    const res=await startDuel(this.duel.id);
    if(!res.ok){el('duel-status').textContent='Не удалось начать заезд';return;}
    this.duel=res.duel;this.renderDuel();
    el<HTMLDialogElement>('duel').close();
    this.beginDuelRace();
  }
  private beginDuelRace(){
    if(!this.duel || this.duelRaceStarted)return;
    this.duelRaceStarted=true;
    const opponent=this.duelRole==='creator'?(this.duel.joinerName||'Соперник'):(this.duel.creatorName||'Соперник');
    this.duelApi.start(this.duel.id,opponent);
  }
  private async cancelDuelAction(){
    if(!this.duel)return;
    const res=await cancelDuel(this.duel.id);
    if(res.ok){this.duel=null;this.duelRole=null;this.stopPolling();this.duelApi.leave();await this.refreshPasses();}
    else el('duel-status').textContent='❌ '+(res.error||'Нельзя отменить');
    this.renderDuel();
  }
  private async shareDuel(){
    if(!this.duel)return;
    const code=this.duel.code;
    const link=await duelShareUrl(code);
    const text='Street Empire — сыграй со мной в дуэль! Код: '+code+(link?' '+link:'');
    let shared=false;
    try{if(navigator.share){await navigator.share({title:'Street Empire',text});shared=true;}}catch{/* отменено или не поддерживается */}
    if(!shared){try{await navigator.clipboard.writeText(code);}catch{/* noop */}}
    el('duel-status').textContent='Код '+code+' скопирован — отправь другу!';
  }
  private async maybeAutoJoin(){
    const code=launchDuelCode();
    if(!code)return;
    const res=await joinDuel(code);
    if(res.ok && res.duel){
      this.duel=res.duel;this.duelRole='joiner';this.duelRewarded=false;this.duelFinishReported=false;this.duelRaceStarted=false;
      this.renderDuel();this.startPolling();await this.refreshPasses();
      const dlg=el<HTMLDialogElement>('duel');
      if(!dlg.open)dlg.showModal();
    }
  }
  private startPolling(){
    this.stopPolling();
    this.duelPoll=window.setInterval(()=>{void this.pollDuel();},1500);
  }
  private stopPolling(){
    if(this.duelPoll!=null){clearInterval(this.duelPoll);this.duelPoll=null;}
  }
  private async pollDuel(){
    if(!this.duel)return;
    const d=await getDuelState(this.duel.id);
    if(!d){this.duel=null;this.duelRole=null;this.stopPolling();this.duelApi.leave();this.renderDuel();return;}
    this.duel=d;
    if(d.status==='racing'){
      this.beginDuelRace();
      if(el<HTMLDialogElement>('duel').open)el<HTMLDialogElement>('duel').close();
    }
    if(d.status==='done'){
      this.stopPolling();
      this.duelApi.leave();
      if(!this.duelRewarded && d.winnerId===myId() && d.reward>0){
        this.duelRewarded=true;
        this.records.credit(d.reward);
        el('balance').textContent=this.records.balance.toLocaleString('ru-RU');
      }
    }
    this.renderDuel();
  }
  private async refreshPasses(){
    const me=await loadMe();
    el('duel-passes').textContent='🎫 Дуэлей: '+me.duelPasses;
  }
  private async buyPass(){
    const btn=el<HTMLButtonElement>('duel-buy');
    const before=(await loadMe()).duelPasses;
    btn.disabled=true;
    const res=await buyDuelPass();
    btn.disabled=false;
    if(res.ok && res.invoiceUrl){
      el('duel-passes').textContent='⏳ Ожидаем оплату…';
      for(let i=0;i<15;i++){
        await new Promise(r=>setTimeout(r,2000));
        const me=await loadMe();
        if(me.duelPasses>before){el('duel-passes').textContent='🎫 Дуэлей: '+me.duelPasses;return;}
      }
    }
    await this.refreshPasses();
  }
  draw(car:Car,race:Race,gas:boolean,paused:boolean){
    const grid=race.mode==='race' && race.phase==='grid';
    el('grid-start').hidden=!grid;
    const signal=race.phase==='countdown'?String(Math.ceil(race.countdown)):
      race.mode==='race' && race.phase==='racing' && race.clock<.8?'GO':'';
    if(signal!==this.countdownText){
      this.countdownText=signal;
      const node=el('countdown');node.textContent=signal;
      if(signal)node.animate([{opacity:.3,transform:'scale(1.24)'},{opacity:1,transform:'scale(1)'}],{duration:280,easing:'ease-out'});
    }
    el('position').textContent=two(race.standings.indexOf(race.player)+1);
    const kmh=car.kmh,gear=kmh<2?'N':car.forward<0?'R':String(Math.min(6,1+Math.floor(kmh/33)));
    const rpm=kmh<2?1:(2.2+(kmh%33)/33*4.8);
    this.audio.update(rpm,gas,paused);
    const digits=String(kmh).padStart(3,'0'),faded=kmh>=100?0:kmh>=10?1:kmh>0?2:2;
    const speedHtml='<span>'+digits.slice(0,faded)+'</span>'+digits.slice(faded);
    if(this.speed.innerHTML!==speedHtml)this.speed.innerHTML=speedHtml;
    this.gear.textContent=gear;this.lap.textContent=two(race.player.progress.lap);
    const [whole,fraction]=formatTime(race.player.progress.elapsed(race.clock)).split('.');this.time.innerHTML=whole+'<span>.'+fraction+'</span>';
    this.bars.forEach((b,i)=>b.classList.toggle('on',i<Math.ceil(rpm/8*24)));
    const g=this.map.getContext('2d')!;g.clearRect(0,0,this.map.width,this.map.height);g.drawImage(this.routeLayer,0,0);
    for(const rival of race.field.slice(1)){
      const dot=this.mapCoords(rival.car.x,rival.car.y);
      g.beginPath();g.arc(dot.x,dot.y,5.5,0,Math.PI*2);g.fillStyle=rival.identity.color;g.fill();
    }
    const p=this.mapCoords(car.x,car.y);
    g.save();g.translate(p.x,p.y);
    g.fillStyle='#b9ff4f2b';g.beginPath();g.arc(0,0,14,0,7);g.fill();
    g.rotate(Math.atan2(-Math.cos(car.heading)*this.scaleY,Math.sin(car.heading)*this.scaleX));
    g.beginPath();g.moveTo(10,0);g.lineTo(-7,-6);g.lineTo(-4,0);g.lineTo(-7,6);g.closePath();
    g.fillStyle='#c1ff56';g.strokeStyle='#223226';g.lineWidth=2;g.stroke();g.fill();g.restore();
  }
}
