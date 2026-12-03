import { NextResponse } from 'next/server';

const SDK_SOURCE = `(function () {
  if (typeof window === 'undefined' || window.__GENS_SITE_SDK_LOADED__) return;
  window.__GENS_SITE_SDK_LOADED__ = true;

  var scriptEl = document.currentScript || document.querySelector('script[data-site-key]');
  if (!scriptEl) return;
  var siteKey = scriptEl.getAttribute('data-site-key');
  if (!siteKey) return;

  var srcUrl = scriptEl.getAttribute('src') || '';
  var apiOrigin = '';
  try {
    apiOrigin = new URL(srcUrl, window.location.href).origin;
  } catch (e) {
    return;
  }

  var search = window.location.search || '';
  var isPreview = search.indexOf('gens_preview=1') !== -1 || search.indexOf('gens_heatmap=1') !== -1;
  var isEditor = search.indexOf('gens_editor=1') !== -1;

  function applyContentConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;

    // 1. WhatsApp global: atualiza todos os links wa.me / whatsapp.com / [data-gens-whatsapp]
    if (cfg.whatsapp && cfg.whatsapp.numero) {
      var num = String(cfg.whatsapp.numero).replace(/\\D/g, '');
      if (num.length >= 10) {
        var msg = cfg.whatsapp.mensagemPadrao ? encodeURIComponent(cfg.whatsapp.mensagemPadrao) : '';
        var hrefNovo = 'https://wa.me/' + num + (msg ? '?text=' + msg : '');
        var links = document.querySelectorAll('a[href*="wa.me"], a[href*="whatsapp.com"], a[data-gens-whatsapp]');
        for (var i = 0; i < links.length; i++) {
          links[i].setAttribute('href', hrefNovo);
        }
      }
    }

    // 2. Textos mapeados por data-gens-field
    var map = {};
    if (cfg.textos) {
      if (cfg.textos.headline) map['textos.headline'] = cfg.textos.headline;
      if (cfg.textos.subheadline) map['textos.subheadline'] = cfg.textos.subheadline;
      if (cfg.textos.ctaPrincipal) map['textos.ctaPrincipal'] = cfg.textos.ctaPrincipal;
      if (Array.isArray(cfg.textos.extras)) {
        for (var j = 0; j < cfg.textos.extras.length; j++) {
          var ex = cfg.textos.extras[j];
          if (ex && ex.chave && ex.valor != null) map[ex.chave] = ex.valor;
        }
      }
    }
    if (cfg.sobre) {
      if (cfg.sobre.titulo) map['sobre.titulo'] = cfg.sobre.titulo;
      if (cfg.sobre.bio) map['sobre.bio'] = cfg.sobre.bio;
    }
    if (cfg.contatos) {
      if (cfg.contatos.instagram) map['contatos.instagram'] = cfg.contatos.instagram;
      if (cfg.contatos.email) map['contatos.email'] = cfg.contatos.email;
      if (cfg.contatos.endereco) map['contatos.endereco'] = cfg.contatos.endereco;
      if (cfg.contatos.horarioAtendimento) map['contatos.horarioAtendimento'] = cfg.contatos.horarioAtendimento;
    }

    var els = document.querySelectorAll('[data-gens-field]');
    for (var k = 0; k < els.length; k++) {
      var key = els[k].getAttribute('data-gens-field');
      if (key && map[key] != null && String(map[key]).trim() !== '') {
        var htmlFormatado = String(map[key])
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
          .replace(/__(.+?)__/g, '<u>$1</u>');
        els[k].innerHTML = htmlFormatado;
      }
    }

    // 3. Fotos mapeadas por data-gens-img
    if (Array.isArray(cfg.fotos)) {
      for (var f = 0; f < cfg.fotos.length; f++) {
        var foto = cfg.fotos[f];
        if (!foto || !foto.chave || !foto.url) continue;
        var imgs = document.querySelectorAll('[data-gens-img="' + foto.chave + '"]');
        for (var m = 0; m < imgs.length; m++) {
          imgs[m].setAttribute('src', foto.url);
          if (foto.alt) imgs[m].setAttribute('alt', foto.alt);
        }
      }
    }
    if (cfg.sobre && cfg.sobre.fotoUrl) {
      var sobreImgs = document.querySelectorAll('[data-gens-img="sobre.foto"]');
      for (var s = 0; s < sobreImgs.length; s++) {
        sobreImgs[s].setAttribute('src', cfg.sobre.fotoUrl);
      }
    }
  }

  // Busca conteúdo publicado para hidratar o site
  fetch(apiOrigin + '/api/sites/public/' + encodeURIComponent(siteKey))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) {
      if (data && data.conteudo) applyContentConfig(data.conteudo);
    })
    .catch(function () {});

  // Ponte com o Painel do Site (Prévia ao Vivo + Mapa de Calor)
  window.addEventListener('message', function (ev) {
    if (!ev.data || typeof ev.data !== 'object') return;
    if (ev.data.type === 'GENS_PREVIEW_UPDATE') {
      applyContentConfig(ev.data.config);
    }
  });

  function notifyParentMetrics() {
    if (window.parent === window) return;
    var docEl = document.documentElement;
    var docH = Math.max(docEl.scrollHeight || 0, document.body ? document.body.scrollHeight : 0, 1);
    window.parent.postMessage({
      type: 'GENS_DOC_METRICS',
      docHeight: docH,
      viewportHeight: window.innerHeight || 0,
      scrollY: window.scrollY || window.pageYOffset || 0
    }, '*');
  }

  if (window.parent !== window) {
    window.addEventListener('scroll', notifyParentMetrics, { passive: true });
    window.addEventListener('resize', notifyParentMetrics);
    window.addEventListener('load', notifyParentMetrics);
    setTimeout(notifyParentMetrics, 600);
  }

  if (isEditor && window.parent !== window) {
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;
      var wa = target.closest('a[href*="wa.me"], a[href*="whatsapp.com"], [data-gens-whatsapp]');
      var img = target.closest('img, [data-gens-img]');
      var field = target.closest('[data-gens-field]');
      var sec = target.closest('[data-gens-section], section');
      var bloco = 'textos';
      if (wa) bloco = 'whatsapp';
      else if (img) bloco = 'fotos';
      else if (field) {
        var fk = field.getAttribute('data-gens-field') || '';
        if (fk.indexOf('sobre') === 0) bloco = 'sobre';
        else if (fk.indexOf('contatos') === 0) bloco = 'contatos';
      } else if (sec) {
        var txt = (sec.getAttribute('data-gens-section') || sec.id || '').toLowerCase();
        if (txt.indexOf('plano') !== -1 || txt.indexOf('preco') !== -1) bloco = 'planos';
        else if (txt.indexOf('sobre') !== -1) bloco = 'sobre';
        else if (txt.indexOf('contato') !== -1) bloco = 'contatos';
      }
      e.preventDefault();
      window.parent.postMessage({ type: 'GENS_SELECT_BLOCK', bloco: bloco }, '*');
    }, true);
  }

  // Não contabiliza analytics quando estiver dentro do preview/heatmap ou se for webdriver
  if (isPreview || navigator.webdriver) return;

  var sessionHint = '';
  try {
    sessionHint = sessionStorage.getItem('_gs_sh') || '';
    if (!sessionHint) {
      sessionHint = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('_gs_sh', sessionHint);
    }
  } catch (e) {
    sessionHint = Math.random().toString(36).slice(2);
  }

  function sendEvents(events, secoesCatalogo) {
    var payload = JSON.stringify({
      siteKey: siteKey,
      sessionHint: sessionHint,
      screenWidth: window.innerWidth || 1280,
      path: window.location.pathname || '/',
      events: events,
      secoesDetectadas: secoesCatalogo || undefined
    });
    var url = apiOrigin + '/api/sites/collect';
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) return;
      }
    } catch (e) {}
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(function () {});
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'secao';
  }

  function inferSectionMeta(el, index) {
    var explicit = el.getAttribute('data-gens-section');
    if (explicit && explicit.trim()) {
      return { id: slugify(explicit), rotulo: explicit.trim().slice(0, 60), ordem: index };
    }
    var heading = el.querySelector('h1, h2, h3');
    if (heading && heading.textContent && heading.textContent.trim()) {
      var t = heading.textContent.trim().replace(/\\s+/g, ' ').slice(0, 50);
      return { id: slugify(t), rotulo: index === 0 ? 'Topo' : t, ordem: index };
    }
    if (el.id) {
      return { id: slugify(el.id), rotulo: el.id.slice(0, 50), ordem: index };
    }
    return { id: 'secao-' + (index + 1), rotulo: index === 0 ? 'Topo' : 'Seção ' + (index + 1), ordem: index };
  }

  function initTracking() {
    var rawSecs = document.querySelectorAll('[data-gens-section], main section, body > section, section');
    var catalogo = [];
    var seenIds = {};
    var secNodes = [];

    for (var i = 0; i < rawSecs.length && catalogo.length < 16; i++) {
      var node = rawSecs[i];
      if (node.offsetHeight < 60) continue;
      var meta = inferSectionMeta(node, catalogo.length);
      var uid = seenIds[meta.id] ? meta.id + '-' + (catalogo.length + 1) : meta.id;
      seenIds[uid] = true;
      meta.id = uid;
      node.setAttribute('data-gens-sec-uid', uid);
      node.setAttribute('data-gens-sec-label', meta.rotulo);
      catalogo.push(meta);
      secNodes.push(node);
    }

    // Envia pageview inicial + catálogo de seções da home
    sendEvents(
      [{ tipo: 'pageview' }],
      (window.location.pathname === '/' || window.location.pathname === '') && catalogo.length > 0 ? catalogo : null
    );

    // Observa até onde rolam
    var viewedSecs = {};
    if ('IntersectionObserver' in window && secNodes.length > 0) {
      var io = new IntersectionObserver(function (entries) {
        var batch = [];
        for (var j = 0; j < entries.length; j++) {
          if (!entries[j].isIntersecting) continue;
          var el = entries[j].target;
          var uid = el.getAttribute('data-gens-sec-uid');
          var lbl = el.getAttribute('data-gens-sec-label');
          if (uid && !viewedSecs[uid]) {
            viewedSecs[uid] = true;
            batch.push({ tipo: 'section_view', secaoId: uid, label: lbl });
          }
        }
        if (batch.length > 0) sendEvents(batch);
      }, { threshold: 0.25 });

      for (var s = 0; s < secNodes.length; s++) io.observe(secNodes[s]);
    }

    // Cliques, WhatsApp e Cliques de Frustração
    var recentClicks = [];
    document.addEventListener('click', function (e) {
      var docEl = document.documentElement;
      var docW = Math.max(docEl.scrollWidth || 0, window.innerWidth || 1);
      var docH = Math.max(docEl.scrollHeight || 0, window.innerHeight || 1);
      var xPct = Math.round((e.pageX / docW) * 1000) / 10;
      var yPct = Math.round((e.pageY / docH) * 1000) / 10;

      var target = e.target;
      var secEl = target && target.closest ? target.closest('[data-gens-sec-uid]') : null;
      var secUid = secEl ? secEl.getAttribute('data-gens-sec-uid') : null;
      var secLbl = secEl ? secEl.getAttribute('data-gens-sec-label') : null;

      var waLink = target && target.closest ? target.closest('a[href*="wa.me"], a[href*="whatsapp.com"], [data-gens-whatsapp]') : null;
      if (waLink) {
        var btnText = (waLink.getAttribute('data-gens-whatsapp') || waLink.textContent || waLink.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 48);
        var fullLabel = btnText ? (secLbl ? btnText + ' (' + secLbl + ')' : btnText) : (secLbl ? 'Botão em ' + secLbl : 'Botão flutuante WhatsApp');
        sendEvents([{ tipo: 'whatsapp_click', xPct: xPct, yPct: yPct, secaoId: secUid, label: fullLabel }]);
        return;
      }

      var interactive = target && target.closest ? target.closest('a, button, input, select, textarea, label, summary, [role="button"]') : null;
      var now = Date.now();
      recentClicks = recentClicks.filter(function (c) { return now - c.t < 850; });
      recentClicks.push({ t: now, x: e.clientX, y: e.clientY });

      var nearCount = 0;
      for (var r = 0; r < recentClicks.length; r++) {
        var dx = recentClicks[r].x - e.clientX;
        var dy = recentClicks[r].y - e.clientY;
        if (Math.sqrt(dx * dx + dy * dy) < 36) nearCount++;
      }

      if (!interactive && nearCount >= 3) {
        recentClicks = [];
        sendEvents([{ tipo: 'rage_click', xPct: xPct, yPct: yPct, secaoId: secUid, label: secLbl || 'Elemento sem link' }]);
      } else {
        var clickLabel = interactive ? (interactive.textContent || interactive.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 48) : null;
        sendEvents([{ tipo: 'click', xPct: xPct, yPct: yPct, secaoId: secUid, label: clickLabel }]);
      }
    }, true);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(initTracking, 150);
  } else {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(initTracking, 150); });
  }
})();
`;

export async function GET() {
  return new NextResponse(SDK_SOURCE, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
    },
  });
}
