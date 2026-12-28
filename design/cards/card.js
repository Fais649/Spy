'use strict';
// One card as a thing on the table: where it lies, which side is up, whose colours it wears.
(function (root) {
    const { Dots, RM } = root.SpyDots, { blobs } = root.SpyOrb;
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const all = new Set();

    class Card {
        /** key: which card. info: { name, text, cost, rare }. */
        constructor(key, info, { down = false, tag = 'button' } = {}) {
            this.key = key; this.info = info; this.isDown = down; this.pos = { x: 0, y: 0, rot: 0, k: 1 };
            const el = (this.el = document.createElement(tag));
            if (tag === 'button') el.type = 'button';
            el.className = 'card' + (down ? ' down' : ''); el.dataset.card = key;
            if (info.rare) el.dataset.rare = '';
            el.innerHTML = '<span class="turn"><span class="side front"><span class="rim"></span><span class="flood"></span><canvas></canvas>'
                + `<span class="words"><span class="cost">${'<i></i>'.repeat(info.cost)}</span><b class="nm"></b><span class="tx"></span></span></span>`
                + '<span class="side back"><span class="flood"></span><canvas></canvas></span></span>';
            el.querySelector('.nm').textContent = info.name; el.querySelector('.nm').classList.toggle('long', info.name.length > 11); el.querySelector('.tx').classList.toggle('long', info.text.length > 54); el.querySelector('.tx').textContent = info.text;
            this.turnEl = el.firstChild; [this.f, this.b] = el.querySelectorAll('canvas');
            this.label();
            this.front = new Dots(this.f, { picture: key }); this.back = new Dots(this.b, { picture: 'back' });
            this.front.size(cw()); this.back.size(cw());
            this.ink(); all.add(this);
        }
        label(more = '') {
            const i = this.info;
            this.el.setAttribute('aria-label', this.isDown ? 'A card, face down' : `${i.name}, costs ${i.cost}${i.rare ? ', rare' : ''}. ${i.text}${more ? ` ${more}` : ''}`);
        }
        ink() {
            const own = this.owner, ink = own ? own.ink : css('--card-ink');
            const faint = own ? (own.ink === '#111' ? 'rgba(17,17,17,.2)' : 'rgba(255,255,255,.25)') : css('--card-dot');
            this.el.style.color = own ? ink : '';
            this.front.paint(ink, faint); this.back.paint(ink, faint);
        }
        /** Puts the card somewhere (its middle), over `ms`. */
        at(pos, ms = 350, ease = 'cubic-bezier(.2,.8,.2,1)') {
            Object.assign(this.pos, pos);
            const { x, y, rot, k } = this.pos, s = this.el.style;
            s.transition = ms && !RM.matches ? `transform ${ms}ms ${ease}` : 'none';
            s.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${k.toFixed(4)})`;
            if (this.k !== k) s.setProperty('--k', (this.k = k));
            return this;
        }
        /** In the hand or in the show. On the table it rests, and costs nothing. */
        hot(on) { clearTimeout(this.ht); if (on) this.el.classList.add('hot'); else this.ht = setTimeout(() => this.el.classList.remove('hot'), 600); return this; }
        z(n) { this.el.style.zIndex = n; return this; }
        /** Turns the card over. Up: the eye on the back opens first, then the picture grows out of the middle. */
        turn(up, ms = 460) {
            if (up === !this.isDown) return;
            this.isDown = !up; this.label();
            this.turnEl.style.transitionDuration = ms + 'ms';
            if (up) {
                this.back.lid(1, ms * 0.4);
                clearTimeout(this.tm);
                this.turnEl.style.transitionDelay = RM.matches ? '0s' : ms * 0.28 + 'ms';
                this.tm = setTimeout(() => this.front.bloom(), ms * 0.55);
            } else { this.turnEl.style.transitionDelay = '0s'; this.back.lid(0, ms * 0.8); }
            this.el.classList.toggle('down', !up);
        }
        /** The colours of a player: { colors, seed, ink }; null: black and white again. */
        own(look) {
            this.floods?.forEach((f) => f.stop());
            this.owner = look; this.floods = null;
            if (look) this.floods = [...this.el.querySelectorAll('.flood')].map((h) => { h.textContent = ''; return blobs(h, look.colors, look.seed, { speed: 1.4 }); });
            void this.el.offsetWidth;
            this.el.classList.toggle('owned', !!look);
            this.ink();
        }
        fill(n) { this.el.querySelectorAll('.cost i').forEach((e, i) => e.classList.toggle('in', i < n)); }
        /** Can be played: it moves. Cannot: it is still, and pale. */
        can(on) { this.el.classList.toggle('off', !on); this.front.live(on); this.front.dim(on ? 1 : 0.34); }
        tilt(rx, ry) { const t = this.turnEl; t.classList.toggle('tilt', !!(rx || ry)); t.style.transform = rx || ry ? `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)` : ''; }
        remove() { all.delete(this); this.front.stop(); this.back.stop(); this.floods?.forEach((f) => f.stop()); this.el.remove(); }
    }
    const cw = () => parseFloat(css('--cw')) || 240;
    Card.repaint = () => all.forEach((c) => c.ink());
    root.SpyCard = Card;
})(window);
