/* =====================================================================
   MARIANA GONCALVES · THE LIVING CREATIVE ARCHIVE — interacción
   · Funciona sin GSAP: el núcleo (idioma, casos, Moky, banana) usa
     requestAnimationFrame. GSAP solo añade animaciones decorativas.
   · Contenido en assets/js/content.js
   ===================================================================== */
(() => {
'use strict';

/* ---------- Utilidades ---------- */
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (a, b, v) => Math.min(b, Math.max(a, v));
const T = window.I18N, PROJECTS = window.PROJECTS, CONTACT = window.CONTACT;
const mqDesk = matchMedia('(min-width:1024px)');
const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
const mqHover = matchMedia('(hover:hover) and (pointer:fine)');
let REDUCED = mqReduce.matches;
mqReduce.addEventListener && mqReduce.addEventListener('change', e => (REDUCED = e.matches));
const isDesk = () => mqDesk.matches;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* modo privado */ } }
};
/* Historial a prueba de entornos restringidos (p. ej. un iframe con sandbox) */
const hs = {
  push(...a) { try { history.pushState(...a); return true; } catch (e) { return false; } },
  replace(...a) { try { history.replaceState(...a); } catch (e) { /* sin historial: la web sigue funcionando */ } }
};
let kbUser = false;  // ¿la última interacción fue con teclado? (para gestionar el foco)
addEventListener('keydown', e => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') kbUser = true; }, true);
addEventListener('pointerdown', () => (kbUser = false), true);

/* Curvas de movimiento */
const E = {
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inCubic: t => t * t * t,
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  inBack: t => { const c1 = 1.4, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
  outElastic: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 9 - .75) * (2 * Math.PI) / 3.4) + 1
};
/* Tween mínimo (sin dependencias) */
function animate({ from, to, dur = .5, ease = E.outCubic, delay = 0, update, done }) {
  let raf = 0, timer = 0, stopped = false;
  const run = () => {
    if (REDUCED || dur <= 0) { update(to); done && done(); return; }
    const t0 = performance.now();
    const step = now => {
      if (stopped) return;
      const p = Math.min(1, (now - t0) / (dur * 1000));
      update(from + (to - from) * ease(p));
      if (p < 1) raf = requestAnimationFrame(step); else done && done();
    };
    raf = requestAnimationFrame(step);
  };
  if (delay > 0 && !REDUCED) timer = setTimeout(run, delay * 1000); else run();
  return { stop() { stopped = true; clearTimeout(timer); cancelAnimationFrame(raf); } };
}
const G = () => (window.gsap && !REDUCED ? window.gsap : null);

/* =====================================================================
   IDIOMA (ES por defecto · ?lang=en · se recuerda en localStorage)
   ===================================================================== */
let lang = (() => {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'es' || q === 'en') return q;
  const s = store.get('mg-lang');
  return s === 'en' ? 'en' : 'es';
})();
const t = (k, vars) => {
  let s = (T[lang] && T[lang][k] != null) ? T[lang][k] : (T.es[k] != null ? T.es[k] : '');
  if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(b);
  return s;
};
const L = o => (o && typeof o === 'object' && !Array.isArray(o) && ('es' in o)) ? (o[lang] != null ? o[lang] : o.es) : o;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function applyI18n() {
  document.documentElement.lang = lang;
  document.title = t('meta.title');
  const md = $('meta[name="description"]'); if (md) md.setAttribute('content', t('meta.desc'));
  $$('[data-i18n]').forEach(el => { const v = t(el.dataset.i18n); if (v) el.textContent = v; });
  $$('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  $$('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  $$('[data-i18n-alt]').forEach(el => el.setAttribute('alt', t(el.dataset.i18nAlt)));
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  buildRansom();
  buildMarquee();
  const hint = $('#hero-drawhint');
  if (hint) hint.textContent = t(mqHover.matches ? 'hero.drawMouse' : 'hero.drawTouch');
  const fileName = $('#file-name');
  if (fileName) fileName.textContent = window.HERO_FILES[lang][fileIdx % window.HERO_FILES[lang].length];
  decorateDoodles(document);
}
let fileIdx = 0;

/* =====================================================================
   GARABATOS A MANO: círculos y subrayados que se dibujan sobre palabras
   (<span data-doodle="circle|underline">). El trazo se calcula en píxeles
   reales para que el grosor sea el de un rotulador, no se deforme.
   ===================================================================== */
const doodleIO = ('IntersectionObserver' in window) ? new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  drawStroke(e.target);
  doodleIO.unobserve(e.target);
}), { rootMargin: '0px 0px -12% 0px' }) : null;
function drawStroke(svg) {
  const p = svg.querySelector('path');
  if (!p || REDUCED || !p.animate) return;
  let len = 400; try { len = p.getTotalLength(); } catch (e) { /* */ }
  p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
  p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 900, delay: 150, easing: 'cubic-bezier(.6,.05,.3,1)', fill: 'forwards' })
    .onfinish = () => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; };
}
function decorateDoodles(root, redraw = false) {
  $$('[data-doodle]', root).forEach(el => {
    let svg = el.querySelector(':scope > svg.doodle');
    if (svg && !redraw) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    const kind = el.dataset.doodle;
    let W, H, x, y, d;
    if (kind === 'underline') {
      W = w + 6; H = Math.max(10, fs * .55); x = -3; y = h - H * .35;
      d = `M2 ${H * .62} C ${W * .24} ${H * .18}, ${W * .46} ${H * .98}, ${W * .66} ${H * .5} S ${W * .9} ${H * .22}, ${W - 2} ${H * .58}`;
    } else {
      const px = fs * .42, py = fs * .34;
      W = w + px * 2; H = h + py * 2; x = -px; y = -py;
      d = `M${W * .2} ${H * .1} C ${W * .52} ${-H * .03}, ${W * .93} ${H * .03}, ${W * .975} ${H * .44}` +
          ` C ${W * 1.01} ${H * .82}, ${W * .7} ${H * .99}, ${W * .45} ${H * .96}` +
          ` C ${W * .12} ${H * .93}, ${W * .0} ${H * .72}, ${W * .03} ${H * .46}` +
          ` C ${W * .06} ${H * .18}, ${W * .32} ${H * .05}, ${W * .64} ${H * .06}`;
    }
    const fresh = !svg;
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'doodle'); svg.setAttribute('aria-hidden', 'true'); svg.innerHTML = '<path/>'; el.appendChild(svg); }
    svg.setAttribute('viewBox', `0 0 ${W.toFixed(1)} ${H.toFixed(1)}`);
    Object.assign(svg.style, { left: x.toFixed(1) + 'px', top: y.toFixed(1) + 'px', width: W.toFixed(1) + 'px', height: H.toFixed(1) + 'px' });
    svg.querySelector('path').setAttribute('d', d);
    if (fresh) { if (doodleIO) doodleIO.observe(svg); }
  });
}
function setLang(next) {
  if (next !== 'es' && next !== 'en') return;
  lang = next;
  store.set('mg-lang', lang);
  applyI18n();
  renderProjects();
  if (caseState.open) renderCase(caseState.index, { keepScroll: true });
  setURL(true);
  requestAnimationFrame(layoutAll);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lang]');
  if (b) setLang(b.dataset.lang);
});

