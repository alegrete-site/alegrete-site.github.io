/* global L, lucide */
// Esportes na região: calendário de eventos esportivos num raio de cerca de
// 500 km de Alegrete (caiacadas, corridas, pedal, provas campeiras, pesca...).
// Fonte única: data/esportes-regiao.json. Filtra por modalidade e por mês,
// desenha os cartões e o mapa, e refaz tudo quando o idioma muda.
(function () {
  const ALEGRETE = [-29.7831, -55.7919];

  const MODS = {
    agua: { icon: 'waves', color: '#2f6f8a', key: 'sreg_m_agua', fb: 'Caiacadas e água' },
    corrida: { icon: 'footprints', color: '#a82921', key: 'sreg_m_corrida', fb: 'Corridas' },
    pedal: { icon: 'bike', color: '#446830', key: 'sreg_m_pedal', fb: 'Pedal' },
    campeira: { icon: 'flag', color: '#8e5b30', key: 'sreg_m_campeira', fb: 'Campeiras' },
    hipismo: { icon: 'trophy', color: '#7a2e4a', key: 'sreg_m_hipismo', fb: 'Hipismo' },
    pesca: { icon: 'fish', color: '#14837a', key: 'sreg_m_pesca', fb: 'Pesca' },
    motor: { icon: 'gauge', color: '#45506a', key: 'sreg_m_motor', fb: 'Motor' },
    outro: { icon: 'sparkles', color: '#c98a2a', key: 'sreg_m_outro', fb: 'Outros' },
  };

  const state = { data: null, mod: '', month: 0, map: null, layer: null };

  const lang = () => (window.ALEGRETE && window.ALEGRETE.lang) || 'pt';
  const t = (key, fb) => window.t(key, fb);
  const pick = (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang()] || o.pt || '');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mod = (id) => MODS[id] || MODS.outro;
  const locale = () => ({ pt: 'pt-BR', es: 'es', en: 'en' }[lang()] || 'pt-BR');

  function monthName(m, style) {
    return new Date(2026, m - 1, 1).toLocaleDateString(locale(), { month: style });
  }

  function kmFrom(e) {
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(e.lat - ALEGRETE[0]);
    const dLng = rad(e.lng - ALEGRETE[1]);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(ALEGRETE[0])) * Math.cos(rad(e.lat)) * Math.sin(dLng / 2) ** 2;
    return Math.round(6371 * 2 * Math.asin(Math.sqrt(a)));
  }

  function nextDate(e) {
    if (!e.proxima) return '';
    const d = new Date(`${e.proxima}T12:00:00`);
    if (Number.isNaN(d.getTime()) || d < new Date()) return '';
    return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function whenText(e) {
    const meses = e.meses || [];
    if (!meses.length) return t('sreg_when_tbd', 'Data a confirmar');
    if (meses.length === 1) return monthName(meses[0], 'long');
    return `${monthName(meses[0], 'short')}–${monthName(meses[meses.length - 1], 'short')}`;
  }

  /* Quantos meses faltam para a próxima ocorrência, a partir do mês atual:
     assim a lista começa pelo que vem logo pela frente. */
  function monthsAhead(e) {
    const today = new Date();
    const now = today.getMonth() + 1;
    const meses = e.meses || [];
    if (!meses.length) return 99;
    // Na segunda quinzena, o evento do mês corrente provavelmente já passou.
    const late = today.getDate() > 15;
    return Math.min(...meses.map((m) => {
      const ahead = (m - now + 12) % 12;
      return ahead === 0 && late ? 12 : ahead;
    }));
  }

  function visible() {
    return state.data.filter((e) => (!state.mod || e.modalidade === state.mod) && (!state.month || (e.meses || []).includes(state.month)));
  }

  function renderModFilter() {
    const bar = document.getElementById('sregMods');
    if (!bar) return;
    const used = Object.keys(MODS).filter((id) => state.data.some((e) => e.modalidade === id));
    const btn = (id, label, icon) => `<button type="button" data-mod="${id}" class="${state.mod === id ? 'active' : ''}" aria-pressed="${state.mod === id}">${icon ? `<i data-lucide="${icon}"></i>` : ''}${esc(label)}</button>`;
    bar.innerHTML = btn('', t('sreg_all', 'Todas'), '') + used.map((id) => btn(id, t(MODS[id].key, MODS[id].fb), MODS[id].icon)).join('');
  }

  function renderMonths() {
    const strip = document.getElementById('sregMonths');
    if (!strip) return;
    const pool = state.data.filter((e) => !state.mod || e.modalidade === state.mod);
    const cells = [];
    for (let m = 1; m <= 12; m += 1) {
      const n = pool.filter((e) => (e.meses || []).includes(m)).length;
      const on = state.month === m;
      cells.push(`<button type="button" class="sreg-month${on ? ' active' : ''}${n ? '' : ' empty'}" data-month="${m}" aria-pressed="${on}" ${n ? '' : 'disabled'}>
        <span class="sreg-month__name">${esc(monthName(m, 'short').replace('.', ''))}</span>
        <span class="sreg-month__bar" style="--n:${Math.min(n, 6)}"></span>
        <span class="sreg-month__n">${n || ''}</span></button>`);
    }
    strip.innerHTML = cells.join('');
  }

  function linkHtml(e) {
    if (!e.link || !e.link.url) return '';
    const ig = e.link.type === 'instagram';
    const label = ig ? t('sreg_link_ig', 'Ver no Instagram') : t('sreg_link_site', 'Saiba mais');
    return `<a class="sreg-card__link" href="${esc(e.link.url)}" target="_blank" rel="noopener"><i data-lucide="${ig ? 'camera' : 'external-link'}"></i>${esc(label)}</a>`;
  }

  function cardHtml(e, i) {
    const m = mod(e.modalidade);
    const km = kmFrom(e);
    const prox = nextDate(e);
    const home = km < 15;
    return `
    <article class="sreg-card reveal" data-delay="${(i % 3) * 60}" style="--mod:${m.color}">
      <header class="sreg-card__top">
        <span class="sreg-card__ico"><i data-lucide="${m.icon}"></i></span>
        <span class="sreg-card__when"><i data-lucide="calendar"></i>${esc(whenText(e))}</span>
      </header>
      <div class="sreg-card__body">
        <span class="sreg-card__mod">${esc(t(m.key, m.fb))}</span>
        <h3>${esc(e.nome)}</h3>
        <p class="sreg-card__where"><i data-lucide="map-pin"></i><span>${esc(e.cidade)}${home ? '' : ` <span class="sreg-card__km">· ~${km}&nbsp;km</span>`}</span></p>
        <p>${esc(pick(e.desc))}</p>
        ${prox ? `<p class="sreg-card__next"><i data-lucide="flag"></i>${esc(t('sreg_next', 'Próxima edição'))}: <strong>${esc(prox)}</strong></p>` : ''}
        <div class="sreg-card__foot">
          ${home ? `<span class="chip green">${esc(t('sreg_home', 'Aqui em Alegrete'))}</span>` : ''}
          ${e.confirmado === false ? `<span class="badge-unconfirmed">${esc(t('sreg_tbc', 'Data a confirmar'))}</span>` : ''}
          ${linkHtml(e)}
        </div>
      </div>
    </article>`;
  }

  function renderCards() {
    const list = document.getElementById('sregList');
    if (!list) return;
    const items = visible().sort((a, b) => monthsAhead(a) - monthsAhead(b) || kmFrom(a) - kmFrom(b));
    list.innerHTML = items.length ? items.map(cardHtml).join('') : `<p class="muted">${esc(t('sreg_empty', 'Nenhum evento com esse filtro.'))}</p>`;
    const count = document.getElementById('sregCount');
    if (count) count.textContent = `${items.length} ${t(items.length === 1 ? 'sreg_event' : 'sreg_events', items.length === 1 ? 'evento' : 'eventos')}`;
    if (window.__reobserveReveal) window.__reobserveReveal(list);
  }

  function popupHtml(e) {
    return `<b>${esc(e.nome)}</b><br>${esc(e.cidade)} · ${esc(whenText(e))}${e.link && e.link.url ? `<br><a href="${esc(e.link.url)}" target="_blank" rel="noopener">${esc(t('sreg_link_site', 'Saiba mais'))}</a>` : ''}`;
  }

  function ensureMap() {
    if (state.map || !window.L || !document.getElementById('sregMap')) return;
    state.map = L.map('sregMap', { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
    }).addTo(state.map);
    L.circle(ALEGRETE, { radius: 500000, color: '#0b2d4f', weight: 1, dashArray: '6 6', fill: false }).addTo(state.map);
    state.layer = L.layerGroup().addTo(state.map);
  }

  function renderMap() {
    ensureMap();
    if (!state.map) return;
    state.layer.clearLayers();
    const bounds = [ALEGRETE];
    L.marker(ALEGRETE, { icon: L.divIcon({ className: '', html: '<div class="sreg-home-pin" aria-hidden="true"></div>', iconSize: [16, 16] }) })
      .addTo(state.layer).bindTooltip('Alegrete');
    visible().filter((e) => typeof e.lat === 'number').forEach((e) => {
      const m = mod(e.modalidade);
      const icon = L.divIcon({
        className: '',
        html: `<div class="pin" style="background:${m.color}"><span><i data-lucide="${m.icon}" style="width:13px;height:13px"></i></span></div>`,
        iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24],
      });
      L.marker([e.lat, e.lng], { icon }).addTo(state.layer).bindPopup(popupHtml(e));
      bounds.push([e.lat, e.lng]);
    });
    state.map.fitBounds(bounds, { padding: [30, 30], maxZoom: 9 });
    setTimeout(() => state.map.invalidateSize(), 150);
  }

  function renderAll() {
    if (!state.data) return;
    renderModFilter();
    renderMonths();
    renderCards();
    renderMap();
    if (window.lucide) lucide.createIcons();
  }

  function bind() {
    const mods = document.getElementById('sregMods');
    const months = document.getElementById('sregMonths');
    if (mods) mods.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-mod]');
      if (!b) return;
      state.mod = b.dataset.mod;
      state.month = 0;
      renderAll();
    });
    if (months) months.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-month]');
      if (!b) return;
      const m = Number(b.dataset.month);
      state.month = state.month === m ? 0 : m;
      renderAll();
    });
  }

  async function init() {
    try {
      const res = await fetch('data/esportes-regiao.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const items = await res.json();
      state.data = Array.isArray(items) ? items : [];
    } catch (err) {
      console.error('Falha ao carregar esportes da região', err);
      state.data = [];
    }
    bind();
    renderAll();
  }

  document.addEventListener('core-ready', init);
  document.addEventListener('langchange', renderAll);
})();
