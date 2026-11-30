/* ============================================================
   Explorar: busca única por lugares e páginas, mapa interativo
   e índice completo do site (mapa do site).
   ============================================================ */
(function () {
  'use strict';

  const CENTER = [-29.7831, -55.7919];

  /* Índice de páginas do site: grupo, rótulo (chave i18n) e palavras-chave para a busca. */
  const PAGES = [
    { g: 'nav_g_discover', href: 'atrativos.html', key: 'nav_attractions', icon: 'camera', kw: 'pontos turisticos praças monumentos passeios atracciones attractions' },
    { g: 'nav_g_discover', href: 'historia.html', key: 'nav_history', icon: 'scroll-text', kw: 'historia memoria farroupilha osvaldo aranha history' },
    { g: 'nav_g_discover', href: 'tradicoes.html', key: 'nav_tradicoes', icon: 'flag', kw: 'ctg gaucho tradicionalismo cultura lojas gauchas traditions' },
    { g: 'nav_g_discover', href: 'natureza.html', key: 'nav_nature', icon: 'trees', kw: 'rio ibirapuita trilhas cascata pampa reserva nature naturaleza' },
    { g: 'nav_g_discover', href: 'esportes.html', key: 'nav_sports', icon: 'medal', kw: 'corrida padel futebol hipismo caiaque sports deportes' },
    { g: 'nav_food', href: 'gastronomia.html', key: 'nav_gastronomia', icon: 'utensils-crossed', kw: 'restaurantes bares cafes churrasco linguiça padarias comer food comida' },
    { g: 'nav_food', href: 'gastronomia.html#feiras', key: 'nav_feiras', icon: 'sprout', kw: 'feira produtor agricultura familiar queijo mel markets ferias' },
    { g: 'nav_food', href: 'vinicolas.html', key: 'nav_vinicolas', icon: 'grape', kw: 'vinho vinicola campanha gaucha wine vino bodega' },
    { g: 'nav_food', href: 'azeites.html', key: 'nav_azeites', icon: 'droplet', kw: 'azeite oliva olivais olive oil aceite' },
    { g: 'nav_events', href: 'eventos.html', key: 'nav_agenda', icon: 'calendar', kw: 'eventos festas agenda calendario events' },
    { g: 'nav_events', href: 'divulgacoes.html', key: 'nav_divulgacoes', icon: 'megaphone', kw: 'palestras divulgacoes inscricoes oficinas talks' },
    { g: 'nav_events', href: 'divulgacoes-realizados.html', key: 'nav_realizados', icon: 'history', kw: 'eventos passados realizados past events' },
    { g: 'nav_g_plan', href: 'como-chegar.html', key: 'nav_getting', icon: 'route', kw: 'como chegar onibus rodoviaria aeroporto distancias transporte getting' },
    { g: 'nav_g_plan', href: 'hospedagem.html', key: 'nav_stay', icon: 'bed-double', kw: 'hotel pousada camping dormir hospedagem stay alojamiento' },
    { g: 'nav_g_plan', href: 'regiao.html', key: 'nav_region', icon: 'map', kw: 'regiao termas uruguai argentina cidades vizinhas region' },
    { g: 'nav_g_plan', href: 'compras.html', key: 'nav_shopping', icon: 'shopping-bag', kw: 'free shop fronteira compras rivera uruguaiana shopping' },
    { g: 'nav_g_live', href: 'moradia.html', key: 'nav_housing', icon: 'key-round', kw: 'moradia imobiliarias aluguel casa apartamento housing vivienda' },
    { g: 'nav_g_live', href: 'saude.html', key: 'nav_health', icon: 'heart-pulse', kw: 'saude hospital santa casa upa posto ubs health salud' },
    { g: 'nav_g_live', href: 'vida-universitaria.html', key: 'nav_uni', icon: 'graduation-cap', kw: 'universidade unipampa iffar urcamp estudante university' },
    { g: 'nav_inovacao', href: 'ecossistema.html', key: 'nav_ecossistema', icon: 'network', kw: 'inovacao ecossistema startups tecnologia innovation' },
    { g: 'nav_inovacao', href: 'pampatec.html', key: 'nav_pampatec', icon: 'cpu', kw: 'pampatec parque tecnologico incubadora startups' },
    { g: 'nav_contact', href: 'contato.html', key: 'nav_contact', icon: 'mail', kw: 'contato sugestoes fale conosco contact contacto' },
  ];

  /* Filtros por tema: cada um agrupa categorias dos dados. */
  const FILTERS = [
    { id: 'comer', key: 'explore_f_food', cats: ['restaurante', 'bar', 'cafe', 'padaria', 'agroindustria'] },
    { id: 'dormir', key: 'explore_f_stay', cats: ['hotel', 'pousada', 'camping'] },
    { id: 'natureza', key: 'explore_f_nature', cats: ['rio', 'reserva', 'trilha', 'esporte', 'quadra', 'lazer_regional'] },
    { id: 'cultura', key: 'explore_f_culture', cats: ['atracao', 'cultura', 'ctg', 'lojagaucha', 'evento_local'] },
    { id: 'vinhos', key: 'explore_f_wine', cats: ['vinicola', 'azeite'] },
    { id: 'saude', key: 'explore_f_health', cats: ['hospital', 'upa', 'posto', 'ambulatorio'] },
    { id: 'estudar', key: 'explore_f_study', cats: ['universidade', 'pesquisa', 'estudante'] },
    { id: 'morar', key: 'explore_f_home', cats: ['imobiliaria'] },
    { id: 'viagem', key: 'explore_f_travel', cats: ['agencia', 'freeshop', 'passeio_regional'] },
  ];

  /* Cultura e tradição mostra só o que fica em Alegrete. Os "atracao" de
     locais.json são passeios fora do município (termas, capitais, praias):
     seguem assim nos dados, porque a página Região depende disso, mas no
     filtro vão para Viagem ou, se forem esporte e lazer, para Natureza. */
  const LAZER_TAGS = ['caiaque', 'pesca', 'praia'];
  const regionalFilterCat = (p) => {
    if (p.categoria !== 'atracao') return p.categoria;
    return (p.tags || []).some((x) => LAZER_TAGS.includes(x)) ? 'lazer_regional' : 'passeio_regional';
  };
  const filterCat = (p) => p.fcat || p.cat;

  /* Página onde cada categoria aparece no site. */
  const CAT_PAGE = {
    restaurante: 'gastronomia.html', bar: 'gastronomia.html', cafe: 'gastronomia.html',
    padaria: 'gastronomia.html', agroindustria: 'gastronomia.html',
    hotel: 'hospedagem.html', pousada: 'hospedagem.html', camping: 'hospedagem.html',
    esporte: 'esportes.html', quadra: 'esportes.html',
    rio: 'natureza.html', reserva: 'natureza.html', trilha: 'natureza.html',
    freeshop: 'compras.html', vinicola: 'vinicolas.html', azeite: 'azeites.html',
    atracao: 'atrativos.html', cultura: 'atrativos.html', evento_local: 'eventos.html',
    hospital: 'saude.html', upa: 'saude.html', posto: 'saude.html', ambulatorio: 'saude.html',
    universidade: 'vida-universitaria.html', pesquisa: 'vida-universitaria.html',
    estudante: 'vida-universitaria.html', imobiliaria: 'moradia.html',
    ctg: 'tradicoes.html', lojagaucha: 'tradicoes.html', agencia: 'como-chegar.html',
  };

  /* Categorias de atrativos.json convertidas para as categorias do mapa. */
  const ATR_CAT = { natureza: 'reserva', historia: 'cultura', praca: 'atracao', lazer: 'atracao', cultura: 'cultura', fe: 'cultura' };

  const state = { places: [], filter: '', query: '', map: null, layer: null };

  const t = (key, fallback) => window.t(key, fallback);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const catInfo = (cat) => {
    const cats = window.AlegreteContent ? window.AlegreteContent.CATS : {};
    if (cat === 'azeite') return { icon: 'droplet', color: '#6b7a2a', label: 'nav_azeites' };
    return cats[cat] || cats.atracao || { icon: 'map-pin', color: '#0b2d4f', label: cat };
  };

  async function getJSON(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.error('Falha ao carregar', url, err);
      return null;
    }
  }

  function addPlace(list, seen, p) {
    const id = norm(p.nome).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    list.push(p);
  }

  async function loadPlaces() {
    const [locais, atrativos, vinicolas, azeites, esportes] = await Promise.all([
      getJSON('data/locais.json'), getJSON('data/atrativos.json'),
      getJSON('data/vinicolas.json'), getJSON('data/azeites.json'),
      getJSON('data/esportes-regiao.json'),
    ]);
    const list = [];
    const seen = new Set();
    (atrativos || []).forEach((a) => addPlace(list, seen, {
      nome: a.nome, cat: ATR_CAT[a.cat] || 'atracao', desc: a.desc, endereco: a.local,
      lat: a.lat, lng: a.lng, page: 'atrativos.html',
    }));
    (locais || []).forEach((p) => addPlace(list, seen, {
      nome: p.nome, cat: p.categoria, fcat: regionalFilterCat(p), desc: p.descricao, endereco: p.endereco, tags: p.tags,
      telefone: p.telefone, lat: p.lat, lng: p.lng, page: CAT_PAGE[p.categoria] || 'atrativos.html',
    }));
    (vinicolas || []).forEach((v) => addPlace(list, seen, {
      nome: v.nome, cat: 'vinicola', desc: v.nota, endereco: v.cidade, lat: v.lat, lng: v.lng, page: 'vinicolas.html',
    }));
    ((azeites && azeites.produtores) || []).forEach((z) => addPlace(list, seen, {
      nome: z.nome, cat: 'azeite', desc: z.nota, endereco: z.local, lat: z.lat, lng: z.lng, page: 'azeites.html',
    }));
    /* Eventos esportivos da região: entram em Natureza e esporte. */
    (esportes || []).forEach((e) => addPlace(list, seen, {
      nome: e.nome, cat: 'esporte', desc: e.desc, endereco: e.cidade, lat: e.lat, lng: e.lng, page: 'esportes.html',
    }));
    list.forEach((p) => {
      p.hasGeo = typeof p.lat === 'number' && typeof p.lng === 'number';
    });
    return list.sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  }

  function placeText(p) {
    const desc = p.desc && typeof p.desc === 'object' ? Object.values(p.desc).join(' ') : p.desc;
    return norm([p.nome, desc, p.endereco, (p.tags || []).join(' '), t(catInfo(p.cat).label, p.cat)].join(' '));
  }

  function matches(text, query) {
    return norm(query).split(/\s+/).filter(Boolean).every((w) => text.includes(w));
  }

  function visiblePlaces() {
    const f = FILTERS.find((x) => x.id === state.filter);
    return state.places.filter((p) => (!f || f.cats.includes(filterCat(p))) && (!state.query || matches(placeText(p), state.query)));
  }

  function pageLabel(href) {
    const page = PAGES.find((x) => x.href === href);
    return page ? t(page.key, href) : href;
  }

  /* ---- Mapa ---- */
  function initMap() {
    if (!window.L || !document.getElementById('exploreMap')) return;
    state.map = window.L.map('exploreMap', { scrollWheelZoom: false }).setView(CENTER, 12);
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(state.map);
    state.layer = window.L.layerGroup().addTo(state.map);
  }

  function popupHTML(p) {
    const cat = catInfo(p.cat);
    return `<strong>${esc(p.nome)}</strong><br><span>${esc(t(cat.label, p.cat))}</span>` +
      (p.endereco ? `<br>${esc(p.endereco)}` : '') +
      `<br><a href="${esc(p.page)}">${esc(t('explore_open_page', 'Abrir página'))}: ${esc(pageLabel(p.page))}</a>`;
  }

  function drawMarkers(list) {
    if (!state.map) return;
    state.layer.clearLayers();
    const pts = [];
    list.filter((p) => p.hasGeo).forEach((p) => {
      const cat = catInfo(p.cat);
      const icon = window.L.divIcon({
        className: '',
        html: `<div class="pin" style="background:${cat.color}"><span><i data-lucide="${cat.icon}" style="width:13px;height:13px"></i></span></div>`,
        iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24],
      });
      p.marker = window.L.marker([p.lat, p.lng], { icon, title: p.nome }).bindPopup(popupHTML(p)).addTo(state.layer);
      pts.push([p.lat, p.lng]);
    });
    // Sem busca nem filtro, mostra a cidade; com busca ou filtro, enquadra os resultados.
    const near = pts.filter(([la, ln]) => Math.abs(la - CENTER[0]) < 0.04 && Math.abs(ln - CENTER[1]) < 0.04);
    state.map.invalidateSize();
    if (!state.query && !state.filter && near.length > 1) state.map.fitBounds(near, { padding: [30, 30] });
    else if (pts.length > 1) state.map.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
    else if (pts.length === 1) state.map.setView(pts[0], 15);
  }

  function focusPlace(p) {
    if (!p.marker || !state.map) return;
    state.map.setView([p.lat, p.lng], 16);
    p.marker.openPopup();
    // o mapa fica acima da lista: volta até ele para mostrar o lugar escolhido
    document.getElementById('exploreMap').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ---- Lista de resultados ---- */
  function placeItemHTML(p, i) {
    const cat = catInfo(p.cat);
    const where = p.hasGeo
      ? `<button type="button" class="explore-item__map" data-idx="${i}"><i data-lucide="map-pin"></i>${esc(t('explore_on_map', 'Ver no mapa'))}</button>`
      : `<span class="explore-item__nogeo">${esc(t('explore_no_map', 'Sem localização no mapa'))}</span>`;
    return `<li class="explore-item">
      <span class="explore-item__ico" style="background:${cat.color}"><i data-lucide="${cat.icon}"></i></span>
      <div class="explore-item__body">
        <strong>${esc(p.nome)}</strong>
        <span class="explore-item__meta">${esc(t(cat.label, p.cat))}${p.endereco ? ' · ' + esc(p.endereco) : ''}</span>
        <span class="explore-item__links">${where}<a href="${esc(p.page)}">${esc(pageLabel(p.page))}</a></span>
      </div>
    </li>`;
  }

  function renderPagesFound() {
    const box = document.getElementById('explorePages');
    const found = state.query ? PAGES.filter((pg) => matches(norm(`${t(pg.key, '')} ${t(pg.g, '')} ${pg.kw}`), state.query)) : [];
    box.hidden = found.length === 0;
    box.querySelector('ul').innerHTML = found
      .map((pg) => `<li><a href="${esc(pg.href)}"><i data-lucide="${pg.icon}"></i>${esc(t(pg.key, pg.href))}</a></li>`)
      .join('');
    return found.length;
  }

  function renderResults() {
    const list = visiblePlaces();
    const nPages = renderPagesFound();
    const ul = document.getElementById('exploreList');
    ul.innerHTML = list.map((p) => placeItemHTML(p, state.places.indexOf(p))).join('');
    const count = document.getElementById('exploreCount');
    count.textContent = `${list.length} ${t('explore_places_n', 'lugares')}`;
    document.getElementById('exploreNone').hidden = list.length + nPages > 0;
    drawMarkers(list);
    if (window.lucide) window.lucide.createIcons();
  }

  /* ---- Filtros ---- */
  function renderFilters() {
    const bar = document.getElementById('exploreFilter');
    const btn = (id, key, fb) => `<button type="button" data-filter="${id}" class="${state.filter === id ? 'active' : ''}" aria-pressed="${state.filter === id}">${esc(t(key, fb))}</button>`;
    bar.innerHTML = btn('', 'explore_all', 'Todos') + FILTERS.map((f) => btn(f.id, f.key, f.id)).join('');
  }

  /* ---- Índice completo (mapa do site) ---- */
  function renderSitemap() {
    const box = document.getElementById('sitemap');
    const groups = [...new Set(PAGES.map((p) => p.g))];
    box.innerHTML = groups.map((g) => `<div class="sitemap-col">
        <h3>${esc(t(g, g))}</h3>
        <ul>${PAGES.filter((p) => p.g === g)
          .map((p) => `<li><a href="${esc(p.href)}"><i data-lucide="${p.icon}"></i>${esc(t(p.key, p.href))}</a></li>`)
          .join('')}</ul>
      </div>`).join('');
  }

  function syncURL() {
    const url = new URL(location.href);
    if (state.query) url.searchParams.set('q', state.query);
    else url.searchParams.delete('q');
    history.replaceState(null, '', url);
  }

  function bindEvents() {
    const input = document.getElementById('exploreSearch');
    let timer = 0;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.query = input.value.trim();
        syncURL();
        renderResults();
      }, 180);
    });
    document.getElementById('exploreFilter').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-filter]');
      if (!b) return;
      state.filter = b.dataset.filter;
      renderFilters();
      renderResults();
    });
    document.getElementById('exploreList').addEventListener('click', (e) => {
      const b = e.target.closest('.explore-item__map');
      if (b) focusPlace(state.places[Number(b.dataset.idx)]);
    });
    document.addEventListener('langchange', () => {
      renderFilters();
      renderSitemap();
      renderResults();
    });
  }

  async function init() {
    const input = document.getElementById('exploreSearch');
    state.query = new URLSearchParams(location.search).get('q') || '';
    input.value = state.query;
    initMap();
    renderFilters();
    renderSitemap();
    bindEvents();
    state.places = await loadPlaces();
    renderResults();
  }

  document.addEventListener('core-ready', init, { once: true });
})();
