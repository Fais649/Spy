// fly.mjs: reveal with 8 players and long answers: votes fly up (to the top answer) and down (to the bottom one).
// The animation is paused at fixed times; at each flying orb's centre the topmost element must be that orb.
// Browsers this script opens: 8. The lab must never run more than 3 at once (Fais, 2026-12-28): raise MAX_BROWSERS only on a machine with room.
if(8>+(process.env.MAX_BROWSERS||3)){console.error('fly.mjs opens 8 browsers, MAX_BROWSERS is '+(process.env.MAX_BROWSERS||3)+': not started');process.exit(2)}

import {createRequire} from 'module';const r=createRequire('/m/x.js');const {chromium,webkit,devices}=r('playwright-core');
const BASE=process.env.BASE||'http://spy-test', SHOTS=process.env.SHOTS!=='0';
const T=Date.now(),log=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1).padStart(6),...a);
const problems=[];const bad=m=>{problems.push(m);log('PROBLEM',m)};
const init=()=>{window.RTCPeerConnection=undefined;try{localStorage.setItem('spyFakeAi','1')}catch{}};
const cb=await chromium.launch({args:['--no-sandbox']}), wb=await webkit.launch();
async function mk(kind,name,tall){const c=await (kind==='desk'?cb:wb).newContext(kind==='desk'?{viewport:{width:1280,height:1000}}:{...devices['iPhone 13'],...(tall?{viewport:{width:390,height:1400}}:{})});
 await c.addInitScript(init);const p=await c.newPage();p._n=name;p.on('pageerror',e=>bad(name+' pageerror '+e.message.slice(0,150)));return p}