/* URL compartible: ?lang=en#caso-othra */
function urlFor(caseId) {
  const u = new URL(location.href);
  if (lang === 'es') u.searchParams.delete('lang'); else u.searchParams.set('lang', lang);
  u.hash = caseId ? 'caso-' + caseId : (location.hash.startsWith('#caso-') ? '' : location.hash);
  return u.pathname + u.search + u.hash;
}
function setURL(replace) {
  const id = caseState.open ? PROJECTS[caseState.index].id : null;
  const state = id ? { caso: id } : null;
  if (replace) hs.replace(state, '', urlFor(id)); else hs.push(state, '', urlFor(id));
}
const caseFromHash = () => {
  const m = location.hash.match(/^#caso-([\w-]+)/);
  return m ? PROJECTS.findIndex(p => p.id === m[1]) : -1;
};

/* Sticker PORTAFOLIO: letras recortadas con colores alternos */
function buildRansom() {
  const box = $('#ransom'); if (!box) return;
  let n = 0;
  box.innerHTML = t('hero.ransom').split('|').map(row =>
    `<div class="ransom__row">${[...row].map(c => `<span class="c${(n++ * 3) % 7}">${esc(c)}</span>`).join('')}</div>`).join('');
}
/* Cinta de disciplinas (dos mitades idénticas → bucle continuo) */
function buildMarquee() {
  const words = [1, 2, 3, 4, 5].map(i => t('marquee.' + i));
  const seq = words.map(w => `<span>${esc(w)}</span>`).join('');
  $('#marquee').innerHTML = seq + seq + seq + seq;
  $('#marquee-sr').textContent = words.join(', ');
}

/* =====================================================================
   ÍNDICE DE PROYECTOS — cada uno con su propia composición
   ===================================================================== */
const ARROW = '<svg class="arr" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><path d="M1 6h15M11 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SCRIB = '<svg class="scribble" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8 C 40 2, 80 11, 120 5 S 180 4, 198 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
const img = (src, cls, alt = '', size) => `<img class="${cls}" src="${src}" alt="${esc(alt)}"${size ? ` width="${size[0]}" height="${size[1]}"` : ''} loading="lazy" decoding="async">`;

function projMedia(p, i) {
  let inner = '';
  if (p.layout === 'landscape') {
    inner = `<span class="scrib scrib--hatch scrib--p1"></span><span class="proj__frame">${img(p.cover, 'proj__img', '', p.coverSize)}</span>
      <span class="index-card"><img class="clip" src="assets/svg/binder-clip.svg" alt=""><span class="holes"></span>${esc(t('work.card'))}<b>${p.index}</b>${esc(L(p.tags).slice(0, 2).join(' · '))}</span>`;
  } else if (p.layout === 'portrait') {
    inner = `<span class="proj__frame">${img(p.cover, 'proj__img', '', p.coverSize)}</span>
      ${p.thumb ? `<span class="proj__thumbwrap"><span class="scrib scrib--ball scrib--p2"></span>${img(p.thumb, 'proj__thumb', '', p.thumbSize)}<img class="proj__pin" src="assets/svg/safety-pin.svg" alt="" width="220" height="70"></span>` : ''}`;
  } else if (p.layout === 'wide') {
    inner = `<span class="scrib scrib--loops scrib--p3"></span><span class="proj__frame">${img(p.cover, 'proj__img', '', p.coverSize)}</span>
      <svg class="stamp" viewBox="0 0 120 120"><defs><path id="stamp-work" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs>
        <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width="1.6"/>
        <text><textPath href="#stamp-work">${esc(t('work.stamp'))}</textPath></text>
        <text x="60" y="68" text-anchor="middle" style="font:900 24px var(--f-display);letter-spacing:-1px">${p.index}</text></svg>`;
  } else if (p.layout === 'fan') {
    inner = `<span class="scrib scrib--burst scrib--p4"></span><span class="fan"><span class="vinyl-disc"></span>${(p.fan || [p.cover]).map(s => img(s, 'fan__img')).join('')}</span>`;
  }
  return `<div class="proj__media" data-open="${i}" aria-hidden="true">${inner}</div>`;
}
function projInfo(p, i) {
  return `<div class="proj__info">
    <span class="proj__num" data-doodle="circle" aria-hidden="true">${p.index}</span>
    <div class="proj__id"><h3 class="proj__name">${esc(p.title)}</h3><p class="mono proj__cat">${esc(L(p.discipline))}</p></div>
    <div class="proj__more">
      <p class="proj__sub">${esc(L(p.subtitle))}</p>
      <p class="proj__desc">${esc(L(p.tagline))}</p>
      <button class="proj__open" type="button" data-open="${i}" aria-label="${esc(t('work.openAria', { title: p.title }))}">${esc(t('work.open'))} ${ARROW}${SCRIB}</button>
    </div>
  </div>`;
}
let projRevealed = false;
function renderProjects() {
  $('#projects').innerHTML = PROJECTS.map((p, i) =>
    `<li class="proj proj--${p.layout}" id="proyecto-${p.id}">${projMedia(p, i)}${projInfo(p, i)}</li>`).join('');
  decorateDoodles($('#projects'));
  if (projRevealed) return;      // al cambiar de idioma no se repite la animación
  projRevealed = true;
  revealProjects();
}
$('#projects').addEventListener('click', e => {
  const el = e.target.closest('[data-open]');
  if (!el) return;
  const i = +el.dataset.open;
  openCase(i, { trigger: $(`#proyecto-${PROJECTS[i].id} .proj__open`) });
});

/* =====================================================================
   PANEL DE CASO (hash compartible, atrás del navegador, foco, Escape)
   ===================================================================== */
const caseEl = $('#case'), panel = $('#case-panel'), caseBody = $('#case-body');
const caseState = { open: false, index: 0, returnFocus: null, scrollY: 0, pushed: false };
const outside = () => [$('#main'), $('#nav'), $('#moky-rig'), $('#banana'), $('#banana-chip'), $('#menu')].filter(Boolean);
let caseIO = null;

function tile(g, p) {
  const size = g.size === 'half' ? ' tile--half' : g.size === 'third' ? ' tile--third' : '';
  return `<figure class="tile${size}${g.square ? ' tile--sq' : ''} reveal">${img(g.src, '', p.title + ' · ' + L(g.cap))}<figcaption class="tile__cap">${esc(L(g.cap))}</figcaption></figure>`;
}
function renderCase(i, { keepScroll = false } = {}) {
  const p = PROJECTS[i], th = p.theme, n = PROJECTS.length;
  const prevI = (i - 1 + n) % n, nextI = (i + 1) % n;
  const keep = keepScroll ? panel.scrollTop : 0;
  const vars = { '--bg': th.bg, '--fg': th.fg, '--muted': th.muted, '--accent': th.accent, '--hero-bg': th.heroBg, '--hero-fg': th.heroFg };
  for (const [k, v] of Object.entries(vars)) panel.style.setProperty(k, v);
  panel.setAttribute('aria-label', t('case.dialog', { title: p.title }));
  panel.removeAttribute('aria-labelledby');
  $('#case-crumb').textContent = p.title;
  $('#case-count').textContent = t('case.counter', { n: i + 1, t: n });
  const split = p.split || 3, first = p.gallery.slice(0, split), rest = p.gallery.slice(split);
  const brandTile = `<div class="tile tile--brand tile--half reveal"><small>${p.index} / ${String(n).padStart(2, '0')}</small><p class="case__brand">${esc(L(p.tagline))}</p></div>`;
  const side = p.introImage ? tile(Object.assign({ size: 'half' }, p.introImage), p) : brandTile;
  const piece = g => (g.brand ? brandTile : tile(g, p));
  caseBody.innerHTML = `
    <header class="case__head">
      <p class="case__idx"><span>${p.index}</span><span>${esc(L(p.discipline))}</span></p>
      <h2 class="case__title" id="case-title" tabindex="-1">${esc(p.title)}</h2>
      <p class="case__tagline">${esc(L(p.subtitle))}</p>
    </header>
    <div class="tiles"><figure class="tile tile--hero"><img src="${p.cover}" alt="${esc(p.title + ' · ' + L(p.subtitle))}" decoding="async"></figure></div>
    <dl class="meta">
      <div><dt>${esc(t('case.discipline'))}</dt><dd>${esc(L(p.discipline))}</dd></div>
      <div><dt>${esc(t('case.format'))}</dt><dd>${esc(L(p.format))}</dd></div>
      <div><dt>${esc(t('case.role'))}</dt><dd>${esc(L(p.role))}</dd></div>
      <div><dt>${esc(t('case.focus'))}</dt><dd>${esc(L(p.tags).join(', '))}</dd></div>
    </dl>
    <section class="case__section" aria-label="${esc(t('case.overview'))}">
      <div class="tiles">
        <div class="tile tile--text tile--half reveal"><h3>${esc(t('case.overview'))}</h3><p>${esc(L(p.context))}</p></div>
        ${side}
        ${first.map(piece).join('')}
      </div>
    </section>
    <section class="case__section" aria-label="${esc(t('case.work'))}">
      <div class="tiles">
        <div class="tile tile--text tile--half reveal"><h3>${esc(t('case.challenge'))}</h3><p>${esc(L(p.problem))}</p></div>
        <div class="tile tile--text tile--half reveal"><h3>${esc(t('case.solution'))}</h3><p>${esc(L(p.solution))}</p></div>
        ${rest.map(piece).join('')}
      </div>
    </section>
    <section class="case__section" aria-label="${esc(t('case.credits'))}">
      <h3>${esc(t('case.credits'))}</h3>
      <dl class="credits"><dt>${esc(t('case.design'))}</dt><dd>Mariana Goncalves</dd><dt>${esc(t('case.role'))}</dt><dd>${esc(L(p.role))}</dd></dl>
    </section>
    <nav class="case__nav" aria-label="${esc(t('case.prev'))} / ${esc(t('case.next'))}">
      <button type="button" data-go="${prevI}"><small>← ${esc(t('case.prev'))}</small><strong>${esc(PROJECTS[prevI].title)}</strong></button>
      <button type="button" data-go="${nextI}"><small>${esc(t('case.next'))} →</small><strong>${esc(PROJECTS[nextI].title)}</strong></button>
    </nav>`;
  panel.scrollTop = keep;
  observeReveals();
}
function observeReveals() {
  const items = $$('.reveal', caseBody);
  if (REDUCED || !('IntersectionObserver' in window)) { items.forEach(el => el.classList.add('in')); return; }
  if (caseIO) caseIO.disconnect();
  caseIO = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); caseIO.unobserve(e.target); }
  }), { root: panel, rootMargin: '0px 0px -6% 0px', threshold: .01 });
  items.forEach(el => caseIO.observe(el));
}
function openCase(i, { trigger = null, fromHistory = false } = {}) {
  if (i < 0 || i >= PROJECTS.length) return;
  const wasOpen = caseState.open;
  if (!wasOpen) {
    caseState.scrollY = scrollY;
    caseState.returnFocus = trigger || document.activeElement;
  }
  caseState.index = i;
  caseState.open = true;
  renderCase(i);
  panel.scrollTop = 0;
  if (!wasOpen) {
    closeMenu(false);
    caseEl.inert = false;
    caseEl.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('is-locked');
    outside().forEach(el => (el.inert = true));
    void caseEl.offsetWidth;                 // asegura la transición de entrada
    caseEl.classList.add('is-open');
    mokyHide(true);
    setTimeout(() => panel.focus({ preventScroll: true }), 40);
  } else {
    const ti = $('#case-title');
    ti && ti.focus({ preventScroll: true });
  }
  if (!fromHistory) {
    if (!wasOpen) caseState.pushed = hs.push({ caso: PROJECTS[i].id }, '', urlFor(PROJECTS[i].id));
    else hs.replace({ caso: PROJECTS[i].id }, '', urlFor(PROJECTS[i].id));
  }
}
function closeCase({ fromHistory = false } = {}) {
  if (!caseState.open) return;
  caseState.open = false;
  caseEl.classList.remove('is-open');
  caseEl.setAttribute('aria-hidden', 'true');
  caseEl.inert = true;
  outside().forEach(el => (el.inert = el.id === 'menu' ? !menuOpen : el.id === 'banana-chip' ? !banana.held : false));
  document.documentElement.classList.remove('is-locked');
  if (Math.abs(scrollY - caseState.scrollY) > 2) window.scrollTo(0, caseState.scrollY);
  mokyHide(false);
  let f = caseState.returnFocus;
  if (!f || !f.isConnected || f === document.body) f = $(`#proyecto-${PROJECTS[caseState.index].id} .proj__open`);
  if (f) f.focus({ preventScroll: true });
  if (!fromHistory) {
    if (caseState.pushed && history.state && history.state.caso) history.back();
    else hs.replace(null, '', urlFor(null));
  }
  caseState.pushed = false;
}
caseEl.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { closeCase(); return; }
  const go = e.target.closest('[data-go]');
  if (go) openCase(+go.dataset.go);
});
panel.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const f = $$('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])', panel).filter(el => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
addEventListener('popstate', () => {
  const i = caseFromHash();
  if (i >= 0) openCase(i, { fromHistory: true });
  else closeCase({ fromHistory: true });
  setURL(true);   // conserva ?lang= aunque la entrada anterior del historial no lo tuviera
});

/* =====================================================================
   NAVEGACIÓN: menú móvil, desplazamiento suave, color según sección
   ===================================================================== */
const nav = $('#nav'), menu = $('#menu'), menuBtn = $('.nav__menu');
let menuOpen = false;
function openMenu() {
  menuOpen = true; menu.inert = false; menu.classList.add('is-open');
  menuBtn.setAttribute('aria-expanded', 'true');
  document.documentElement.classList.add('is-locked');
  setTimeout(() => $('.menu__close').focus(), 40);
}
function closeMenu(focusBack = true) {
  if (!menuOpen) return;
  menuOpen = false; menu.classList.remove('is-open'); menu.inert = true;
  menuBtn.setAttribute('aria-expanded', 'false');
  if (!caseState.open) document.documentElement.classList.remove('is-locked');
  if (focusBack) menuBtn.focus();
}
menuBtn.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
$('.menu__close').addEventListener('click', () => closeMenu());
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (caseState.open) closeCase();
  else if (menuOpen) closeMenu();
  else if (banana.held) banana.drop();
});
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  if (id.length < 2 || id.startsWith('#caso-')) return;
  const target = document.getElementById(id.slice(1));
  if (!target) return;
  e.preventDefault();
  closeMenu(false);
  target.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
  // Si una imagen diferida cambia la altura durante el recorrido, corrige el destino al terminar
  const fix = () => { if (Math.abs(target.getBoundingClientRect().top) > 8) target.scrollIntoView({ block: 'start' }); };
  if ('onscrollend' in window) addEventListener('scrollend', fix, { once: true }); else setTimeout(fix, 1200);
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
});
const sections = $$('[data-section]');
let currentSection = 'hero';
function updateNavAndSection() {
  const navY = nav.offsetHeight * .5, midY = innerHeight * .45;
  let navTheme = 'dark', sec = currentSection;
  for (const s of sections) {
    const r = s.getBoundingClientRect();
    if (r.top <= navY && r.bottom > navY) navTheme = s.dataset.theme;
    if (r.top <= midY && r.bottom > midY) sec = s.dataset.section;
  }
  nav.classList.toggle('is-light', navTheme === 'light');
  if (sec !== currentSection) { currentSection = sec; onSection(sec); }
}

