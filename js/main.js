import { LENTES, TECNOLOGIAS, CATEGORIAS, CONTATO } from './data.js?v=9';

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const catName = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.rotulo || c.nome]));
const header = $('.header');
const intro = $('#intro');

$('#ano').textContent = new Date().getFullYear();

/* ---------- Scroll suave ---------- */
let lenis = null;
if (!reduceMotion && window.Lenis) {
  lenis = new window.Lenis({ duration: 1.15, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollToTarget(target) {
  if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.6 });
  else (typeof target === 'number' ? window.scrollTo({ top: target }) : target.scrollIntoView());
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  if (id === '#' || id === '#conteudo') return;
  const el = id === '#topo' ? 0 : $(id);
  if (el === null) return;
  e.preventDefault();
  closeMenu();
  scrollToTarget(el);
});

/* ---------- Menu mobile ---------- */
const menuBtn = $('.menu-btn');
const menu = $('#menu-mobile');
function closeMenu() {
  menuBtn.setAttribute('aria-expanded', 'false');
  menu.hidden = true;
}
menuBtn.addEventListener('click', () => {
  const open = menuBtn.getAttribute('aria-expanded') !== 'true';
  menuBtn.setAttribute('aria-expanded', String(open));
  menu.hidden = !open;
});

/* ---------- Header ---------- */
let lastY = 0;
function updateHeader() {
  const y = window.scrollY;
  const introEnd = intro.offsetHeight - window.innerHeight;
  const life = $('#estilos');
  const lr = life.getBoundingClientRect();
  const overDark = y < introEnd + window.innerHeight * 0.5 || (lr.top < 40 && lr.bottom > 40);
  header.classList.toggle('on-dark', overDark && menu.hidden);
  header.classList.toggle('is-solid', y > introEnd + window.innerHeight * 0.5 && !(lr.top < 40 && lr.bottom > 40));
  const hide = y > lastY && y > introEnd + window.innerHeight && menu.hidden;
  header.classList.toggle('is-hidden', hide);
  lastY = y;
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

/* ---------- Intro 3D ---------- */
const copyA = $('.intro__copy--a');
const copyB = $('.intro__copy--b');
const hero = $('.intro__hero');
const shade = $('.intro__shade');
const hint = $('.scroll-hint');
const heroLines = $$('.hero__title .line > span');
const heroRest = [$('.intro__hero .eyebrow'), $('.hero__cta')];

function renderIntro(p) {
  const a = 1 - smooth(0.03, 0.13, p);
  copyA.style.opacity = a;
  copyA.style.transform = `translateY(calc(-50% - ${(1 - a) * 60}px)) scale(${1 + (1 - a) * 0.06})`;
  copyA.style.filter = `blur(${(1 - a) * 8}px)`;
  hint.style.opacity = 1 - smooth(0, 0.04, p);

  const b = smooth(0.42, 0.48, p) * (1 - smooth(0.6, 0.66, p));
  copyB.style.opacity = b;
  copyB.style.transform = `translateY(${(1 - b) * 20}px)`;

  const h = smooth(0.87, 0.94, p);
  shade.style.opacity = h;
  hero.style.opacity = h > 0 ? 1 : 0;
  hero.classList.toggle('is-on', h > 0.05);
  heroLines.forEach((el, i) => {
    const k = smooth(0.87 + i * 0.018, 0.95 + i * 0.018, p);
    el.style.transform = `translateY(${(1 - k) * 110}%)`;
  });
  heroRest.forEach((el, i) => {
    const k = smooth(0.9 + i * 0.015, 0.97 + i * 0.015, p);
    el.style.opacity = k;
    el.style.transform = `translateY(${(1 - k) * 24}px)`;
  });
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function disable3d() {
  document.documentElement.classList.add('no-3d');
  heroLines.forEach((el) => { el.style.transform = 'none'; });
  heroRest.forEach((el) => { el.style.opacity = 1; el.style.transform = 'none'; });
  ScrollTrigger.refresh();
}

if (reduceMotion || !webglAvailable()) {
  disable3d();
} else {
  renderIntro(0);
  import('./glasses.js?v=9')
    .then(({ initGlasses }) => initGlasses({ section: intro, canvas: $('.intro__canvas'), onFrame: renderIntro }))
    .then((glasses) => {
      ScrollTrigger.create({
        trigger: intro,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => glasses.setProgress(self.progress),
        onRefresh: (self) => glasses.setProgress(self.progress),
      });
    })
    .catch((err) => {
      console.error('Falha ao iniciar a cena 3D', err);
      disable3d();
    });
}

/* ---------- Títulos com entrada por palavra ---------- */
$$('[data-split]').forEach((el) => {
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const w = document.createElement('span');
          w.className = 'w';
          const inner = document.createElement('span');
          inner.textContent = part;
          w.append(inner);
          frag.append(w);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'SUP') {
        walk(child);
      }
    });
  };
  walk(el);
  if (reduceMotion) return;
  gsap.from($$('.w > span', el), {
    yPercent: 110,
    duration: 1.1,
    ease: 'expo.out',
    stagger: 0.05,
    scrollTrigger: { trigger: el, start: 'top 85%' },
  });
});