async function enterRoom(p,code,name){await p.goto(BASE+'/rooms/'+code);await p.getByLabel('Your name').fill(name);await p.getByRole('button',{name:'Enter the room'}).click()}
async function until(fn,ms,what){const t0=Date.now();while(Date.now()-t0<ms){try{const v=await fn();if(v)return v}catch{}await new Promise(r=>setTimeout(r,250))}throw new Error('timeout: '+what)}
const LONG=['honestly I would probably spend the whole afternoon reorganising my grandmother\'s old spice drawer by colour','a small wooden boat that leaks a little but still gets me across the lake every summer morning','pretending to understand modern jazz while nodding slowly at the right moments and hoping nobody asks','the smell of wet pavement after a long hot day in the city when everyone opens their windows','arguing with the satnav about which roundabout exit is the correct one and losing every single time','learning to juggle three oranges in the kitchen until one finally rolls under the fridge forever','writing postcards to friends from places I have never actually visited just to see their faces'];
const H=await mk('desk','Host');await H.goto(BASE+'/');await H.click('text=New room');await H.waitForURL(/\/rooms\//);const code=H.url().split('/').pop();
await H.getByLabel('Your name').fill('Host');await H.getByRole('button',{name:'Enter the room'}).click();
const names=['Ana','Ben','Cleo','Dan','Eve','Finn','Gus'];const P=[];
for(const n of names){const p=await mk('phone',n,n==='Ana');await enterRoom(p,code,n);P.push(p)}
const all=[H,...P];log('room',code,'players',all.length);
await until(async()=>(await H.getByRole('button',{name:/^Nobody asks/}).getAttribute('aria-disabled'))!=='true',30000,'mode');
await H.getByRole('button',{name:/^Nobody asks/}).click();
const start=H.getByRole('button',{name:/^Start the round/});await until(async()=>(await start.getAttribute('aria-disabled'))!=='true',60000,'start');await start.click();
await Promise.all(all.map(p=>p.getByPlaceholder(/^Your answer/).waitFor({timeout:30000})));
for(const [i,p] of all.entries()){await p.getByPlaceholder(/^Your answer/).fill(i===0?'tea':LONG[(i-1)%LONG.length]);await p.getByRole('button',{name:'Send answer'}).click({timeout:3000}).catch(()=>{})}
await Promise.all(all.map(p=>p.locator('text=Which one is the AI?').waitFor({timeout:120000})));log('voting');
// Before the votes: the viewers pause every new animation as soon as it starts (the reveal starts on the result).
for(const p of [H,P[0]])if(process.env.NOFIX)await p.addStyleTag({content:'.answers.flying.named .ans .vote{position:static!important;z-index:auto!important}'});
for(const p of [H,P[0]])await p.evaluate(()=>{const orig=Element.prototype.animate;Element.prototype.animate=function(...a){const an=orig.apply(this,a);if(this.classList?.contains('vote')){an.pause();(window.__fly??=[]).push(an)}return an}});
// First four vote for the top answer (fly up), then four for the bottom one (fly down), one after the other.
const order=[...all.slice(4),...all.slice(0,4)];
for(const [k,p] of order.entries()){const b=p.locator('button.ans:not([disabled])');const n=await b.count();await b.nth(k<4?0:n-1).click();await p.getByRole('button',{name:'This one is the AI'}).click();await p.waitForTimeout(300)}
for(const [p,tag] of [[H,'desktop'],[P[0],'phone']]){
 await until(()=>p.evaluate(()=>(window.__fly?.length??0)>0),20000,tag+' reveal');await p.waitForTimeout(300);
 const total=await p.evaluate(()=>window.__fly[0].effect.getTiming().duration);
 const info=await p.evaluate(()=>[...document.querySelectorAll('ul.answers.reveal .ans')].map(li=>({votes:li.querySelectorAll('.vote').length,top:Math.round(li.getBoundingClientRect().top)})));
 log(tag,'answers (votes@top):',info.map(i=>i.votes+'@'+i.top).join(' '),'duration',total);
 const times={start:400,up:1150,middle:1500,down:2150,end:total};
 for(const [name,t] of Object.entries(times)){
  const res=await p.evaluate(t=>{window.__fly.forEach(a=>a.currentTime=t);const ul=document.querySelector('ul.answers.reveal');const out={flying:0,hidden:[],layer:ul.classList.contains('flying')};
   for(const v of ul.querySelectorAll('.vote')){const tr=getComputedStyle(v).transform;if(tr==='none'||tr==='matrix(1, 0, 0, 1, 0, 0)')continue;out.flying++;const b=v.getBoundingClientRect();const x=b.left+b.width/2,y=b.top+b.height/2;if(y<0||y>innerHeight)continue;const hit=document.elementFromPoint(x,y);if(!out.dbg){const cs=getComputedStyle(v);out.dbg=`pos=${cs.position} z=${cs.zIndex} y=${Math.round(y)} hit=${hit?.tagName}.${hit?.className} named=${ul.classList.contains('named')} votesPos=${getComputedStyle(v.closest('.votes')).position}`}
   if(!(hit&&(v===hit||v.contains(hit)))) out.hidden.push(`${hit?.className||hit?.tagName}`.slice(0,40))}return out},t);
  log(tag,name,'t='+t,'flying',res.flying,'top layer',res.layer,'covered',res.hidden.length,res.dbg,res.hidden.slice(0,3).join(','));
  if(res.hidden.length&&name!=='end')bad(`${tag} ${name}: ${res.hidden.length} orbs covered`);
  if(SHOTS){const f=name==='start'||name==='middle'||name==='end'?`auto-reveal-${name}-${tag}`:`auto-reveal-fly-${name}-${tag}`;await p.screenshot({path:`/out/${f}.png`,fullPage:tag==='desktop'})}
 }
 // Rest state: let the animations finish; the top layer goes away.
 await p.evaluate(()=>window.__fly.forEach(a=>a.finish()));await p.waitForTimeout(300);
 const rest=await p.evaluate(()=>document.querySelector('ul.answers.reveal').classList.contains('flying'));log(tag,'after the end, top layer still on:',rest);if(rest)bad(tag+' top layer stays');
}
log('PROBLEMS',problems.length?'\n - '+problems.join('\n - '):'none');process.exit(0)
