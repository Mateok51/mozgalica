// Prijestolje i ploča na mobitelu: stanja iz pravog motora (botovi), prikazana u pregledniku.
const {chromium}=require('playwright'),fs=require('fs'),crypto=require('crypto'),path=require('path'),vm=require('node:vm');
const root=path.join(__dirname,'..');let html=require('./page-source.cjs');
html=html.replace('  setInterval(tick, 100);','  setInterval(tick, 100); window.T={show:d=>{mode="player";applyState(d)}};');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.trim());(html.split('</head>')[0].match(/sha256-[A-Za-z0-9+/=]+/g)||[]).forEach((h,i)=>html=html.replace(h,'sha256-'+crypto.createHash('sha256').update(scripts[i]).digest('base64')));
function states(){let clock=1e6,id=0;const jobs=new Map();
 const sb=vm.createContext({console,crypto:require('node:crypto').webcrypto,Date:class extends Date{static now(){return clock}},setTimeout(fn,ms){const k=++id;jobs.set(k,{fn,at:clock+Math.max(0,ms)});return k},clearTimeout(k){jobs.delete(k)}});
 vm.runInContext(require('./engine-source.cjs')+'\nthis.recover=createRecoverableGame',sb);
 const g=sb.recover({code:'TEST',noTv:true});g.addPlayer('one','Mateo',9,false,true);g.setBots(4);g.setOpt('end','throne');g.setOpt('len','short');g.start();
 const out={};let c=0;
 while(g.view().ph!=='final'&&c++<6000){const v=g.view(),key=v.ph+(v.mo&&v.mo.a&&v.mo.a.length?'+mo':'');if(!out[key])out[key]=Object.assign(JSON.parse(JSON.stringify(v)),{pv:g.priv('one')});
  const n=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];if(!n)break;jobs.delete(n[0]);clock=n[1].at;n[1].fn();}
 out.final=Object.assign(JSON.parse(JSON.stringify(g.view())),{pv:g.priv('one')});g.stop();return out;}
(async()=>{const S=states();for(const k of ['tstart','tbet','reveal+mo','final'])if(!S[k])throw Error('Engine did not reach '+k);
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});const errors=[];
try{const p=await b.newPage({viewport:{width:410,height:888}});p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>localStorage.setItem('mz_pid','one'));
await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='game.test')return r.abort();const f=path.join(root,u.pathname.slice(1));return u.pathname==='/'?r.fulfill({body:html,contentType:'text/html'}):fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f)}):r.abort()});
await p.goto('http://game.test/');
// Natrag u glavni izbornik ima isti ulazak kao podizbornik
await p.locator('#play').click();await p.locator('#homeBack').click();if(!(await p.locator('.home-actions.home-anim').count()))throw Error('Back to the main menu has no entry animation');
const show=async(k,ms)=>{const d=structuredClone(S[k]);d.ms=ms==null?d.dur:ms;await p.evaluate(d=>T.show(d),d);await p.waitForTimeout(3200);};
await show('tstart');if(await p.locator('.th-steps li').count()!==3||!(await p.locator('.th-goal').innerText()).startsWith('Cilj:'))throw Error('Throne intro lacks its goal and steps');
await show('tbet');const planks=await p.locator('.risk-c').evaluateAll(a=>a.map(e=>getComputedStyle(e).borderImageSource));if(planks.length!==4||!planks.every(s=>/ans2-/.test(s)))throw Error('Stake choices are not answer planks '+planks);
await show('reveal+mo',300);const mo=S['reveal+mo'].mo;
if(await p.locator('#app .tdl').count())throw Error('Phone still shows the large commentary card');
const rival=/^RIVAL/.test(mo.k)&&!mo.a.includes('one');
if(rival){if(await p.locator('.mob, #app .tdl').count())throw Error('Rivalry between other players is shown to this player');}
else{if(await p.locator('.mboard .rank-row[data-id="'+mo.a[0]+'"] .mob').count()!==1)throw Error('Commentary badge missing in the row of '+mo.a[0]+' '+JSON.stringify(mo));
await p.locator('.mob').first().click();await p.waitForTimeout(100);if(!(await p.locator('#moNotice').innerText()).includes(mo.s))throw Error('Tapping the badge does not show the full line');}
await show('final');const fin=await p.evaluate(()=>{const m=document.querySelector('.winscr .mboard');return{scroll:m.classList.contains('mb-scroll'),rows:m.querySelectorAll('.rank-row').length,sec:document.querySelectorAll('.win-row .btn').length};});
if(await p.locator('.winscr .win-kl').count())throw Error('Phone winner screen still shows the innkeeper line');
if(fin.scroll||fin.rows!==5||fin.sec!==2)throw Error('Final ranking is not fully visible '+JSON.stringify(fin));
if(errors.length)throw Error(errors.join(';'));console.log('Throne UI: intro goal, stake planks, commentary badge (rivalry only for rivals), full final ranking without innkeeper line, back animation');}
finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
