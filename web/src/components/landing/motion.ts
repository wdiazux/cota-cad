import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: 'power2.out', duration: 0.5 });

const mm = gsap.matchMedia();

// Elements are hidden only here, in the motion-allowed branch: without JS or under reduced motion all stay visible.
mm.add(
  {
    wide: '(min-width: 821px) and (prefers-reduced-motion: no-preference)',
    narrow: '(max-width: 820px) and (prefers-reduced-motion: no-preference)',
  },
  (ctx) => {
    const travel = ctx.conditions?.wide ? 16 : 12;
    const inView = (el: Element) => el.getBoundingClientRect().top < window.innerHeight * 0.92;

    // Section heads, cards and drawings below the fold fade in once as they enter; nothing is ever hidden again.
    const reveals = gsap.utils
      .toArray<HTMLElement>('[data-reveal]')
      .filter((el) => !el.closest('#hero') && !el.hasAttribute('data-step') && !inView(el));
    gsap.set(reveals, { autoAlpha: 0, y: travel });
    ScrollTrigger.batch(reveals, {
      start: 'top 92%',
      once: true,
      onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, stagger: 0.07, overwrite: true }),
    });

    // Prompt steps appear in their order: prompt -> model -> export.
    const steps = gsap.utils.toArray<HTMLElement>('[data-step]');
    if (steps.length && !inView(steps[0])) {
      gsap.set(steps, { autoAlpha: 0, y: travel });
      ScrollTrigger.create({
        trigger: steps[0],
        start: 'top 92%',
        once: true,
        onEnter: () => gsap.to(steps, { autoAlpha: 1, y: 0, stagger: 0.15, overwrite: true }),
      });
    }
  },
);

document.fonts.ready.then(() => ScrollTrigger.refresh());