/* =====================================================================
   INICIO: nombre ajustado al ancho, Moky detrás de las letras
   ===================================================================== */
const heroIn = $('#hero-in'), title = $('#hero-title'), lines = $$('.line', title);
const peek = $('#moky-peek'), peekFront = $('#moky-peek-front');
const puppet = $('#moky-hero'), puppetFront = $('#moky-hero-front');
const heroSay = $('#hero-say'), hello = $('.o-hello');
lines.forEach(l => { l.innerHTML = [...l.textContent].map(c => `<span class="ch">${c}</span>`).join(''); });

/* ⚙️ Moky (imagen 3D: assets/moky/moky-3d.png, 826×1291 px) */
const MOKY = {
  w: 826, h: 1291,
  grip: { x: .835, y: .341 },          // punto donde la cola agarra la liana
  puppet: {
    heightEm: { desk: 7, mobile: 6.2 },// alto de Moky en el nombre, en "em" del nombre
    overChar: 2,                       // letra de MARIANA sobre la que asoma (0 = M)
    headX: .45,                        // centro de la cabeza (0–1 del ancho)
    shoulderY: .418,                   // línea del PNG que coincide con el borde de las letras
    edgeEm: .07,                       // dónde empiezan las mayúsculas dentro de la línea
    tailFront: [[712, 420], [826, 420], [826, 660], [712, 660]] // punta de la cola por delante
  }
};
const pct = ([x, y]) => `${(x / MOKY.w * 100).toFixed(2)}% ${(y / MOKY.h * 100).toFixed(2)}%`;
$('.pp-tail', puppetFront).style.clipPath = `polygon(${MOKY.puppet.tailFront.map(pct).join(',')})`;

const pg = { cx: 0, imgTop: 0, imgLeft: 0, w: 0, h: 0, fs: 100, duckDist: 300 };
const heightEm = () => (isDesk() ? MOKY.puppet.heightEm.desk : MOKY.puppet.heightEm.mobile);

