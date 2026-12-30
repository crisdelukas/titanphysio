/* Titan Physio — interactions (no dependencies). Also used by impressum.html, so every block checks its elements exist. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Practice: reveal each large frame like a curtain, then let the photo drift slowly inside it */
  const frames = $$('.pg__frame');
  // observe the row (a fully clipped element can report no intersection), then open its frame
  const frameIO = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.querySelector('.pg__frame').classList.add('in'); frameIO.unobserve(e.target); } }), { threshold: .2 });
  $$('.pg__row').forEach(r => frameIO.observe(r));
  function driftFrames() {
    if (reduce) return;
    frames.forEach(f => {
      const r = f.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      f.style.setProperty('--pp', ((r.top + r.height / 2) / innerHeight - .5).toFixed(3));
    });
  }


  /* Header stays transparent over the hero scene, turns solid afterwards.
     The section counter is hidden while the hero's own scroll meter is visible. */
  const header = $('#header');
  const stage = $('.hero-stage');
  const counter = $('.counter');
  const onScrollHeader = () => {
    const end = stage ? stage.offsetTop + stage.offsetHeight - innerHeight : 0;
    const sticky = stage && stage.offsetHeight > innerHeight + 1; // compact (non-sticky) hero on phones
    header.classList.toggle('is-solid', sticky ? scrollY > end + 2 : scrollY > 40); // solid as soon as the hero starts scrolling away
    const foot = $('.site-footer');
    const overFooter = foot && foot.getBoundingClientRect().top < innerHeight - 40; // no counter on top of the footer
    if (counter) counter.classList.toggle('is-hidden', scrollY < end + innerHeight * .5 || overFooter);
  };

  /* Mobile menu */
  const burger = $('.burger'), menu = $('#mobile-menu');
  const setMenu = open => {
    burger.setAttribute('aria-expanded', open);
    menu.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));

  /* Reveal on scroll (staggered within each parent) */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const sibs = $$('.reveal', e.target.parentElement);
      e.target.style.transitionDelay = (Math.max(0, sibs.indexOf(e.target)) % 6) * 80 + 'ms';
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  const bandIO = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: .4 });
  $$('.band').forEach(b => bandIO.observe(b));

  /* Services accordion (one open at a time) */
  $$('.svc__head').forEach(btn => btn.addEventListener('click', () => {
    const li = btn.parentElement, open = !li.classList.contains('is-open');
    $$('.svc.is-open').forEach(o => { o.classList.remove('is-open'); $('.svc__head', o).setAttribute('aria-expanded', 'false'); });
    li.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open);
  }));

  /* Section counter + active nav link */
  const sections = $$('section[data-index]');
  const counterN = $('#counter-n'), counterBar = $('#counter-bar');
  const navLinks = $$('.nav a');
  const secIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    counterN.textContent = e.target.dataset.index;
    navLinks.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(s => secIO.observe(s));

  /* Scroll-linked parallax for the image band (hero motion lives in js/hero.js) */
  const parallax = $$('.parallax');
  let ticking = false;
  /* "Our approach": the hero light continues and travels down the section with the scroll */
  const approach = $('#approach'), apLight = $('.approach__light');
  const LIGHT = { screenY: .58, maxOpacity: 1, fadeOut: .3 }; // fractions of the screen / section
  const moveLight = () => {
    if (!approach || !apLight) return;
    const w = innerWidth, r = approach.getBoundingClientRect();
    const W = w <= 700 ? 1.25 * w : Math.min(.79 * w, 1150);   // hero halo size
    const size = W * 1.11, cx = .43 * w + W / 2;                 // where the hero light ends
    // same light as the hero: while the hero leaves, both use window.titanLightCenterY, so they line up exactly
    const stageEl = $('.hero-stage');
    const sticky = stageEl && stageEl.offsetHeight > innerHeight + 1 && window.titanLightCenterY;
    let screenY;
    if (sticky) {
      const post = Math.max(0, innerHeight - stageEl.getBoundingClientRect().bottom);
      screenY = window.titanLightCenterY(post, innerHeight, .45 * innerHeight + W / 2);
      LIGHT.maxOpacity = window.titanLightOpacity(post);
    } else { // compact hero (phones): the light rises out of the join and settles mid-screen
      screenY = innerHeight * LIGHT.screenY; LIGHT.maxOpacity = .62 * Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * .9)));
    }
    const cy = reduce ? r.height * .4 : Math.max(0, Math.min(r.height, screenY - r.top));
    const t = cy / r.height;
    const o = LIGHT.maxOpacity * Math.min(1, (1 - t) / LIGHT.fadeOut); // full from the start (continuity), dissolves at the bottom
    approach.style.setProperty('--ls', size + 'px');
    approach.style.setProperty('--lx', (cx - size / 2).toFixed(1) + 'px');
    approach.style.setProperty('--ly', (cy - size / 2).toFixed(1) + 'px');
    approach.style.setProperty('--lo', Math.max(0, o).toFixed(3));
  };


  /* Services atlas: the section is as tall as the row is wide; vertical scroll moves the row sideways.
     Each card "comes into focus" (annotation appears, image settles) as it reaches the left third. */
  const atlas = $('.atlas'), track = $('.atlas__track'), atlasI = $('#atlas-i');
  const cards = $$('.atlas__card');
  const sizeAtlas = () => {
    if (!atlas) return;
    const sticky = innerWidth > 700 && !reduce;
    atlas.style.height = sticky ? (innerHeight + Math.max(0, track.scrollWidth - innerWidth)) + 'px' : '';
  };
  const moveAtlas = () => {
    if (!atlas) return;
    const sticky = innerWidth > 700 && !reduce;
    const dist = Math.max(0, track.scrollWidth - innerWidth);
    const r = atlas.getBoundingClientRect();
    const p = sticky ? Math.max(0, Math.min(1, -r.top / Math.max(1, atlas.offsetHeight - innerHeight))) : 0;
    if (sticky) track.style.setProperty('--ax', (-p * dist).toFixed(1) + 'px');
    atlas.style.setProperty('--ap', p.toFixed(4));
    let best = 0, bestD = 1e9;
    cards.forEach((c, i) => {
      const b = c.getBoundingClientRect(), cx = b.left + b.width / 2;
      const target = sticky ? innerWidth * .32 : innerWidth / 2;
      const d = Math.abs(cx - target);
      if (d < bestD) { bestD = d; best = i; }
      const f = Math.max(0, 1 - d / (b.width * 1.1));
      c.style.setProperty('--f', (f * f * (3 - 2 * f)).toFixed(3));
    });
    if (atlasI) atlasI.textContent = String(best + 1).padStart(2, '0'); // cards only (the divider is not a card)
  };
  if (atlas) $('.atlas__viewport').addEventListener('scroll', moveAtlas, { passive: true });
  addEventListener('resize', sizeAtlas);
  addEventListener('load', () => { sizeAtlas(); moveAtlas(); });
  sizeAtlas();

  const frame = () => {
    ticking = false;
    onScrollHeader();
    moveLight();
    moveAtlas();
    driftFrames();
    const max = document.documentElement.scrollHeight - innerHeight;
    if (counterBar) counterBar.style.setProperty('--prog', max > 0 ? scrollY / max : 0);
    if (reduce) return;
    parallax.forEach(el => {
      const r = el.parentElement.getBoundingClientRect();
      const p = (innerHeight - r.top) / (innerHeight + r.height); // 0 → 1 while crossing viewport
      if (p > -0.1 && p < 1.1) el.style.setProperty('--p', (p - .5).toFixed(3));
    });
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  addEventListener('resize', frame);
  frame();

  /* Map: insert the Google Maps iframe only when the visitor asks for it */
  const map = $('.map');
  if (map) $('.map__load', map).addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = map.dataset.src; f.title = 'Map: Titan Physio, Allschwilerstrasse 14, Basel';
    f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade'; f.allowFullscreen = true;
    map.appendChild(f); $('.map__placeholder', map).remove();
  });

  /* Practice: reveal each large frame like a curtain, then let the photo drift slowly inside it */
  /* Footer: the light follows the cursor (eased); on touch screens it drifts slowly on its own */
  const footer = $('.site-footer'), fLight = $('.footer__light');
  if (footer && fLight) {
    let tx = .6, ty = .55, cx = tx, cy = ty, running = false, inView = false;
    /* TITAN PHYSIO picks up the same light: lit where the light is, almost transparent elsewhere */
    const titanSvg = $('.titan-lit'), glow = $('#titan-glow'), physio = $('.footer__mark .brand__physio');
    const litLetters = (lx, ly) => {           // light centre in footer pixels
      const f = footer.getBoundingClientRect(), R = fLight.offsetWidth * .42;   // reach of the light on the letters
      if (window.titanSkin) window.titanSkin.render(lx, ly, fLight.offsetWidth * .5); // skin relief under the same light (js/skin.js)
      if (titanSvg && glow) {
        const b = titanSvg.getBoundingClientRect(), vb = titanSvg.viewBox.baseVal, k = vb.width / b.width;
        glow.setAttribute('cx', (vb.x + (lx - (b.left - f.left)) * k).toFixed(1));
        glow.setAttribute('cy', (vb.y + (ly - (b.top - f.top)) * k).toFixed(1));
        glow.setAttribute('r', (R * k).toFixed(1));
      }
      if (physio) {
        const b = physio.getBoundingClientRect();
        physio.style.setProperty('--gx', (lx - (b.left - f.left)).toFixed(1) + 'px');
        physio.style.setProperty('--gy', (ly - (b.top - f.top)).toFixed(1) + 'px');
        physio.style.setProperty('--gr', R.toFixed(1) + 'px');
      }
    };
    const touch = matchMedia('(hover: none)').matches;
    const step = t => {
      if (touch && !reduce) { tx = .5 + .28 * Math.sin(t / 2600); ty = .5 + .22 * Math.cos(t / 3400); }
      cx += (tx - cx) * .06; cy += (ty - cy) * .06;
      footer.style.setProperty('--fx', (cx * footer.clientWidth).toFixed(1) + 'px');
      footer.style.setProperty('--fy', (cy * footer.clientHeight).toFixed(1) + 'px');
      litLetters(cx * footer.clientWidth, cy * footer.clientHeight);
      if (inView && !reduce) requestAnimationFrame(step); else running = false;
    };
    const start = () => { if (!running) { running = true; requestAnimationFrame(step); } };
    footer.addEventListener('pointermove', e => {
      const r = footer.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; start();
    });
    new IntersectionObserver(es => { inView = es[0].isIntersecting; if (inView) start(); }).observe(footer);
    step(0);
  }

  /* Practice gallery: open each image full size */
  const lb = $('.lightbox');
  if (lb) {
    $$('.pg__open').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      $('img', lb).src = a.getAttribute('href'); $('img', lb).alt = $('img', a).alt;
      $('.lightbox__cap', lb).textContent = (a.closest('figure').querySelector('figcaption')?.textContent || a.getAttribute('aria-label').replace('Open image: ','')).replace(/^\d+/, m => m + '  ');
      lb.showModal();
    }));
    $('.lightbox__close', lb).addEventListener('click', () => lb.close());
    lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  }

  /* Contact form: submit via fetch (Formspree), stay on page */
  const form = $('.form'), status = $('.form__status');
  if (form) form.addEventListener('submit', async ev => {
    if (form.action.includes('YOUR_FORM_ID')) { ev.preventDefault(); status.textContent = 'Form not connected yet (draft).'; return; }
    ev.preventDefault();
    status.textContent = 'Sending…';
    try {
      const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error();
      form.reset();
      status.textContent = 'Thank you — we will get back to you soon.';
    } catch {
      status.textContent = 'Something went wrong. Please write to aaron.deza@hin.physio.';
    }
  });
})();
