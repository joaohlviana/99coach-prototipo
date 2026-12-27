/* Runtime mínimo do protótipo: executa as telas VFINAL (.dc.html) fora do editor
   e liga Home, Esporte e Perfil com histórico, contexto de busca e posição preservados. */
(function () {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var IMG = window.__IMG || {};
  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  var app = document.getElementById('app');

  // ---------- templates ----------
  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function str(v) { return v == null || typeof v === 'boolean' ? '' : String(v); }
  function interp(s, scope) { return s.replace(HOLE, function (_, p) { return str(lookup(p, scope)); }); }
  function img(v) { return typeof v === 'string' && v.indexOf('@@IMG:') === 0 ? (IMG[v.slice(6, -2)] || '') : v; }

  function buildKids(node, scope, out) {
    for (var c = node.firstChild; c; c = c.nextSibling) build(c, scope, out);
  }
  function build(node, scope, out) {
    var t = node.nodeType;
    if (t === 3) { var tx = node.nodeValue; out.push(document.createTextNode(tx.indexOf('{{') < 0 ? tx : interp(tx, scope))); return; }
    if (t !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-if') {
      var m0 = WHOLE.exec(node.getAttribute('value') || '');
      if (m0 && lookup(m0[1], scope)) buildKids(node, scope, out);
      return;
    }
    if (tag === 'sc-for') {
      var m1 = WHOLE.exec(node.getAttribute('list') || '');
      var list = (m1 && lookup(m1[1], scope)) || [];
      var as = node.getAttribute('as') || 'item';
      for (var i = 0; i < list.length; i++) {
        var s = Object.create(scope); s[as] = list[i]; s.$index = i;
        buildKids(node, s, out);
      }
      return;
    }
    var svg = node.namespaceURI === SVGNS;
    var el = svg ? document.createElementNS(SVGNS, tag) : document.createElement(tag);
    var h = null;
    var attrs = node.attributes;
    for (var a = 0; a < attrs.length; a++) {
      var n = attrs[a].name, val = attrs[a].value;
      if (n.indexOf('hint-') === 0) continue;
      var m = WHOLE.exec(val);
      if (n.length > 2 && n.indexOf('on') === 0 && m) {
        var f = lookup(m[1], scope);
        if (typeof f === 'function') { h = h || {}; h[n.slice(2)] = f; }
        continue;
      }
      var v = m ? lookup(m[1], scope) : (val.indexOf('{{') >= 0 ? interp(val, scope) : val);
      v = img(v);
      if (n === 'value' && (tag === 'input' || tag === 'textarea')) { el.__val = str(v); continue; }
      var aria = n.indexOf('aria-') === 0 || n.indexOf('data-') === 0;
      if (v == null || typeof v === 'function' || typeof v === 'object') continue;
      if (v === false && !aria) continue;
      if (v === true && !aria) v = '';
      el.setAttribute(n, String(v));
    }
    el.__h = h;
    var kids = [];
    buildKids(node, scope, kids);
    for (var k = 0; k < kids.length; k++) el.appendChild(kids[k]);
    if (el.__val !== undefined) el.value = el.__val;
    out.push(el);
  }

  // ---------- morph: atualiza o DOM vivo sem recriar o que não mudou (preserva foco e digitação) ----------
  function same(l, f) {
    if (l.nodeType !== f.nodeType) return false;
    if (l.nodeType !== 1) return true;
    return l.localName === f.localName && l.namespaceURI === f.namespaceURI;
  }
  function patch(l, f) {
    if (l.nodeType !== 1) { if (l.nodeValue !== f.nodeValue) l.nodeValue = f.nodeValue; return; }
    var la = l.attributes, fa = f.attributes, i;
    for (i = la.length - 1; i >= 0; i--) if (!f.hasAttribute(la[i].name)) l.removeAttribute(la[i].name);
    for (i = 0; i < fa.length; i++) if (l.getAttribute(fa[i].name) !== fa[i].value) l.setAttribute(fa[i].name, fa[i].value);
    l.__h = f.__h;
    if (f.__val !== undefined && f.__val !== l.__val) { l.value = f.__val; }
    l.__val = f.__val;
    morph(l, Array.prototype.slice.call(f.childNodes));
  }
  function morph(live, fresh) {
    for (var i = 0; i < fresh.length; i++) {
      var f = fresh[i], l = live.childNodes[i];
      if (!l) live.appendChild(f);
      else if (same(l, f)) patch(l, f);
      else live.replaceChild(f, l);
    }
    while (live.childNodes.length > fresh.length) live.removeChild(live.lastChild);
  }

  // o HTML do servidor junta textos vizinhos num só; separa de novo para cada um casar com o do app
  function alinhar(live, fresh) {
    for (var i = 0; i < fresh.length; i++) {
      var f = fresh[i], l = live.childNodes[i];
      if (f.nodeType === 3) {
        if (!l || l.nodeType !== 3 || !f.nodeValue) { live.insertBefore(document.createTextNode(''), l || null); continue; }
        var prox = fresh[i + 1];
        if (prox && prox.nodeType === 3 && l.nodeValue.length > f.nodeValue.length) l.splitText(f.nodeValue.length);
      } else if (l && same(l, f)) alinhar(l, Array.prototype.slice.call(f.childNodes));
    }
  }

  // ---------- componente ----------
  var cur = null, rendering = false, again = false;
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (p) {
    var patchObj = typeof p === 'function' ? p(this.state, this.props) : p;
    this.state = Object.assign({}, this.state, patchObj || {});
    request(this);
    if (window.__persist) window.__persist();
  };
  DCLogic.prototype.forceUpdate = function () { request(this); };
  window.DCLogic = DCLogic;

  function request(c) {
    if (!cur || c !== cur.comp) return; // componente de outra tela (ex.: timer antigo)
    if (rendering) { again = true; return; }
    rendering = true;
    try { render(false); } finally { rendering = false; }
    if (again) { again = false; request(c); }
  }
  function render(fresh) {
    var c = cur.comp, P = PAGES[cur.name], vals;
    try { vals = c.renderVals(); } catch (err) { console.error(err); return; }
    vals.__nav = navVals(cur.name);
    var out = [];
    buildKids(P.frag, vals, out);
    // a página já veio desenhada pelo servidor (mesma tela): o app assume os mesmos elementos, sem apagar e redesenhar
    var pronta = fresh && cur.name === 'perfil' ? app.querySelector(':scope > [data-espera]') : null;
    if (pronta) { while (app.firstChild !== pronta) app.removeChild(app.firstChild); var lim = out.filter(function (n) { return n.nodeType === 1; }); alinhar(app, lim); morph(app, lim); }
    else if (fresh) { app.textContent = ''; for (var i = 0; i < out.length; i++) app.appendChild(out[i]); }
    else morph(app, out);
    if (window.__afterRender) window.__afterRender(cur.name, app);
  }

  // ---------- eventos (delegados, com bolha como no React) ----------
  function dispatch(e) {
    var stopped = false;
    var syn = {
      type: e.type, target: e.target, currentTarget: null, nativeEvent: e,
      clientX: e.clientX, clientY: e.clientY, key: e.key,
      preventDefault: function () { e.preventDefault(); },
      stopPropagation: function () { stopped = true; e.stopPropagation(); },
      get defaultPrevented() { return e.defaultPrevented; }
    };
    for (var el = e.target; el && el !== document; el = el.parentNode) {
      if (el.__h && el.__h[e.type]) {
        syn.currentTarget = el;
        try { el.__h[e.type](syn); } catch (err) { console.error(err); }
        if (stopped) break;
      }
    }
    if (e.type === 'submit') e.preventDefault();
    if (e.type === 'click' && !e.defaultPrevented && e.target.closest) {
      var a = e.target.closest('a[href^="#"]');
      if (a) {
        e.preventDefault();
        var t = document.getElementById(a.getAttribute('href').slice(1));
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }
  document.addEventListener('click', dispatch);
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pv]');
    if (!b) return;
    var n = b.getAttribute('data-pv');
    NAV.go(n, n === 'perfil' ? { id: 'rafael' } : (n === 'onboarding' ? { flow: 'treinador' } : (n === 'servico' ? { offer: 'online' } : {})), cur && cur.comp);
  });
  document.addEventListener('submit', dispatch);
  document.addEventListener('input', dispatch);
  document.addEventListener('change', dispatch);
  document.addEventListener('keydown', dispatch);
  document.addEventListener('focusin', dispatch);

  // ---------- navegação entre telas ----------
  var PAGES = null;
  var SPORTS = window.SPORTS.list.map(function (x) { return [x.id, x.label]; });
  var FMT = { presencial: 'Presencial', online: 'Online', qualquer: 'Qualquer' };
  // perfis completos montados no VFINAL e a situação que cada um demonstra
  var PROFILE = { thiago: 'novo', rafael: 'comparando', gabriel: 'semvaga', carolina: 'desconhecida', studio: 'importado', bruna: 'semoferta' };
  var CLEAN = { home: { sheet: null, sd: null, toast: null, sx: null }, esporte: { sheet: '', open: '', toast: null, dd: '', pend: null }, perfil: { sheet: null }, servico: { sheet: null }, onboarding: { toast: '' }, telas: {}, treinador: { sheet: null, toast: '' }, aluno: { sheet: null, toast: '' }, publico: { sheet: null, toast: '' }, operacao: { sheet: null, toast: '' } };
  var MODP = { treinador: 1, aluno: 1, publico: 1, operacao: 1 };
  var ctx = { mod: 'CrossFit', city: 'Londrina, PR', fmt: 'Presencial', avail: false, homeScen: 'primeira', set: false };
  // cidade escolhida pela pessoa: fica em um cookie por um ano. Sem escolha, o site abre em "Todo o Brasil".
  var ONDE = window.ONDE = {
    get: function () { try { var m = /(?:^|; )c99_cidade=([^;]*)/.exec(document.cookie || ''); return m ? decodeURIComponent(m[1]) : ''; } catch (_) { return ''; } },
    set: function (c) { try { document.cookie = 'c99_cidade=' + encodeURIComponent(c || '') + '; path=/; max-age=31536000; SameSite=Lax'; } catch (_) {} },
    // sem escolha da pessoa: no Brasil começa em "Todo o Brasil" (''), fora dele em "Worldwide" ('MUNDO').
    // O país vem do servidor (/geo, guardado neste aparelho); até lá, o fuso horário dá o palpite.
    padrao: function () {
      var p = ''; try { p = window.localStorage.getItem('c99.pais') || ''; } catch (_) {}
      if (!p) { var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {} p = !tz || /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Maceio|Araguaina|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Noronha|Santarem)$/.test(tz) ? 'BR' : 'XX'; }
      return p === 'BR' ? '' : 'MUNDO';
    }
  };
  try { if (!window.localStorage.getItem('c99.pais') && window.fetch) fetch('/geo').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && d.pais) window.localStorage.setItem('c99.pais', d.pais); }).catch(function () {}); } catch (_) {}
  function prodCtx() { if (ctx.set || ctx.__c || document.documentElement.classList.contains('demo')) return false; ctx.__c = 1; ctx.mod = TODOS; var g = ONDE.get(); ctx.city = g || ONDE.padrao(); if (!g) ctx.fmt = 'Qualquer'; return true; }

  var TODOS = window.TODOS_ESPORTES = 'Todos os esportes';
  function modOf(id) { if (id === 'todos') return TODOS; for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i][0] === id) return SPORTS[i][1]; return 'CrossFit'; }
  function idOf(mod) { if (mod === TODOS) return 'todos'; for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i][1] === mod) return SPORTS[i][0]; return 'crossfit'; }

  function updateCtx(name, s) {
    if (name === 'home') { ctx = { mod: modOf(s.sport), city: s.city || '', fmt: FMT[s.mode] || 'Presencial', avail: false, homeScen: s.scen, set: true }; }
    else if (name === 'esporte') { ctx = Object.assign({}, ctx, { mod: s.mod, city: s.city || '', fmt: s.fmt, avail: !!s.avail, set: true }); }
    else if (name === 'perfil' && s.vaga) { ctx = Object.assign({}, ctx, { avail: true }); }
  }
  function propsFor(name, p) {
    prodCtx();
    if (name === 'home') {
      var init = ctx.set ? { sport: idOf(ctx.mod), city: ctx.city || null, mode: (ctx.fmt || 'Presencial').toLowerCase() } : ((window.STORE && window.STORE.loadPage('home')) || {});
      if (!ctx.set && !document.documentElement.classList.contains('demo')) { var guardada = ONDE.get(); init = Object.assign({}, init, { city: guardada || ONDE.padrao() || null }); if (!guardada) init.mode = 'qualquer'; }
      return { scen: ctx.homeScen || 'primeira', init: init };
    }
    if (name === 'esporte') {
      var e = {
        mod: p.mod || ctx.mod, city: p.city !== undefined ? p.city : ctx.city,
        fmt: p.fmt || ctx.fmt, avail: p.avail !== undefined ? !!p.avail : !!ctx.avail
      };
      if (e.fmt === 'Online') e.city = '';
      e.scen = e.mod === 'CrossFit' && e.city === 'Londrina, PR' && e.fmt === 'Presencial' && !e.avail ? 'londrina'
        : (e.mod === 'CrossFit' && e.fmt === 'Online' && !e.avail ? 'online' : '');
      return { init: e };
    }
    if (name === 'onboarding') return { flow: p.flow || 'treinador', scn: p.scn || '' };
    if (name === 'telas') return { id: p.id || '', st: p.st || 0 };
    if (MODP[name]) return Object.assign({ s: '', id: '', scn: '' }, p);
    if (name === 'servico') return { offer: p.offer || 'online', scn: p.scn || (ctx.homeScen === 'vinculo' || ctx.homeScen === 'dois' ? 'aluna' : (ctx.homeScen === 'pendente' ? 'pedido' : 'comparando')) };
    // perfil real: vale também quando o servidor já entregou este endereço e o catálogo ainda está carregando (nunca cai no perfil de exemplo)
    var srv = window.__NEXT && window.__ROUTE && window.__ROUTE.name === 'perfil' && window.__ROUTE.params && window.__ROUTE.params.id === p.id;
    var demo = document.documentElement.classList.contains('demo');
    if ((srv || (window.REAL && window.REAL.has(p.id) && (!demo || !PROFILE[p.id])))) return { id: p.id, scn: 'importado', rid: p.id, offer: null };
    var id = PROFILE[p.id] ? p.id : 'rafael';
    var scn = p.scn || PROFILE[id];
    if (id === 'rafael' && !p.scn) {
      if (ctx.homeScen === 'vinculo' || ctx.homeScen === 'dois') scn = 'vinculo';
      else if (ctx.homeScen === 'pendente') scn = 'pedido';
    }
    return { id: id, scn: scn, offer: p.offer || null };
  }
  function token(name, props) { return name === 'perfil' ? 'perfil-' + props.id : (name === 'onboarding' ? 'onboarding-' + props.flow : (name === 'servico' ? 'servico-' + props.offer : (name === 'telas' ? 'telas' + (props.id ? '-' + props.id : '') : (MODP[name] ? name + (props.s ? '-' + props.s + (props.id ? '-' + props.id : '') : '') : name)))); }

  // Endereços de verdade para as páginas públicas (o servidor entrega a mesma página pronta, para o Google):
  //   /                                   Home
  //   /treinadores/<esporte>[/<cidade>|/online]   Esporte
  //   /treinador/<id>                     Perfil
  // As áreas com conta ficam em /app#<tela> e não são indexadas.
  function slug(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function sportSlug(mod) { var s = window.SPORTS && window.SPORTS.get(mod); return s ? s.slug : slug(mod); }
  // em inglês e espanhol, o mesmo endereço traduzido (/treinador/x -> /en/coach/x); ver lib/idiomaLinks.js
  function urlFor(name, props, st) { var u = urlForPt(name, props, st); return window.__urlIdioma ? window.__urlIdioma(u) : u; }
  function urlForPt(name, props, st) {
    if (!window.__NEXT) return '#' + token(name, props);
    if (name === 'home') return '/';
    if (name === 'esporte') {
      var e = st || (props && props.init) || {};
      // página e ordem ficam no endereço (?pagina=2&ordem=rec): o link compartilhado abre igual
      var q = []; if (e.city === 'MUNDO' && e.fmt !== 'Online') q.push('onde=mundo'); if (e.page > 1) q.push('pagina=' + e.page); if (e.sort && e.sort !== 'rel') q.push('ordem=' + e.sort);
      // "Todos os esportes" e "Worldwide" não têm página por modalidade: o endereço leva à página pública equivalente
      // país ou cidade de fora do Brasil: a cidade tem página própria (/cidade/miami-us); o resto leva o lugar no endereço (?onde=)
      var kf = e.city && e.fmt !== 'Online' && window.REAL && window.REAL.chaveLugar ? window.REAL.chaveLugar(e.city) : '';
      // o formato só entra no endereço quando foge do que a página abre sozinha (cidade do Brasil abre em presencial; lugar de fora, em qualquer formato)
      if (e.mod !== TODOS && e.city && e.city !== 'MUNDO') { if (kf && e.fmt === 'Presencial') q.push('formato=presencial'); if (!kf && e.fmt === 'Qualquer') q.push('formato=qualquer'); }
      if (kf) { if (e.mod === TODOS) return /^pais-/.test(kf) ? '/buscar?onde=' + kf : '/cidade/' + kf; q.unshift('onde=' + kf); return '/treinadores/' + sportSlug(e.mod || 'CrossFit') + '?' + q.join('&'); }
      if (e.city === 'MUNDO' && e.fmt !== 'Online') return e.mod === TODOS ? '/buscar?onde=mundo' : '/treinadores/' + sportSlug(e.mod || 'CrossFit') + '?' + q.join('&');
      if (e.mod === TODOS) return e.fmt === 'Online' || !e.city ? '/buscar' : (/^UF:/.test(e.city) ? '/estado/' + e.city.slice(3).toLowerCase() : '/cidade/' + slug(e.city));
      return '/treinadores/' + sportSlug(e.mod || 'CrossFit') + (e.fmt === 'Online' ? '/online' : (/^UF:/.test(e.city || '') ? '/' + e.city.slice(3).toLowerCase() : (e.city ? '/' + slug(e.city) : ''))) + (q.length ? '?' + q.join('&') : '');
    }
    if (name === 'perfil' && props && props.rid) return '/treinador/' + encodeURIComponent(props.rid);
    return '/app#' + token(name, props);
  }
  var entries = {}, order = [], pos = -1, seq = Date.now(), pushOk = true; // a numeração não recomeça a cada carga: uma entrada antiga do histórico nunca se confunde com a tela atual
  function saveCurrent(extra) {
    if (!cur) return;
    var st = Object.assign({}, cur.comp.state, CLEAN[cur.name], extra || {});
    entries[cur.key].state = st;
    entries[cur.key].scroll = window.scrollY || window.pageYOffset || 0;
    updateCtx(cur.name, st);
  }
  // No produto (fora da demonstração) ninguém entra em área que não é sua:
  // painéis pedem conta; administração, vitrine de telas e páginas de exemplo só existem na demonstração.
  function guard(name, params) {
    if (document.documentElement.classList.contains('demo')) return [name, params];
    var area = window.ACCT ? window.ACCT.area() : null;
    // conta com verificação em duas etapas e sessão sem o código: as áreas logadas não abrem, só a tela do código
    if (window.__secondStepPending && (name === 'aluno' || name === 'treinador' || (name === 'publico' && ['duasetapas', 'ajuda'].indexOf(params.s || '') < 0))) return ['publico', { s: 'duasetapas' }];
    if (name === 'operacao' || name === 'telas' || name === 'servico') return ['home', {}];
    if (name === 'treinador' && area !== 'treinador') return area === 'aluno' ? ['aluno', {}] : ['onboarding', { flow: 'entrar' }];
    if (name === 'aluno' && !area) return ['onboarding', { flow: 'entrar' }];
    if (name === 'publico' && !area && ['ajuda', 'convite', 'pedir', 'contato', 'comprar', 'comprado', 'contatos', 'conversa', 'perfilpedido', 'admin'].indexOf(params.s || '') < 0) return ['home', {}];
    // telas públicas que ainda só têm conteúdo de exemplo não abrem no produto, nem para quem está logado
    if (name === 'publico' && ['ajuda', 'convite', 'pedir', 'contato', 'comprar', 'comprado', 'contatos', 'conversa', 'perfilpedido', 'admin', 'meusdados', 'avisos', 'duasetapas', 'salvos', 'retirada'].indexOf(params.s || 'ajuda') < 0) return ['home', {}];
    if (name === 'publico' && params.s === 'retirada') return ['publico', { s: 'ajuda', id: 'corrigir' }];
    if (name === 'perfil' && area !== 'treinador' && !(window.REAL && window.REAL.has(params.id)) && !(window.__ROUTE && window.__ROUTE.name === 'perfil' && window.__ROUTE.params && window.__ROUTE.params.id === params.id)) return ['home', {}];
    return [name, params];
  }
  var navSeq = 0;
  function needCss(l) {
    if (!l || l.__ok) return null;
    var has = !!l.getAttribute('href');
    if (has && (l.sheet || !l.getAttribute('data-href'))) { l.__ok = true; return null; }
    if (!l.__p) l.__p = new Promise(function (ok) { var done = function () { l.__ok = true; ok(); }; l.addEventListener('load', done); l.addEventListener('error', done); setTimeout(done, 5000); if (!has) l.href = l.getAttribute('data-href'); });
    return l.__p;
  }
  function mount(name, props, state, key, after) {
    var my = ++navSeq;
    if (window.__needArea && !window.__areaReady(name)) {
      var html = document.documentElement; html.classList.add('area-loading');
      // barra no topo só enquanto a área está sendo baixada
      if (!document.getElementById('pg-bar')) { var bar = document.createElement('div'); bar.id = 'pg-bar'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar); }
      // se a pessoa foi para outra página enquanto a área carregava, a área não passa por cima
      return window.__needArea(name).then(function () { html.classList.remove('area-loading'); if (my === navSeq) mount(name, props, state, key, after); }, function () { html.classList.remove('area-loading'); if (window.NOTICE) window.NOTICE('Sem conexão para abrir esta área. Tente de novo.'); });
    }
    var P = PAGES[name];
    // a folha de estilo da tela é baixada quando a tela abre; a tela só entra depois que ela chegou
    var wcss = needCss(P.css);
    if (wcss) return wcss.then(function () { if (my === navSeq) mount(name, props, state, key, after); });
    var swap = function () {
      for (var k in PAGES) PAGES[k].css.media = k === name ? 'all' : 'not all';
      var c = new P.Comp(props);
      if (state) c.state = state;
      cur = { name: name, comp: c, key: key };
      var bs = document.querySelectorAll('[data-pv]');
      for (var b = 0; b < bs.length; b++) { if (bs[b].getAttribute('data-pv') === name) bs[b].setAttribute('aria-current', 'page'); else bs[b].removeAttribute('aria-current'); }
      rendering = true;
      try { render(true); } finally { rendering = false; }
      if (after) after();
    };
    // a tela nova entra na hora, sem animação
    swap();
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-spa]') : null; if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) { e.stopPropagation(); return; }
    e.preventDefault();
  }, true);
  document.addEventListener('auxclick', function (e) { if (e.target && e.target.closest && e.target.closest('a[data-spa]')) e.stopPropagation(); }, true);
  function scrollLater(y) {
    window.scrollTo(0, y);
    requestAnimationFrame(function () { requestAnimationFrame(function () { window.scrollTo(0, y); }); });
  }

  var NAV = {
    has: function (id) { return !!PROFILE[id] || !!(window.REAL && window.REAL.has(id)); },
    // perfil do treinador montado no cadastro (onboarding); sem cadastro aberto, usa o exemplo preenchido
    draft: function () {
      var C = PAGES && PAGES.onboarding && PAGES.onboarding.Comp;
      if (!C || !C.draft) return null;
      var st = window.__onbState;
      if (!st || st.flow !== 'treinador') st = Object.assign(C.prototype.base.call(C.prototype, 'treinador', 'completo'), {});
      return C.draft(st);
    },
    modOf: modOf,
    // mantém o endereço igual ao que a página de esporte está mostrando (trocar de esporte, cidade ou formato)
    syncUrl: function () {
      if (!window.__NEXT || !cur || cur.name !== 'esporte' || !cur.comp || !cur.comp.state) return;
      var u = urlFor('esporte', (entries[cur.key] || {}).props, cur.comp.state);
      if (u !== location.pathname + location.search) { try { history.replaceState(history.state, '', u); } catch (_) {} }
      // mesmo título que o servidor entrega para este endereço
      var e = cur.comp.state, T0 = window.__T0 || (window.__T0 = { path: location.pathname, title: document.title });
      // no endereço em que a pessoa chegou vale o título do servidor; ao trocar esporte ou cidade, um título simples e correto
      document.title = location.pathname === T0.path ? T0.title : (e.mod + (e.fmt === 'Online' ? ' online' : (e.city === 'MUNDO' ? ' · mundo todo' : (e.city ? ' em ' + String(e.city).split(',')[0] : ''))) + ' | 99coach');
    },
    go: function (name, params, from, extra) {
      if (window.__needArea && !window.__areaReady(name)) { var self = this, args = arguments, my = ++navSeq; return window.__needArea(name).then(function () { if (my === navSeq) return self.go.apply(self, args); }, function () { if (window.NOTICE) window.NOTICE('Sem conexão para abrir esta área. Tente de novo.'); }); }
      saveCurrent(extra);
      var g = guard(name, params || {}); name = g[0]; params = g[1];
      var props = propsFor(name, params || {});
      var key = ++seq;
      order = order.slice(0, pos + 1); order.push(key); pos = order.length - 1;
      entries[key] = { name: name, props: props, state: null, scroll: 0 };
      try { history.pushState({ k: key }, '', urlFor(name, props)); } catch (_) { pushOk = false; }
      if (pushOk && trocaVersao(name)) return;
      mount(name, props, null, key, function () { scrollLater(0); });
    },
    // "Voltar para a busca": volta de fato quando a tela anterior é a busca; senão abre a busca com o contexto atual
    toSearch: function (from) {
      var prev = pos > 0 ? entries[order[pos - 1]] : null;
      if (prev && prev.name === 'esporte') { NAV.back(); return; }
      NAV.go('esporte', {}, from);
    },
    // sem histórico do navegador (moldura restrita), volta pela pilha interna
    back: function () {
      if (pos <= 0) { NAV.go('home', {}, cur && cur.comp); return; }
      if (pushOk) { history.back(); return; }
      if (pos <= 0) return;
      saveCurrent();
      pos -= 1;
      var k = order[pos], ent = entries[k];
      mount(ent.name, ent.props, ent.state, k, function () { scrollLater(ent.scroll || 0); });
    },
    ctxLabel: function () {
      var c = ctx.city ? ctx.city.split(',')[0] : '';
      if (ctx.fmt === 'Online') return ctx.mod + ' · online';
      return ctx.mod + (c ? ' · ' + c : '') + ' · ' + (ctx.fmt === 'Qualquer' ? 'qualquer formato' : ctx.fmt.toLowerCase());
    },
    // serviço da vitrine da Home → perfil com a oferta já escolhida
    svc: function (v) {
      if (!v) return null;
      if (v.first === 'Rafael') return { page: 'servico', offer: v.price === 'R$ 80' ? 'sessao' : 'online' };
      if (v.first === 'Carolina') return { page: 'perfil', id: 'carolina', offer: v.price === 'R$ 60' ? 'c_aula' : 'c_online' };
      return null;
    },
    coachId: function (name) {
      return { 'Rafael Lima': 'rafael', 'Gabriel Santos': 'gabriel', 'Carolina Albuquerque Montenegro': 'carolina' }[name] || null;
    }
  };
  window.NAV = NAV;
  // redesenha a tela atual (dados reais chegaram, base sincronizada)
  // grava no aparelho o que mudou: dados das áreas logadas e preferências da Home
  window.__persist = function () {
    if (!window.STORE || !cur || window.__signingOut) return;
    window.STORE.saveDb();
    if (cur.name === 'home') { var s = cur.comp.state; window.STORE.savePage('home', { sport: s.sport, city: s.city, mode: s.mode, favs: s.favs }); }
  };
  // copia um texto e diz se deu certo (true/false). Sem a API nova (navegador antigo ou dentro de outro app), usa o modo clássico
  window.COPIAR = function (texto) {
    var classico = function () {
      try {
        var t = document.createElement('textarea'), foco = document.activeElement; t.value = texto; t.readOnly = true; t.setAttribute('aria-hidden', 'true');
        t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px'; document.body.appendChild(t);
        t.focus({ preventScroll: true }); t.setSelectionRange(0, texto.length); var ok = document.execCommand('copy'); t.remove();
        try { if (foco && foco.focus) foco.focus({ preventScroll: true }); } catch (_) {}
        return !!ok;
      } catch (_) { return false; }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto).then(function () { return true; }, classico); } catch (_) {}
    return Promise.resolve(classico());
  };
  window.__rerender = function () { if (cur && cur.comp) cur.comp.setState({}); };

  function navVals(page) {
    var mk = function (n, params) { return function () { NAV.go(n, params || {}, cur && cur.comp); }; };
    return {
      home: mk('home'), esporte: mk('esporte'), perfil: mk('perfil', { id: 'rafael' }),
      homeCls: 'chip' + (page === 'home' ? ' is-on' : ''), esporteCls: 'chip' + (page === 'esporte' ? ' is-on' : ''), perfilCls: 'chip' + (page === 'perfil' ? ' is-on' : ''),
      homeOn: String(page === 'home'), esporteOn: String(page === 'esporte'), perfilOn: String(page === 'perfil')
    };
  }

  // VERSÃO NOVA · uma aba aberta antes de uma publicação continuaria no código antigo. Ao voltar para a aba ou trocar de
  // página (no máximo a cada 5 min) confere a versão no ar; se mudou, a próxima página pública abre inteira, já atualizada.
  var novaV = '', conferidaEm = Date.now();
  function confereVersao() {
    if (!window.__V || novaV || Date.now() - conferidaEm < (window.__confereMs || 300000)) return; conferidaEm = Date.now();
    try { fetch('/shell/version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && /^[a-z0-9]{6,}$/i.test(j.v || '') && j.v !== window.__V) novaV = j.v; }).catch(function () {}); } catch (_) {}
  }
  function trocaVersao(name) {
    if (!novaV) { confereVersao(); return false; }
    if (!/^(home|esporte|perfil)$/.test(name) || location.hash || location.pathname === '/app') return false;
    // uma vez por versão: se a página ainda vier antiga, não fica recarregando
    try { if (sessionStorage.getItem('c99.versao') === novaV) return false; sessionStorage.setItem('c99.versao', novaV); } catch (_) { return false; }
    try { window.__persist(); } catch (_) {}
    location.reload(); return true;
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') confereVersao(); });

  window.addEventListener('popstate', function (e) {
    var k = e.state && e.state.k;
    var ent = k && entries[k];
    saveCurrent();
    // entrada de uma carga anterior da página (a pessoa recarregou e voltou): abre o endereço de verdade, em vez de ficar em branco
    if (!ent && k) { location.reload(); return; }
    if (!ent) { start(); return; }
    // voltar ou avançar pelo navegador: o sentido vem da posição na pilha
    pos = order.indexOf(k);
    mount(ent.name, ent.props, ent.state, k, function () { scrollLater(ent.scroll || 0); });
  });

  function start() {
    var hsh = (location.hash || '').slice(1);
    var name = 'home', params = {};
    // página entregue pronta pelo servidor: ele diz qual tela abrir (um # no endereço, quando existe, tem prioridade)
    var RT = !hsh && window.__ROUTE ? window.__ROUTE : null;
    if (RT) { name = RT.name; params = RT.params || {}; }
    else
    if (hsh === 'esporte') name = 'esporte';
    else if (hsh.indexOf('servico') === 0) { name = 'servico'; params = { offer: hsh.split('-')[1] || 'online' }; }
    else if (hsh.indexOf('onboarding') === 0) { name = 'onboarding'; params = { flow: hsh.split('-')[1] || 'treinador', scn: hsh.split('-')[2] || '' }; }
    else if (MODP[hsh.split('-')[0]]) { var hp = hsh.split('-'); name = hp[0]; params = /^(pedir|contato|comprar|comprado|conversa|perfilpedido)$/.test(hp[1] || '') ? { s: hp[1], id: hp.slice(2).join('-'), scn: '' } : { s: hp[1] || '', id: hp[2] || '', scn: hp[3] || '' };
      // identificador com hífens (vínculo, pedido: UUID completo) não pode ser cortado no primeiro hífen ao recarregar
      var mu = /^((?:[a-z]{1,4}_)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-(.*))?$/i.exec(hp.slice(2).join('-'));
      if (mu && params.s) { params.id = mu[1]; params.scn = mu[2] || ''; } }
    else if (hsh.indexOf('telas') === 0) { name = 'telas'; params = { id: hsh.split('-')[1] || '' }; }
    else if (hsh.indexOf('perfil') === 0) { name = 'perfil'; params = { id: hsh.slice(7) || 'rafael' }; }
    var g0 = guard(name, params), moved = g0[0] !== name; name = g0[0]; params = g0[1];
    var props = propsFor(name, params);
    var key = ++seq;
    order = [key]; pos = 0;
    entries[key] = { name: name, props: props, state: null, scroll: 0 };
    try { if (moved || (window.__NEXT && !RT)) history.replaceState({ k: key }, '', urlFor(name, props)); else history.replaceState({ k: key }, ''); } catch (_) {}
    mount(name, props, null, key);
  }
  window.__dcBoot = function () {
    PAGES = window.PAGES;
    try { history.scrollRestoration = 'manual'; } catch (_) {}
    start();
  };
})();