function fitName() {
  const stageEm = heightEm() * MOKY.puppet.shoulderY + .12;
  heroIn.style.setProperty('--stage-em', stageEm.toFixed(3));
  heroIn.style.setProperty('--fs-name', '100px');
  const cs = getComputedStyle(heroIn);
  const avail = heroIn.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const w2 = Math.max(lines[0].offsetWidth, lines[1].offsetWidth);
  let fs = 100 * avail / w2 * .995;
  if (isDesk()) fs = Math.min(fs, (innerHeight - 330) / (stageEm + 1.66));
  fs = clamp(34, 240, fs);
  heroIn.style.setProperty('--fs-name', fs.toFixed(2) + 'px');
  pg.fs = fs;
  // Sticker "Hola": cabe en el hueco a la derecha de MARIANA sin tocar GONCALVES
  if (hello && isDesk()) {
    hello.style.setProperty('--hello-scale', 1);
    hello.style.display = '';
    const inner = hello.firstElementChild, hw0 = inner.offsetWidth, hh0 = inner.offsetHeight;
    const hh = hw0 * .14 + hh0 * .99, hw = hw0 * .99 + hh0 * .14; // caja del sticker girado -8°
    const room = avail - lines[0].offsetWidth - 28;
    const s = Math.min(1, (fs * .78) / hh, room / hw);
    if (s < .5) hello.style.display = 'none';
    else hello.style.setProperty('--hello-scale', s.toFixed(3));
  } else if (hello) { hello.style.display = ''; hello.style.removeProperty('--hello-scale'); }
}
function layoutPeek() {
  const P = MOKY.puppet, fs = pg.fs;
  const inR = heroIn.getBoundingClientRect();
  const l1 = lines[0].getBoundingClientRect(), l2 = lines[1].getBoundingClientRect();
  const ch = $$('.ch', lines[0])[P.overChar];
  const h = fs * heightEm(), w = h * MOKY.w / MOKY.h;
  const capY = (l1.top - inR.top) + fs * P.edgeEm;
  const imgTop = capY - h * P.shoulderY;
  const boxTop = Math.floor(imgTop - 6), boxBottom = Math.ceil(l2.bottom - inR.top);
  const cx = (l1.left - inR.left) + ch.offsetLeft + ch.offsetWidth / 2;
  Object.assign(pg, { cx, imgTop, w, h, imgLeft: cx - w * P.headX, duckDist: h * P.shoulderY + fs * .35 });
  [peek, peekFront].forEach(b => { b.style.top = boxTop + 'px'; b.style.height = (boxBottom - boxTop) + 'px'; });
  const boxLeft = peek.getBoundingClientRect().left - inR.left;
  [puppet, puppetFront].forEach(el => {
    el.style.width = w + 'px'; el.style.height = h + 'px';
    el.style.left = (pg.imgLeft - boxLeft) + 'px';
    el.style.top = (imgTop - boxTop) + 'px';
  });
  // Tapadera única desde la línea de mayúsculas hasta el final del nombre, con el grano alineado a la sección
  const occ = $('#hero-occ'), secR = $('.hero').getBoundingClientRect();
  if (occ) {
    const top = Math.round(capY);
    Object.assign(occ.style, { left: (secR.left - inR.left) + 'px', width: secR.width + 'px', top: top + 'px', height: (boxBottom - top) + 'px' });
    occ.style.setProperty('--ox', '0px');
    occ.style.setProperty('--oy', -(inR.top - secR.top + top) + 'px');
  }
  // Rayitas de "acción" junto a la cabeza
  const dd = $('#moky-doodles');
  if (dd) {
    const st = $('.hero__stage').getBoundingClientRect(), dw = dd.offsetWidth || 90;
    dd.style.left = Math.max(-8, inR.left + pg.imgLeft - st.left - dw * .55) + 'px';
    dd.style.top = (inR.top + imgTop - st.top + h * .02) + 'px';
  }
  setDuck(duck);
  if (heroSay.classList.contains('is-on')) placeHeroSay();
}
/* Bocadillo del inicio: junto a la cabeza, sin pisar el texto ni los stickers */
function placeHeroSay() {
  const inR = heroIn.getBoundingClientRect();
  const bw = heroSay.offsetWidth, bh = heroSay.offsetHeight;
  const avoid = [$('.hero__intro'), $('.hero__stage .o-ransom'), $('.hero__kicker')]
    .filter(el => el && el.offsetParent !== null)
    .map(el => { const r = el.getBoundingClientRect(); return { l: r.left - inR.left, t: r.top - inR.top, r: r.right - inR.left, b: r.bottom - inR.top }; });
  const titleTop = title.getBoundingClientRect().top - inR.top;
  const maxX = heroIn.clientWidth - parseFloat(getComputedStyle(heroIn).paddingRight);
  const y = pg.imgTop + pg.h * .015;
  const cands = [
    { x: pg.imgLeft + pg.w * .79, y, left: false },
    { x: pg.imgLeft + pg.w * .1 - bw, y, left: true },
    { x: pg.imgLeft + pg.w * 1.0, y: y + pg.h * .05, left: false }
  ];
  const ok = c => c.x >= 8 && c.x + bw <= maxX && c.y + bh <= titleTop - 4 &&
    !avoid.some(a => c.x < a.r && c.x + bw > a.l && c.y < a.b && c.y + bh > a.t);
  const c = cands.find(ok);
  if (!c) { heroSay.classList.remove('is-on'); return false; }
  heroSay.style.left = c.x + 'px'; heroSay.style.top = c.y + 'px';
  heroSay.classList.toggle('is-left', c.left);
  return true;
}
let heroSayTimer = 0;
function heroSayText(text, ms = 4200) {
  if (duck > .4) return false;
  heroSay.textContent = text;
  heroSay.classList.add('is-on');
  if (!placeHeroSay()) return false;
  clearTimeout(heroSayTimer);
  heroSayTimer = setTimeout(() => heroSay.classList.remove('is-on'), ms);
  return true;
}

/* Agacharse detrás de las letras (transición nombre → liana sin cruzar contenido) */
let duck = 0, duckAnim = null;
function setDuck(v) {
  duck = v;
  const y = v * pg.duckDist;
  puppet.style.transform = puppetFront.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
  peekFront.style.opacity = String(clamp(0, 1, 1 - v * 3));
  const hidden = v > .98;
  puppet.style.visibility = hidden ? 'hidden' : '';
  puppet.tabIndex = hidden ? -1 : 0;
  if (v > .3) heroSay.classList.remove('is-on');
}
function duckTo(target, opts = {}) {
  if (duckAnim) duckAnim.stop();
  duckAnim = animate({ from: duck, to: target, dur: opts.dur || .5, delay: opts.delay || 0, ease: opts.ease || (target > duck ? E.inBack : E.outBack), update: setDuck });
}

/* =====================================================================
   MOKY EN LA LIANA
   Desktop: carril fijo a la derecha (fuera de la retícula de contenido);
   el balanceo se limita por geometría para no salir nunca del carril.
   Móvil: recogido; solo baja para recibir la banana.
   ===================================================================== */
const rig = $('#moky-rig'), pend = $('#moky-pendulum'), comp = $('#moky-companion'), compJump = $('.moky-jump', comp);
const vineSvg = $('#moky-vine'), vOut = $('#vine-outline'), vFill = $('#vine-fill'), vBark = $('#vine-bark'), vLeaves = $('#vine-leaves');
const bubble = $('#moky-bubble'), bubbleText = $('#moky-bubble-text');
const RATIO = MOKY.h / MOKY.w, GRIP = MOKY.grip;
const geo = { w: 150, h: 235, L: 260, px: 0, py: 72, ampMax: 5, ampIdle: 1.4, laneL: 0, laneR: 0, leaves: [] };
let stretch = -3000, rigOn = false, summoned = false, mode = 'hero', hiddenForCase = false;
comp.style.transformOrigin = `${GRIP.x * 100}% ${GRIP.y * 100}%`;

