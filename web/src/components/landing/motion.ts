import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: 'power2.out', duration: 0.5 });

const mm = gsap.matchMedia();

mm.add(
  {
    wide: '(min-width: 821px) and (prefers-reduced-motion: no-preference)',
    narrow: '(max-width: 820px) and (prefers-reduced-motion: no-preference)',
  },
  (ctx) => {
    const travel = ctx.conditions?.wide ? 24 : 16;

    // Hero: headline, then lede, then buttons; the buttons stay clickable throughout.
    gsap
      .timeline()
      .from('#hero .badge', { autoAlpha: 0, y: travel / 2 })
      .from('[data-hero-title]', { autoAlpha: 0, y: travel, duration: 0.6 }, '-=0.3')
      .from('[data-hero-lede]', { autoAlpha: 0, y: travel }, '-=0.3')
      .from('[data-hero-cta] > *', { y: travel / 2, stagger: 0.07 }, '-=0.3')
      .from('#hero .hero-facts', { autoAlpha: 0 }, '-=0.2')
      .from('[data-scene-slot]', { autoAlpha: 0, scale: 0.96, duration: 0.8 }, 0.2);

    // Section heads, cards and drawings: once, as they enter.
    const reveals = gsap.utils.toArray<HTMLElement>('[data-reveal]').filter((el) => !el.closest('#hero') && !el.hasAttribute('data-step'));
    ScrollTrigger.batch(reveals, {
      start: 'top 88%',
      once: true,
      onEnter: (els) => {
        const inView = els.filter((el) => el.getBoundingClientRect().bottom > 0);
        if (inView.length) gsap.from(inView, { autoAlpha: 0, y: travel, stagger: 0.07 });
      },
    });

    // Prompt steps appear in their order: prompt -> model -> export.
    const steps = gsap.utils.toArray<HTMLElement>('[data-step]');
    if (steps.length) {
      ScrollTrigger.create({
        trigger: steps[0],
        start: 'top 85%',
        once: true,
        onEnter: () => {
          if (steps[steps.length - 1].getBoundingClientRect().bottom > 0) {
            gsap.from(steps, { autoAlpha: 0, y: travel, stagger: 0.18 });
          }
        },
      });
    }
  },
);

document.fonts.ready.then(() => ScrollTrigger.refresh());
