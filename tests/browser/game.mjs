// Full games: desktop host (Chromium) + 3 iPhones (WebKit; Cleo with reduced motion), stand-in AI, WebRTC off.
// MODES=auto,one,all (each a game to the win), TARGET (points to win; auto uses it, old modes 3).
// Checks: same answer order on every screen (voting, after a reload, reveal, late joiner), votes on the right answers,
// AI answer black on white, scores equal everywhere, the server's winner, reveal animation (and none with reduced motion).
// Browsers this script opens: 5. The lab must never run more than 3 at once (Fais, 2026-12-28): raise MAX_BROWSERS only on a machine with room.
if(5>+(process.env.MAX_BROWSERS||3)){console.error('game.mjs opens 5 browsers, MAX_BROWSERS is '+(process.env.MAX_BROWSERS||3)+': not started');process.exit(2)}

import {createRequire} from 'module';const r=createRequire('/m/x.js');const {chromium,webkit,devices}=r('playwright-core');
const BASE=process.env.BASE||'http://spy-test', MODES=(process.env.MODES||'auto,one,all').split(','), TARGET=+(process.env.TARGET||3), SHOTS=process.env.SHOTS!=='0', ROUNDS=+(process.env.ROUNDS||12), REAL=process.env.REAL==='1';
const T=Date.now(),log=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1).padStart(6),...a);
const problems=[];const bad=m=>{problems.push(m);log('PROBLEM',m)};
const TOKEN=process.env.TOKEN||'';
const init=(t)=>{window.RTCPeerConnection=undefined;try{localStorage.setItem('spyFakeAi','1');if(t)localStorage.setItem('spyTestToken',t)}catch{}};
const initReal=()=>{try{localStorage.removeItem('spyFakeAi')}catch{}};
const cb=await chromium.launch({args:['--no-sandbox']}), wb=await webkit.launch();
async function mk(kind,name,extra={}){const c=await (kind==='host'?cb:wb).newContext(kind==='host'?{viewport:{width:1280,height:900},...extra}:{...devices['iPhone 13'],...extra});
 await c.addInitScript(REAL&&kind==='host'?initReal:init,TOKEN);
 c.on('console',m=>/AI answer:/.test(m.text())&&log(name,m.text()));
 if(process.env.DEBUG)c.on('console',m=>(m.type()==='error'||m.type()==='warning'||/GameStore|rtc/i.test(m.text()))&&log(name,'console',m.type(),m.text().slice(0,200)));
 if(process.env.DEBUG)c.on('response',r=>r.status()>=400&&log(name,'HTTP',r.status(),r.request().method(),r.url().replace(BASE,'')));
 if(process.env.DEBUG)c.on('requestfailed',r=>log(name,'REQFAIL',r.url().replace(BASE,''),r.failure()?.errorText));
 if(kind==='host'&&REAL)c.on('console',m=>/AiEngine|GameStore|worker|model/i.test(m.text())&&log('host console',m.text().slice(0,160)));
 await c.routeWebSocket(/spy\.punk\.systems/,ws=>{ws.connectToServer(ws.url().replace(/^wss:\/\/spy\.punk\.systems(:443)?/,BASE.replace('http','ws')))});
 const p=await c.newPage();p._n=name;p.on('pageerror',e=>bad(name+' pageerror '+e.message.slice(0,150)));
 p.on('response',x=>x.status()>=400&&x.status()!==409&&log(name,'HTTP',x.status(),x.url()));return p}