function layoutRig() {
  const vw = innerWidth, vh = innerHeight;
  if (isDesk()) {
    const wrap = $('#work > .wrap'), r = wrap.getBoundingClientRect(), cs = getComputedStyle(wrap);
    const padR = parseFloat(cs.paddingRight);
    const laneL = r.right - padR + 12, laneR = Math.min(vw - 8, r.right - 10);
    const avail = laneR - laneL;
    const w = clamp(110, 168, avail * .6), h = w * RATIO;
    const swing = Math.max(6, (avail - w) / 2 - 2);
    const L = clamp(150, 300, vh * .28);
    Object.assign(geo, { w, h, L, laneL, laneR, py: nav.offsetHeight, px: laneL + GRIP.x * w + swing });
    // amplitud máxima: el punto más lejano (pies) no sale del carril (+ margen por el giro del cuerpo)
    geo.ampMax = clamp(1.2, 8, Math.asin(Math.min(1, Math.max(0, swing - 10) / (L + .7 * h))) * 180 / Math.PI);
    geo.ampIdle = Math.min(1.6, geo.ampMax * .4);
  } else {
    const w = vw < 480 ? 88 : 108, h = w * RATIO, swing = 8;
    Object.assign(geo, { w, h, L: 110, laneL: 8, laneR: vw - 8, py: nav.offsetHeight, px: vw - 10 - (1 - GRIP.x) * w - swing });
    geo.ampMax = 2.2; geo.ampIdle = 1;
  }
  comp.style.width = geo.w + 'px';
  rig.style.transform = `translate3d(${geo.px.toFixed(1)}px,${geo.py}px,0)`;
  const count = Math.max(3, Math.floor(geo.L / 58));
  if (geo.leaves.length !== count) {
    vLeaves.innerHTML = Array.from({ length: count }, (_, i) =>
      `<path d="M0 0 C 5 -6, 14 -6, 18 0 C 14 6, 5 6, 0 0 Z" fill="${i % 3 === 1 ? '#B5D33F' : '#5E7F24'}" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/>`).join('');
    geo.leaves = [...vLeaves.children].map((el, i) => ({ el, t: (i + .6) / (count + .4), side: i % 2 ? 1 : -1 }));
  }
  if (!rigOn) stretch = retracted();
}
const retracted = () => -(geo.L + geo.h + 120);
function drawVine(len, bend) {
  len = Math.max(len, 0);
  const cy = len * .5;
  const d = `M0 0 Q ${bend.toFixed(2)} ${cy.toFixed(2)} 0 ${len.toFixed(2)}`;
  vOut.setAttribute('d', d); vFill.setAttribute('d', d); vBark.setAttribute('d', d);
  vineSvg.setAttribute('height', (len + 24).toFixed(0));
  vineSvg.setAttribute('viewBox', `-80 0 160 ${(len + 24).toFixed(0)}`);
  for (const l of geo.leaves) {
    const tt = l.t, u = 1 - tt;
    const x = 2 * u * tt * bend, y = 2 * u * tt * cy + tt * tt * len;
    const ang = Math.atan2(2 * u * cy + 2 * tt * (len - cy), 2 * (1 - 2 * tt) * bend) * 180 / Math.PI;
    l.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(ang + l.side * 58).toFixed(1)})`);
  }
}
/* Balanceo: vaivén suave + energía según la velocidad del scroll */
let amp = 0, phase = 0, vel = 0, boost = 0, lastY = scrollY, lastT = performance.now();
let theta = 0, jumpY = 0, jumpR = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.max(1, now - lastT); lastT = now;
  const sy = scrollY, v = (sy - lastY) / (dtMs / 1000); lastY = sy;
  if (!rigOn) return;
  const dt = Math.min(dtMs, 64) / 1000;
  vel += (v - vel) * Math.min(1, dt * 8);
  const energy = Math.min(Math.abs(vel) / 1800, 1);
  const target = REDUCED ? 0 : Math.min(geo.ampMax, geo.ampIdle + energy * (geo.ampMax - geo.ampIdle) + boost);
  amp += (target - amp) * Math.min(1, dt * (target > amp ? 4 : .8));
  boost = Math.max(0, boost - dt * 2.5);
  phase += dt * Math.PI * 2 / 2.1;
  theta = amp * Math.sin(phase);
  const omega = amp * Math.cos(phase);
  const body = -theta * .3 + omega * .25;
  const len = geo.L + stretch;
  pend.style.transform = `rotate(${theta.toFixed(3)}deg)`;
  comp.style.transform = `translate3d(${(-GRIP.x * geo.w).toFixed(1)}px,${(len - GRIP.y * geo.h).toFixed(1)}px,0) rotate(${body.toFixed(3)}deg)`;
  compJump.style.transform = jumpY || jumpR ? `translateY(${jumpY.toFixed(1)}px) rotate(${jumpR.toFixed(2)}deg)` : '';
  drawVine(len, omega * geo.L * .012);
  if (bubble.classList.contains('is-on') && bubbleAt === 'rig') placeBubble(len);
}
requestAnimationFrame(frame);

let stretchAnim = null;
function dropVine(delay = .3) {
  if (hiddenForCase) return;
  rigOn = true; rig.classList.remove('is-off');
  if (stretchAnim) stretchAnim.stop();
  stretchAnim = animate({ from: Math.max(stretch, retracted()), to: 0, dur: 1.6, delay, ease: E.outElastic, update: v => (stretch = v) });
}
function retractVine(cb) {
  if (stretchAnim) stretchAnim.stop();
  if (!rigOn) { cb && cb(); return; }
  hideBubble();
  stretchAnim = animate({ from: stretch, to: retracted(), dur: .5, ease: E.inCubic, update: v => (stretch = v),
    done: () => { rigOn = false; rig.classList.add('is-off'); cb && cb(); } });
}
/* Moky baja a la liana cuando el nombre ya subió y de verdad se ha hecho scroll (en móvil el nombre empieza alto) */
const wantVine = () => title.getBoundingClientRect().bottom < innerHeight * .4 && scrollY > 140;
function setModeInstant() {
  mode = wantVine() ? 'vine' : 'hero';
  setDuck(mode === 'vine' ? 1 : 0);
  if (mode === 'vine' && isDesk() && !hiddenForCase) { rigOn = true; stretch = 0; rig.classList.remove('is-off'); }
  else if (!summoned) { rigOn = false; stretch = retracted(); rig.classList.add('is-off'); }
}
function updateMokyMode() {
  const next = wantVine() ? 'vine' : 'hero';
  if (next === mode) return;
  mode = next;
  if (mode === 'vine') {
    duckTo(1, { dur: .45 });
    if (isDesk()) dropVine(.35);
  } else {
    if (!summoned) retractVine();
    duckTo(0, { dur: .7, delay: .2, ease: E.outBack });
  }
}
function mokyHide(h) {
  hiddenForCase = h;
  rig.style.visibility = h ? 'hidden' : '';
  if (h) { hideBubble(); heroSay.classList.remove('is-on'); }
}

/* Bocadillo de la liana: siempre dentro del carril (desktop) o de la pantalla (móvil) */
let bubbleTimer = 0, bubbleAt = 'rig', bw = 0, bh = 0;
function say(text, ms = 3600) {
  if (hiddenForCase) return;
  bubbleText.textContent = text;
  bubbleAt = 'rig';
  bubble.style.maxWidth = isDesk() ? Math.min(206, geo.laneR - geo.laneL) + 'px' : '200px';
  bw = bubble.offsetWidth; bh = bubble.offsetHeight;
  placeBubble(geo.L + stretch);
  bubble.classList.add('is-on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(hideBubble, ms);
}
function hideBubble() { bubble.classList.remove('is-on'); }
function placeBubble(len) {
  const rad = theta * Math.PI / 180;
  const gx = geo.px - len * Math.sin(rad), gy = geo.py + len * Math.cos(rad);
  const hx = gx + (MOKY.puppet.headX - GRIP.x) * geo.w, hy = gy - (GRIP.y - .02) * geo.h;
  const lo = isDesk() ? geo.laneL : 8, hi = isDesk() ? geo.laneR : innerWidth - 8;
  const x = clamp(lo, hi - bw, hx - bw / 2);
  const y = Math.max(geo.py + 6, hy - bh - 12);
  bubble.style.transform = '';
  bubble.style.left = x.toFixed(1) + 'px'; bubble.style.top = y.toFixed(1) + 'px';
  bubble.style.setProperty('--tail-x', clamp(12, bw - 28, hx - x - 8).toFixed(0) + 'px');
}
/* Saltito físico (clic o banana) */
let jumpAnim = null;
function hop(big = false) {
  if (REDUCED) return;
  if (jumpAnim) jumpAnim.stop();
  boost = Math.min(geo.ampMax, boost + (big ? 1.6 : .8));
  jumpAnim = animate({ from: 0, to: 1, dur: big ? 1.1 : .8, ease: t => t, update: p => {
    jumpY = -Math.sin(Math.min(1, p * 1.6) * Math.PI) * (big ? 26 : 16) * (p < .625 ? 1 : 0);
    jumpR = Math.sin(p * Math.PI * 4) * (1 - p) * (big ? 7 : 4);
  }, done: () => { jumpY = 0; jumpR = 0; } });
}

/* Frases */
let lineIdx = 0;
const nextLine = () => window.MOKY_LINES[lang][lineIdx++ % window.MOKY_LINES[lang].length];
comp.addEventListener('click', () => { say(nextLine()); hop(); });
puppet.addEventListener('click', () => {
  heroSayText(nextLine());
  if (!REDUCED) hopPuppet([{ translate: '0 0' }, { translate: '0 -5%' }, { translate: '0 0' }], { duration: 650, easing: 'cubic-bezier(.3,1.6,.5,1)' });
});
const inlineMoky = $('#moky-inline'), inlineSay = $('#moky-inline-say');
inlineMoky.addEventListener('click', () => {
  inlineSay.textContent = nextLine();
  if (!REDUCED) $('img', inlineMoky).animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-10px) rotate(-4deg)' }, { transform: 'translateY(0)' }], { duration: 600, easing: 'ease-out' });
});
let lastSectionSay = 0;
function onSection(id) {
  const now = performance.now();
  if (mode !== 'vine' || !rigOn || hiddenForCase || !isDesk() || now - lastSectionSay < 5000) return;
  const line = window.MOKY_SECTION[lang][id];
  if (line) { lastSectionSay = now; say(line, 3800); }
}

/* =====================================================================
   BANANA (easter egg): recoger, arrastrar hasta Moky o dársela con el botón.
   Ratón, táctil y teclado. Se puede repetir; sin puntuación.
   ===================================================================== */
const banana = (() => {
  const chip = $('#banana-chip'), mini = $('#banana-mini'), give = $('#banana-give');
  const SRC = 'assets/svg/banana.svg';
  let fed = parseInt(store.get('mg-moky-fed') || '0', 10) || 0;
  let heldEl = null;                         // la banana que llevas en la mano (una a la vez)
  const api = { held: false, drop: () => {} };
  /* Una banana en cada [data-banana-spot]: varias repartidas por la página */
  const bananas = $$('[data-banana-spot]').map((spot, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'banana'; b.dataset.i18nAria = 'banana.aria';
    b.setAttribute('aria-label', t('banana.aria'));
    b.style.setProperty('--r', [-14, 12, -24, 18, -6][i % 5] + 'deg');
    b.innerHTML = `<img src="${SRC}" alt="" width="120" height="120" draggable="false">`;
    spot.appendChild(b);
    return b;
  });
  function show(b) {
    if (!b) return;
    b.hidden = false; b.style.visibility = '';
    if (!REDUCED) b.animate([{ scale: '0' }, { scale: '1.15' }, { scale: '1' }], { duration: 520, easing: 'ease-out' });
  }
  const respawn = b => setTimeout(() => show(b), 6500);
  /* Todas las versiones de Moky que pueden recibirla ahora mismo */
  function targets() {
    const list = [];
    const inView = r => r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0;
    if (rigOn && !hiddenForCase && stretch > -40) {
      const r = $('img', comp).getBoundingClientRect();
      if (inView(r)) list.push({ kind: 'rig', el: comp, r });
    }
    if (duck < .3) {
      const pr = puppet.getBoundingClientRect(), tr = title.getBoundingClientRect();
      const r = { left: pr.left + pr.width * .08, right: pr.left + pr.width * .9, top: Math.max(pr.top, peek.getBoundingClientRect().top), bottom: tr.top + pg.fs * .3 };
      r.width = r.right - r.left; r.height = r.bottom - r.top;
      if (inView(r)) list.push({ kind: 'hero', el: puppet, r });
    }
    if (inlineMoky.offsetParent !== null) {
      const r = $('img', inlineMoky).getBoundingClientRect();
      if (inView(r)) list.push({ kind: 'inline', el: inlineMoky, r });
    }
    return list;
  }
  const hit = (x, y) => targets().find(({ r }) => x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 24 && y <= r.bottom + 24);
  function ghostAt(x, y, rot = -14) {
    const g = new Image(); g.src = SRC; g.alt = ''; g.className = 'banana-ghost';
    g.style.transform = `translate3d(${x - 42}px,${y - 42}px,0) rotate(${rot}deg)`;
    document.body.appendChild(g); return g;
  }
  function flyTo(fromR, toX, toY, cb) {
    const x0 = fromR.left + fromR.width / 2, y0 = fromR.top + fromR.height / 2;
    const g = ghostAt(x0, y0);
    if (REDUCED || !g.animate) { g.remove(); cb && cb(); return; }
    const mx = (x0 + toX) / 2, my = Math.min(y0, toY) - 90;
    const a = g.animate([
      { transform: `translate3d(${x0 - 42}px,${y0 - 42}px,0) rotate(-14deg) scale(1)` },
      { transform: `translate3d(${mx - 42}px,${my - 42}px,0) rotate(160deg) scale(1.1)`, offset: .5 },
      { transform: `translate3d(${toX - 42}px,${toY - 42}px,0) rotate(340deg) scale(.6)` }
    ], { duration: 650, easing: 'cubic-bezier(.45,.05,.4,1)' });
    a.onfinish = () => { g.remove(); cb && cb(); };
  }
  function speak(text) {
    const tg = targets()[0];
    if (tg && tg.kind === 'rig') say(text);
    else if (tg && tg.kind === 'hero') heroSayText(text);
    else if (tg && tg.kind === 'inline') inlineSay.textContent = text;
    else if (isDesk() && rigOn) say(text);
  }
  function collect(b, fromR) {
    if (heldEl && heldEl !== b) show(heldEl);   // solo una a la vez: la anterior vuelve a su sitio
    heldEl = b; api.held = true;
    b.hidden = true;
    chip.inert = false; chip.classList.add('is-on');
    const mr = mini.getBoundingClientRect();
    flyTo(fromR, mr.left + mr.width / 2, mr.top + mr.height / 2);
    speak(t('banana.found'));
    if (kbUser) setTimeout(() => give.focus(), 60);
  }
  api.drop = () => {
    if (!api.held) return;
    const b = heldEl;
    heldEl = null; api.held = false; chip.classList.remove('is-on'); chip.inert = true;
    show(b);
    if (kbUser && b) b.focus();
  };
  function burst(r) {
    if (REDUCED) return;
    const cx = r.left + r.width * .45, cy = r.top + r.height * .15;
    const colors = ['var(--acid)', 'var(--red)', 'var(--pink)', 'var(--acid)', '#fff', 'var(--red)'];
    colors.forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'moky-burst'; s.style.setProperty('--c', c);
      s.style.left = cx + 'px'; s.style.top = cy + 'px';
      document.body.appendChild(s);
      const ang = (i / colors.length) * Math.PI * 2 - Math.PI / 2, d = 46 + (i % 2) * 20;
      s.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d}px)) scale(1) rotate(90deg)`, opacity: 0 }],
        { duration: 760, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => s.remove();
    });
  }
  function feed(tg, b) {
    respawn(b || heldEl);
    if (!b || b === heldEl) { heldEl = null; api.held = false; chip.classList.remove('is-on'); chip.inert = true; }
    fed += 1; store.set('mg-moky-fed', String(fed));
    const th = window.BANANA_THANKS;
    let line = th[lang][(fed - 1) % th[lang].length];
    if (fed > 1 && fed % 4 === 0) line = lang === 'es' ? th.againEs : th.againEn;
    burst(tg.r);
    if (tg.kind === 'rig') { say(line, 4200); hop(true); }
    else if (tg.kind === 'hero') { heroSayText(line); if (!REDUCED) hopPuppet([{ translate: '0 0' }, { translate: '0 -7%' }, { translate: '0 0' }], { duration: 800, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
    else { inlineSay.textContent = line; if (!REDUCED) $('img', inlineMoky).animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(6deg)' }, { transform: 'none' }], { duration: 700 }); }
    if (kbUser && tg.el && tg.el.offsetParent !== null) tg.el.focus({ preventScroll: true });
    if (summoned) setTimeout(() => { summoned = false; if (!(mode === 'vine' && isDesk())) retractVine(); }, 3600);
  }
  /* Si no hay ningún Moky a la vista, baja por la liana a recogerla */
  function ensureTarget(cb) {
    const tg = targets()[0];
    if (tg) { cb(tg); return; }
    summoned = true;
    layoutRig();
    dropVine(0);
    setTimeout(() => cb(targets().find(x => x.kind === 'rig') || { kind: 'rig', el: comp, r: $('img', comp).getBoundingClientRect() }), REDUCED ? 30 : 900);
  }
  give.addEventListener('click', () => {
    if (!api.held) return;
    ensureTarget(tg => {
      const mr = mini.getBoundingClientRect();
      mini.classList.add('is-dragging');
      flyTo(mr, tg.r.left + tg.r.width * .45, tg.r.top + tg.r.height * .2, () => { mini.classList.remove('is-dragging'); feed(tg); });
    });
  });
  /* Arrastrar (ratón / táctil / lápiz) */
  function draggable(src, { onTap }) {
    let start = null, dragging = false, ghost = null, pid = null, suppress = false, over = null;
    src.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY }; pid = e.pointerId; dragging = false;
      try { src.setPointerCapture(pid); } catch (err) { /* */ }
    });
    src.addEventListener('pointermove', e => {
      if (!start || e.pointerId !== pid) return;
      if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) {
        dragging = true; ghost = ghostAt(e.clientX, e.clientY);
        src.style.visibility = 'hidden';
      }
      if (!dragging) return;
      e.preventDefault();
      ghost.style.transform = `translate3d(${e.clientX - 42}px,${e.clientY - 42}px,0) rotate(${clamp(-30, 30, (e.clientX - start.x) * .1) - 14}deg)`;
      const tg = hit(e.clientX, e.clientY);
      if ((tg && tg.el) !== over) { if (over) over.classList.remove('is-hungry'); over = tg ? tg.el : null; if (over) over.classList.add('is-hungry'); }
    });
    const end = (e, cancelled) => {
      if (!start || e.pointerId !== pid) return;
      try { src.releasePointerCapture(pid); } catch (err) { /* */ }
      if (over) { over.classList.remove('is-hungry'); over = null; }
      if (dragging) {
        suppress = true; setTimeout(() => (suppress = false), 0);
        const gr = ghost.getBoundingClientRect(); ghost.remove(); ghost = null;
        src.style.visibility = '';
        const tg = !cancelled && hit(e.clientX, e.clientY);
        const isBanana = src !== mini;
        if (tg) { if (isBanana) src.hidden = true; feed(tg, isBanana ? src : heldEl); }
        else if (isBanana) { collect(src, gr); if (!cancelled) speak(t('banana.miss')); }
      }
      start = null; dragging = false;
    };
    src.addEventListener('pointerup', e => end(e, false));
    src.addEventListener('pointercancel', e => end(e, true));
    src.addEventListener('click', e => { if (suppress) { e.preventDefault(); return; } onTap && onTap(e); });
  }
  bananas.forEach(b => draggable(b, { onTap: () => collect(b, b.getBoundingClientRect()) }));
  draggable(mini, {});
  return api;
})();

