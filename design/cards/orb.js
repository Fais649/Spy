'use strict';
// The orbs of the players, from resources/js/spy/look.ts and Orb.svelte: same palettes, same drift.
(function (root) {
    const { RM, ticker } = root.SpyDots;
    const PALETTES = [
        ['#FF7A59', '#B464FF', '#3D8BE0'], // dusk
        ['#2EC4B6', '#3D8BE0', '#A0E7E5'], // lagoon
        ['#FFD23F', '#FF8C42', '#7FDBA4'], // citrus
        ['#E84A8A', '#7C5CE8', '#FF9F8F'], // berry
        ['#4CCB85', '#B5D33D', '#2F6B4F'], // moss
        ['#5B3BD6', '#1E2A78', '#B9A6FF'], // night
    ];
    const rnd = (s) => { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); };
    const FALLOFF = Array.from({ length: 9 }, (_, k) => { const o = k / 8, s = o * o * (3 - 2 * o); return [o, Math.pow(1 - s, 1.6)]; });
    const hexA = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
    const gradient = (c, shape = 'circle closest-side') => `radial-gradient(${shape}, ${FALLOFF.map(([o, a]) => `${hexA(c, a)} ${Math.round(o * 100)}%`).join(',')})`;

    /** Blobs of a palette inside `host`, drifting. `sx`/`sy`: how far they reach (an orb is 1/1). */
    function blobs(host, colors, seed, { still = false, speed = 1 } = {}) {
        host.style.background = colors[0];
        const list = colors.map((c, i) => {
            const el = document.createElement('i');
            el.className = 'blob'; el.style.background = gradient(c);
            host.append(el);
            return { el, start: rnd(seed + i) * Math.PI * 2, reach: 0.2 + 0.12 * rnd(seed + i + 7), turn: (1 + i * 0.35) * (i % 2 ? -1 : 1), i };
        });
        const o = { phase: rnd(seed) * 40, speed };
        const place = () => list.forEach((b) => {
            const a = b.start + o.phase * b.turn, r = b.reach * (1 + 0.18 * Math.sin(o.phase * 0.37 + b.i * 1.7)) * 80;
            b.el.style.transform = `translate(${(Math.cos(a) * r).toFixed(1)}%,${(Math.sin(a) * r).toFixed(1)}%)`;
        });
        const tick = (dt) => { if (RM.matches || !host.isConnected) return false; o.phase += dt * 0.45 * o.speed; place(); return o.speed > 0; };
        place();
        if (!still) ticker.add(tick);
        o.stop = () => ticker.remove(tick);
        return o;
    }
    /** An orb as an element: size from --orb. */
    function orb(colors, seed = 1, opts = {}) {
        const el = document.createElement('span');
        el.className = 'orb';
        el.innerHTML = '<span class="body"></span><span class="rip"></span><span class="hoop"></span>';
        el.drift = blobs(el.firstChild, colors, seed, opts);
        return el;
    }
    root.SpyOrb = { PALETTES, rnd, gradient, blobs, orb };
})(window);
