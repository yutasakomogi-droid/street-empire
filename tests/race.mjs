import assert from 'node:assert/strict';
import {createServer} from 'vite';

// Use Vite's normal TypeScript resolver and the production simulation. No browser globals needed.
const server = await createServer({logLevel:'error',server:{middlewareMode:true,hmr:false}});
try {
  const {Race,neutral} = await server.ssrLoadModule('/src/game/race.ts');
  const {Progress} = await server.ssrLoadModule('/src/game/progress.ts');
  const {Records} = await server.ssrLoadModule('/src/game/records.ts');
  const {docklands:track} = await server.ssrLoadModule('/src/game/track.ts');
  const {RivalDriver} = await server.ssrLoadModule('/src/game/ai.ts');
  const {resolveContact} = await server.ssrLoadModule('/src/physics/contact.ts');
  const {Car} = await server.ssrLoadModule('/src/physics/car.ts');
  const dt=1/120;

  const start=new Race(track,'race');
  const grid=start.field.map(r=>[r.car.x,r.car.y]);
  assert.equal(new Set(start.field.map(r=>r.identity.color)).size,4);
  start.start();
  for(let i=0;i<359;i++)start.step({...neutral,gas:true},dt);
  assert.equal(start.phase,'countdown');
  assert.equal(start.clock,0);
  assert.deepEqual(start.field.map(r=>[r.car.x,r.car.y]),grid);
  start.step(neutral,dt);
  assert.equal(start.phase,'racing');

  const gate=new Progress(track,-1);
  function cross(index,direction=1,lane=0){
    const at=index*track.length/track.gates.length;
    gate.update(track.sample(at-direction,lane),track.sample(at+direction,lane),1,dt);
  }
  cross(0,-1);assert.equal(gate.nextGate,0);
  cross(0);assert.equal(gate.nextGate,1);
  cross(2);cross(0);cross(1,1,track.data.roadWidth);assert.equal(gate.nextGate,1);
  cross(1);assert.equal(gate.nextGate,2);
  assert.equal(gate.laps.length,0);

  const first=new Car(track,100,0),second=new Car(track,164,0);
  first.vy=-250;second.vy=-100;
  const momentum=first.vy+second.vy;
  assert(resolveContact(first,second));
  assert(Math.abs(first.vy+second.vy-momentum)<1e-8);
  assert(Math.abs(first.vy)<250 && Math.abs(second.vy)>100);
  assert(!resolveContact(first,second));
  const crosswise=new Car(track,100,22);
  crosswise.heading+=Math.PI/2;
  assert(resolveContact(first,crosswise));

  // Point a rival directly into the outer barrier and require it to rejoin and finish.
  const stuck=new Race(track,'race');
  stuck.start();
  const trapped=stuck.field[1],edge=track.sample(200,-track.data.roadWidth/2+18);
  Object.assign(trapped.car,{x:edge.x,y:edge.y,heading:Math.PI});
  for(let i=0;i<120*140 && stuck.field.slice(1).some(r=>r.progress.finishTime===null);i++)stuck.step(neutral,dt);
  assert(stuck.field.slice(1).every(r=>r.progress.laps.length===3));

  const store=new Map();
  const storage={
    get length(){return store.size;},key:i=>[...store.keys()][i]??null,
    getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)
  };
  const book=new Records(storage);
  let balance=0;
  for(const [grip,prize] of [[640,1500],[480,1000],[420,600],[360,300],[600,0]]){
    const race=new Race(track,prize?'race':'trial');
    const driver=new RivalDriver(760,42,race.player.progress.distance,grip);
    race.start();
    const ranks=new Set();
    for(let i=0;i<120*120 && race.phase!=='complete';i++){
      const input=race.phase==='racing'?driver.drive(track,race.player,race.field,dt):neutral;
      race.step(input,dt);
      ranks.add(race.standings.indexOf(race.player)+1);
    }
    assert.equal(race.phase,'complete');
    assert.equal(race.field.length,prize?4:1);
    const result=race.result();
    assert.equal(result.reward,prize);
    assert(race.field.every(r=>r.progress.laps.length===3));
    if(prize===1500)assert(ranks.size>1);
    for(const entry of race.field){
      const row=result.rows.find(r=>r.id===entry.identity.id);
      assert(Math.abs(entry.progress.laps.reduce((a,b)=>a+b,0)-row.time)<1e-6);
      assert.equal(row.best,Math.min(...entry.progress.laps));
    }
    const key='race-'+grip;
    book.save(key,result);book.save(key,result);
    balance+=prize;
    const restored=new Records(storage);
    assert.equal(restored.balance,balance);
    assert.deepEqual(restored.latest.rows,result.rows);
    console.log(race.mode, result.rows.map(r=>r.id).join(' → '), 'reward $'+prize);
  }
  console.log('Passed countdown, directed gates, collisions, recovery, three-lap finishes, standings and storage.');
} finally { await server.close(); }