/* =====================================================================
   CONTACTO
   ===================================================================== */
(() => {
  const mail = 'mailto:' + CONTACT.email, tel = 'tel:' + CONTACT.phoneHref;
  const el = $('#email-link'); el.textContent = CONTACT.email; el.href = mail;
  $('#email-write').href = mail;
  const ph = $('#phone-link'); ph.textContent = CONTACT.phone; ph.href = tel;
  $('#phone-call').href = tel;
  const status = $('#copy-status'), btn = $('#copy-email');
  let tm = 0;
  const done = ok => {
    status.textContent = t(ok ? 'contact.copied' : 'contact.copyFail');
    clearTimeout(tm); tm = setTimeout(() => (status.textContent = ''), 5000);
    if (ok && !REDUCED) btn.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg) scale(1.06)' }, { transform: 'rotate(0)' }], { duration: 420 });
  };
  btn.addEventListener('click', () => {
    const fallback = () => {
      try {
        const ta = document.createElement('textarea'); ta.value = CONTACT.email; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy'); ta.remove(); done(ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(CONTACT.email).then(() => done(true), fallback);
    else fallback();
  });
})();

/* =====================================================================
   ANIMACIONES DECORATIVAS (solo si GSAP cargó y no hay movimiento reducido)
   ===================================================================== */
/* =====================================================================
   OBJETOS QUE SE TOCAN
   · [data-drag]: se arrastran con ratón o lápiz; con el dedo, tocar = reaccionar
     (así nunca bloquean el scroll en móvil).
   · data-act: qué pasa al tocarlos (archivo "final", Fi·Na·L?, giro…).
   ===================================================================== */
const FINAL_L = ['L?', 'L!', 'L…', 'L v9'];
let finalIdx = 0;
const acts = {
  file() { fileIdx++; const list = window.HERO_FILES[lang]; $('#file-name').textContent = list[fileIdx % list.length]; },
  final() { finalIdx++; $('#final-l').textContent = FINAL_L[finalIdx % FINAL_L.length]; },
  spin(el) { if (!REDUCED) el.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 750, easing: 'cubic-bezier(.3,1.4,.5,1)' }); return 'own'; },
  /* La etiqueta de fruta se despega un poco y vuelve a pegarse */
  peel(el) { if (!REDUCED) el.animate([{ rotate: '0deg', scale: '1' }, { rotate: '-16deg', scale: '1.1' }, { rotate: '7deg', scale: '.97' }, { rotate: '0deg', scale: '1' }], { duration: 700, easing: 'cubic-bezier(.3,1.4,.5,1)' }); return 'own'; },
  /* Moky saluda desde su estampilla */
  wave(el) {
    const pic = $('.postage__pic img', el), hi = $('.postage__hi', el);
    if (!REDUCED && pic) pic.animate([{ transform: 'scale(1.12) rotate(0deg)' }, { transform: 'scale(1.12) rotate(-7deg)' }, { transform: 'scale(1.12) rotate(7deg)' }, { transform: 'scale(1.12) rotate(-5deg)' }, { transform: 'scale(1.12) rotate(0deg)' }], { duration: 1000, easing: 'ease-in-out' });
    if (hi) { hi.classList.add('is-on'); clearTimeout(hi._t); hi._t = setTimeout(() => hi.classList.remove('is-on'), 1900); }
    return 'own';
  },
  /* La señal de salida lleva a contacto */
  exit() { const c = $('#contact'); if (c) c.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' }); }
};
let zTop = 0;
/* Moky del inicio: el cuerpo y la punta de la cola saltan juntos */
function hopPuppet(frames, opts) { [puppet, puppetFront].forEach(el => el.animate(frames, opts)); }
const wiggle = el => { if (!REDUCED) el.animate([{ rotate: '0deg' }, { rotate: '-8deg' }, { rotate: '6deg' }, { rotate: '0deg' }], { duration: 480, easing: 'ease-out' }); };
$$('[data-drag]').forEach(el => {
  let start = null, base = { x: 0, y: 0 }, moved = false, pid = null;
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.chip')) return;
    start = { x: e.clientX, y: e.clientY }; pid = e.pointerId; moved = false;
    const m = /(-?[\d.]+)px (-?[\d.]+)px/.exec(el.style.translate || '');
    base = m ? { x: +m[1], y: +m[2] } : { x: 0, y: 0 };
    if (e.pointerType !== 'touch') { try { el.setPointerCapture(pid); } catch (err) { /* */ } }
  });
  el.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== pid || e.pointerType === 'touch') return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; el.classList.add('is-lifted'); el.dataset.moved = '1'; el.style.visibility = ''; }
    e.preventDefault();
    el.style.translate = `${(base.x + dx).toFixed(1)}px ${(base.y + dy).toFixed(1)}px`;
  });
  el.addEventListener('pointerup', e => {
    if (!start || e.pointerId !== pid) return;
    try { el.releasePointerCapture(pid); } catch (err) { /* */ }
    if (moved) {
      el.classList.remove('is-lifted'); el.style.zIndex = String(10 + (++zTop));   // lo último que mueves queda encima
      const s = parseFloat(getComputedStyle(el).scale) || 1;
      if (!REDUCED) el.animate([{ scale: String(s * 1.08) }, { scale: String(s * .97) }, { scale: String(s) }], { duration: 320, easing: 'ease-out' });
    } else {
      const act = acts[el.dataset.act];
      if (!act || act(el) !== 'own') wiggle(el);
    }
    start = null;
  });
  el.addEventListener('pointercancel', () => { start = null; el.classList.remove('is-lifted'); });
});