/* ---------- Lentes ---------- */
const grid = $('#lens-grid');
const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

grid.innerHTML = LENTES.map((l) => {
  const src = `assets/img/novas/${l.img}.webp`;
  return `
    <button class="lens-card" type="button" data-cat="${l.cat}" data-open="${l.id}" style="--pos:${l.pos}" aria-label="Ver detalhes da lente INOOVAX ${l.nome}">
      <div class="lens-card__media">
        <img class="lens-card__bg" src="${src}" alt="" loading="lazy" width="864" height="1152">
        <span class="lens-card__lens"><img src="${src}" alt="" loading="lazy" width="864" height="1152"></span>
        ${l.selo ? `<span class="lens-card__badge">${l.selo}</span>` : ''}
      </div>
      <div class="lens-card__body">
        <img class="lens-card__logo" src="assets/img/logos/${l.id}.webp" alt="INOOVAX ${l.nome}" loading="lazy" width="520" height="126">
        <p class="lens-card__frase">${l.frase}</p>
        <span class="lens-card__more" aria-hidden="true">${arrow}</span>
      </div>
    </button>`;
}).join('');

const filters = $('.filters');
filters.innerHTML = CATEGORIAS.map((c, i) => `<button class="filter" role="tab" type="button" data-filter="${c.id}" aria-selected="${i === 0}">${c.nome}</button>`).join('');
filters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter');
  if (!btn) return;
  const f = btn.dataset.filter;
  $$('.filter', filters).forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
  const cards = $$('.lens-card', grid);
  cards.forEach((c) => c.classList.toggle('is-hidden', f !== 'todas' && c.dataset.cat !== f));
  const shown = cards.filter((c) => !c.classList.contains('is-hidden'));
  if (!reduceMotion) gsap.fromTo(shown, { opacity: 0, y: 30, rotateX: -8 }, { opacity: 1, y: 0, rotateX: 0, duration: 0.7, ease: 'expo.out', stagger: 0.05, clearProps: 'transform' });
  ScrollTrigger.refresh();
});

if (!reduceMotion) {
  ScrollTrigger.batch($$('.lens-card', grid), {
    start: 'top 90%',
    onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 60, rotateX: -12 }, { opacity: 1, y: 0, rotateX: 0, duration: 1, ease: 'expo.out', stagger: 0.08, clearProps: 'transform' }),
    once: true,
  });

  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) {
    grid.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.lens-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.classList.add('is-tilting');
      card.style.setProperty('--ry', `${(px - 0.5) * 10}deg`);
      card.style.setProperty('--rx', `${(0.5 - py) * 10}deg`);
      card.style.setProperty('--gx', `${px * 100}%`);
      card.style.setProperty('--gy', `${py * 100}%`);
      card.style.setProperty('--lx', `${(px - 0.5) * 34}%`);
      card.style.setProperty('--ly', `${(py - 0.5) * 30}%`);
    });
    grid.addEventListener('pointerout', (e) => {
      const card = e.target.closest('.lens-card');
      if (!card || card.contains(e.relatedTarget)) return;
      card.classList.remove('is-tilting');
      ['--rx', '--ry', '--lx', '--ly'].forEach((v) => card.style.removeProperty(v));
    });
  }
}

/* ---------- Modal da lente ---------- */
const modal = $('#lens-modal');
const modalInner = $('.modal__inner', modal);

