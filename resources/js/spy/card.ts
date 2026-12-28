// One card as a thing on the table: where it lies, which side is up, whose colours it wears. It is always laid out at
// reading size (240 x 336) and only ever scaled, so it has the same proportions everywhere. Names, texts and costs come
// from the server (CardRules).
import { blobs } from './blobs';
import type { Blobs } from './blobs';
import type { CardKey, CardRules, HandCard } from './cards';
import { Dots } from './dots';
import type { Look } from './look';
import { RM } from './matrix';

export const CARD_W = 240;
export const CARD_H = 336;

/** A place on the screen: the middle of the card, its turn in degrees and its size (1 = reading size). */
export type Place = { x: number; y: number; rot: number; k: number };
export type CardInfo = {
    name: string;
    text: string;
    cost: number;
    rare: boolean;
};

export const infoOf = (rules: CardRules, key: CardKey): CardInfo => ({
    name: rules.names[key],
    text: rules.texts[key],
    cost: rules.costs[key],
    rare: rules.rare.includes(key),
});
const css = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const all = new Set<Card>();

export class Card {
    el: HTMLElement;
    front: Dots;
    back: Dots;
    pos: Place = { x: 0, y: 0, rot: 0, k: 1 };
    isDown: boolean;
    owner: Look | null = null;
    /** My own card in the hand, as the server describes it. */
    data: HandCard | null = null;
    /** The play this card became. */
    playId: number | null = null;
    private turnEl: HTMLElement;
    private floods: Blobs[] = [];
    private cooling?: ReturnType<typeof setTimeout>;
    private opening?: ReturnType<typeof setTimeout>;