/* Paleta de la casa: clic en un color = se copia su código */
(() => {
  const msg = $('#swatch-msg');
  let tm = 0;
  $$('.chip').forEach(c => c.addEventListener('click', () => {
    const hex = c.dataset.hex;
    const ok = () => { msg.textContent = `${hex} · ${t('hero.copied')}`; clearTimeout(tm); tm = setTimeout(() => (msg.textContent = ''), 2600); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(hex).then(ok, () => (msg.textContent = hex));
    else msg.textContent = hex;
    if (!REDUCED) c.animate([{ translate: '0 0' }, { translate: '0 -10px' }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  }));
})();

/* Rayar el fondo del inicio: con el ratón se dibuja con rotulador (se borra solo);
   con el dedo, un toque deja una estrella. Va por debajo de todo el contenido. */
let inkResize = () => {};
(() => {
  const cv = $('#hero-ink'), hero = $('.hero');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const strokes = [], COLORS = ['#D4FF00', '#FF3035', '#FF8FD6'], LIFE = 5200;
  let cur = null, raf = 0, dpr = 1, ci = 0, tap = null;
  inkResize = () => {
    const r = hero.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    render();
  };
  function star(s) {
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s.r * .45 : s.r;
      const x = s.x + Math.cos(a) * rr, y = s.y + Math.sin(a) * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const now = performance.now();
    for (let i = strokes.length - 1; i >= 0; i--) {
      const s = strokes[i], age = s.done ? now - s.done : 0;
      if (age > LIFE) { strokes.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - Math.max(0, age - LIFE * .45) / (LIFE * .55);
      ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (s.r) { star(s); continue; }
      ctx.beginPath();
      s.p.forEach((pt, j) => (j ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    raf = strokes.length ? requestAnimationFrame(render) : 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(render); };
  const local = e => { const r = hero.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const free = el => el === hero || el === cv || ['hero__in', 'hero__stage', 'hero__foot', 'hero__halftone', 'foot-files'].some(c => el.classList.contains(c));
  hero.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !free(e.target)) return;
    if (e.pointerType === 'touch') { tap = { x: e.clientX, y: e.clientY }; return; }
    e.preventDefault();
    cur = { p: [local(e)], c: COLORS[ci++ % COLORS.length], w: 3 + Math.random() * 1.6, done: 0 };
    strokes.push(cur); kick();
  });
  addEventListener('pointermove', e => { if (cur) { cur.p.push(local(e)); kick(); } }, { passive: true });
  addEventListener('pointerup', e => {
    if (cur) { cur.done = performance.now(); cur = null; kick(); return; }
    if (tap && e.pointerType === 'touch' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && free(e.target)) {
      const [x, y] = local(e);
      strokes.push({ x, y, r: 14 + Math.random() * 8, c: COLORS[ci++ % COLORS.length], w: 3, done: performance.now() });
      kick();
    }
    tap = null;
  });
  inkResize();
})();

/* El carnet: se balancea solo, se inclina hacia el cursor y se columpia al tocarlo */
(() => {
  const cred = $('#cred'), desk = $('.about__desk');
  if (!cred || !desk) return;
  if (mqHover.matches) {
    desk.addEventListener('pointermove', e => {
      if (REDUCED) return;
      const r = cred.getBoundingClientRect();
      cred.style.setProperty('--tilt', (clamp(-1, 1, (e.clientX - (r.left + r.width / 2)) / r.width) * 4).toFixed(2) + 'deg');
    });
    desk.addEventListener('pointerleave', () => cred.style.setProperty('--tilt', '0deg'));
  }
  cred.addEventListener('click', () => {
    if (REDUCED || !cred.animate) return;
    cred.animate([{ rotate: '0deg' }, { rotate: '9deg' }, { rotate: '-6deg' }, { rotate: '3deg' }, { rotate: '0deg' }], { duration: 1600, easing: 'ease-out', composite: 'add' });
  });
})();

/* Detección de colisiones de los stickers decorativos de Sobre mí y Contacto */
function resolveDecoCollisions() {
  const decos = $$('.about .deco, .contact .deco');
  decos.forEach(o => { if (!o.dataset.moved) o.style.visibility = ''; });
  const texts = $$('.about__copy p, .about__copy h2, .about__copy h3, .about__copy li, .about__copy dd, .about__copy dt, .about__copy blockquote, .contact__in h2, .contact__in p, .contact__in a, .contact__in button')
    .filter(el => !el.closest('.deco') && el.offsetParent !== null).map(el => el.getBoundingClientRect());
  decos.forEach(o => {
    if (o.dataset.moved || o.offsetParent === null) return;
    const r = o.getBoundingClientRect();
    if (texts.some(tr => r.left < tr.right && r.right > tr.left && r.top < tr.bottom && r.bottom > tr.top)) o.style.visibility = 'hidden';
  });
}

function drawPaths(root) {
  const g = G(); if (!g) return;
  $$('.draw path', root).forEach(p => {
    let len = 300; try { len = p.getTotalLength(); } catch (e) { /* */ }
    g.set(p, { strokeDasharray: len, strokeDashoffset: len });
    g.to(p, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut', scrollTrigger: window.ScrollTrigger ? { trigger: p.closest('svg'), start: 'top 92%', once: true } : undefined, delay: .2 });
  });
}
function intro() {
  const g = G();
  if (!g) { setTimeout(() => heroSayText(window.MOKY_SECTION[lang].hero, 5200), 700); return; }
  if (window.ScrollTrigger) g.registerPlugin(window.ScrollTrigger);
  if (mode === 'hero') setDuck(1);   // Moky sube desde detrás de las letras
  const tl = g.timeline({ defaults: { ease: 'power3.out' } });
  tl.from('.hero__kicker', { y: 14, opacity: 0, duration: .5 })
    .from('.hero__title .ch', { yPercent: 60, opacity: 0, rotation: () => g.utils.random(-12, 12), duration: .7, stagger: .028 }, '<.1')
    .add(() => { if (mode === 'hero') duckTo(0, { dur: .9, ease: E.outBack }); }, '-=.35')
    .from('.hero__intro > *', { y: 18, opacity: 0, duration: .6, stagger: .08 }, '-=.6')
    .from('.hero .obj', { scale: .6, rotation: () => g.utils.random(-22, 22), opacity: 0, duration: .7, ease: 'back.out(1.7)', stagger: .08 }, '-=.5')
    .add(() => heroSayText(window.MOKY_SECTION[lang].hero, 5200), '-=.3');
  drawPaths(document);
  // Objetos del inicio reaccionan al cursor (profundidad distinta para cada uno)
  if (mqHover.matches) {
    const objs = $$('.hero .obj[data-depth]').map(el => ({ d: +el.dataset.depth, x: g.quickTo(el, 'x', { duration: .8, ease: 'power3' }), y: g.quickTo(el, 'y', { duration: .8, ease: 'power3' }) }));
    $('.hero').addEventListener('pointermove', e => {
      const nx = e.clientX / innerWidth - .5, ny = e.clientY / innerHeight - .5;
      objs.forEach(o => { o.x(nx * o.d * 2); o.y(ny * o.d * 1.6); });
    });
  }
  // Sobre mí: la credencial cae y se balancea
  if (window.ScrollTrigger) {
    g.from('#cred', { rotation: -9, y: -40, duration: 1.6, ease: 'elastic.out(1, .45)', scrollTrigger: { trigger: '.about', start: 'top 75%', once: true } });
    g.from(['.ficha', '.barcode-strip', '.sticker-keys', '.sticker-layers'], { opacity: 0, scale: .8, rotation: () => g.utils.random(-15, 15), duration: .7, ease: 'back.out(1.6)', stagger: .12, scrollTrigger: { trigger: '.about__desk', start: 'top 70%', once: true } });
    g.from('.contact .postage', { scale: 0, rotation: -40, stagger: .15, duration: .9, ease: 'back.out(1.8)', scrollTrigger: { trigger: '.contact', start: 'top 70%', once: true } });
  }
}
function revealProjects() {
  const g = G(); if (!g || !window.ScrollTrigger) return;
  $$('#projects .proj').forEach(li => {
    const st = { trigger: li, start: 'top 82%', once: true };
    g.from($('.proj__media', li), { y: 70, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: st });
    g.from($$('.proj__info > *', li), { y: 30, opacity: 0, duration: .8, stagger: .08, ease: 'power3.out', scrollTrigger: st });
    const extra = $$('.index-card, .proj__thumbwrap, .stamp, .fan__img, .vinyl-disc', li);
    if (extra.length) g.from(extra, { scale: .7, rotation: () => g.utils.random(-25, 25), opacity: 0, duration: .8, ease: 'back.out(1.6)', stagger: .07, delay: .35, clearProps: 'transform,opacity', scrollTrigger: st });
  });
}

/* =====================================================================
   ARRANQUE
   ===================================================================== */
/* Detección de colisiones del collage: un objeto decorativo que pisaría texto se oculta */
function resolveHeroCollisions() {
  const objs = $$('.hero .obj');
  objs.forEach(o => { if (!o.dataset.moved) o.style.visibility = ''; });
  const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  const glyphs = el => { const r = box(el); r.top += pg.fs * .1; r.bottom -= pg.fs * .06; return r; }; // solo la zona de las mayúsculas
  const text = [box($('.hero__intro')), box($('.hero__kicker')), ...lines.map(glyphs)];
  const pad = 4;
  objs.forEach(o => {
    if (o.offsetParent === null || o.dataset.moved) return;
    const prev = o.style.transform; o.style.transform = 'none';   // mide la posición final, no la de la animación
    const r = o.getBoundingClientRect();
    o.style.transform = prev;
    if (text.some(tr => r.left < tr.right + pad && r.right > tr.left - pad && r.top < tr.bottom + pad && r.bottom > tr.top - pad)) o.style.visibility = 'hidden';
  });
}
function layoutAll() {
  fitName();
  layoutPeek();
  layoutRig();
  resolveHeroCollisions();
  resolveDecoCollisions();
  decorateDoodles(document, true);
  inkResize();
  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
}
let scrollQueued = false;
addEventListener('scroll', () => {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; updateNavAndSection(); if (!caseState.open) updateMokyMode(); });
}, { passive: true });
let resizeTm = 0, lastDesk = isDesk();
addEventListener('resize', () => {
  clearTimeout(resizeTm);
  resizeTm = setTimeout(() => {
    layoutAll();
    if (lastDesk !== isDesk()) { lastDesk = isDesk(); if (!summoned) setModeInstant(); }
  }, 120);
});

function boot() {
  if (window.gsap && window.ScrollTrigger) window.gsap.registerPlugin(window.ScrollTrigger);
  applyI18n();
  renderProjects();
  layoutAll();
  setModeInstant();
  updateNavAndSection();
  // Enlace directo a un caso (#caso-id): la entrada anterior es el portafolio, así "atrás" cierra el panel
  const i = caseFromHash();
  if (i >= 0) {
    hs.replace(null, '', urlFor(null));
    openCase(i, { trigger: $(`#proyecto-${PROJECTS[i].id} .proj__open`) });
  }
  if (!caseState.open) intro(); else setTimeout(intro, 50);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutAll(); if (!caseState.open) setModeInstant(); });
  addEventListener('load', layoutAll);
}
boot();
})();
