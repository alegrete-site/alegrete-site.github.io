/* ============================================================
   Portal Alegrete - core app: components, i18n, nav, reveal
   ============================================================ */
window.ALEGRETE = window.ALEGRETE || { lang: 'pt', t: {} };
const SUPPORTED_LANGS = ['pt', 'es', 'en'];
// Versão dos arquivos (vem do ?v= do próprio app.js no HTML). Ao publicar mudanças,
// troque o ?v= nas páginas para o navegador baixar os arquivos novos em vez do cache.
const ASSET_V = (() => {
  try {
    return new URL(document.currentScript.src).searchParams.get('v') || '';
  } catch (e) {
    return '';
  }
})();
const withV = (url) => (ASSET_V ? `${url}?v=${ASSET_V}` : url);

/* ---- Helpers ---- */
function refreshIcons() {
  if (window.lucide && typeof lucide.createIcons === 'function') lucide.createIcons();
}

async function injectPartial(id, url) {
  const slot = document.getElementById(id);
  if (!slot) return;
  try {
    const res = await fetch(url);
    slot.innerHTML = await res.text();
  } catch (e) {
    console.error('Falha ao carregar', url, e);
  }
}

/* ---- i18n ---- */
function detectLang() {
  const saved = localStorage.getItem('alegrete-lang');
  if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  const nav = (navigator.language || 'pt').slice(0, 2).toLowerCase();
  return SUPPORTED_LANGS.includes(nav) ? nav : 'pt';
}

async function loadLang(lang) {
  let dict = {};
  try {
    const res = await fetch(withV(`i18n/ui.${lang}.json`));
    dict = await res.json();
  } catch (e) {
    console.warn('i18n indisponível para', lang, e);
  }
  window.ALEGRETE.lang = lang;
  window.ALEGRETE.t = dict;
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
  localStorage.setItem('alegrete-lang', lang);
  applyTranslations(dict);
  updateLangSwitch(lang);
  // Let data-driven content re-render in the new language
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang, dict } }));
}

function applyTranslations(dict) {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key] != null) el.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (dict[key] != null) el.innerHTML = dict[key];
  });
  document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    // format: "attr:key,attr2:key2"
    el.getAttribute('data-i18n-attr').split(',').forEach((pair) => {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (dict[key] != null) el.setAttribute(attr, dict[key]);
    });
  });
  if (dict.page_title && document.title.indexOf('Alegrete') === -1) {
    // pages set their own titles; skip
  }
}

function updateLangSwitch(lang) {
  document.querySelectorAll('.lang-switch button').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === lang);
  });
}

/* Translation lookup usable by other scripts */
window.t = (key, fallback) => (window.ALEGRETE.t[key] != null ? window.ALEGRETE.t[key] : (fallback || key));

/* ---- Navigation: burger (celular) ---- */
function initBurger() {
  const burger = document.getElementById('burger');
  const nav = document.getElementById('siteNav');
  if (!burger || !nav) return;
  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
  };
  burger.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) setOpen(false);
  });
}

/* ---- Navigation: grupos com lista suspensa (desktop) ---- */
const DESKTOP_NAV = window.matchMedia('(min-width: 1181px)');

function closeNavGroups(except) {
  document.querySelectorAll('.nav-group.open').forEach((g) => {
    if (g === except) return;
    g.classList.remove('open');
    g.querySelector('.nav-top').setAttribute('aria-expanded', 'false');
  });
}

function initNavGroups() {
  document.querySelectorAll('.nav-group').forEach((group) => {
    const btn = group.querySelector('.nav-top');
    btn.addEventListener('click', () => {
      if (!DESKTOP_NAV.matches) return; // no celular as listas ficam sempre abertas
      const open = !group.classList.contains('open');
      closeNavGroups(group);
      group.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    group.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !group.classList.contains('open')) return;
      closeNavGroups();
      btn.focus();
    });
    group.addEventListener('focusout', (e) => {
      if (!group.contains(e.relatedTarget)) closeNavGroups();
    });
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-group')) closeNavGroups();
  });
}

/* ---- Navigation: destaca a página atual e o grupo que a contém ---- */
function markActiveNav() {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav a').forEach((a) => {
    const href = a.getAttribute('href');
    if (href !== page) return;
    a.classList.add('active');
    a.setAttribute('aria-current', 'page');
    const group = a.closest('.nav-group');
    if (group) group.querySelector('.nav-top').classList.add('active');
  });
}

/* ---- Header behaviour ---- */
function initHeaderBehaviour() {
  const header = document.getElementById('siteHeader');
  const onScroll = () => {
    if (header) header.classList.toggle('scrolled', window.scrollY > 12);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  initBurger();
  initNavGroups();
  markActiveNav();

  // Language switch buttons
  document.querySelectorAll('.lang-switch button').forEach((b) =>
    b.addEventListener('click', () => loadLang(b.dataset.lang))
  );

  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
}

/* ---- Reveal on scroll ---- */
let _revealObserver = null;
function initReveal() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach((e) => e.classList.add('in'));
    window.__reobserveReveal = (root) =>
      (root || document).querySelectorAll('.reveal').forEach((e) => e.classList.add('in'));
    return;
  }
  _revealObserver = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const delay = parseInt(el.dataset.delay || '0', 10);
          setTimeout(() => el.classList.add('in'), delay);
          obs.unobserve(el);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );
  document.querySelectorAll('.reveal').forEach((e) => _revealObserver.observe(e));
  // Allow dynamically rendered content (cards) to be observed too
  window.__reobserveReveal = (root) =>
    (root || document).querySelectorAll('.reveal:not(.in)').forEach((e) => _revealObserver.observe(e));
}

/* ---- Boot ---- */
document.addEventListener('DOMContentLoaded', async () => {
  await Promise.all([
    injectPartial('header-slot', withV('components/header.html')),
    injectPartial('footer-slot', withV('components/footer.html')),
  ]);
  initHeaderBehaviour();
  await loadLang(detectLang());
  refreshIcons();
  initReveal();
  // Signal that core + i18n are ready (content scripts may wait on this)
  document.dispatchEvent(new CustomEvent('core-ready', { detail: { lang: window.ALEGRETE.lang } }));
});