    /** key null: a card of which only the back is known. */
    constructor(
        public key: CardKey | null,
        public info: CardInfo | null,
        { down = false, tag = 'button' }: { down?: boolean; tag?: string } = {},
    ) {
        this.isDown = down;
        const el = (this.el = document.createElement(tag));

        if (tag === 'button') {
            (el as HTMLButtonElement).type = 'button';
        }

        el.className = `card${down ? ' down' : ''}`;
        el.innerHTML =
            '<span class="turn" aria-hidden="true"><span class="side front"><span class="flood"></span><canvas></canvas>' +
            '<span class="face"><span class="cost"></span><b class="nm"></b><span class="tx"></span></span><span class="rim"></span></span>' +
            '<span class="side back"><span class="flood"></span><canvas></canvas></span></span>';
        this.turnEl = el.firstElementChild as HTMLElement;
        const [f, b] = el.querySelectorAll('canvas');
        this.front = new Dots(f, { picture: key ?? 'back' });
        this.back = new Dots(b, { picture: 'back' });
        this.front.size(CARD_W);
        this.back.size(CARD_W);

        if (key && info) {
            this.become(key, info);
        }

        this.label();
        this.ink();
        all.add(this);
    }
    /** What is on its front: known from the start, or only when the round is shown. */
    become(key: CardKey, info: CardInfo) {
        this.key = key;
        this.info = info;
        const q = (s: string) => this.el.querySelector(s) as HTMLElement;
        this.el.dataset.card = key;
        this.el.toggleAttribute('data-rare', info.rare);
        q('.cost').innerHTML = '<i></i>'.repeat(info.cost);
        q('.nm').textContent = info.name;
        q('.nm').classList.toggle('long', info.name.length > 11);
        q('.tx').textContent = info.text;
        q('.tx').classList.toggle('long', info.text.length > 54);
        this.front.show(key);
        this.label();
    }
    label(more = '') {
        const i = this.info;
        this.el.setAttribute(
            'aria-label',
            this.isDown || !i
                ? `A card, face down${more ? `. ${more}` : ''}`
                : `${i.name}, costs ${i.cost}${i.rare ? ', rare' : ''}. ${i.text}${more ? ` ${more}` : ''}`,
        );
    }
    private ink() {
        const own = this.owner;
        const ink = own ? own.ink : css('--card-ink');
        const faint = own
            ? own.ink === '#111'
                ? 'rgba(17,17,17,.2)'
                : 'rgba(255,255,255,.25)'
            : css('--card-dot');
        this.el.style.color = own ? ink : '';
        this.front.paint(ink, faint);
        this.back.paint(ink, faint);
    }
    /** Puts the card somewhere (its middle), over `ms`. */
    at(pos: Partial<Place>, ms = 350, ease = 'cubic-bezier(.2,.8,.2,1)') {
        Object.assign(this.pos, pos);
        const { x, y, rot, k } = this.pos;
        const s = this.el.style;
        s.transition = ms && !RM.matches ? `transform ${ms}ms ${ease}` : 'none';
        s.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${k.toFixed(4)})`;
        s.setProperty('--k', k.toFixed(4));
        // Too small to be seen: inside an orb or in the eye.
        this.el.removeAttribute('aria-hidden');

        if (k < 0.05) {
            this.el.setAttribute('aria-hidden', 'true');
        }

        return this;
    }
    /** In the hand or in the show it is ready to move. On the table it rests, and costs nothing. */
    hot(on: boolean) {
        clearTimeout(this.cooling);

        if (on) {
            this.el.classList.add('hot');
        } else {
            this.cooling = setTimeout(
                () => this.el.classList.remove('hot'),
                600,
            );
        }

        return this;
    }
    z(n: number) {
        this.el.style.zIndex = String(n);

        return this;
    }
    /** Turns the card over. Up: the eye on the back opens first, then the picture grows out of the middle. */
    turn(up: boolean, ms = 460) {
        if (up === !this.isDown) {
            return;
        }

        this.isDown = !up;
        this.label();
        clearTimeout(this.opening);
        const wait = up && !RM.matches ? ms * 0.28 : 0;
        this.turnEl.style.transitionDuration = `${ms}ms`;
        this.turnEl.style.transitionDelay = `${wait}ms`;
        // With this easing (spy.css) the card stands on its edge after 36% of the time.
        this.turnEl.style.setProperty(
            '--half',
            RM.matches ? '0s' : `${wait + ms * 0.36}ms`,
        );

        if (up) {
            this.back.lid(1, ms * 0.4);
            this.opening = setTimeout(() => this.front.bloom(), ms * 0.55);
        } else {
            this.back.lid(0, ms * 0.8);
        }

        this.el.classList.toggle('down', !up);
    }
    /** The colours of a player; null: black and white again. */
    own(look: Look | null) {
        this.floods.forEach((f) => f.stop());
        this.floods = [];
        this.owner = look;

        if (look) {
            this.floods = [
                ...this.el.querySelectorAll<HTMLElement>('.flood'),
            ].map((h) => {
                h.textContent = '';

                return blobs(h, look, { speed: 1.4 });
            });
        }

        void this.el.offsetWidth;
        this.el.classList.toggle('owned', !!look);
        this.ink();

        return this;
    }
    /** How many of its energy cells are paid. */
    fill(n: number) {
        this.el
            .querySelectorAll('.cost i')
            .forEach((e, i) => e.classList.toggle('in', i < n));

        return this;
    }
    /** Can be played: it moves. Cannot: it is still, and pale. */
    can(on: boolean) {
        this.el.classList.toggle('off', !on);
        this.front.live(on);
        this.front.dim(on ? 1 : 0.34);
    }
    tilt(rx: number, ry: number) {
        const on = !!(rx || ry);
        this.turnEl.classList.toggle('tilt', on);
        this.turnEl.style.transform = on
            ? `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`
            : '';
    }
    remove() {
        all.delete(this);
        clearTimeout(this.opening);
        clearTimeout(this.cooling);
        this.front.stop();
        this.back.stop();
        this.floods.forEach((f) => f.stop());
        this.el.remove();
    }
    /** Light or dark has changed. */
    static repaint() {
        all.forEach((c) => c.ink());
    }
}

if (typeof matchMedia === 'function') {
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () =>
        Card.repaint(),
    );
}
