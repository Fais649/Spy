// stats.mjs: the /stats page: refuses without the password, shows the numbers, phone + desktop shots, brake on wrong tries.
// Browsers this script opens: 2. The lab must never run more than 3 at once (Fais, 2026-12-28): raise MAX_BROWSERS only on a machine with room.
if(2>+(process.env.MAX_BROWSERS||3)){console.error('stats.mjs opens 2 browsers, MAX_BROWSERS is '+(process.env.MAX_BROWSERS||3)+': not started');process.exit(2)}

import { chromium, webkit } from '/m/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://spy-test', PASS = process.env.PASS;
const out = (...a) => console.log(...a);
for (const [name, eng, opts] of [['desktop', chromium, { viewport: { width: 1280, height: 900 } }], ['phone', webkit, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
  const b = await eng.launch(); const c = await b.newContext(opts); const p = await c.newPage();
  const data = await (await c.request.get(BASE + '/stats', { headers: { 'X-Inertia': 'true', 'X-Inertia-Version': '' } })).text();
  out(name, 'without password: component', (data.match(/"component":"([^"]+)"/) || [])[1], 'has data:', /"questions"|"total"/.test(data));
  await p.goto(BASE + '/stats'); await p.screenshot({ path: `/out/stats-login-${name}.png`, fullPage: true });
  if (name === 'desktop') { await p.getByLabel('Password').fill('wrong'); await p.getByRole('button', { name: 'Open the stats' }).click(); await p.waitForTimeout(800); out('wrong password says:', await p.locator('.err').innerText().catch(() => 'nothing')); }
  await p.getByLabel('Password').fill(PASS); await p.getByRole('button', { name: 'Open the stats' }).click(); await p.locator('.stats .big').waitFor();
  out(name, 'total:', await p.locator('.stats .box').first().innerText().then(t => t.replace(/\s+/g, ' ')));
  out(name, 'first questions:', (await p.locator('.qs summary').allInnerTexts()).slice(0, 3).map(t => t.replace(/\s+/g, ' ')).join(' || '));
  await p.locator('.qs details').first().click(); await p.waitForTimeout(300);
  const w = await p.evaluate(() => document.documentElement.scrollWidth); out(name, 'page width', w, 'of', opts.viewport.width);
  await p.screenshot({ path: `/out/stats-${name}.png`, fullPage: true });
  await p.getByRole('button', { name: 'Caught least' }).click(); out(name, 'least first:', (await p.locator('.qs summary b').first().innerText().catch(() => '-')));
  await b.close();
}
// The brake: 5 tries a minute per address.
const b = await chromium.launch(); const c = await b.newContext(); const codes = [];
for (let i = 0; i < 7; i++) { const p = await c.newPage(); await p.goto(BASE + '/stats'); const r = p.waitForResponse(r => r.url().endsWith('/stats/login')); await p.getByLabel('Password').fill('nope' + i); await p.getByRole('button', { name: 'Open the stats' }).click(); codes.push((await r).status()); await p.close(); }
out('login answers to 7 wrong tries:', codes.join(' ')); await b.close();