const txt=async p=>(await p.innerText('main').catch(()=>'-')).replace(/\s+/g,' ').slice(0,240);
async function enterRoom(p,code,name){await p.goto(BASE+'/rooms/'+code);const i=p.getByLabel('Your name');await i.fill(name);await p.getByRole('button',{name:'Enter the room'}).click()}
async function until(fn,ms,what){const t0=Date.now();while(Date.now()-t0<ms){try{const v=await fn();if(v)return v}catch{}await new Promise(r=>setTimeout(r,250))}throw new Error('timeout: '+what)}
const shot=async(p,f)=>{if(SHOTS)await p.screenshot({path:`/out/${f}.png`,fullPage:true})};
const order=p=>p.locator('ul.answers .ans').evaluateAll(es=>es.map(e=>e.innerText.trim()));
async function scores(p){await p.getByRole('button',{name:'Show scores'}).click().catch(()=>{});await p.waitForTimeout(400);
 const l=await p.locator('[aria-label*=" point"]').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')));return l.map(s=>s.match(/^([^,(]+?)(?: \(you\))?,.*?(\d+) points?/)).filter(Boolean).map(m=>m[1]+'='+m[2]).sort().join(' ')}
const same=(lists,label)=>{const s=new Set(lists.map(l=>JSON.stringify(l)));if(s.size>1)bad(`${label}: order differs: ${lists.map(l=>l.join(' / ')).join('  ||  ')}`);return s.size===1};

async function game(mode){
 log(`=== ${mode}`);
 const target=mode==='auto'?TARGET:3;
 const H=await mk('host','Host');await H.goto(BASE+'/');await H.waitForLoadState('networkidle');await H.click('text=New room');await H.waitForURL(/\/rooms\//);const code=H.url().split('/').pop();
 await H.getByLabel('Your name').fill('Host');await H.getByRole('button',{name:'Enter the room'}).click();
 const P=[];for(const n of ['Ana','Ben','Cleo']){const p=await mk('phone',n,n==='Cleo'?{reducedMotion:'reduce'}:{});await enterRoom(p,code,n);P.push(p)}
 let pages=[H,...P];log('room',code);
 const modeBtn={auto:/^Nobody asks/,one:/^One guesses/,all:/^Everyone guesses/}[mode];
 await until(async()=>(await H.getByRole('button',{name:modeBtn}).getAttribute('aria-disabled'))!=='true',20000,'mode enabled');
 await H.getByRole('button',{name:modeBtn}).click();
 await H.getByRole('button',{name:`First to ${target} points wins`}).click();
 // Every phone sees the host's settings.
 for(const p of P){await until(async()=>(await p.getByRole('button',{name:`First to ${target} points wins`}).getAttribute('aria-pressed'))==='true'&&(await p.getByRole('button',{name:modeBtn}).getAttribute('aria-pressed'))==='true',8000,p._n+' sees settings').catch(()=>bad(`${mode}: ${p._n} does not see the target/mode: ${'' }`))}
 log('lobby phone:',await txt(P[0]));
 if(mode==='auto'){await shot(H,'lobby-settings-desktop');await shot(P[0],'lobby-settings-phone')}
 const start=H.getByRole('button',{name:/^Start the round/});await until(async()=>(await start.getAttribute('aria-disabled'))!=='true',REAL?400000:30000,'start');log('start enabled');await start.click();
 let round=0,over=false,dan=null;
 while(!over&&round<ROUNDS){
  round++;const label=`${mode} R${round}`;log('---',label);
  let asker=null;
  if(mode!=='auto'){asker=await until(async()=>{for(const p of pages)if(await p.getByPlaceholder(/^Your question/).isVisible())return p},25000,label+' asker');
   await asker.getByPlaceholder(/^Your question/).fill(`what would you never say at round ${round}`);await asker.getByRole('button',{name:'Send question'}).click()}
  const answering=pages.filter(p=>p!==asker);
  await Promise.all(answering.map(p=>p.getByPlaceholder(/^Your answer/).waitFor({timeout:20000}).catch(async()=>bad(`${label}: ${p._n} has no answer field: ${await txt(p)}`))));
  const qs=await Promise.all(pages.map(p=>p.locator('p.q').innerText().catch(()=>'?')));if(new Set(qs).size>1)bad(`${label}: question differs: ${qs.join(' | ')}`);log('question:',qs[0]);
  if(round===1){const dots=await answering[0].locator('.words').count();const ph=await answering[0].locator('textarea').getAttribute('placeholder');log('word counter on the phone:',dots?'yes':'no','placeholder:',ph);if(process.env.LIMIT==='1'?!dots:dots)bad(`${label}: word counter ${dots?'shown':'missing'} with LIMIT=${process.env.LIMIT}`)}
  if(mode==='auto'&&round===1)await shot(H,'auto-answering-desktop');
  for(const p of answering){await p.getByPlaceholder(/^Your answer/).fill(`${p._n} says ${['tea and toast always','a quiet walk outside','my old blue bike','singing loudly alone'][answering.indexOf(p)%4]}`)}
  if(mode==='auto'&&round===1)await shot(P[0],'auto-answering-phone');
  await Promise.all(answering.map(p=>p.getByRole('button',{name:'Send answer'}).click({timeout:3000}).catch(()=>{})));
  // Round 2 of auto: Dan joins in the middle (sits out this round, must see the same order).
  if(mode==='auto'&&round===2&&!dan){dan=await mk('phone','Dan');await enterRoom(dan,code,'Dan');pages.push(dan);log('Dan joined')}
  const voters=mode==='one'?[asker]:pages.filter(p=>p!==dan||round>2);
  await Promise.all(voters.map(p=>p.locator('text=Which one is the AI?').waitFor({timeout:REAL?200000:95000}).catch(async()=>bad(`${label}: ${p._n} no vote: ${await txt(p)}`))));
  await H.waitForTimeout(500);
  let lists=await Promise.all(pages.map(order));log('order',lists[0].join(' / '));same(lists,label+' voting');
  if(mode==='auto'&&round===1){await shot(H,'auto-voting-desktop');await shot(P[0],'auto-voting-phone')}
  // Ben reloads during the vote: same order afterwards.
  if(round===1||mode==='auto'){const ben=P[1];await ben.reload();await ben.locator('ul.answers .ans').first().waitFor({timeout:15000}).catch(()=>{});await ben.waitForTimeout(800);const after=await order(ben);same([lists[0],after],label+' after reload');log('Ben after reload same order:',JSON.stringify(after)===JSON.stringify(lists[0]))}
  const picks={};
  await Promise.all(voters.map(async p=>{try{await p.locator('text=Which one is the AI?').waitFor({timeout:15000});const b=p.locator('button.ans:not([disabled])');const n=await b.count();const k=(round+voters.indexOf(p))%n;picks[p._n]=(await b.nth(k).innerText()).trim();await b.nth(k).click();await p.getByRole('button',{name:'This one is the AI'}).click()}catch(e){bad(`${label}: ${p._n} could not guess: ${await txt(p)}`)}}));
  const live=pages;
  const animate=SHOTS&&mode==='auto'&&round===1;
  if(animate){
   // Catch the reveal right when it appears and freeze the animation at its start, middle and end.
   await Promise.all([H,P[0]].map(async(p,i)=>{await p.locator('ul.answers.reveal').waitFor({timeout:30000});await p.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));
    const n=await p.evaluate(()=>document.getAnimations().filter(a=>a.effect?.target?.classList?.contains('vote')).length);log(p._n,'vote animations',n);if(!n)bad(`${p._n}: no reveal animation`);
    const tag=i?'phone':'desktop';const dur=await p.evaluate(()=>Math.max(...document.getAnimations().filter(a=>a.effect?.target?.classList?.contains('vote')).map(a=>a.effect.getComputedTiming().endTime)));
    for(const [f,t] of [['start',0.2],['middle',0.55],['end',1]]){await p.evaluate(t=>document.getAnimations().forEach(a=>{a.currentTime=t}),dur*t);await p.waitForTimeout(150);await shot(p,`auto-reveal-${f}-${tag}`)}
    await p.evaluate(()=>document.getAnimations().forEach(a=>a.play()))}));
   const cleo=P[2];await cleo.locator('ul.answers.reveal').waitFor({timeout:30000});const ca=await cleo.evaluate(()=>document.getAnimations().filter(a=>a.effect?.target?.classList?.contains('vote')).length);log('Cleo (reduced motion) vote animations:',ca);if(ca)bad('reduced motion still animates');
  }
  await Promise.all(live.map(p=>p.locator('ul.answers.reveal').waitFor({timeout:30000}).catch(async()=>bad(`${label}: ${p._n} no result: ${await txt(p)}`))));
  await H.waitForTimeout(2500);
  const rl=await Promise.all(live.map(order));same(rl,label+' reveal');same([lists[0],rl[0]],label+' voting vs reveal');
  // The AI's answer: black on white like the others, marked by its orb only.
  for(const p of [H,P[0]]){const st=await p.locator('ul.answers.reveal li.ai').evaluate(e=>{const c=getComputedStyle(e);return c.backgroundColor+' '+c.color}).catch(()=>'none');if(!/rgb\(255, 255, 255\) rgb\(17, 17, 17\)/.test(st))bad(`${label}: AI answer not black on white on ${p._n}: ${st}`);if(!(await p.locator('ul.answers.reveal li.ai .orb.ai').count()))bad(`${label}: no AI orb on ${p._n}`)}
  // Each vote orb sits on the answer its voter picked (checked on the host's screen).
  for(const [who,text] of Object.entries(picks)){const where=await H.locator('ul.answers.reveal li').filter({has:H.locator(`[aria-label="${who==='Host'?'You':who} picked this"]`)}).innerText().catch(()=>'');if(!where.includes(text))bad(`${label}: ${who}'s orb not on "${text}" (found on "${where}")`)}
  // A late arrival after the close (Eve) sees the end state at once, in the same order.
  if(mode==='auto'&&round===1){const eve=await mk('phone','Eve');await enterRoom(eve,code,'Eve');await eve.locator('ul.answers.reveal').waitFor({timeout:15000}).then(async()=>{const o=await order(eve);same([rl[0],o],label+' late arrival');const n=await eve.evaluate(()=>document.getAnimations().filter(a=>a.effect?.target?.classList?.contains('vote')).length);log('Eve (late) vote animations:',n,'order same');if(n)bad('late arrival animates')}).catch(async()=>log('Eve did not get the result screen (joined after close):',await txt(eve)));await eve.context().close()}
  const sc=await Promise.all(live.map(scores));log('scores',sc.map((s,i)=>live[i]._n+': '+s).join(' | '));
  if(new Set(sc).size>1)bad(`${label}: scores differ: ${sc.join(' / ')}`);
  const max=Math.max(...sc[0].split(' ').map(x=>+x.split('=')[1]||0));
  if(round>=ROUNDS&&max<target)break;
  const nb=H.getByRole('button',{name:'Next round'});await nb.waitFor({timeout:8000});await nb.click();
  over=await H.locator('h2',{hasText:/win/}).waitFor({timeout:3000}).then(()=>true,()=>false);
  if(over){if(max<target)bad(`${label}: game over below the target (${max} < ${target})`);
   const t=await Promise.all(live.map(p=>p.locator('h2').innerText().catch(()=>'?')));log('GAME OVER:',t.join(' | '));
   for(const p of live)await p.locator('h2',{hasText:/win/}).waitFor({timeout:8000}).catch(async()=>bad(`${p._n} not at game over: ${await txt(p)}`));
   if(mode==='auto')await shot(H,'auto-game-over-desktop');
  } else if(max>=target)bad(`${label}: ${max} points reached ${target} but no game over`);
 }
 if(!over&&round<ROUNDS)bad(`${mode}: no winner after ${round} rounds`);
 for(const p of pages)await p.context().close();
}
try{for(const m of MODES)await game(m)}catch(e){bad('FAIL '+e.message.slice(0,300))}
await cb.close();await wb.close();
log('PROBLEMS',problems.length?'\n - '+problems.join('\n - '):'none');
