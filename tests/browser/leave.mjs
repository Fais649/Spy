// leave.mjs: Nobody asks, someone leaves during the question phase (before the round is open).
// CASE=host     desktop host (writes the AI) + desktop Comp + 2 phones; host's round request hangs, host closes.
// CASE=hostlate same, but the server opened the round; the host closes before it hears back.
// CASE=hostonly desktop host is the only AI device; the request hangs, host closes (phones only remain).
// CASE=comp     phone host + desktop Comp (writes the AI) + phone; Comp closes while the host's request is held.
// Browsers this script opens: 4. The lab must never run more than 3 at once (Fais, 2026-12-28): raise MAX_BROWSERS only on a machine with room.
if(4>+(process.env.MAX_BROWSERS||3)){console.error('leave.mjs opens 4 browsers, MAX_BROWSERS is '+(process.env.MAX_BROWSERS||3)+': not started');process.exit(2)}

import {createRequire} from 'module';const r=createRequire('/m/x.js');const {chromium,webkit,devices}=r('playwright-core');
const BASE=process.env.BASE||'http://spy-test', CASE=process.env.CASE||'host';
const T=Date.now(),log=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1).padStart(6),...a);
const problems=[];const bad=m=>{problems.push(m);log('PROBLEM',m)};
const init=()=>{window.RTCPeerConnection=undefined;try{localStorage.setItem('spyFakeAi','1')}catch{}};
const cb=await chromium.launch({args:['--no-sandbox']}), wb=await webkit.launch();
async function mk(kind,name){const c=await (kind==='desk'?cb:wb).newContext(kind==='desk'?{viewport:{width:1280,height:900}}:{...devices['iPhone 13']});
 await c.addInitScript(init);c.on('console',m=>/AI answer|error/i.test(m.text())&&log(name,'console',m.text().slice(0,160)));
 const p=await c.newPage();p._n=name;p._c=c;p.on('pageerror',e=>bad(name+' pageerror '+e.message.slice(0,150)));return p}
const txt=async p=>(await p.innerText('main').catch(()=>'-')).replace(/\s+/g,' ').slice(0,200);
async function enterRoom(p,code,name){await p.goto(BASE+'/rooms/'+code);await p.getByLabel('Your name').fill(name);await p.getByRole('button',{name:'Enter the room'}).click()}
async function until(fn,ms,what){const t0=Date.now();while(Date.now()-t0<ms){try{const v=await fn();if(v)return v}catch{}await new Promise(r=>setTimeout(r,250))}throw new Error('timeout: '+what)}

const hostDesk=CASE!=='comp';
const H=await mk(hostDesk?'desk':'phone','Host');await H.goto(BASE+'/');await H.click('text=New room');await H.waitForURL(/\/rooms\//);const code=H.url().split('/').pop();
await H.getByLabel('Your name').fill('Host');await H.getByRole('button',{name:'Enter the room'}).click();
const others=[];
if(CASE!=='hostonly'){const c=await mk('desk','Comp');await enterRoom(c,code,'Comp');others.push(c)}
for(const n of CASE==='comp'?['Ben']:['Ana','Ben']){const p=await mk('phone',n);await enterRoom(p,code,n);others.push(p)}
log('room',code,CASE);
await until(async()=>(await H.getByRole('button',{name:/^Nobody asks/}).getAttribute('aria-disabled'))!=='true',30000,'mode enabled');
await H.getByRole('button',{name:/^Nobody asks/}).click();
const start=H.getByRole('button',{name:/^Start the round/});await until(async()=>(await start.getAttribute('aria-disabled'))!=='true',40000,'start');
if(CASE==='writing'){
 // The host's device writes the AI's answer; its answer request never leaves, then the host closes the tab.
 await H.route(/\/rounds\/\d+\/answers$/,async route=>{const b=route.request().postDataJSON?.()||{};if(b.ai){log('host AI answer held');await new Promise(()=>{})}return route.continue()});
 await start.click();await H.getByPlaceholder(/^Your answer/).waitFor({timeout:30000});await H.waitForTimeout(3000);
 log('closing Host while the AI is writing');await H.context().close();const stay=others,t0=Date.now();
 for(const p of stay){await p.getByPlaceholder(/^Your answer/).fill(`${p._n} says something plain here`).catch(()=>{});await p.getByRole('button',{name:'Send answer'}).click({timeout:3000}).catch(()=>{})}
 const end=await Promise.all(stay.map(p=>until(async()=>{const t=await txt(p);return /Which one is the AI\?/i.test(t)&&t},150000,p._n+' vote').catch(async()=>{bad(`${p._n}: stuck: ${await txt(p)}`);return null})));
 log('vote after',((Date.now()-t0)/1000).toFixed(1),'s on',stay[0]._n+':',end[0]?.slice(0,260));
 if(end[0]&&/No AI answer came/.test(end[0]))bad('no AI answer after the handover');
 log('PROBLEMS',problems.length?'\n - '+problems.join('\n - '):'none');process.exit(0)}
// Hold the host's request that opens the round.
let release;const held=new Promise(r=>release=r);
await H.route(/\/rooms\/[A-Z0-9]+\/rounds$/,async route=>{if(route.request().method()!=='POST')return route.continue();
  if(CASE==='hostlate'){await route.fetch();log('server opened the round, host does not hear it');await new Promise(()=>{})}
  if(CASE==='comp'){await held;return route.continue()}
  await new Promise(()=>{})});
await start.click();await H.waitForTimeout(1500);
const leaver=CASE==='comp'?others.shift():H;
log('closing',leaver._n,'during the question phase:',await txt(others[0]));
await leaver._c.close();
if(CASE==='comp'){await H.waitForTimeout(4000);release();}
const stay=CASE==='comp'?[H,...others]:others;
// Everyone left must get to an answer field (or a clear message) within 30 s, then to the vote or the result.
const t0=Date.now();
const got=await Promise.all(stay.map(p=>p.getByPlaceholder(/^Your answer/).waitFor({timeout:30000}).then(()=>true).catch(async()=>{bad(`${p._n}: no answer field after the leave: ${await txt(p)}`);return false})));
log('answer field after',((Date.now()-t0)/1000).toFixed(1),'s:',got.join(' '),'| on screen:',await txt(stay[0]));
for(const p of stay){await p.getByPlaceholder(/^Your answer/).fill(`${p._n} says something plain here`).catch(()=>{});await p.getByRole('button',{name:'Send answer'}).click({timeout:3000}).catch(()=>{})}
const end=await Promise.all(stay.map(p=>until(async()=>{const t=await txt(p);return /Which one is the AI\?|wins|points|Round \d+ result|The AI wrote|no AI|did not answer/i.test(t)&&t},130000,p._n+' vote').catch(async()=>{bad(`${p._n}: stuck: ${await txt(p)}`);return null})));
log('after answering, on',stay[0]._n+':',end[0]?.slice(0,200));
const vote=await stay[0].locator('button.ans').count().catch(()=>0);log('answers to pick from:',vote, 'AI answer present:', await stay[0].locator('button.ans').allInnerTexts().then(a=>a.join(' / ')).catch(()=>'-'));
if(process.env.WATCH){for(let i=0;i<8;i++){await stay[0].waitForTimeout(15000);log('watch |',await txt(stay[0]),'||',await txt(stay[1]))}}
log('PROBLEMS',problems.length?'\n - '+problems.join('\n - '):'none');process.exit(0)
