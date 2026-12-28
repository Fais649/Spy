// seats.mjs (live, test-marked): 8 join (umlaut + Arabic), the 9th is refused, one leaves, the 9th gets in, one Nobody-asks round to the reveal.
// Browsers this script opens: 9. The lab must never run more than 3 at once (Fais, 2026-12-28): raise MAX_BROWSERS only on a machine with room.
if(9>+(process.env.MAX_BROWSERS||3)){console.error('seats.mjs opens 9 browsers, MAX_BROWSERS is '+(process.env.MAX_BROWSERS||3)+': not started');process.exit(2)}

import {createRequire} from 'module';const r=createRequire('/m/x.js');const {chromium,webkit,devices}=r('playwright-core');
const BASE=process.env.BASE, TOKEN=process.env.TOKEN||'';
const T=Date.now(),log=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1).padStart(6),...a);
const problems=[];const bad=m=>{problems.push(m);log('PROBLEM',m)};
const init=t=>{window.RTCPeerConnection=undefined;try{localStorage.setItem('spyFakeAi','1');if(t)localStorage.setItem('spyTestToken',t)}catch{}};
const cb=await chromium.launch({args:['--no-sandbox']}), wb=await webkit.launch();
async function mk(kind,name){const c=await (kind==='desk'?cb:wb).newContext(kind==='desk'?{viewport:{width:1280,height:900}}:{...devices['iPhone 13']});
 await c.addInitScript(init,TOKEN);const p=await c.newPage();p._n=name;p.on('pageerror',e=>bad(name+' pageerror '+e.message.slice(0,150)));
 p.on('response',x=>x.status()>=400&&x.status()!==409&&log(name,'HTTP',x.status(),x.url().replace(BASE,'')));return p}
const txt=async p=>(await p.innerText('main').catch(()=>'-')).replace(/\s+/g,' ').slice(0,260);
async function enterRoom(p,code,name){await p.goto(BASE+'/rooms/'+code);await p.getByLabel('Your name').fill(name);await p.getByRole('button',{name:'Enter the room'}).click()}
async function until(fn,ms,what){const t0=Date.now();while(Date.now()-t0<ms){try{const v=await fn();if(v)return v}catch{}await new Promise(r=>setTimeout(r,300))}throw new Error('timeout: '+what)}
const H=await mk('desk','Host');await H.goto(BASE+'/');await H.click('text=New room');await H.waitForURL(/\/rooms\//);const code=H.url().split('/').pop();
await H.getByLabel('Your name').fill('Host');await H.getByRole('button',{name:'Enter the room'}).click();console.log('ROOM',code);
const names=['Jürgen','ليلى','Cleo','Dan','Eve','Finn','Gus'];const P=[];
for(const n of names){const p=await mk('phone',n);await enterRoom(p,code,n);P.push(p);await p.waitForTimeout(400)}
await H.waitForTimeout(4000);const hostView=await txt(H);log('host sees:',hostView.slice(0,160));
for(const n of ['Host',...names])if(!hostView.includes(n))bad('host does not see '+n);
for(const p of P.slice(0,2)){const t=await txt(p);if(/full/i.test(t))bad(p._n+' refused: '+t)}
const ida=await mk('phone','Ida');await enterRoom(ida,code,'Ida');
const full=await until(async()=>{const t=await txt(ida);return /This room is full/.test(t)&&t},20000,'ida refused').catch(async()=>{bad('9th not refused: '+await txt(ida));return null});
log('ninth:',full?.slice(0,140));await ida.screenshot({path:'/out/live-full-phone.png'});
const finn=P[5];log('Finn leaves');await finn.close({runBeforeUnload:true});P.splice(5,1);
const t0=Date.now();
await until(async()=>{if(await ida.getByLabel('Your name').isVisible().catch(()=>false)){await ida.getByLabel('Your name').fill('Ida');await ida.getByRole('button',{name:'Enter the room'}).click()}const t=await txt(ida);return !/full/i.test(t)&&/Host/.test(t)&&t},60000,'ida in').then(t=>log('Ida in after',((Date.now()-t0)/1000).toFixed(1),'s:',t.slice(0,120))).catch(async()=>bad('Ida did not get in: '+await txt(ida)));
P.push(ida);const all=[H,...P];
await until(async()=>(await H.getByRole('button',{name:/^Nobody asks/}).getAttribute('aria-disabled'))!=='true',20000,'mode');await H.getByRole('button',{name:/^Nobody asks/}).click();
const start=H.getByRole('button',{name:/^Start the round/});await until(async()=>(await start.getAttribute('aria-disabled'))!=='true',30000,'start');await start.click();
await Promise.all(all.map(p=>p.getByPlaceholder(/^Your answer/).waitFor({timeout:30000}).catch(async()=>bad(p._n+' no answer field: '+await txt(p)))));
const said={Host:'tea and toast',Jürgen:'Spaziergänge im Regen, ehrlich gesagt',ليلى:'القهوة في الصباح الباكر',Cleo:'a quiet walk outside',Dan:'my old blue bike',Eve:'singing loudly alone',Gus:'reading in the bath',Ida:'cold pizza for breakfast'};
for(const p of all){await p.getByPlaceholder(/^Your answer/).fill(said[p._n]).catch(()=>{});await p.getByRole('button',{name:'Send answer'}).click({timeout:3000}).catch(()=>{})}
await Promise.all(all.map(p=>p.locator('text=Which one is the AI?').waitFor({timeout:120000}).catch(async()=>bad(p._n+' no vote: '+await txt(p)))));
const pre=await P[0].locator('ul.answers').innerText().catch(()=>'');const leak=Object.keys(said).filter(n=>n!=='Host'&&pre.includes(n));log('voting list:',pre.replace(/\s+/g,' ').slice(0,200));if(leak.length)bad('names before the reveal: '+leak);
const orders=await Promise.all(all.map(p=>p.locator('ul.answers .ans').evaluateAll(es=>es.map(e=>e.innerText.trim()).join('|'))));if(new Set(orders).size>1)bad('order differs');
for(const [i,p] of all.entries()){try{const b=p.locator('button.ans:not([disabled])');const n=await b.count();await b.nth(i%n).click();await p.getByRole('button',{name:'This one is the AI'}).click()}catch(e){bad(p._n+' could not vote')}}
await Promise.all(all.map(p=>p.locator('ul.answers.reveal').waitFor({timeout:60000}).catch(async()=>bad(p._n+' no reveal: '+await txt(p)))));
const jp=P[0];await jp.waitForTimeout(1200);await jp.screenshot({path:'/out/live-reveal-middle-phone.png',fullPage:true});await jp.waitForTimeout(3500);await jp.screenshot({path:'/out/live-reveal-phone.png',fullPage:true});
log('reveal on Jürgen:',(await txt(jp)).slice(0,260));
log('PROBLEMS',problems.length?'\n - '+problems.join('\n - '):'none');process.exit(0)
