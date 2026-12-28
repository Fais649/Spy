'use strict';
// Stands in for the server on this page: made-up players, a scripted round, and just enough of the rules to try the cards.
// The real rules are config/cards.php and app/Game/Cards; the shapes here are those of resources/js/spy/cards.ts.
(function () {
    const { RM } = SpyDots, { PALETTES, orb } = SpyOrb, Card = SpyCard, $ = (s) => document.querySelector(s);
    const INFO = {
        peek: ['Peek', 1, 'See one answer before you write.'], second: ['Second guess', 1, 'See the votes, change yours once.'],
        shield: ['Shield', 1, 'Works from your hand: stops a card played on you.'], double: ['Double or nothing', 2, 'Right: 2 points. Wrong: lose 1.'],
        gag: ['Gag', 2, 'They answer in at most 3 words.', 1], pickpocket: ['Pickpocket', 2, 'Take a random card from them.', 1],
        swap: ['Swap', 3, 'See their answer. Then your two answers may change names.', 1], mirror: ['Mirror', 3, 'Works from your hand: a card played on you hits its player.', 1],
        disguise: ['Disguise', 4, "Your answer is the AI's answer."], frame: ['Frame', 4, 'Votes on their answer score for you.', 1],
    };
    for (const k in INFO) { const [name, cost, text, rare] = INFO[k]; INFO[k] = { name, cost, text, rare: !!rare }; }
    const AIMED = ['peek', 'gag', 'pickpocket', 'swap', 'frame'], ATTACKS = ['gag', 'pickpocket', 'swap', 'frame'], AUTO = ['shield', 'mirror'];
    // The ink on an orb: dark on the light palettes, white on the night one. The ring: the same colours once round.
    const person = (id, name, pal, angle, seed) => { const c = PALETTES[pal]; return { id, name, angle, seed, colors: c, ink: pal === 5 ? '#fff' : '#111', ring: `conic-gradient(${c.join(',')},${c[0]})` }; };
    const PEOPLE = [person('you', 'You', 0, 90, 11), person('mira', 'Mira', 1, 210, 23), person('theo', 'Theo', 2, 330, 37), person('juno', 'Juno', 3, 150, 41), person('kai', 'Kai', 4, 30, 59)];

    const ROUNDS = [
        { energy: 4, draw: ['gag'], q: 'Which animal would be the rudest if it could talk?', ai: 'A cat, they already act so superior.', mine: 'Geese, no contest whatsoever',
          said: { mira: 'seagulls, they would insult your chips', theo: 'a llama, it spits already', juno: "my neighbour's chihuahua", kai: 'Pigeons. Pure attitude' },
          done: { mira: 1500, juno: 3600, theo: 15000, kai: 24000 }, plays: [[2300, 'theo', 'gag', 'you'], [4300, 'mira', 'swap', 'juno'], [6200, 'kai', 'pickpocket', 'mira']], holds: { kai: 'shield' }, votes: { mira: 'AI', theo: 'juno', juno: 'you', kai: 'AI' } },
        { energy: 5, draw: ['frame', 'mirror'], q: 'What would you never put in a sandwich?', ai: 'Raw onion, it overpowers everything else.', mine: 'Peanut butter and pickles',
          said: { mira: "my ex's opinions", theo: 'Pineapple. Fight me on this one.', juno: 'gummy bears, learned the hard way', kai: 'anything that is still moving' },
          done: { mira: 1500, juno: 9000, theo: 3500, kai: 20000 }, plays: [[1800, 'mira', 'frame', 'theo'], [3000, 'juno', 'disguise'], [4500, 'kai', 'gag', 'theo'], [5600, 'kai', 'second']], holds: { theo: 'mirror' }, votes: { mira: 'juno', theo: 'AI', juno: 'theo', kai: 'AI' }, from: { kai: 'mira' } },
        { energy: 5, draw: ['double'], q: 'What job would you be terrible at?', ai: 'Air traffic control, far too much pressure.', mine: 'Anything with a cash register',
          said: { mira: 'anything before 9am', theo: 'Librarian, I talk way too much', juno: 'surgeon, I faint at blood', kai: 'Mime. Too much talking' },
          done: { mira: 1500, juno: 4200, theo: 6000, kai: 16000 }, plays: [[2200, 'theo', 'peek', 'mira'], [3200, 'juno', 'double'], [4600, 'mira', 'gag', 'kai'], [6000, 'theo', 'pickpocket', 'you']], holds: { kai: 'shield' }, votes: { mira: 'AI', theo: 'mira', juno: 'AI', kai: 'you' } },
    ];
    const FIRST = ['disguise', 'swap', 'peek'];

    const T = new SpyTable($('#stage'), PEOPLE), P = T.byId, panel = $('#panel');
    let G, R, timers = [], pid = 0;
    const later = (ms, f) => { const r = R; timers.push(setTimeout(() => r === R && f(), ms)); };

    // ---------- What can be played, and on whom ----------
    function rule(card) {
        const k = card.key, i = INFO[k], base = { why: null, automatic: AUTO.includes(k), targets: null };
        if (!R) return base;
        if (G.phase === 'vote' && !['second', 'double'].includes(k) && !base.automatic) return { ...base, why: 'The answers are closed' };
        if (hand.left < i.cost) return { ...base, why: `Needs ${i.cost} energy` };
        if (k === 'peek' && R.sent) return { ...base, why: 'You have written already' };
        if (k === 'disguise' && R.plays.some((p) => p.card === 'disguise')) return { ...base, why: 'Only one Disguise works per round' };
        if (AIMED.includes(k)) {
            base.targets = PEOPLE.slice(1).map((p) => ({ id: p.id, why: R.plays.some((q) => q.by === 'you' && q.target === p.id) ? 'One card on them per round' : (k === 'peek' || k === 'swap') && !R.done.has(p.id) ? 'Has not written yet' : k === 'gag' && R.done.has(p.id) ? 'Has written already' : null }));
            if (base.targets.every((t) => t.why)) base.why = 'Nobody you can pick';
        }
        return base;
    }
    const hand = new SpyHand(T, {
        rule, onchange: (up) => panel.classList.toggle('away', !!up),
        async onplay(card, target) {
            if (card.key === 'swap') {
                const yes = await ask(target);
                write(); if (!yes) return false;
            }
            const p = add('you', card.key, target, card);
            if (card.key === 'peek') { R.peeked = target; setTimeout(write, 900); }
            if (card.key === 'disguise') { setTimeout(write, 700); }
            if (card.key === 'second') { R.second = true; }
            return !!p;
        },
    });
    T.layer.addEventListener('click', (e) => { const el = e.target.closest('.card'); if (!el || G.phase !== 'after') return; const s = G.show.steps.findIndex((q) => q.play.el.el === el || q.met.some((d) => d.el.el === el)); if (s >= 0) reread(s, el); });

    function add(by, card, target = null, el = null) {
        if (card === 'disguise' && R.plays.some((p) => p.card === 'disguise')) return null;
        if (!el) { el = new Card(card, INFO[card], { down: true }); el.own(P[by]); el.el.tabIndex = -1; T.layer.append(el.el); el.at({ ...T.pos(by), rot: 0, k: 0.03 }, 0); void el.el.offsetWidth; el.fill(9); T.put(by, el); T.eye.pulse(Math.cos(P[by].angle / 57.3), Math.sin(P[by].angle / 57.3), 0.8); }
        const p = { id: ++pid, by, card, target, automatic: false, status: 'ok', reason: null, against: null, changed: false, el };
        R.plays.push(p); hand.refresh();
        return p;
    }

    // ---------- The screens ----------
    const html = (h) => { panel.innerHTML = h; layout(); };
    const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    function layout(anim) {
        void anim;
        const h = panel.offsetHeight, reveal = G?.phase === 'reveal' || G?.phase === 'after';
        hand.away = reveal ? 1 : G?.phase === 'vote' && innerHeight < 800 ? 0.36 : 0;
        const stop = reveal ? innerHeight - 10 : hand.top - 4, end = T.layout(52, stop - h - 10, innerWidth >= 720 ? 236 : 186);
        const y = Math.min(end + 8, stop - h);
        panel.style.transform = `translate(-50%,${Math.round(y + Math.max(0, stop - h - y) * 0.3)}px)`;
        hand.floor = Math.min(end - 4, innerHeight * 0.52); hand.layout();
    }
    const quote = (id) => `<p class="line told" style="min-height:0"><span data-orb="${id}">${P[id].name}</span> <span>wrote:</span> <span style="white-space:normal;font-weight:400">${esc(R.Q.said[id])}</span></p>`;
    const orbs = () => panel.querySelectorAll('[data-orb]').forEach((s) => s.prepend(orb(P[s.dataset.orb].colors, P[s.dataset.orb].seed, { still: true })));
    function write() {
        if (G.phase !== 'write') return;
        const worn = R.plays.some((p) => p.by === 'you' && p.card === 'disguise'), old = panel.querySelector('input')?.value;
        html(`<p class="q">${esc(R.Q.q)}</p>${R.peeked ? quote(R.peeked) : ''}${R.gagged ? '<p class="hint" role="status">Somebody gagged you: at most 3 words.</p>' : ''}${worn
            ? '<button class="pill solid" id="send" type="button">The AI answers for you</button>'
            : `<label class="field"><input aria-label="Your answer" placeholder="Your answer" maxlength="80"><button class="circ s solid" id="send" type="button" aria-label="Send answer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 20V5M6 11l6-6 6 6"/></svg></button></label>`}`);
        orbs();
        const i = panel.querySelector('input');
        if (i) { i.value = old ?? R.Q.mine; if (R.gagged) i.value = i.value.split(/\s+/).slice(0, 3).join(' ').replace(/[,.]$/, ''); i.onkeydown = (e) => e.key === 'Enter' && send(); }
        $('#send').onclick = send;
    }
    function ask(target) {
        return new Promise((res) => {
            html(`<p class="q">Change names with ${P[target].name}?</p>${quote(target)}<div class="row"><button class="pill" type="button" data-a="0">Not now</button><button class="pill solid" type="button" data-a="1">Swap names</button></div>`);
            orbs(); panel.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => res(b.dataset.a === '1')));
        });
    }
    function send() {
        if (R.sent || hand.busy) return;
        R.sent = true; R.text = (panel.querySelector('input')?.value || R.Q.mine).trim();
        state('you', 'done'); G.phase = 'vote';
        // Whoever has not played yet does it now.
        timers.forEach(clearTimeout); timers = [];
        for (const e of R.queue.splice(0)) e();
        PEOPLE.forEach((p) => state(p.id, 'done'));
        const worn = R.plays.find((p) => p.card === 'disguise')?.by;
        const all = [...PEOPLE.map((p) => ({ author: p.id, text: p.id === worn ? R.Q.ai : p.id === 'you' ? R.text : R.Q.said[p.id] })), { author: 'AI', text: R.Q.ai }];
        const g = R.plays.filter((p) => p.card === 'gag' && !blocked(p)).map((p) => p.target);
        for (const a of all) if (a.author !== 'you' && a.author !== worn && g.includes(a.author)) a.text = a.text.split(/\s+/).slice(0, 3).join(' ').replace(/[,.]$/, '');
        const at = [3, 0, 5, 1, 4, 2]; R.answers = at.map((n, i) => ({ id: i, ...all[n] }));
        setTimeout(vote, 350);
    }
    const blocked = (p) => R.Q.holds[p.target] && ATTACKS.includes(p.card);
    function vote() {
        html(`<p class="line" id="ask">Which one is the AI?</p><ul class="answers">${R.answers.map((a) => `<li><button class="ans" type="button" data-id="${a.id}"${a.author === 'you' ? ' aria-disabled="true"' : ''}>${esc(a.text)}</button></li>`).join('')}</ul>`);
        hand.refresh();
        panel.querySelectorAll('.ans').forEach((b) => (b.onclick = () => {
            if (b.getAttribute('aria-disabled') || hand.busy || R.closing) return;
            panel.querySelectorAll('.ans').forEach((q) => q.setAttribute('aria-pressed', q === b));
            const first = R.pick; R.pick = +b.dataset.id;
            if (R.second && first === undefined) { R.first = R.pick; $('#ask').textContent = 'The votes are open: keep yours, or tap another.'; votesShown(); return; }
            R.closing = true; setTimeout(reveal, 420);
        }));
    }
    function votesShown() { for (const a of R.answers) { const n = Object.values(R.Q.votes).filter((v) => R.answers.find((q) => q.author === v).id === a.id).length, b = panel.querySelector(`[data-id="${a.id}"]`); if (n) b.insertAdjacentHTML('beforeend', `<b style="margin-left:10px;font:18px/1 var(--font-heading)">${n}</b>`); } }

    // ---------- What the cards did (a small stand-in for app/Game/Cards/Resolver.php) ----------
    function resolve() {
        const slot = (author) => R.answers.find((a) => a.author === author).id, plays = [...R.plays].sort((a, b) => PEOPLE.indexOf(P[a.by]) - PEOPLE.indexOf(P[b.by])), held = { ...R.Q.holds }, own = hand.cards.filter((c) => AUTO.includes(c.key));
        for (const p of [...plays]) {
            if (!ATTACKS.includes(p.card)) continue;
            let d = held[p.target], el = null;
            if (p.target === 'you') { const c = own.find((q) => q.key === 'mirror' && INFO.mirror.cost <= hand.left) || own.find((q) => q.key === 'shield' && INFO.shield.cost <= hand.left); if (c) { own.splice(own.indexOf(c), 1); hand.drop(c); hand.setEnergy(hand.left - c.info.cost); c.own(P.you); c.fill(9); c.turn(false, 1); d = c.key; el = c; } } else delete held[p.target];
            if (!d) continue;
            if (!el) { el = new Card(d, INFO[d], { down: true }); el.own(P[p.target]); el.fill(9); el.el.tabIndex = -1; T.layer.append(el.el); el.at({ ...T.pos(p.target), rot: 0, k: 0.02 }, 0); }
            p.status = d === 'shield' ? 'stopped' : 'bounced';
            plays.push({ id: ++pid, by: p.target, card: d, target: null, automatic: true, status: 'ok', reason: null, against: p.id, changed: false, el });
        }
        const inSwap = new Set(), names = Object.fromEntries(PEOPLE.map((p) => [p.id, p.id])), framed = {};
        for (const p of plays) {
            if (p.card === 'swap' && p.status !== 'stopped') { if (inSwap.has(p.by) || inSwap.has(p.target)) { p.status = 'nothing'; p.reason = 'one of them was swapped already'; } else { inSwap.add(p.by); inSwap.add(p.target); names[p.by] = p.target; names[p.target] = p.by; } }
            if (p.card === 'frame' && p.status !== 'stopped') { const [f, v] = p.status === 'bounced' ? [p.target, p.by] : [p.by, p.target]; if (framed[v]) { p.status = 'nothing'; p.reason = `somebody framed ${P[v].name} first`; } else framed[v] = f; }
            if (p.card === 'second') p.changed = p.by === 'you' ? R.first !== undefined && R.first !== R.pick : !!R.Q.from?.[p.by];
        }
        const votes = [...Object.entries(R.Q.votes).map(([voter, a]) => ({ voter, answer: slot(a), from: R.Q.from?.[voter] && plays.some((p) => p.card === 'second' && p.by === voter) ? slot(R.Q.from[voter]) : undefined })), { voter: 'you', answer: R.pick, from: R.first }];
        const pts = Object.fromEntries(PEOPLE.map((p) => [p.id, 0])), dbl = (id) => plays.some((p) => p.card === 'double' && p.by === id);
        for (const v of votes) {
            const a = R.answers[v.answer];
            if (a.author === 'AI') pts[v.voter] += dbl(v.voter) ? 2 : 1;
            else { if (dbl(v.voter)) pts[v.voter]--; const n = names[a.author], to = framed[n] || n; if (to !== v.voter) pts[to]++; }
        }
        return { plays, answers: R.answers, votes, names, framed, points: pts, disguised: plays.filter((p) => p.card === 'disguise').map((p) => p.by), info: INFO, gagText: '3 words at most', gagTag: '3 words', found: votes.filter((v) => R.answers[v.answer].author === 'AI').length };
    }
    async function reveal() {
        G.show?.close(); G.phase = 'reveal'; hand.lower(); R.result ||= resolve();
        PEOPLE.forEach((p) => state(p.id, 'idle'));
        html('<p class="told" aria-live="polite"><span>All cards on the table.</span></p><ul class="answers reveal"></ul><div class="row" id="end"><button class="pill" type="button" id="skip">Skip</button></div>');
        const show = (G.show = new SpyReveal(T, R.result, { list: panel.querySelector('.answers'), told: panel.querySelector('.told') }));
        layout();
        $('#skip').onclick = () => show.skip();
        await show.run();
        after(show);
    }
    function after(show) {
        G.phase = 'after'; const r = R.result, told = panel.querySelector('.told');
        told.textContent = `${r.found} of ${PEOPLE.length} found the AI. Tap any card.`;
        if (!R.counted) { R.counted = true; R.old = { ...G.score }; for (const p of PEOPLE) G.score[p.id] = Math.max(0, G.score[p.id] + r.points[p.id]); }
        for (const p of PEOPLE) { const n = r.points[p.id]; T.say(p.id, n ? (n > 0 ? `+${n}` : `${n}`) : G.score[p.id]); setTimeout(() => G.phase === 'after' && T.say(p.id, G.score[p.id]), 1500); }
        document.body.classList.remove('scores-off');
        $('#end').innerHTML = '<button class="pill" type="button" id="again">Watch again</button><button class="pill solid" type="button" id="next">Next round</button>';
        $('#again').onclick = again; $('#next').onclick = () => round(G.n + 1);
        void show; for (const id in T.down) T.down[id].forEach((c) => (c.el.tabIndex = 0));
    }
    function reread(i, el) {
        const show = G.show, s = show.steps[i], c = [s.play, ...s.met].map((d) => d.el).find((q) => q.el === el);
        SpyReveal.write(panel.querySelector('.told'), SpyReveal.sentence(s, R.result, 'you'), T, 'you');
        const was = G.big; if (was) { was.c.z(5).at(was.pos, 260); G.big = null; }
        if (was?.c === c) return;
        G.big = { c, pos: { ...c.pos } }; c.z(40).at({ ...T.eyePos(), rot: 0, k: Math.min(T.show * 1.35, (T.cy - 8) / 168) }, 280); c.front.live(true);
    }
    function again() {
        G.big = null; document.body.classList.add('scores-off');
        for (const p of R.result.plays) p.el.el.classList.remove('gone');
        const all = R.result.plays; T.down = {};
        for (const p of all) { p.el.front.live(false); if (p.automatic) { p.el.turn(false, 200); p.el.at({ ...T.pos(p.by), rot: 0, k: 0.02 }, 250); } else { p.el.turn(false, 200); T.put(p.by, p.el, 250); } }
        setTimeout(reveal, 350);
    }

    // ---------- Rounds ----------
    const state = (id, s) => { T.seats[id].firstChild.dataset.state = s; if (s === 'done') R.done.add(id); };
    function round(n) {
        timers.forEach(clearTimeout); timers = [];
        document.body.classList.add('scores-off'); T.clear(); G.big = null; G.n = n; G.phase = 'write';
        R = { Q: ROUNDS[(n - 1) % ROUNDS.length], plays: [], done: new Set(), queue: [] };
        const Q = R.Q, mine = R;
        $('#round').textContent = `Round ${n + 2}`;
        for (const p of PEOPLE) state(p.id, p.id === 'you' ? 'idle' : 'typing');
        write();
        for (const id in Q.done) later(Q.done[id], () => { state(id, 'done'); hand.refresh(); if (hand.up && hand.stay) hand.raise(hand.up, true); T.eye.pulse(Math.cos(P[id].angle / 57.3), Math.sin(P[id].angle / 57.3), 0.6); });
        for (const [ms, by, card, target] of Q.plays) {
            const go = () => { if (R !== mine) return; add(by, card, target); if (target === 'you') { navigator.vibrate?.(30); T.hit('you'); if (card === 'gag' && !hand.cards.some((c) => AUTO.includes(c.key))) { R.gagged = true; write(); } } };
            R.queue.push(go); later(ms, () => { const i = R.queue.indexOf(go); if (i >= 0) { R.queue.splice(i, 1); go(); } });
        }
        deal(n === 1 ? [...FIRST, ...Q.draw] : Q.draw.length > 1 ? null : Q.draw, Q);
        if (Q.draw.length > 1) choose(Q.draw, Q);
    }
    function deal(keys, Q) {
        hand.setEnergy(0, Q.energy);
        void hand.energyEl.offsetWidth; hand.setEnergy(Q.energy, Q.energy, 60);
        if (!keys) return;
        while (hand.cards.length + keys.length > 4) { const c = hand.cards[0]; hand.drop(c); c.at({ y: innerHeight + 260 }, 300); setTimeout(() => c.remove(), 320); }
        T.eye.pulse(0, 0, 1);
        keys.forEach((k, i) => hand.add(new Card(k, INFO[k], { down: true }), { from: { ...T.eyePos(), rot: 0, k: 0.06 }, ms: 440, delay: 60 + i * 80 }));
    }
    /** Last place draws two and keeps one. */
    function choose(keys, Q) {
        const k = Math.min(0.68, (innerWidth - 50) / 2 / 240, (innerHeight - hand.shows - 380) / 336);
        G.phase = 'choose'; html(`<p class="q">Last place draws two.</p><p class="line">Keep one.</p><div style="height:${336 * k + 10}px"></div>`); panel.classList.remove('away');
        const y = new DOMMatrix(panel.style.transform.replace('-50%', '0px')).f + panel.offsetHeight - 168 * k - 5;
        const two = keys.map((key, i) => {
            const c = new Card(key, INFO[key], { down: true }); T.layer.append(c.el); c.hot(true).z(45).at({ ...T.eyePos(), rot: 0, k: 0.06 }, 0); void c.el.offsetWidth;
            setTimeout(() => { c.at({ x: innerWidth / 2 + (i ? 1 : -1) * (120 * k + 7), y, rot: i ? 2 : -2, k }, 420); c.turn(true, 420); c.can(true); }, 60 + i * 90);
            c.el.onclick = () => {
                if (G.phase !== 'choose') return; G.phase = 'write';
                const other = two.find((q) => q !== c); other.turn(false, 200); other.at({ ...T.eyePos(), k: 0.04 }, 320); setTimeout(() => other.remove(), 330);
                while (hand.cards.length > 3) { const d = hand.cards[0]; hand.drop(d); d.at({ y: innerHeight + 260 }, 300); setTimeout(() => d.remove(), 320); }
                c.el.onclick = null; hand.add(c); write();
            };
            return c;
        });
        void Q;
    }

    // ---------- All ten, and light or dark ----------
    const all = $('#all'), grid = all.querySelector('.grid'), whoEl = all.querySelector('.who');
    let ten = null, tenBy = null;
    function gallery() {
        if (!ten) {
            const seen = new IntersectionObserver((es) => es.forEach((e) => { const c = ten.find((q) => q.el.parentNode === e.target); if (c) c.front.live(e.isIntersecting); }));
            ten = Object.keys(INFO).map((k) => {
                const cell = document.createElement('div'), c = new Card(k, INFO[k]); cell.className = 'cell'; cell.append(c.el); grid.append(cell);
                c.el.style.touchAction = 'pan-y'; c.el.onclick = () => c.turn(c.isDown, 520);
                c.el.onpointermove = (e) => { if (e.pointerType !== 'mouse' || RM.matches || c.isDown) return; const r = cell.getBoundingClientRect(); c.tilt(-((e.clientY - r.y) / r.height - 0.5) * 16, ((e.clientX - r.x) / r.width - 0.5) * 20); };
                c.el.onpointerleave = () => c.tilt(0, 0); return c;
            });
            ten.forEach((c) => seen.observe(c.el.parentNode));
            whoEl.innerHTML = '<button type="button" aria-pressed="true" aria-label="Black and white"><span class="bw"></span></button>';
            PEOPLE.forEach((p) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Played by ${p.name}`); b.append(orb(p.colors, p.seed)); whoEl.append(b); });
            [...whoEl.children].forEach((b, i) => (b.onclick = () => { [...whoEl.children].forEach((q) => q.setAttribute('aria-pressed', q === b)); tenBy = i ? PEOPLE[i - 1] : null; ten.forEach((c, n) => setTimeout(() => { c.own(tenBy); c.fill(tenBy ? 9 : 0); }, n * 35)); }));
        }
        sizeTen();
    }
    function sizeTen() { if (!ten) return; const w = Math.min(innerWidth - 26, 1280), n = innerWidth >= 1100 ? 5 : innerWidth >= 700 ? 3 : 2, g = Math.min(240, Math.floor((w - 13 * (n - 1)) / n)); all.style.setProperty('--gw', g + 'px'); ten.forEach((c) => c.at({ x: g / 2, y: g * 0.7, rot: 0, k: g / 240 }, 0)); }
    const show = (on) => { if (on) gallery(); all.classList.toggle('on', on); all.inert = !on; if (on) all.querySelector('button').focus({ preventScroll: true }); };
    $('#open').onclick = () => show(true); $('#close').onclick = () => show(false);
    function theme(dark) { if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme; T.ink(); Card.repaint(); G?.show?.noise?.paint(dark ? '#f4f4f4' : '#111', 'transparent'); }
    document.querySelectorAll('.flip').forEach((b) => (b.onclick = () => theme(!document.documentElement.dataset.theme)));

    addEventListener('resize', () => { T.fx.size(); layout(); sizeTen(); });
    const q = new URLSearchParams(location.search), wants = q.get('theme');
    theme(wants ? wants === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
    G = { n: 1, score: { you: 3, mira: 5, theo: 4, juno: 6, kai: 4 } };
    document.fonts.ready.then(() => { round(+q.get('round') || 1); if (location.hash === '#ten') show(true); });
    window.spy = { T, hand, G, get R() { return R; }, round, send, reveal, INFO, PEOPLE, show, theme };
})();