function openLens(id, { updateHash = true } = {}) {
  const l = LENTES.find((x) => x.id === id);
  if (!l) return;
  const s = l.specs;
  const spec = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '');
  modalInner.innerHTML = `
    <button class="modal__close" type="button" aria-label="Fechar">×</button>
    <div class="modal__media" style="--pos:${l.pos}">
      <img class="modal__bg" src="assets/img/novas/${l.img}.webp" alt="" width="864" height="1152">
      <span class="modal__lens"><img src="assets/img/novas/${l.img}.webp" alt="" width="864" height="1152"></span>
    </div>
    <div class="modal__body">
      <img class="modal__logo" src="assets/img/logos/${l.id}.webp" alt="INOOVAX ${l.nome}" width="520" height="126">
      <h2 id="modal-title">${catName[l.cat]}${l.selo ? ` · ${l.selo}` : ''}</h2>
      <p class="modal__frase">${l.frase}</p>
      <p class="modal__desc">${l.desc}</p>
      <div class="modal__ind"><strong>Indicada para</strong>${l.indicada}</div>
      <ul class="chips">${l.usos.map((u) => `<li>${u}</li>`).join('')}</ul>
      <dl class="specs">
        ${spec('Diâmetro', s.diametro)}
        ${spec('Altura de montagem', s.altura)}
        ${spec('Adição', s.adicao)}
        ${spec('Marcação', s.marcacao)}
        ${spec('Materiais', s.materiais?.join(' · '))}
        ${!s.diametro ? spec('Especificações', 'Consulte nossa equipe comercial') : ''}
      </dl>
      <div class="modal__techs">
        ${l.techs.map((t) => `<div><img src="assets/img/tech/${t}.webp" alt="" width="32" height="32">${TECNOLOGIAS[t].nome}</div>`).join('')}
      </div>
      <a class="btn btn--primary" href="${CONTATO.webpedidos}" target="_blank" rel="noopener">Pedir no WebPedidos ↗</a>
    </div>`;
  $('.modal__close', modal).addEventListener('click', () => modal.close());
  modal.showModal();
  modalInner.scrollTop = 0;
  lenis?.stop();
  if (updateHash) history.replaceState(null, '', `#lente-${id}`);
}

modal.addEventListener('close', () => {
  lenis?.start();
  if (location.hash.startsWith('#lente-')) history.replaceState(null, '', location.pathname + location.search);
});
modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-open]');
  if (t) openLens(t.dataset.open);
});
if (location.hash.startsWith('#lente-')) openLens(location.hash.slice(7), { updateHash: false });

/* ---------- Tecnologias e comparativo ---------- */
const techCount = Object.fromEntries(Object.keys(TECNOLOGIAS).map((k) => [k, LENTES.filter((l) => l.techs.includes(k)).length]));
$('#tech-grid').innerHTML = Object.entries(TECNOLOGIAS).map(([k, t]) => `
  <button class="tech-item" type="button" data-reveal aria-expanded="false">
    <img src="assets/img/tech/${k}.webp" alt="" width="64" height="64" loading="lazy">
    <h3>${t.nome}</h3>
    <p>${t.desc} <small>${techCount[k]} ${techCount[k] === 1 ? 'lente' : 'lentes'}</small></p>
  </button>`).join('');
$('#tech-grid').addEventListener('click', (e) => {
  const item = e.target.closest('.tech-item');
  if (!item) return;
  const open = item.getAttribute('aria-expanded') !== 'true';
  $$('.tech-item[aria-expanded="true"]').forEach((el) => el.setAttribute('aria-expanded', 'false'));
  item.setAttribute('aria-expanded', String(open));
});

$('#compare-table').innerHTML = `
  <thead><tr><th scope="col"><span class="sr">Tecnologia</span></th>${LENTES.map((l) => `<th scope="col"><button type="button" data-open="${l.id}">${l.nome.replace('Single Vision', 'S. Vision')}</button></th>`).join('')}</tr></thead>
  <tbody>${Object.entries(TECNOLOGIAS).map(([k, t]) => `
    <tr><th scope="row">${t.nome}</th>${LENTES.map((l) => `<td>${l.techs.includes(k) ? '<span class="dot" aria-label="Sim"></span>' : '<span class="dash" aria-label="Não"></span>'}</td>`).join('')}</tr>`).join('')}
  </tbody>`;

/* ---------- Reveal genérico ---------- */
if (!reduceMotion) {
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%',
    once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 }),
  });
}

/* ---------- Contadores ---------- */
$$('[data-count]').forEach((el) => {
  const end = Number(el.dataset.count);
  const pre = el.dataset.prefix || '';
  const suf = el.dataset.suffix || '';
  const set = (v) => { el.textContent = `${pre}${Math.round(v)}${suf}`; };
  if (reduceMotion) { set(end); return; }
  set(0);
  const obj = { v: 0 };
  gsap.to(obj, {
    v: end, duration: 2, ease: 'power3.out', onUpdate: () => set(obj.v),
    scrollTrigger: { trigger: el, start: 'top 90%', once: true },
  });
});

