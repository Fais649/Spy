'use strict';
// The table: the big eye, the seats around it, what is drawn between them, and where each card lies.
// Places are worked out from the size of the screen, so cards and lines always know where a player is.
(function (root) {
    const { TAU, RM, ticker, clamp, mix, Dots } = root.SpyDots, { orb } = root.SpyOrb;
    const ease = (k) => 1 - Math.pow(1 - clamp(k), 3);
    const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const between = (colors, k) => {
        const n = colors.length - 1, i = Math.min(n - 1, Math.floor(k * n)), f = k * n - i, a = hex(colors[i]), b = hex(colors[i + 1]);
        return `rgb(${a.map((v, q) => Math.round(mix(v, b[q], f))).join(',')})`;
    };

    /** Lines of dots and cards that break: one canvas over everything, awake only while something is on it. */
    class Fx {
        constructor(host) { this.c = document.createElement('canvas'); this.c.className = 'fx'; host.append(this.c); this.ctx = this.c.getContext('2d'); this.lines = new Set(); this.bits = []; this.size(); }
        size() { const d = Math.min(devicePixelRatio || 1, 2); this.c.width = innerWidth * d; this.c.height = innerHeight * d; this.d = d; }
        wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.draw(t)); } }
        /** from, to, via: functions giving {x, y}. The line runs there in `ms` and stays until end(). */
        line({ from, to, via, colors, ms = 240 }) {
            const l = { from, to, via, colors, ms: RM.matches ? 1 : ms, age: 0, out: 0, end: () => { l.ending = true; this.wake(); } };
            this.lines.add(l); this.wake();
            return l;
        }
        shatter({ x, y, k, rot }, colors, cw) {
            if (RM.matches) return;
            const p = (cw * k) / 25.6, c = Math.cos(rot / 57.3), s = Math.sin(rot / 57.3);
            for (let j = 0; j < 35; j += 2) for (let i = 0; i < 25; i += 2) {
                const a = (i - 12) * p, b = (j - 17) * p, px = a * c - b * s, py = a * s + b * c, w = 90 + Math.random() * 240;
                const an = Math.atan2(py, px) + (Math.random() - 0.5);
                this.bits.push({ x: x + px, y: y + py, vx: Math.cos(an) * w, vy: Math.sin(an) * w - 60, r: p * (0.7 + Math.random() * 0.5), c: between(colors, j / 35), age: 0, life: 0.45 + Math.random() * 0.4 });
            }
            this.wake();
        }
        clear() { this.lines.clear(); this.bits = []; this.wake(); }
        draw(t) {
            this.raf = 0;
            const dt = Math.min(t - this.last, 60), { ctx, d } = this; this.last = t;
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.c.width, this.c.height); ctx.setTransform(d, 0, 0, d, 0, 0);
            for (const l of this.lines) {
                l.age += dt; if (l.ending) l.out += dt / 160;
                if (l.out >= 1) { this.lines.delete(l); continue; }
                const a = l.from(), b = l.to(), v = l.via?.() ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const qx = 2 * v.x - (a.x + b.x) / 2, qy = 2 * v.y - (a.y + b.y) / 2, len = Math.hypot(v.x - a.x, v.y - a.y) + Math.hypot(b.x - v.x, b.y - v.y);
                const n = Math.max(2, Math.round(len / 9)), head = ease(l.age / l.ms), run = (l.age / 420) % 1;
                for (let i = 0; i <= n; i++) {
                    const k = i / n; if (k > head || k < l.out) continue;
                    const u = 1 - k, near = 1 - Math.min(1, Math.abs(k - run) * 5);
                    const r = 2.1 + 2.1 * near + (head < 1 && head - k < 0.08 ? 2 : 0);
                    ctx.fillStyle = between(l.colors, k);
                    ctx.beginPath(); ctx.arc(u * u * a.x + 2 * u * k * qx + k * k * b.x, u * u * a.y + 2 * u * k * qy + k * k * b.y, r, 0, TAU); ctx.fill();
                }
            }
            this.bits = this.bits.filter((b) => (b.age += dt / 1000) < b.life);
            for (const b of this.bits) {
                b.vy += 520 * dt / 1000; b.x += b.vx * dt / 1000; b.y += b.vy * dt / 1000;
                ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1 - (b.age / b.life) ** 2), 0, TAU); ctx.fill();
            }
            if (this.lines.size || this.bits.length) this.raf = requestAnimationFrame((q) => this.draw(q));
        }
    }

    class Table {
        /** players: [{ id, name, angle, colors, seed, ink }], the first one is you. */
        constructor(host, players) {
            this.host = host; this.players = players; this.me = players[0].id; this.byId = Object.fromEntries(players.map((p) => [p.id, p]));
            this.eyeEl = document.createElement('div'); this.eyeEl.className = 'eye'; this.eyeEl.innerHTML = '<canvas aria-hidden="true"></canvas>'; host.append(this.eyeEl);
            this.layer = document.createElement('div'); this.layer.className = 'layer';
            this.seats = {};
            for (const p of players) {
                const b = document.createElement('button'); b.type = 'button'; b.className = 'seat'; b.style.setProperty('--by', p.ring); b.dataset.id = p.id;
                b.append(orb(p.colors, p.seed));
                b.insertAdjacentHTML('beforeend', `<span class="aim"></span><span class="sc" style="color:${p.ink}"></span><span class="nm">${p.name}</span>`);
                this.layer.append(b); this.seats[p.id] = b;
            }
            host.append(this.layer);
            this.fx = new Fx(this.layer);
            this.eye = new Dots(this.eyeEl.firstChild, { picture: 'stage', round: true, cols: 31, fade: 0 });
            this.eye.size(240); this.eye.live(true); this.ink();
            this.down = {}; // the cards lying in front of each player
        }
        ink() { const c = getComputedStyle(document.documentElement), i = c.getPropertyValue('--ink').trim(); this.eye.paint(i, i === '#111' ? 'rgba(17,17,17,.22)' : 'rgba(244,244,244,.24)'); }
        /** Fits the stage between `top` and `bottom`; returns where it ends. */
        layout(top, bottom, big = 186) {
            const m = clamp((bottom - top - 60) / 1.24, 84, big), o = clamp(m * 0.27, 30, 56);
            const above = m / 2 + 9, below = m / 2 + 24 + o + 22, spare = Math.max(0, bottom - top - above - below);
            Object.assign(this, { m, o, cx: innerWidth / 2, cy: top + above + spare * 0.45, R: m / 2 + 24 + o / 2 });
            this.eyeEl.style.setProperty('--k', m / 240);
            this.eyeEl.style.transform = `translate(${this.cx - m / 2}px,${this.cy - m / 2}px) scale(${m / 240})`;
            for (const p of this.players) {
                const q = this.pos(p.id), s = this.seats[p.id];
                s.style.setProperty('--orb', o + 'px'); s.style.transform = `translate(${q.x}px,${q.y}px)`;
            }
            for (const id in this.down) this.down[id].forEach((c, i) => c.at(this.place(id, i), 400));
            return this.cy + below;
        }
        pos(id) { const a = (this.byId[id].angle * Math.PI) / 180; return { x: this.cx + Math.cos(a) * this.R, y: this.cy + Math.sin(a) * this.R }; }
        eyePos() { return { x: this.cx, y: this.cy }; }
        /** Size of a card that is shown over the eye. */
        get show() { return (this.m * 1.16) / 336; }
        /** Where the i-th card in front of a player lies. */
        place(id, i) {
            const p = this.pos(id), k = this.o / 250, w = 240 * k, side = id === this.me ? (i % 2 ? -1 : 1) : p.x < this.cx ? -1 : 1, n = id === this.me ? i >> 1 : i;
            const up = Math.sin((this.byId[id].angle * Math.PI) / 180) < 0;
            const edge = innerWidth / 2 - w * 0.56 - 3, x = p.x + side * (this.o / 2 + w * 0.36 + n * w * 0.4);
            return { x: innerWidth / 2 + Math.max(-edge, Math.min(edge, x - innerWidth / 2)), y: p.y + (id === this.me ? 4 : up ? -8 : 6) + n * 3, rot: side * (9 + n * 9), k };
        }
        /** Lays a card in front of a player. */
        put(id, card, ms = 380) { const l = (this.down[id] ||= []); l.push(card); card.hot(false).z(2 + l.length).at(this.place(id, l.length - 1), ms); }
        take(id, card) { const l = this.down[id] || []; const i = l.indexOf(card); if (i >= 0) l.splice(i, 1); l.forEach((c, n) => c.at(this.place(id, n), 300)); }
        clear() { for (const id in this.down) this.down[id].forEach((c) => c.remove()); this.down = {}; this.fx.clear(); }
        look(x, y) {
            if (x == null) return this.eye.look(null);
            const dx = x - this.cx, dy = y - this.cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / (this.m * 1.2));
            this.eye.look((dx / d) * k * 0.42, (dy / d) * k * 0.24);
        }
        aim(id, by) { for (const i in this.seats) { const s = this.seats[i], on = i === id; if (on && by) s.querySelector('.aim').style.setProperty('--by', this.byId[by].ring); s.classList.toggle('aimed', on); } }
        /** Who can be picked: { id: why not or null }; null: no choice open. */
        choice(list) { for (const id in this.seats) { const s = this.seats[id], t = list?.find((q) => q.id === id); s.classList.toggle('can', !!t && !t.why); s.classList.toggle('cannot', !!list && !!t?.why); } }
        hit(id) { const s = this.seats[id]; s.classList.remove('hit'); void s.offsetWidth; s.classList.add('hit'); }
        say(id, text) { this.seats[id].querySelector('.sc').textContent = text; }
    }
    root.SpyTable = Table; root.SpyBetween = between; void ticker;
})(window);
