// The soft colour blobs of an orb, as plain elements: for the cards in a player's colours and the small orbs of the reveal.
// Orb.svelte is the same orb as a component.
import { rnd } from './look';
import type { Look } from './look';
import { RM, ticker } from './matrix';

const FALLOFF = Array.from({ length: 9 }, (_, k) => {
    const o = k / 8;
    const s = o * o * (3 - 2 * o);

    return [o, Math.pow(1 - s, 1.6)];
});
const hexA = (hex: string, a: number) =>
    hex +
    Math.round(a * 255)
        .toString(16)
        .padStart(2, '0');
export const gradient = (c: string) =>
    `radial-gradient(circle closest-side, ${FALLOFF.map(([o, a]) => `${hexA(c, a)} ${Math.round(o * 100)}%`).join(',')})`;

export type Blobs = { stop: () => void };

/** Blobs of a palette inside `host`, drifting. */
export function blobs(
    host: HTMLElement,
    { colors, seed }: Look,
    { still = false, speed = 1 } = {},
): Blobs {
    host.style.background = colors[0];
    const list = colors.map((c, i) => {
        const el = document.createElement('i');
        el.className = 'blob';
        el.style.background = gradient(c);
        host.append(el);

        return {
            el,
            i,
            start: rnd(seed + i) * Math.PI * 2,
            reach: 0.2 + 0.12 * rnd(seed + i + 7),
            turn: (1 + i * 0.35) * (i % 2 ? -1 : 1),
        };
    });
    let phase = rnd(seed) * 40;
    const place = () => {
        for (const b of list) {
            const a = b.start + phase * b.turn;
            const r =
                b.reach * (1 + 0.18 * Math.sin(phase * 0.37 + b.i * 1.7)) * 80;
            b.el.style.transform = `translate(${(Math.cos(a) * r).toFixed(1)}%,${(Math.sin(a) * r).toFixed(1)}%)`;
        }
    };
    const tick = (dt: number) => {
        if (RM.matches || !host.isConnected) {
            return false;
        }

        phase += dt * 0.45 * speed;
        place();

        return true;
    };
    place();

    if (!still) {
        ticker.add(tick);
    }

    return { stop: () => ticker.remove(tick) };
}

/** A still orb: its size comes from --orb. */
export function orbElement(look: Look): HTMLElement {
    const el = document.createElement('span');
    el.className = 'orb';
    const body = document.createElement('span');
    body.className = 'body';
    el.append(body);
    blobs(body, look, { still: true });

    return el;
}
