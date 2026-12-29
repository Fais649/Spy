/**
 * Shrinks a page so that nothing has to scroll: `zoom` on the element, down to `least` (below that it scrolls after
 * all). Never larger than drawn. Tells `onscale` how large it is now.
 */
export function fit(
    node: HTMLElement,
    { on, onscale }: { on: boolean; onscale: (scale: number) => void },
) {
    let scale = 1;

    function measure() {
        let next = 1;

        if (on) {
            // The size it would have unshrunk: columns and gaps depend on the window, not on the zoom.
            node.style.zoom = '1';
            const high = node.offsetHeight;
            const wide = node.scrollWidth;
            const least = innerWidth > innerHeight ? 0.5 : 0.78;
            next = Math.max(
                least,
                Math.min(
                    1,
                    innerHeight / high,
                    document.documentElement.clientWidth / wide,
                ),
            );
            next = Math.floor(next * 1000) / 1000;
        }

        node.style.zoom = next === 1 ? '' : String(next);

        if (next !== scale) {
            scale = next;
            onscale(next);
        }
    }
    const seen = new ResizeObserver(measure);
    const start = () => {
        seen.disconnect();

        if (on) {
            // Its size after a measurement is the one of the same content, shrunk by the same: it settles at once.
            seen.observe(node);
        }

        measure();
    };
    addEventListener('resize', measure);
    start();

    return {
        update(now: { on: boolean; onscale: (scale: number) => void }) {
            onscale = now.onscale;

            if (now.on !== on) {
                on = now.on;
                start();
            }
        },
        destroy() {
            seen.disconnect();
            removeEventListener('resize', measure);
        },
    };
}
