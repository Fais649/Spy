'use strict';
// The hand: a fan at the bottom edge, always there, over the page and never part of it.
// Touch lifts a card to reading size, sliding goes through the fan, a flick up or a drag onto a player plays it.
// With a mouse: hover, click, drag. With the keyboard: Tab, Enter, then the button or a player.
(function (root) {
    const { clamp, RM } = root.SpyDots;
    const CW = 240, CH = 336;

    class Hand {
        /** rule(key) => { why, automatic, targets: [{ id, why }] | null } as in HandCard of cards.ts. onplay(card, target) => true when it counts. */
        constructor(table, { rule, onplay, onchange }) {
            Object.assign(this, { table, rule, onplay, onchange, cards: [], up: null, stay: false, away: 0, left: 0, total: 0, max: 5 });
            const L = table.layer;
            this.energyEl = document.createElement('div'); this.energyEl.className = 'energy'; this.energyEl.setAttribute('role', 'img'); L.append(this.energyEl);
            for (let i = 0; i < this.max; i++) { const s = document.createElement('span'); s.append(document.createElement('i')); this.energyEl.append(s); }
            this.act = document.createElement('div'); this.act.className = 'act'; L.append(this.act);
            addEventListener('pointerdown', (e) => { if (this.up && !e.target.closest('.card,.seat,.act')) this.lower(); });
            addEventListener('pointermove', (e) => this.move(e), { passive: true });
            addEventListener('pointerup', (e) => this.release(e)); addEventListener('pointercancel', () => this.cancel());
            addEventListener('keydown', (e) => { if (e.key === 'Escape') this.lower(); });
            for (const id in table.seats) table.seats[id].addEventListener('click', () => this.pick(id));
        }
        // ---------- Places ----------
        get wide() { return innerWidth >= 720; }
        /** Size in the fan, and how much of the hand shows above the bottom edge. */
        get k() { return this.wide ? 0.62 : clamp((innerWidth - 12) / 800, 0.42, 0.52); }
        get shows() { return CH * this.k * 0.93 + 8; }
        /** Where the page must stop. */
        get top() { return innerHeight - this.shows - 34 + this.away * this.shows; }
        slot(i, n = this.cards.length) {
            const w = CW * this.k, room = Math.min(innerWidth - 10, 640) - w, gap = Math.min(this.wide ? w * 0.86 : w * 0.8, n > 1 ? room / (n - 1) : 0), o = i - (n - 1) / 2;
            return { x: innerWidth / 2 + o * gap, y: innerHeight - this.shows + (CH * this.k) / 2 + o * o * (this.wide ? 4 : 5) + this.away * (this.away === 1 ? this.shows + 40 : this.shows), rot: o * (this.wide ? 4 : 4.6), k: this.k, gap };
        }
        /** Reading size, above the hand. */
        reading(card) {
            const floor = this.floor ?? 300, bottom = innerHeight - this.shows + 6, k = clamp((bottom - floor) / CH, 0.72, 1), i = this.cards.indexOf(card), s = this.slot(i);
            return { x: clamp(s.x, (CW * k) / 2 + 10, innerWidth - (CW * k) / 2 - 10), y: bottom - (CH * k) / 2, rot: 0, k };
        }
        layout(ms = 320) {
            const u = this.cards.indexOf(this.up);
            this.cards.forEach((c, i) => {
                if (c === this.dragging) return;
                c.z(10 + i);
                const s = this.slot(i);
                if (c === this.up) {
                    c.z(40);
                    const hover = !this.stay && this.mouse;
                    return c.at(hover ? { x: s.x, y: innerHeight - (CH * 0.92) / 2 - 10, rot: 0, k: 0.92 } : this.reading(c), ms * 0.8);
                }
                if (u >= 0) { s.x += Math.sign(i - u) * s.gap * 0.16; s.y += this.stay || !this.mouse ? 22 : 8; }
                c.at(s, ms);
            });
            const e = this.energyEl; e.style.transform = `translate(-50%,${innerHeight - this.shows - 34 + this.away * (this.away === 1 ? this.shows + 60 : this.shows)}px)`; e.style.opacity = this.away === 1 ? 0 : 1;
        }
        // ---------- Cards and energy ----------
        add(card, { from, ms = 420, delay = 0 } = {}) {
            this.table.layer.append(card.el); card.hot(true);
            card.el.addEventListener('pointerdown', (e) => this.press(e, card));
            // Only a mouse that moves: a card that slides under a resting one stays down.
            card.el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && this.up !== card && !this.down && !this.stay && this.away < 1 && this.cards.includes(card)) { this.mouse = true; this.raise(card); } });
            card.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.down && !this.stay && this.up === card) this.lower(); });
            card.el.addEventListener('click', (e) => { if (e.detail === 0 && this.cards.includes(card)) { this.mouse = false; this.raise(card, true); this.act.querySelector('button')?.focus(); } });
            this.cards.push(card);
            if (from) { card.at(from, 0); void card.el.offsetWidth; }
            setTimeout(() => { this.layout(ms); if (card.isDown) setTimeout(() => card.turn(true, 380), 60); }, delay);
            this.refresh();
        }
        drop(card) { this.cards = this.cards.filter((c) => c !== card); if (this.up === card) this.up = null; this.table.choice(null); this.said(null); this.layout(); }
        refresh() {
            for (const c of this.cards) { const r = this.rule(c); c.can(!r.why); c.label(r.why ? r.why + '.' : r.automatic ? 'Works by itself.' : ''); }
        }
        setEnergy(left, total = this.total, slow = 0) {
            this.left = left; this.total = total;
            [...this.energyEl.children].forEach((s, i) => { s.classList.toggle('later', i >= total); s.firstChild.style.transitionDelay = slow ? `${i * slow}ms` : '0s'; s.classList.toggle('on', i < left); });
            this.energyEl.setAttribute('aria-label', `Energy: ${left} of ${total}`);
            this.refresh();
        }
        /** The energy goes into the card, cell by cell. */
        async pay(card) {
            const n = card.info.cost, spans = [...this.energyEl.children], em = (CW * card.pos.k) / 24;
            const from = spans.slice(this.left - n, this.left).map((s) => { const r = s.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
            this.setEnergy(this.left - n);
            const step = RM.matches ? 0 : 55;
            from.forEach((p, i) => setTimeout(() => {
                const s = document.createElement('span'); s.className = 'spark'; this.table.layer.append(s);
                const x = card.pos.x + (-12 + 1.7 + 0.41 + i * 1.24) * em, y = card.pos.y + (-16.8 + 21.6 + 0.95) * em, k = (0.82 * em) / 9;
                s.animate([{ transform: `translate(${p.x}px,${p.y}px)` }, { transform: `translate(${(p.x + x) / 2 + 18}px,${(p.y + y) / 2}px) scale(1.25)`, offset: 0.5 }, { transform: `translate(${x}px,${y}px) scale(${k})`, background: 'var(--card-ink)' }], { duration: RM.matches ? 1 : 260, easing: 'cubic-bezier(.4,0,.4,1)' })
                    .onfinish = () => { s.remove(); card.fill(i + 1); };
            }, i * step));
            await new Promise((r) => setTimeout(r, RM.matches ? 0 : 230 + n * step));
        }
        // ---------- Up and down ----------
        raise(card, stay = false) {
            const was = this.up; this.up = card; this.stay = stay;
            const r = this.rule(card), full = stay || !this.mouse;
            this.layout();
            if (was !== card) card.front.pulse(0, 0, 0.7);
            this.energyEl.classList.toggle('wants', !r.why && !r.automatic);
            [...this.energyEl.children].forEach((s, i) => s.classList.toggle('next', i >= this.left - card.info.cost && i < this.left));
            this.table.choice(full && r.targets && !r.why ? r.targets : null);
            this.said(full ? (r.why ? { say: r.why } : r.automatic ? { say: `Works by itself, for ${card.info.cost} energy` } : r.targets ? { say: 'Pick a player' } : { play: `Play for ${card.info.cost}` }) : null, card);
            this.onchange?.(full);
        }
        lower() {
            if (!this.up && !this.stay) return;
            this.up?.tilt(0, 0); this.up = null; this.stay = false; this.table.choice(null); this.table.aim(null); this.said(null); this.energyEl.classList.remove('wants'); this.layout(); this.onchange?.(false);
        }
        said(what, card) {
            this.act.classList.toggle('on', !!what);
            if (!what) { this.act.querySelectorAll('button').forEach((b) => (b.tabIndex = -1)); return; }
            const p = this.reading(card), el = document.createElement(what.play ? 'button' : 'span');
            el.className = 'pill ' + (what.play ? 'solid' : 'say'); el.textContent = what.play || what.say;
            if (what.play) { el.type = 'button'; el.onclick = () => this.play(card); } else el.setAttribute('role', 'status');
            this.act.replaceChildren(el);
            const half = Math.min(innerWidth / 2 - 12, el.offsetWidth / 2);
            this.act.style.transform = `translate(calc(-50% + ${clamp(p.x, half + 10, innerWidth - half - 10) - innerWidth / 2}px),${p.y + (CH * p.k) / 2 + 9}px)`;
        }
        // ---------- Fingers ----------
        press(e, card) {
            if (this.away === 1 || !this.cards.includes(card) || e.button) return;
            e.preventDefault();
            this.mouse = e.pointerType === 'mouse';
            this.down = { x: e.clientX, y: e.clientY, card, was: this.up === card && this.stay, lx: e.clientX, ly: e.clientY, t: e.timeStamp, vx: 0, vy: 0 };
            if (this.up !== card || !this.stay) { this.mouse && this.up === card ? 0 : this.raise(card); }
        }
        move(e) {
            const d = this.down; if (!d) return;
            const dt = Math.max(1, e.timeStamp - d.t);
            d.vx = 0.6 * d.vx + 0.4 * ((e.clientX - d.lx) / dt); d.vy = 0.6 * d.vy + 0.4 * ((e.clientY - d.ly) / dt); d.lx = e.clientX; d.ly = e.clientY; d.t = e.timeStamp;
            const dx = e.clientX - d.x, dy = e.clientY - d.y;
            if (!this.dragging) {
                if (dy < -20 && Math.abs(dy) > Math.abs(dx) * 0.7) {
                    const r = this.rule(d.card);
                    if (r.why || r.automatic) { d.card.at({ y: this.reading(d.card).y - Math.min(18, -dy * 0.2) }, 60); return; }
                    this.dragging = d.card; d.targets = r.targets; d.card.z(50); this.said(null); this.table.choice(r.targets); this.onchange?.(true);
                } else if (!this.mouse && Math.abs(dx) > 12 && !d.was) {
                    let best = d.card, far = 1e9;
                    this.cards.forEach((c, i) => { const q = Math.abs(this.slot(i).x - e.clientX); if (q < far) { far = q; best = c; } });
                    if (best !== this.up) { d.card = best; this.raise(best); navigator.vibrate?.(4); }
                    return;
                } else return;
            }
            if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.down && this.dragging) this.drag(this.down); });
        }
        drag(d) {
            const c = this.dragging, k = d.targets ? 0.42 : 0.6, x = d.lx, y = d.ly - (this.mouse ? 0 : 46);
            this.table.look(x, y);
            // Over a player it lets go of the finger and leans in beside them, so the ring around them can be seen.
            const place = () => {
                const q = d.near && this.table.pos(d.near);
                if (q) return c.at({ x: q.x + (this.table.cx - q.x) * 0.62, y: q.y + (this.table.cy - q.y) * 0.62, k: 0.32, rot: q.x < this.table.cx ? -7 : 7 }, 170);
                c.at({ x, y, k, rot: clamp(d.vx * 9, -14, 14) }, 70, 'linear');
            };
            c.tilt(d.near ? 0 : clamp(-d.vy * 16, -24, 24), d.near ? 0 : clamp(d.vx * 16, -24, 24));
            if (!d.targets) return place();
            let near = null, far = this.table.o + 26;
            for (const t of d.targets) if (!t.why) { const q = this.table.pos(t.id), h = Math.min(Math.hypot(q.x - x, q.y - y), Math.hypot(q.x - x, q.y - d.ly)); if (h < far) { far = h; near = t.id; } }
            if (near !== d.near) {
                d.near = near; this.table.aim(near, this.table.me); d.line?.end(); d.line = null;
                if (near) { navigator.vibrate?.(8); const me = this.table.byId[this.table.me]; d.line = this.table.fx.line({ from: () => this.table.pos(me.id), to: () => this.table.pos(near), via: () => ({ x: (this.table.cx + c.pos.x) / 2, y: (this.table.cy + c.pos.y) / 2 }), colors: me.colors }); }
            }
            place();
        }
        release() {
            const d = this.down, c = this.dragging; if (!d) return;
            this.down = null; this.dragging = null; d.line?.end(); this.table.look(null);
            if (!c) {
                const r = this.rule(d.card);
                if (d.was && !r.why && !r.automatic && !r.targets) return this.play(d.card);
                if (d.was) return this.lower();
                return this.raise(d.card, true);
            }
            c.tilt(0, 0);
            const flick = d.vy < -0.3 || d.ly < d.y - 90;
            if (d.targets) return d.near ? this.play(c, d.near) : (this.table.aim(null), this.raise(c, true));
            return flick ? this.play(c) : this.raise(c, true);
        }
        cancel() { this.down?.line?.end(); this.down = null; this.dragging = null; this.table.look(null); this.lower(); this.layout(); }
        pick(id) {
            const c = this.up; if (!c || !this.stay) return this.onseat?.(id);
            const t = this.rule(c).targets?.find((q) => q.id === id);
            if (!t || this.rule(c).why) return;
            if (t.why) return this.said({ say: `${this.table.byId[id].name}: ${t.why.toLowerCase()}` }, c);
            this.play(c, id);
        }
        // ---------- Playing ----------
        async play(card, target = null) {
            if (this.busy || this.rule(card).why) return;
            this.busy = true;
            const T = this.table, me = T.byId[T.me];
            this.up = null; this.stay = false; this.said(null); T.choice(null); this.energyEl.classList.remove('wants'); this.onchange?.(false);
            const i = this.cards.indexOf(card);
            this.cards = this.cards.filter((c) => c !== card); this.layout();
            const slow = !RM.matches, wait = (ms) => new Promise((r) => setTimeout(r, slow ? ms : 0));
            T.aim(target, T.me);
            card.z(52).at({ ...T.eyePos(), rot: 0, k: T.show }, 260);
            const yes = await this.onplay(card, target, () => T.aim(null));
            if (!yes) { this.cards.splice(i, 0, card); T.aim(null); this.layout(); this.busy = false; this.refresh(); return; }
            await wait(120);
            const paid = this.pay(card);
            await wait(180); card.own(me); await paid;
            let line;
            if (target) { line = T.fx.line({ from: () => T.pos(T.me), via: () => T.eyePos(), to: () => T.pos(target), colors: me.colors, ms: 220 }); await wait(230); T.hit(target); }
            card.turn(false, 340); await wait(target ? 260 : 160);
            T.put(T.me, card); card.el.tabIndex = -1; line?.end(); T.eye.pulse(0, 0, 0.8);
            setTimeout(() => T.aim(null), slow ? 500 : 0);
            this.busy = false; this.refresh();
        }
    }
    Hand.CW = CW; Hand.CH = CH;
    root.SpyHand = Hand;
})(window);
