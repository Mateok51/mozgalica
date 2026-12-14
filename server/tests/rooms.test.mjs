import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build as buildEngine} from '../build.mjs';
import {ROOM_TTL,controlAllowed} from '../policy.mjs';
await buildEngine();
const bundle=await build({entryPoints:[new URL('../worker.mjs',import.meta.url).pathname],bundle:true,write:false,format:'esm',platform:'browser'});
function runtime(persist) {return new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-11-01',durableObjects:{DIRECTORY:{className:'RoomDirectory',useSQLite:true},ROOMS:{className:'GameRoom',useSQLite:true}},resourcePersistencePath:persist}));}
const identity=(n)=>({pid:'p'+n,sk:n.toString(16).padStart(32,'0'),name:'Igrac'+n,av:n%8});
async function create(mf,noTv=true,n=1) {
 const r=await mf.dispatchFetch('http://localhost/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity(n),noTv})});
 assert.equal(r.status,200);return r.json();
}
async function connect(mf,room,id,role='player',secret=room.secret) {
 const response=await mf.dispatchFetch('http://localhost/api/rooms/'+room.code,{headers:{Upgrade:'websocket'}});
 assert.equal(response.status,101);const ws=response.webSocket;ws.accept();
 const messages=[],waiters=[];
 ws.addEventListener('message',e=>{const value=JSON.parse(e.data);messages.push(value);for(const w of [...waiters])if(w.pred(value)){waiters.splice(waiters.indexOf(w),1);clearTimeout(w.timer);w.resolve(value);}});
 const wait=(pred,timeout=9000)=>{const value=messages.find(pred);if(value)return Promise.resolve(value);return new Promise((resolve,reject)=>{const w={pred,resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);reject(Error('Timed out waiting for '+pred+'; got '+JSON.stringify(messages.slice(-2))));},timeout)};waiters.push(w);});};
 ws.send(JSON.stringify({t:'hello',...id,role,secret}));
 return {ws,messages,wait,send:value=>ws.send(JSON.stringify(value)),close:()=>{try{ws.close();}catch{}}};
}
test('authoritative six-player room survives owner disconnect and restores persisted journal',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-'));let mf=runtime(persist);const all=[];
 try {
 const room=await create(mf);assert.match(room.code,/^[A-Z]{4}$/);assert.match(room.secret,/^[A-Za-z0-9_-]{22}$/);
 const owner=await connect(mf,room,identity(1));all.push(owner);let first=await owner.wait(x=>x.P);assert.equal(first.P.length,1);assert.equal(first.cloud.owner,true);
 const guests=[];for(let n=2;n<=6;n++){const c=await connect(mf,room,identity(n));all.push(c);guests.push(c);await c.wait(x=>x.P?.some(p=>p.id==='p'+n));}
 const six=await guests.at(-1).wait(x=>x.P?.length===6);assert.equal(six.cloud.owner,false);assert(!JSON.stringify(six).includes(room.secret));assert(!JSON.stringify(six).includes(identity(1).sk));
 const seventh=await connect(mf,room,identity(7));all.push(seventh);assert.equal((await seventh.wait(x=>x.t==='error')).reason,'full');
 const bad=await connect(mf,room,identity(8),'player','b'.repeat(22));all.push(bad);assert.equal((await bad.wait(x=>x.t==='error')).reason,'auth');
 const stolen=await connect(mf,room,{...identity(1),sk:'f'.repeat(32)});all.push(stolen);assert.equal((await stolen.wait(x=>x.t==='error')).reason,'auth');
 guests[0].send({t:'control',method:'start',args:[]});assert.equal((await guests[0].wait(x=>x.t==='error')).reason,'forbidden');
 owner.send({t:'control',method:'setOpt',args:['len','brza']});await owner.wait(x=>x.len==='brza');
 owner.send({t:'control',method:'start',args:[]});await owner.wait(x=>x.ph==='intro');owner.close();
 const running=await guests[0].wait(x=>x.ph==='vote');assert(running.P.some(p=>p.id==='p1'&&!p.c));assert(!Object.hasOwn(running,'cor'));
 const recoveredOwner=await connect(mf,room,identity(1));all.push(recoveredOwner);await recoveredOwner.wait(x=>x.ph==='vote'&&x.P.some(p=>p.id==='p1'&&p.c));
 for(const c of all)c.close();await new Promise(r=>setTimeout(r,100));await mf.dispose();
 mf=runtime(persist);const rejoined=await connect(mf,room,identity(1));all.push(rejoined);const state=await rejoined.wait(x=>x.P);assert.equal(state.code,room.code);assert.equal(state.len,'brza');assert.notEqual(state.ph,'lobby');assert.equal(state.cloud.owner,true);
 } finally {for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('code-only players join without exposing the invitation secret or weakening identity and host authentication',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-code-auth-')),mf=runtime(persist),all=[];
 const add=async(...args)=>{const client=await connect(mf,...args);all.push(client);return client;};
 const rejected=async(id,role,secret,expected='auth')=>{
  const client=await add(room,id,role,secret);
  assert.equal((await client.wait(x=>x.t==='error')).reason,expected);
  assert(!client.messages.some(x=>x.P),'Rejected clients must not receive game state');
 };
 let room;
 try {
  room=await create(mf,false,60);
  await rejected(identity(60),'host',null);
  const missingHostSecret=await add({code:room.code},identity(60),'host');
  assert.equal((await missingHostSecret.wait(x=>x.t==='error')).reason,'auth');
  const owner=await add(room,identity(60),'host');await owner.wait(x=>x.P);
  // A room object containing only the code makes the helper omit secret entirely.
  const omitted=await add({code:room.code},identity(61));
  const first=await omitted.wait(x=>x.P?.some(p=>p.id==='p61'));
  assert.equal(first.cloud.owner,false);
  const nullable=await add(room,identity(62),'player',null);
  const state=await nullable.wait(x=>x.P?.length===2);
  assert(!JSON.stringify(state).includes(room.secret));
  for(const n of [60,61,62])assert(!JSON.stringify(state).includes(identity(n).sk));
  for(const secret of ['',42,'bad','b'.repeat(22)])await rejected(identity(63),'player',secret);
  await rejected({...identity(61),sk:'f'.repeat(32)},'player',null);
  await rejected({...identity(60),sk:'f'.repeat(32)},'player',null);
  await rejected({...identity(60),sk:'f'.repeat(32)},'host',room.secret);
  await rejected(identity(61),'host',room.secret);
  omitted.send({t:'control',method:'start',args:[]});
  assert.equal((await omitted.wait(x=>x.reason==='forbidden')).reason,'forbidden');
  owner.send({t:'control',method:'setOpt',args:['len','brza']});
  await nullable.wait(x=>x.len==='brza');
 }finally{for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('code-only admission keeps seat and start limits while an existing identity can reconnect',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-code-rejoin-')),mf=runtime(persist),all=[];
 const add=async(...args)=>{const client=await connect(mf,...args);all.push(client);return client;};
 try {
  const room=await create(mf,true,70),owner=await add(room,identity(70));await owner.wait(x=>x.P);
  for(let n=71;n<=75;n++){
   const guest=await add(room,identity(n),'player',null);
   await guest.wait(x=>x.P?.some(p=>p.id==='p'+n));
  }
  const full=await add(room,identity(76),'player',null);
  assert.equal((await full.wait(x=>x.t==='error')).reason,'full');
  owner.send({t:'control',method:'start',args:[]});await owner.wait(x=>x.ph==='intro');
  const late=await add({code:room.code},identity(77));
  assert.equal((await late.wait(x=>x.t==='error')).reason,'started');
  const returning=await add({code:room.code},identity(71));
  const state=await returning.wait(x=>x.P?.some(p=>p.id==='p71')&&x.ph!=='lobby');
  assert.equal(state.P.length,6);
  assert.equal(state.P.filter(p=>p.id==='p71').length,1);
  assert.equal(state.cloud.owner,false);
  assert(!JSON.stringify(state).includes(room.secret));
 }finally{for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('a phone owner retains a lobby seat before first admission and after disconnect',async()=>{
 for(const admitted of [false,true]) {
  const persist=await mkdtemp(join(tmpdir(),'trivia-server-owner-seat-')),mf=runtime(persist),all=[];
  const add=async(...args)=>{const client=await connect(mf,...args);all.push(client);return client;};
  try {
   const room=await create(mf,true,90);
   const observer=await add(room,identity(91),'player',null);await observer.wait(x=>x.P?.some(p=>p.id==='p91'));
   if(admitted) {
    const owner=await add(room,identity(90));await owner.wait(x=>x.P?.some(p=>p.id==='p90'));
    const beforeClose=observer.messages.length;owner.close();
    await observer.wait(x=>observer.messages.indexOf(x)>=beforeClose&&x.P?.length===1&&!x.P.some(p=>p.id==='p90'));
   }
   for(let n=92;n<=95;n++){const guest=await add(room,identity(n),'player',null);await guest.wait(x=>x.P?.some(p=>p.id==='p'+n));}
   const extra=await add(room,identity(96),'player',null);
   const result=await extra.wait(x=>x.P||x.t==='error');
   const returned=await add(room,identity(90));const state=await returned.wait(x=>x.P||x.t==='error');
   assert.equal(result.reason,'full',"A sixth guest cannot take the absent phone owner's sixth seat; owner admission="+state.reason);
   assert.equal(state.cloud.owner,true);assert.equal(state.P.length,6);assert(state.P.some(p=>p.id==='p90'));
   assert(!returned.messages.some(x=>x.t==='error'));
   returned.send({t:'control',method:'setOpt',args:['len','brza']});await returned.wait(x=>x.len==='brza');
   returned.send({t:'control',method:'start',args:[]});await returned.wait(x=>x.ph==='intro');
  }finally{for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
 }
});
test('TV owner is spectator and guests retain six seats; input and packet policies reject malformed traffic',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-tv-')),mf=runtime(persist),all=[];
 try {const room=await create(mf,false,9);const owner=await connect(mf,room,identity(9),'host');all.push(owner);const view=await owner.wait(x=>x.P);assert.equal(view.P.length,0);assert.equal(view.pv,null);
 for(let n=10;n<16;n++){const c=await connect(mf,room,identity(n));all.push(c);const v=await c.wait(x=>x.P?.some(p=>p.id==='p'+n));assert.equal(v.P.length,n-9);}
 const guest=all[1];guest.send({t:'control',method:'setBots',args:[6]});assert.equal((await guest.wait(x=>x.t==='error')).reason,'forbidden');
 guest.send({t:'in',in:{s:0,c:0,text:'x'.repeat(9000)}});assert.equal((await guest.wait(x=>x.reason==='invalid')).reason,'invalid');
 const others=all.at(-1);others.send({t:'ping'});assert.equal((await others.wait(x=>x.P?.length===6)).P.length,6);
 }finally{for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('a replacement tab terminates only the same authenticated identity and preserves owner controls',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-tab-')),mf=runtime(persist),all=[];
 const add=async(...args)=>{const client=await connect(mf,...args);all.push(client);return client;};
 try {
  const room=await create(mf,false,80),first=await add(room,identity(80),'host');await first.wait(x=>x.P);
  const guest=await add(room,identity(81));await guest.wait(x=>x.P?.length===1);
  const second=await add(room,identity(80),'host');
  assert.equal((await first.wait(x=>x.t==='error')).reason,'identity','Replacement must stop the previous client reconnect loop using the compatible terminal reason');
  assert.equal((await second.wait(x=>x.P)).cloud.owner,true);
  assert(!guest.messages.some(x=>x.t==='error'),'Another player must keep its connection');
  const bad=await add(room,{...identity(80),sk:'f'.repeat(32)},'host');
  assert.equal((await bad.wait(x=>x.t==='error')).reason,'auth');
  assert(!second.messages.some(x=>x.reason==='identity'),'A wrong key cannot displace the authenticated owner');
  second.send({t:'control',method:'setOpt',args:['len','brza']});await guest.wait(x=>x.len==='brza');
  const returned=await add(room,identity(80),'host');
  await returned.wait(x=>x.cloud?.owner);await second.wait(x=>x.reason==='identity');
  returned.send({t:'control',method:'setOpt',args:['len','duga']});await guest.wait(x=>x.len==='duga');
  assert.equal(guest.messages.at(-1).P.filter(p=>p.id==='p81').length,1);
 }finally{for(const c of all)c.close();await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('open room cap persists and lifetime is bounded',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-cap-'));let mf=runtime(persist);
 try{assert.equal(ROOM_TTL,2*60*60*1000);for(let i=0;i<30;i++)await create(mf,true,20+i);await mf.dispose();mf=runtime(persist);
 const r=await mf.dispatchFetch('http://localhost/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity(50),noTv:true})});assert.equal(r.status,429);assert.equal((await r.json()).reason,'capacity');
 assert(controlAllowed('setOpt',['len','brza']));assert(controlAllowed('setOpt',['len','duga']));assert(!controlAllowed('setOpt',['len','short']));assert(!controlAllowed('_score',['p1',99999]));
 }finally{await mf.dispose();await rm(persist,{recursive:true,force:true});}
});
test('canonical game payload rejects padding without removing valid partial answers',async()=>{
 const {gamePayload}=await import('../policy.mjs');
 assert.equal(gamePayload({s:1,r:[0,-1,1,-1],p:1,filler:'x'.repeat(3000)}),null);
 assert.deepEqual(gamePayload({s:1,r:[0,-1,1,-1],p:1}),{s:1,r:[0,-1,1,-1],p:1});
 assert.equal(gamePayload({s:1,x:'a'}),null);assert.equal(gamePayload({s:1,b:100}),null);assert.equal(gamePayload({s:1,y:2}),null);
 assert.equal(gamePayload({k:'krCh',yes:true,filler:'x'.repeat(3000)},true),null);
 assert.deepEqual(gamePayload({k:'krCh',yes:true},true),{k:'krCh',yes:true});
});
test('every game input the phone sends passes the server payload filter',async()=>{
 const {gamePayload}=await import('../policy.mjs');
 // stvarni oblici iz app.js (svitak, procjena, oklada publike nisu prolazili do v204)
 const shapes=[{s:3,i:0,c:2},{s:3,i:1,g:1969},{s:3,i:0,g:4500000000},{s:3,o:'ab12_x-9'},{s:3,o:'bot-2'},{s:3,ok:1},{s:3,r:2},{s:3,r:[1,0,3,2]},{s:3,r:[1,0],p:1},{s:3,r:[1,0],f:1},
  {s:3,v:4},{s:3,v:4,pp:1},{s:3,v:'p7'},{s:3,v:[1,3]},{s:3,p:'dupli'},{s:3,p:'led',t:'p2'},{s:3,p:''},{s:3,c:1,t:4200}];
 for(const x of shapes)assert.deepEqual(gamePayload(x),x,JSON.stringify(x));
 assert.equal(gamePayload({s:3,o:'x'.repeat(41)}),null);assert.equal(gamePayload({s:3,i:'1'}),null);assert.equal(gamePayload({s:3,g:[1]}),null);
 // svako polje koje mobitel šalje kroz sendInput/sendPartial mora biti dopušteno
 const src=await readFile(new URL('../../app.js',import.meta.url),'utf8');const keys=new Set(['s']);
 for(const m of src.matchAll(/send(?:Input|Partial)\((?:Object\.assign\()?\{([^{}]*)\}/g))for(const k of m[1].matchAll(/(?:^|,)\s*([a-z]+)\s*(?=[:,]|$)/g))keys.add(k[1]);
 for(const m of src.matchAll(/\bo\.([a-z]+)\s*=\s*1;\s*sendInput\(o\)/g))keys.add(m[1]);
 assert(keys.has('i')&&keys.has('g')&&keys.has('o')&&keys.has('pp'),[...keys].join());
 for(const k of keys)assert.notEqual(gamePayload({[k]:1}),null,'polje '+k);
});

test('room creation accepts a bounded cross-night history and rejects malformed ones',async()=>{
 const persist=await mkdtemp(join(tmpdir(),'trivia-server-'));const mf=runtime(persist);
 try {
  const post=(n,extra)=>mf.dispatchFetch('http://localhost/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity(n),noTv:true,...extra})});
  const keys=Array.from({length:600},(_,i)=>'q'+(i*7919).toString(36)).join(' ');
  assert.equal((await post(60,{history:keys})).status,200);
  assert.equal((await post(61,{history:''})).status,200);
  assert.equal((await post(62,{history:'Q<script>'})).status,400);
  assert.equal((await post(63,{history:['q1']})).status,400);
  assert.equal((await post(64,{history:'q1 '.repeat(5000)})).status,400);
 } finally { await mf.dispose(); await rm(persist,{recursive:true,force:true}); }
});
