// The site's own scrollbar: a short thumb of fixed height riding a track,
// drawn in place of the native one wherever a pointer can use it. The page
// carries one for the document, and the project rail one for itself.
//
// The native bar stays in charge of everything else — the wheel, touch,
// keyboard focus inside the scroller — and is only hidden from view. That is
// the stylesheet's job, from the first paint and under the same media query
// as `enabled` below: hiding it from here showed the native bar until the
// script ran.

interface ScrollTarget {
  position(): number;
  maximum(): number;
  viewport(): number;
  scrollTo(top: number): void;
  /** Where scroll events arrive, and what is watched for a change in size. */
  events: Window | HTMLElement;
  watch: HTMLElement[];
}

function windowTarget(): ScrollTarget {
  const root = document.documentElement;
  return {
    position: () => scrollY,
    maximum: () => Math.max(0, root.scrollHeight - root.clientHeight),
    viewport: () => innerHeight,
    scrollTo: (top) => window.scrollTo(0, top),
    events: window,
    watch: [document.body, root],
  };
}

function elementTarget(element: HTMLElement): ScrollTarget {
  return {
    position: () => element.scrollTop,
    maximum: () => Math.max(0, element.scrollHeight - element.clientHeight),
    viewport: () => element.clientHeight,
    scrollTo: (top) => element.scrollTo(0, top),
    events: element,
    // The rail's own box does not change size when its content does.
    watch: [element, ...Array.from(element.children, (child) => child as HTMLElement)],
  };
}

/**
 * Drives `track` (a `role="scrollbar"` element holding one `span` thumb) for
 * the window, or for an element that scrolls on its own. Torn down on the next
 * client-side navigation.
 */
export function mountScrollbar(track: HTMLElement, scroller: HTMLElement | null): void {
  const thumb = track.querySelector('span');
  if (!thumb) return;

  const target = scroller ? elementTarget(scroller) : windowTarget();
  const enabled = matchMedia('(pointer: fine) and (forced-colors: none)');
  const controller = new AbortController();
  const { signal } = controller;
  let frame = 0;
  let dragOffset: number | null = null;

  const thumbHeight = () => thumb.offsetHeight || 1;
  const travel = () => Math.max(1, track.clientHeight - thumbHeight());

  function update() {
    frame = 0;
    const max = target.maximum();
    const active = enabled.matches && max > 0;
    track.hidden = !active;
    const progress = max > 0 ? Math.min(1, Math.max(0, target.position() / max)) : 0;
    thumb!.style.transform = `translateY(${progress * travel()}px)`;
    track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function scrollToPointer(y: number) {
    const top = y - track.getBoundingClientRect().top - (dragOffset ?? thumbHeight() / 2);
    target.scrollTo((top / travel()) * target.maximum());
  }

  track.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragOffset = event.target === thumb ? event.clientY - thumb.getBoundingClientRect().top : thumbHeight() / 2;
      track.setPointerCapture(event.pointerId);
      track.focus({ preventScroll: true });
      scrollToPointer(event.clientY);
    },
    { signal },
  );
  track.addEventListener(
    'pointermove',
    (event) => {
      if (dragOffset !== null) scrollToPointer(event.clientY);
    },
    { signal },
  );
  track.addEventListener(
    'lostpointercapture',
    () => {
      dragOffset = null;
    },
    { signal },
  );
  track.addEventListener(
    'keydown',
    (event) => {
      const position = target.position();
      const page = target.viewport() * 0.9;
      const targets: Record<string, number> = {
        ArrowDown: position + 40,
        ArrowUp: position - 40,
        PageDown: position + page,
        PageUp: position - page,
        Home: 0,
        End: target.maximum(),
      };
      if (!(event.key in targets)) return;
      event.preventDefault();
      target.scrollTo(targets[event.key]);
    },
    { signal },
  );

  const observer = new ResizeObserver(scheduleUpdate);
  target.watch.forEach((element) => observer.observe(element));
  target.events.addEventListener('scroll', scheduleUpdate, { passive: true, signal });
  window.addEventListener('resize', scheduleUpdate, { signal });
  enabled.addEventListener('change', scheduleUpdate, { signal });
  document.addEventListener(
    'astro:before-swap',
    () => {
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  update();
}