/* ---------- Zonas de visão (perspectiva) ---------- */
const zonas = $('.zonas');
const zLens = $('.zonas__lens', zonas);
const zLabels = $$('.zonas__labels li', zonas);
function renderZonas(p) {
  const f = 0.12 + smooth(0.08, 0.92, p) * 0.76;
  zLens.style.setProperty('--f', `${f * 100}%`);
  const tilt = (p - 0.5) * 2;
  zLens.style.transform = `rotateX(${tilt * 14}deg) rotateY(${tilt * -10}deg) scale(${0.92 + smooth(0, 0.25, p) * 0.08})`;
  const zone = f < 0.38 ? 0 : f < 0.62 ? 1 : 2;
  zLabels.forEach((li, i) => li.classList.toggle('is-active', i === zone));
}
if (reduceMotion) {
  renderZonas(0.5);
} else {
  ScrollTrigger.create({
    trigger: zonas,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => renderZonas(self.progress),
    onRefresh: (self) => renderZonas(self.progress),
  });
}

/* ---------- Galeria horizontal 3D ---------- */
const life = $('#estilos');
const track = $('.lifestyle__track', life);
const panels = $$('.panel', track);
if (!reduceMotion) {
  const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
  const tilt = () => {
    const cx = window.innerWidth / 2;
    panels.forEach((p) => {
      const r = p.getBoundingClientRect();
      const d = clamp((r.left + r.width / 2 - cx) / window.innerWidth, -1, 1);
      p.style.transform = `rotateY(${d * -28}deg) scale(${1 - Math.abs(d) * 0.14}) translateZ(${-Math.abs(d) * 140}px)`;
      p.style.opacity = 1 - Math.abs(d) * 0.35;
      p.firstElementChild.style.transform = `translateX(${d * -6}%) scale(1.12)`;
    });
  };
  gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: {
      trigger: life,
      start: 'top top',
      end: () => `+=${distance()}`,
      pin: true,
      scrub: 0.8,
      invalidateOnRefresh: true,
      onUpdate: tilt,
      onRefresh: tilt,
    },
  });
  tilt();

  gsap.fromTo('.sobre__img img', { yPercent: -8 }, {
    yPercent: 4, ease: 'none',
    scrollTrigger: { trigger: '.sobre__media', start: 'top bottom', end: 'bottom top', scrub: true },
  });
} else {
  track.style.overflowX = 'auto';
}

/* ---------- Navegação ativa ---------- */
const navLinks = $$('.nav__list a');
['lentes', 'tecnologias', 'sobre', 'contato'].forEach((id) => {
  ScrollTrigger.create({
    trigger: `#${id}`,
    start: 'top 50%',
    end: 'bottom 50%',
    onToggle: (self) => navLinks.forEach((a) => a.classList.toggle('is-active', self.isActive && a.getAttribute('href') === `#${id}`)),
  });
});

/* ---------- Formulário ---------- */
const masks = {
  cnpj: (v) => v.replace(/\D/g, '').slice(0, 14)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2'),
  tel: (v) => {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  },
};
$$('[data-mask]').forEach((input) => {
  input.addEventListener('input', () => { input.value = masks[input.dataset.mask](input.value); });
});

function validCnpj(value) {
  const c = value.replace(/\D/g, '');
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (len) => {
    let sum = 0;
    let w = len - 7;
    for (let i = 0; i < len; i++) {
      sum += Number(c[i]) * w--;
      if (w < 2) w = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

const form = $('#form-contato');
const status = $('.form__status', form);
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const checks = {
    nome: (v) => v.trim().length > 1,
    cnpj: validCnpj,
    telefone: (v) => v.replace(/\D/g, '').length >= 10,
    email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
  };
  let ok = true;
  Object.entries(checks).forEach(([name, fn]) => {
    const input = form.elements[name];
    const valid = fn(input.value);
    input.closest('.field').classList.toggle('is-invalid', !valid);
    if (!valid && ok) input.focus();
    ok = ok && valid;
  });
  status.className = 'form__status';
  if (!ok) {
    status.textContent = 'Confira os campos destacados.';
    status.classList.add('err');
    return;
  }
  if (!CONTATO.endpoint) {
    status.textContent = 'O envio do formulário ainda não foi configurado. Fale conosco pelo Instagram @inoovarlentes.';
    status.classList.add('err');
    return;
  }
  const btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  status.textContent = 'Enviando…';
  try {
    const res = await fetch(CONTATO.endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(form),
    });
    if (!res.ok) throw new Error(res.statusText);
    form.reset();
    status.textContent = 'Mensagem enviada! Em breve nossa equipe entra em contato.';
    status.classList.add('ok');
  } catch {
    status.textContent = 'Não foi possível enviar agora. Tente novamente em instantes.';
    status.classList.add('err');
  } finally {
    btn.disabled = false;
  }
});

window.addEventListener('load', () => ScrollTrigger.refresh());
