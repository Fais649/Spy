'use strict';
// The show of the round: every played card goes to the eye, opens, and does what it does to the answers below.
// All together under 6 seconds; skip() jumps to the end. Input is the result as the server sends it (CardResult in cards.ts).
(function (root) {
    const { RM, clamp, Dots } = root.SpyDots, { orb } = root.SpyOrb, Card = root.SpyCard;
    const ORDER = ['peek', 'gag', 'disguise', 'swap', 'frame', 'second', 'double', 'pickpocket'];
    const TOTAL = 5500;

    /** One step for each card, in the order they act. A Shield or Mirror belongs to the card it met. */
    function stepsOf(r) {
        const out = [];
        for (const key of ORDER) for (const p of r.plays) if (p.card === key) out.push({ play: p, met: r.plays.filter((d) => d.against === p.id) });
        return out;
    }

    /** One sentence: who did what to whom. Players are { p: id } and are drawn with their orb. */
    function sentence({ play: p, met }, r, me) {
        const a = { p: p.by }, b = { p: p.target }, you = (id) => id === me, own = (id) => (you(id) ? 'your' : { p: id, s: "'s" });
        const NAME = r.info[p.card].name, wall = met.find((d) => d.card === 'shield'), glass = met.find((d) => d.card === 'mirror');
        if (glass && wall) return [own(p.target), 'Mirror sent', NAME, 'back,', own(p.by), 'Shield stopped it.'];
        if (wall) return [own(wall.by), 'Shield broke', own(p.by), NAME + '.'];
        if (p.status === 'nothing') return [own(p.by), NAME, 'did nothing:', (p.reason || 'no effect').replace(/^./, (c) => c.toLowerCase()).replace(/\.?$/, '.')];
        if (glass) return [own(glass.by), 'Mirror turned', own(p.by), NAME, 'around.'];
        switch (p.card) {
            case 'peek': return [a, 'peeked at', own(p.target), 'answer.'];
            case 'gag': return r.disguised.includes(p.target) ? [a, 'gagged', b, 'but the Disguise held.'] : [a, 'gagged', { ...b, e: ':' }, r.gagText + '.'];
            case 'disguise': return [a, 'wore a Disguise:', "the AI's own words."];
            case 'swap': return [a, 'swapped names', 'with', { ...b, e: '.' }];
            case 'frame': return [a, 'framed', { ...b, e: ':' }, 'those votes score', 'for', you(p.by) ? 'you.' : { ...a, e: '.' }];
            case 'second': return [a, 'looked back', 'and', p.changed ? 'changed the vote.' : 'kept the vote.'];
            case 'double': { const won = r.votes.find((v) => v.voter === p.by)?.answer === r.answers.find((q) => q.author === 'AI')?.id; return [a, 'went double:', won ? '2 points.' : 'wrong, minus 1.']; }
            case 'pickpocket': return [a, 'took a card', 'from', { ...b, e: '.' }];
        }
        return [a, 'played', NAME + '.'];
    }
    function write(el, parts, table, me) {
        el.replaceChildren(...parts.map((q, i) => {
            const s = document.createElement('span');
            if (typeof q === 'string') s.textContent = i ? q : q[0].toUpperCase() + q.slice(1);
            else { const p = table.byId[q.p]; s.append(orb(p.colors, p.seed, { still: true }), (q.p === me ? (i ? 'you' : 'You') : p.name) + (q.s || '') + (q.e || '')); }
            return s;
        }));
    }

    class Reveal {
        /** list: the <ul> of answers, told: where the sentence goes. */
        constructor(table, result, { list, told }) { Object.assign(this, { T: table, r: result, list, told, steps: stepsOf(result), fast: RM.matches, timers: [], row: {} }); this.draw(); }
        // ---------- Time ----------
        wait(ms) { return this.over ? Promise.resolve() : new Promise((r) => { const w = { r, t: setTimeout(r, ms) }; this.timers.push(w); }); }
        /** The next beat of the show, counted from its start: a slow phone shows fewer pictures, never a longer show. */
        beat(ms) { this.due += ms; return this.wait(Math.max(0, this.t0 + this.due - performance.now())); }
        ms(n) { return this.over ? 0 : n; }
        skip() { if (this.over) return; this.over = true; document.documentElement.classList.add('fast'); this.timers.forEach((w) => { clearTimeout(w.t); w.r(); }); this.T.fx.clear(); }
        // ---------- Answers ----------
        look(id) { return id === 'AI' ? null : this.T.byId[id]; }
        /** Stops the two small patterns of the list. */
        close() { this.noise?.stop(); this.worn?.stop(); }
        draw() {
            this.list.replaceChildren(...this.r.answers.map((a) => {
                const li = document.createElement('li'), p = this.look(a.author); li.className = 'ans'; this.row[a.author] = li;
                li.innerHTML = '<span class="aim"></span><span class="who"></span><b class="by"></b><span class="said"></span><span class="votes"></span>';
                const who = li.querySelector('.who');
                if (p) who.append(orb(p.colors, p.seed));
                else { who.innerHTML = '<span class="orb ai"><span class="body"><canvas></canvas></span></span>'; this.noise = this.noiseOn(who.querySelector('canvas'), getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()); }
                li.querySelector('.by').textContent = p ? (p.id === this.T.me ? 'You' : p.name) : 'The AI';
                li.querySelector('.said').textContent = a.text;
                for (const v of this.r.votes) if ((v.from ?? v.answer) === a.id) li.querySelector('.votes').append(this.vote(v.voter));
                return li;
            }));
        }
        vote(id) { const p = this.T.byId[id], o = orb(p.colors, p.seed, { still: true }); o.dataset.voter = id; o.append(document.createElement('b')); return o; }
        rowOf(id) { return this.row[id]; }
        voteOf(id) { return this.list.querySelector(`[data-voter="${id}"]`); }
        kick(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
        tag(id, text, by) { const li = this.rowOf(id), p = this.T.byId[by], t = document.createElement('span'); if (!li) return; t.className = 'tag'; t.textContent = text; t.style.cssText = `--by:${p.ring};--by-ink:${p.ink}`; li.insertBefore(t, li.querySelector('.votes')); }
        ring(id, by, on = true) { const li = this.rowOf(id); if (!li) return; li.style.setProperty('--by', this.T.byId[by].ring); li.classList.toggle('aimed', on); }
        /** Moves an element to where another place is, in a bow, then lets `then` put it there for good. */
        fly(el, to, { bow = 40, ms = 420 } = {}) {
            if (this.over || RM.matches) return Promise.resolve();
            const a = el.getBoundingClientRect(), dx = to.x - a.x, dy = to.y - a.y;
            const an = el.animate([{ transform: 'none' }, { transform: `translate(${dx / 2 + bow}px,${dy / 2}px) scale(1.25)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px)` }], { duration: ms, easing: 'cubic-bezier(.45,0,.3,1)' });
            el.style.zIndex = 5;
            return Promise.race([an.finished.catch(() => 0), this.wait(ms)]).then(() => { an.cancel(); el.style.zIndex = ''; });
        }
        noiseOn(canvas, ink) { const d = new Dots(canvas, { picture: 'noise', round: true, cols: 9, fade: 0 }); d.size(32); d.paint(ink, 'transparent'); d.live(true); return d; }
        /** The AI's pattern over the orb of a player who wears it. */
        wear(who) { const s = document.createElement('span'); s.className = 'worn'; s.innerHTML = '<canvas></canvas>'; who.append(s); this.worn = this.noiseOn(s.firstChild, '#111'); }
        // ---------- What each card does to the answers ----------
        async effect(s, u) {
            const p = s.play, T = this.T, r = this.r, back = s.met.some((d) => d.card === 'mirror'), by = back ? p.target : p.by, on = back ? p.by : p.target;
            if (p.status === 'nothing') return;
            switch (p.card) {
                case 'peek': this.ring(on, by); this.kick(this.rowOf(on), 'read'); await this.wait(u * 0.5); this.ring(on, by, false); break;
                case 'gag': if (r.disguised.includes(on)) { this.kick(this.rowOf(on), 'squeeze'); break; } this.kick(this.rowOf(on), 'squeeze'); this.tag(on, r.gagTag, by); break;
                case 'disguise': {
                    // Two answers melt into one look, and nobody can tell them apart any more.
                    const a = this.rowOf(by), b = this.row.AI, ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), mid = (rb.y - ra.y) / 2;
                    if (!this.over) { for (const [el, d] of [[a, mid], [b, -mid]]) { el.classList.add('melt'); el.style.zIndex = el === b ? 5 : 4; el.style.transform = `translateY(${d}px)`; } b.classList.add('over'); }
                    await this.wait(u * 0.42);
                    this.wear(a.querySelector('.who'));
                    for (const el of [a, b]) { el.classList.remove('melt', 'over'); el.style.transform = ''; }
                    this.tag(by, 'Disguise', by);
                    await this.wait(u * 0.1); a.style.zIndex = b.style.zIndex = '';
                    break;
                }
                case 'swap': {
                    const a = this.rowOf(by), b = this.rowOf(on), pa = [a.querySelector('.who'), a.querySelector('.by')], pb = [b.querySelector('.who'), b.querySelector('.by')];
                    a.style.zIndex = b.style.zIndex = 4;
                    await Promise.all([0, 1].flatMap((i) => [this.fly(pa[i], pb[i].getBoundingClientRect(), { bow: 34, ms: u * 0.55 }), this.fly(pb[i], pa[i].getBoundingClientRect(), { bow: -26, ms: u * 0.55 })]));
                    a.style.zIndex = b.style.zIndex = '';
                    const [ha, hb] = pa.map((q) => q.nextSibling);
                    pb.forEach((q, i) => a.insertBefore(q, i ? hb : ha)); pa.forEach((q) => b.insertBefore(q, b.querySelector('.said')));
                    [this.row[by], this.row[on]] = [b, a];
                    break;
                }
                case 'frame': this.ring(on, by); this.tag(on, `for ${by === T.me ? 'you' : T.byId[by].name}`, by); break;
                case 'second': {
                    const v = r.votes.find((q) => q.voter === p.by), o = this.voteOf(p.by), li = this.row[r.answers.find((q) => q.id === v?.answer)?.author];
                    if (!o || !li) break;
                    if (o.closest('.ans') === li) { this.kick(o, 'twice'); await this.wait(u * 0.3); o.classList.remove('twice'); break; }
                    const box = li.querySelector('.votes').getBoundingClientRect();
                    o.closest('.ans').style.zIndex = 4; await this.fly(o, { x: box.right - 20, y: box.y }, { bow: 26, ms: u * 0.5 }); o.closest('.ans').style.zIndex = '';
                    li.querySelector('.votes').append(o);
                    break;
                }
                case 'double': { const o = this.voteOf(p.by), won = o?.closest('.ans') === this.row.AI; if (o) { o.lastChild.textContent = won ? '+2' : '-1'; o.lastChild.style.color = T.byId[p.by].ink; o.classList.add('twice'); } break; }
                case 'pickpocket': {
                    if (this.over) break;
                    const c = new Card('peek', { name: '', text: '', cost: 0 }, { down: true, tag: 'span' }), a = T.pos(on), b = T.pos(by), k = T.o / 250;
                    c.own(T.byId[on]); T.layer.append(c.el); c.z(30).at({ x: a.x, y: a.y, rot: -8, k: k * 0.4 }, 0); void c.el.offsetWidth;
                    T.hit(on); c.at({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 24, rot: 10, k: k * 1.5 }, u * 0.26, 'ease-in'); await this.wait(u * 0.26);
                    c.at({ x: b.x, y: b.y, rot: 0, k: k * 0.3 }, u * 0.24, 'ease-out'); await this.wait(u * 0.24); c.remove();
                    break;
                }
            }
        }
        // ---------- The show ----------
        async run() {
            const T = this.T, sum = this.steps.reduce((n, s) => n + 1.26 + s.met.length * 0.45, 0) || 1, unit = clamp((TOTAL - 420) / sum, 380, 1100);
            const t0 = (this.t0 = performance.now()); this.due = 0;
            await this.beat(300);
            for (const [i, s] of this.steps.entries()) {
                const u = unit, p = s.play, card = p.el, from = T.byId[p.by], target = p.target;
                this.now = i;
                // To the eye, which looks where it comes from; it opens on the way.
                const at = T.pos(p.by); T.look(at.x, at.y);
                card.hot(true).z(30).at({ ...T.eyePos(), rot: 0, k: T.show }, this.ms(u * 0.26)); card.turn(true, this.ms(u * 0.36) || 1);
                await this.beat(u * 0.2);
                write(this.told, sentence(s, this.r, T.me), T, T.me);
                await this.beat(u * 0.13);
                let line;
                if (target && !this.over) { line = T.fx.line({ from: () => T.pos(p.by), via: () => T.eyePos(), to: () => T.pos(target), colors: from.colors, ms: u * 0.2 }); T.aim(target, p.by); const q = T.pos(target); T.look(q.x, q.y); }
                await this.beat(u * 0.2);
                let broken = false;
                for (const d of s.met) {
                    // Shield or Mirror comes out of the hand of the one who was meant.
                    const q = T.pos(d.by), dc = d.el, mid = { x: (T.cx + q.x) / 2, y: (T.cy + q.y) / 2 };
                    dc.hot(true).z(34).at({ x: mid.x, y: mid.y, rot: 0, k: T.show * 0.72 }, this.ms(u * 0.16)); dc.turn(true, this.ms(u * 0.24) || 1);
                    await this.beat(u * 0.26); T.hit(d.by); line?.end(); line = null;
                    if (d.card === 'shield') {
                        if (!this.over) T.fx.shatter(card.pos, from.colors, 240);
                        card.el.classList.add('gone'); broken = true; T.eye.pulse(0, 0, 1);
                    } else if (!this.over) {
                        const b = T.byId[d.by]; line = T.fx.line({ from: () => T.pos(d.by), via: () => T.eyePos(), to: () => T.pos(p.by), colors: b.colors, ms: u * 0.2 }); T.aim(p.by, d.by);
                    }
                    await this.beat(u * 0.19);
                    T.put(d.by, dc, this.ms(300));
                }
                if (!broken) { if (target && !s.met.length && !this.over) T.hit(target); const fx = this.effect(s, u); await this.beat(u * 0.55); await fx; }
                await this.beat(u * (broken ? 0.3 : 0.1));
                line?.end(); T.aim(null);
                if (!broken) { T.put(p.by, card, this.ms(u * 0.34)); }
                await this.beat(u * 0.08);
            }
            await this.beat(120);
            T.look(null); T.fx.clear(); this.over = true;
            this.took = performance.now() - t0;
            setTimeout(() => document.documentElement.classList.remove('fast'), 60);
        }
    }
    root.SpyReveal = Object.assign(Reveal, { stepsOf, sentence, write });
})(window);
