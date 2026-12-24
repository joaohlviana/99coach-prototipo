/* Conta real: cadastro e login no servidor da 99Coach (Supabase Auth), por e-mail + código de 6 dígitos.
   A chave abaixo é a chave pública do navegador (a mesma do site), não é segredo.
   Sem conexão, o cadastro continua funcionando só neste aparelho. */
(function () {
  'use strict';
  var URL0 = 'https://rycaxboqkkiopjdecgld.supabase.co';
  var KEY = 'sb_publishable_dPQ0596gx0ok94wUE4POtw_T-QjY8Cq';
  var LS = (function () { try { return window.localStorage; } catch (_) { return null; } })();
  var linksFailed = false, reqsFailed = false, lastReqs = [];
  // chave de intenção: a mesma enquanto a pessoa tenta a MESMA ação (resposta perdida, novo toque); nova depois do sucesso.
  // Assim repetir depois de uma queda não duplica a ação no servidor.
  var pend = {};
  function intent(k) { if (!pend[k]) { var r = new Uint32Array(2); try { window.crypto.getRandomValues(r); } catch (_) { r[0] = Date.now(); r[1] = Math.random() * 1e9; } pend[k] = k + ':' + r[0].toString(36) + r[1].toString(36); } return pend[k]; }
  function settle(k) { return function (r) { if (r && r.ok) delete pend[k]; return r; }; }
  var sess = (function () { try { return JSON.parse(LS.getItem('c99.sessao') || 'null'); } catch (_) { return null; } })();
  // outra conta entrou neste aparelho (sessão vencida e novo login, por exemplo): o que estava guardado aqui era da
  // conta anterior e não pode aparecer nem ser enviado como se fosse da nova
  function ownerCheck(s) {
    if (!s || !s.user || !s.user.id) return;
    var prev = ''; try { prev = LS.getItem('c99.dono') || ''; } catch (_) {}
    if (prev && prev !== s.user.id) {
      try { Object.keys(LS).forEach(function (k) { if (/^c99\.(db|lib|meuSlug|vinculos|contaIniciada|contaAlunoIniciada|treinadorAtual|papeis)$/.test(k) || /^c99\.(formRasc|sessaoTreino|cadastro)\./.test(k)) LS.removeItem(k); }); } catch (_) {}
      slugAsked = false; lastReqs = [];
      if (window.__resetLocalData) window.__resetLocalData();
    }
    try { LS.setItem('c99.dono', s.user.id); } catch (_) {}
    try { if (window.__PH && window.posthog && window.posthog.identify) window.posthog.identify(s.user.id); } catch (_) {}
  }
  var slugAsked = false;
  function keep(s) { ownerCheck(s); sess = s; try { if (s) LS.setItem('c99.sessao', JSON.stringify(s)); else LS.removeItem('c99.sessao'); } catch (_) {} if (s) setTimeout(syncLang, 1500); }
  // Idioma da conta ('pt', 'en' ou 'es'): o do site que a pessoa está usando. Fica nos dados do usuário e decide o
  // idioma dos e-mails (avisos e login). É gravado no cadastro e atualizado quando a pessoa entra por outro idioma.
  function siteLang() { var l = window.__LANG; return l === 'en' || l === 'es' ? l : 'pt'; }
  function syncLang() {
    if (!sess || !sess.access_token || !sess.user) return;
    var l = siteLang(), k = 'c99.langConta', marca = sess.user.id + ':' + l;
    try { if (LS.getItem(k) === marca) return; } catch (_) {}
    fetch(URL0 + '/auth/v1/user', { method: 'PUT', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { lang: l } }) })
      .then(function (r) { if (r.ok) { try { LS.setItem(k, marca); } catch (_) {} } }).catch(function () {});
  }
  setTimeout(syncLang, 4000);
  // resposta: { ok, data, offline, msg }
  function call(method, path, body, auth) {
    var h = { apikey: KEY, 'Content-Type': 'application/json' };
    if (auth && sess) h.Authorization = 'Bearer ' + sess.access_token;
    if (method === 'PATCH') h.Prefer = 'return=representation';
    return fetch(URL0 + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (_) {}
        return { ok: r.ok, status: r.status, data: d, msg: d && (d.msg || d.error_description || d.message || d.error) || '' };
      });
    }, function () { return { ok: false, offline: true, msg: 'Sem conexão com o servidor.' }; });
  }
  function refresh() {
    if (!sess || !sess.refresh_token) return Promise.resolve(false);
    return fetch(URL0 + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: sess.refresh_token }) })
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      .then(function (d) { if (!d || !d.access_token) return false; keep({ access_token: d.access_token, refresh_token: d.refresh_token, user: sess.user }); return true; });
  }
  // chamada autenticada ao banco (PostgREST), com uma renovação de sessão se o token venceu
  function db(method, path, body, prefer) {
    var go = function () {
      var h = { apikey: KEY, 'Content-Type': 'application/json' }; if (sess && sess.access_token) h.Authorization = 'Bearer ' + sess.access_token;
      if (prefer) h.Prefer = prefer;
      return fetch(URL0 + '/rest/v1/' + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = t ? JSON.parse(t) : null; } catch (_) {} return { ok: r.ok, status: r.status, data: d, msg: d && (d.message || d.msg || d.error) || '' }; });
      }, function () { return { ok: false, offline: true, msg: 'Sem conexão com o servidor.' }; });
    };
    return go().then(function (r) { return r.status === 401 && sess ? refresh().then(function (ok) { return ok ? go() : expired(r); }) : r; }).then(friendly);
  }
  // chamada ao serviço de contas com o token da sessão
  function auth(method, path, body) {
    var h = { apikey: KEY, 'Content-Type': 'application/json' }; if (sess && sess.access_token) h.Authorization = 'Bearer ' + sess.access_token;
    return fetch(URL0 + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = t ? JSON.parse(t) : null; } catch (_) {} return { ok: r.ok, status: r.status, data: d, msg: d && (d.msg || d.message || d.error_description || d.error) || '' }; });
    }, function () { return { ok: false, offline: true, msg: 'Sem conexão com o servidor.' }; });
  }
  // sessão vencida e sem renovação: avisa uma vez e leva para entrar (em vez de "o servidor não recebeu")
  var expiredShown = false;
  function expired(r) {
    r.expired = true; r.msg = 'Sua sessão expirou. Entre de novo para continuar.';
    if (!expiredShown && !window.__signingOut) { expiredShown = true; keep(null); try { LS.removeItem('c99.vinculos'); } catch (_) {}
      setTimeout(function () { if (window.NOTICE) window.NOTICE('Sua sessão expirou. Entre de novo para continuar; nada do que estava salvo no servidor se perdeu.'); if (window.GO) window.GO('@onboarding', { flow: 'entrar' }); }, 0); }
    return r;
  }
  // mensagens técnicas do banco não vão para a tela: códigos conhecidos passam (as telas traduzem), o resto vira texto simples
  function friendly(r) {
    if (!r || r.ok || r.offline) return r;
    // conta com verificação em duas etapas e sessão que ainda não confirmou o código: o servidor recusa tudo até confirmar
    if (/segunda_etapa_necessaria/.test(String(r.msg || ''))) { r.raw = r.msg; r.msg = 'Confirme o código do seu aplicativo autenticador para continuar.'; r.secondStep = true; window.__secondStepPending = true; if (window.__needSecondStep) window.__needSecondStep(); return r; }
    if (r.status === 429) { r.raw = r.msg; r.msg = 'Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.'; return r; }
    var m = String(r.msg || '');
    if (/violates|constraint|column|relation|syntax|schema cache|permission denied|JWT|PGRST|duplicate key|does not exist|function public\./i.test(m)) { r.raw = m; try { console.warn('[99coach] erro do servidor:', m); } catch (_) {} r.msg = 'não foi possível concluir agora'; }
    return r;
  }
  function hash(t) { var h = 0x811c9dc5; t = String(t); for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x1000193); return (h >>> 0).toString(36); }
  function keepSlug(v) { try { if (v) LS.setItem('c99.meuSlug', v); } catch (_) {} }
  function slugify(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  var SPORT = { jiujitsu: 'jiu-jitsu', beach: 'beach-tennis' };
  var REAL_SPORTS = 'musculacao funcional crossfit pilates yoga corrida lutas natacao ciclismo danca jiu-jitsu calistenia tenis futebol volei basquete escalada beach-tennis lpo'.split(' ');
  var REGIAO = { centro: 'Centro', zonasul: 'Zona Sul', zonanorte: 'Zona Norte', zonaleste: 'Zona Leste', zonaoeste: 'Zona Oeste', gleba: 'Gleba Palhano' };
  var MOD = { crossfit: 'CrossFit', funcional: 'Funcional', lpo: 'LPO', corrida: 'Corrida', musculacao: 'Musculação', pilates: 'Pilates', yoga: 'Yoga', lutas: 'Lutas', natacao: 'Natação', ciclismo: 'Ciclismo', mobilidade: 'Mobilidade', calistenia: 'Calistenia', hiit: 'HIIT', danca: 'Dança', tenis: 'Tênis', beach: 'Beach tennis', escalada: 'Escalada', futebol: 'Futebol', volei: 'Vôlei', basquete: 'Basquete' };
  var on = function (o) { return Object.keys(o || {}).filter(function (k) { return o[k]; }); };

  // volta do login com Google: o endereço traz a sessão; guarda e abre o cadastro para concluir
  (function () {
    var h = location.hash || '';
    if (h.indexOf('access_token=') < 0 && h.indexOf('error_description=') < 0) return;
    var q = {}; h.replace(/^#/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
    var o = {}; try { o = JSON.parse(LS.getItem('c99.oauth') || '{}'); LS.removeItem('c99.oauth'); } catch (_) {}
    var flow = o.flow || 'entrar';
    if (q.access_token) {
      var pl = {}; try { pl = JSON.parse(decodeURIComponent(escape(atob(q.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (_) {}
      if (pl.sub) {
        keep({ access_token: q.access_token, refresh_token: q.refresh_token || '', user: { id: pl.sub, email: pl.email || '' } });
        // entrou pelo Google ou pelo link do e-mail: o servidor registra o e-mail como verificado (ele confere pelo próprio login)
        setTimeout(function () { db('POST', 'rpc/mark_email_verified', {}); }, 0);
        var md = pl.user_metadata || {};
        // link de "esqueci a senha": entra só para criar a senha nova
        if (q.type === 'recovery') { flow = 'entrar'; try { LS.setItem('c99.novaSenha', '1'); } catch (_) {} }
        else { try { LS.setItem('c99.oauthVolta', JSON.stringify({ role: o.role || '', email: pl.email || '', name: md.full_name || md.name || '' })); } catch (_) {} }
      }
    } else { try { LS.setItem('c99.oauthErro', q.error_description || 'Não foi possível entrar com o Google.'); } catch (_) {} }
    // a volta pode cair em qualquer página do site (início, perfil): o cadastro continua sempre na área do app
    if (window.__NEXT && location.pathname !== '/app') { location.replace('/app#onboarding-' + flow); return; }
    try { history.replaceState(null, '', location.pathname + location.search + '#onboarding-' + flow); } catch (_) { location.hash = '#onboarding-' + flow; }
  })();

  // Medição de uso (eventos do plano): só o nome do evento e propriedades sem dado pessoal; nunca quebra a tela.
  // Uma vez por combinação e por aba, para não inflar contagens com recarregamentos.
  // como a visita chegou: busca (Google e afins), direto (link aberto sem página anterior), site (clique aqui dentro) ou outro
  var CHEGADA = (function () { try { var r = document.referrer; if (!r) return 'direto'; var h = new URL(r).hostname; if (h === location.hostname) return 'site'; return /(^|\.)(google|bing|duckduckgo|yahoo|yandex|ecosia|brave)\./.test(h) ? 'busca' : 'outro'; } catch (_) { return 'direto'; } })();
  var ENTROU_EM = ''; try { ENTROU_EM = decodeURIComponent(location.pathname); } catch (_) {}
  // robô, pré-visualização de link e navegador controlado por programa não contam: sem isso um rastreador que passa
  // uma vez em cada perfil vira dezenas de milhares de "visitas". Em localhost o filtro de automação não vale (testes).
  var ROBO = (function () { try { var ua = navigator.userAgent || ''; return /bot|crawl|spider|slurp|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegram|gptbot|claude|perplexity|bytespider|ahrefs|semrush|python|curl|wget|axios|node-fetch|phantom|prerender/i.test(ua) || ((!!navigator.webdriver || /headless/i.test(ua)) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)); } catch (_) { return false; } })();
  // número sorteado por aba: junta as ações de uma mesma visita sem dizer quem é a pessoa
  var SID = (function () { try { var v = sessionStorage.getItem('c99.sid'); if (!v) { v = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4); sessionStorage.setItem('c99.sid', v); } return v; } catch (_) { return ''; } })();
  var DEV = (function () { try { return window.matchMedia('(max-width: 820px)').matches ? 'celular' : 'computador'; } catch (_) { return ''; } })();
  // de onde veio, pelo nome conhecido (Google, Instagram…); site fora da lista aparece pelo endereço, sem o caminho
  var REF = (function () { try { var r = document.referrer; if (!r) return ''; var h = new URL(r).hostname.replace(/^www\./, ''); if (h === location.hostname.replace(/^www\./, '')) return '';
    var N = [[/(^|\.)google\./, 'Google'], [/(^|\.)bing\./, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/yahoo/, 'Yahoo'], [/instagram/, 'Instagram'], [/facebook|fb\.com/, 'Facebook'], [/whatsapp|wa\.me/, 'WhatsApp'], [/(^|\.)t\.co$|twitter|(^|\.)x\.com$/, 'X'], [/youtube|youtu\.be/, 'YouTube'], [/linkedin|lnkd\.in/, 'LinkedIn'], [/tiktok/, 'TikTok'], [/chatgpt|openai/, 'ChatGPT'], [/t\.me|telegram/, 'Telegram']];
    for (var i = 0; i < N.length; i++) if (N[i][0].test(h)) return N[i][1]; return h.slice(0, 60); } catch (_) { return ''; } })();
  window.TRACK = function (name, props, onceKey) {
    try {
      if (ROBO) return;
      props = Object.assign({}, props || {}, { h: 1 }); if (SID) props.sid = SID;
      if (/^(trainer\.profile_viewed|contact\.intent_started|catalog\.search_performed)/.test(name) && DEV) props.dev = DEV;
      if (/^trainer\.profile_viewed/.test(name) && props && props.trainer_slug && !props.entry) props.entry = ENTROU_EM.indexOf('/' + props.trainer_slug) >= 0 ? CHEGADA : 'site';
      if (/^trainer\.profile_viewed/.test(name)) { if (props.entry !== 'site' && REF) props.ref = REF; if (props.entry === 'site') { try { var de = sessionStorage.getItem('c99.de'); if (de) props.de = de; } catch (_) {} } }
      if (document.documentElement.classList.contains('demo')) return;
      if (onceKey) { var k = 'c99.ev.' + onceKey; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); }
      try { if (window.__PH && window.posthog && window.posthog.capture) window.posthog.capture(name.replace(/\.v\d+$/, ''), props || {}); } catch (_) {}
      fetch(URL0 + '/rest/v1/funnel_events', { method: 'POST', keepalive: true, headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ event_name: /\.v\d+$/.test(name) ? name : name + '.v1', channel: 'web', locale: ({ en: 'en', es: 'es' })[window.__LANG] || 'pt-BR', properties: props || {} }) }).catch(function () {});
    } catch (_) {}
  };
  // cartão da vitrine visto: metade do cartão na tela; uma vez por perfil e por página nesta visita
  (function () {
    if (!('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
    var SEL = 'a.v4-hit[href^="/treinador/"], a.tc__name[href^="/treinador/"]', seen = new WeakSet();
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; io.unobserve(e.target);
        var slug = decodeURIComponent((e.target.getAttribute('href') || '').split('/')[2] || '');
        if (!slug) return;
        var all = [].slice.call(document.querySelectorAll(SEL)).map(function (x) { return x.getAttribute('href'); }).filter(function (h, i, arr) { return arr.indexOf(h) === i; });
        window.TRACK('showcase.card_impressed', { trainer_slug: slug, position: all.indexOf(e.target.getAttribute('href')) + 1, page: location.pathname.split('/')[1] || 'inicio' }, 'imp:' + location.pathname + ':' + slug);
      });
    }, { threshold: 0.5 });
    var scan = function () { [].forEach.call(document.querySelectorAll(SEL), function (el) { if (!seen.has(el)) { seen.add(el); io.observe(el); } }); };
    var t = 0, mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 300); });
    var start = function () { scan(); mo.observe(document.body, { childList: true, subtree: true }); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();
  var CONTA = {
    // grava o perfil do treinador no servidor (mesmas tabelas e campos do site): trainers, trainer_sports e a oferta principal
    // preço digitado ("90,50", "1.200", "1200,5") em centavos; vazio ou inválido vira null
    centavos: function (v) { var t = String(v == null ? '' : v).trim().replace(/[^\d.,]/g, ''); if (/,/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); var n = Math.round(100 * Number(t)); return t && n > 0 && isFinite(n) ? n : null; },
    // "@usuario", "usuario" ou o endereço do perfil viram "usuario"; '' = vazio, null = não é um usuário do Instagram
    instagram: function (v) { var t = String(v || '').trim(); if (!t) return ''; var m = /instagram\.com\/([^/?#\s]+)/i.exec(t); t = (m ? m[1] : t).replace(/^@+/, ''); return /^[a-z0-9._]{1,30}$/i.test(t) && !/^(p|reel|reels|explore|stories)$/i.test(t) ? t.toLowerCase() : null; },
    precoTexto: function (c) { return c ? (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100)) : ''; },
    // ---------- cadastro do treinador em mais de um lugar (outro aparelho, painel da administração) ----------
    // "base" é a última versão que este aparelho viu no servidor. Campo que a pessoa não mudou aqui e mudou lá vale o de lá;
    // campo que ela mudou aqui vale o daqui. Devolve só o que precisa mudar neste aparelho.
    juntar: function (st, srv, base) {
      var mapa = function (o) { return on(o).sort().join(','); }, txt = function (v) { return String(v == null ? '' : v).trim(); };
      var serv = function (L) { return (L || []).filter(function (s) { return s && txt(s.title); }).map(function (s) { return [s.kind, txt(s.title), txt(s.inc || s.title), s.fmt === 'online' ? 'online' : 'presencial', s.kind === 'consulta' ? null : CONTA.centavos(s.price)]; }); };
      var igual = { sports: mapa, regions: mapa, langs: mapa, services: function (v) { return JSON.stringify(serv(v)); }, pres: function (v) { return !!v; }, onl: function (v) { return !!v; } };
      var GRUPOS = [['name'], ['cref'], ['pres'], ['onl'], ['sports'], ['regions'], ['langs'], ['pitch'], ['bio'], ['formacao'], ['experiencia'], ['insta'], ['avail'], ['services'], ['photoUrl'], ['city', 'pais']], out = {};
      var chave = function (o, g) { return g.map(function (k) { return k === 'pais' ? (txt(o[k]) || 'BR') : (igual[k] || txt)(o[k]); }).join('|'); };
      GRUPOS.forEach(function (g) {
        var k = g[0]; if (!srv || srv[k] === undefined) return;
        // o servidor nunca apaga daqui o que é obrigatório para publicar
        if (/^(name|sports|city)$/.test(k) && !(k === 'sports' ? on(srv.sports).length : txt(srv[k]))) return;
        if (chave(srv, g) === chave(st, g) || chave(st, g) !== chave(base || st, g)) return;
        g.forEach(function (f) { out[f] = srv[f]; });
        if (k === 'photoUrl') { out.photoOk = !!srv.photoUrl; out.photoRemoved = false; } if (k === 'avail') out.availOn = srv.availOn;
      });
      if (srv && srv.availOn && !st.availOn && srv.avail === st.avail) out.availOn = srv.availOn;
      return out;
    },
    baseTreinador: function (srv) {
      var K = 'c99.cadastro.base', uid = sess && sess.user.id;
      if (srv) { try { LS.setItem(K, JSON.stringify({ uid: uid, d: srv })); } catch (_) {} return srv; }
      try { var v = JSON.parse(LS.getItem(K) || 'null'); return v && v.uid === uid ? v.d : null; } catch (_) { return null; }
    },
    // grava no cadastro guardado neste aparelho o que veio do servidor (a tela pode ter sido trocada enquanto a resposta vinha)
    guardarNovos: function (de, novos) {
      var g = window.STORE && window.STORE.loadOnb('treinador'); if (!g || !novos) return; var mudou = false;
      Object.keys(novos).forEach(function (k) { if (!de || JSON.stringify(g[k]) === JSON.stringify(de[k])) { g[k] = novos[k]; mudou = true; } });
      if (mudou) window.STORE.saveOnb(g);
    },
    // ao abrir o cadastro: traz do servidor o que mudou desde a última vez. Devolve { novos, srv }
    // duas telas abertas em seguida usam a mesma leitura e a mesma base: nenhuma fica com o dado antigo
    atualizarTreinador: function (st) {
      var P = CONTA._leitura;
      if (!P) {
        P = CONTA._leitura = CONTA.loadTrainer().then(function (srv) {
          CONTA._leitura = null; if (!srv) return null; var base = CONTA.baseTreinador(), g = window.STORE && window.STORE.loadOnb('treinador');
          if (g) CONTA.guardarNovos(null, CONTA.juntar(g, srv, base || g)); CONTA.baseTreinador(srv); return { srv: srv, base: base };
        }).catch(function () { CONTA._leitura = null; return null; });
      }
      return P.then(function (r) { return r && { novos: CONTA.juntar(st, r.srv, r.base || st), srv: r.srv }; });
    },
    // uma gravação de cada vez; antes de gravar, junta com o que está no servidor
    saveTrainer: function (st) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      var vez = function () {
        var base = CONTA.baseTreinador();
        return (base ? CONTA.loadTrainer().catch(function () { return null; }) : Promise.resolve(null)).then(function (srv) {
          var novos = srv ? CONTA.juntar(st, srv, base) : {};
          return CONTA.gravarTreinador(Object.assign({}, st, novos)).then(function (r) {
            if (!r || !r.ok) return r;
            r.novos = novos; CONTA.guardarNovos(st, novos); return CONTA.loadTrainer().then(function (d) { if (d) CONTA.baseTreinador(d); return r; }, function () { return r; });
          });
        });
      };
      return (CONTA._fila = (CONTA._fila || Promise.resolve()).then(vez, vez));
    },
    gravarTreinador: function (st) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      var uid = sess.user.id, city = (st.city || '').split(',')[0], mods = on(st.sports);
      var row = { name: st.name, city_id: null, regions: on(st.regions).map(function (k) { return REGIAO[k] || k; }), formats: [st.pres && 'presencial', st.onl && 'online'].filter(Boolean),
        languages: on(st.langs).length ? on(st.langs) : ['pt'], specialty: mods.map(function (k) { return MOD[k] || k; }).join(' e '), cref: st.cref || null,
        initials: String(st.name || '').split(' ').filter(Boolean).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase() };
      row.area = row.regions[0] || null;
      // formação declarada (curso e instituição): aparece no perfil como declarada pelo treinador
      if (st.formacao != null) row.education = String(st.formacao || '').trim().slice(0, 160) || null;
      if (st.experiencia != null) row.experience = String(st.experiencia || '').trim().slice(0, 80) || null;
      if (st.insta != null) { var ig = CONTA.instagram(st.insta); if (ig !== null) row.external_handle = ig ? '@' + ig : null; }
      // apresentação e disponibilidade para novos alunos (com a data em que foi informada); só vai o que a pessoa preencheu
      if (st.pitch != null) row.pitch = String(st.pitch || '').trim().slice(0, 300) || null;
      if (st.bio != null) row.bio = String(st.bio || '').trim().slice(0, 4000) || null;
      if (st.avail) { row.availability = st.avail === 'sim' ? 'aceita' : (st.avail === 'nao' ? 'sem_vaga' : 'desconhecida'); row.availability_informed_on = /^\d{4}-\d\d-\d\d$/.test(st.availOn || '') ? st.availOn : new Date().toISOString().slice(0, 10); }
      // foto: só vai ao servidor com a autorização marcada; a imagem é reduzida (até 800 px, JPEG) antes de subir
      var photoP = Promise.resolve();
      if (st.photoRemoved && !st.photoUrl) row.photo_url = null;
      else if (st.photoOk && /^https:\/\//.test(st.photoUrl || '')) row.photo_url = st.photoUrl;
      else if (st.photoOk && /^data:image\//.test(st.photoUrl || '')) {
        photoP = new Promise(function (ok) {
          var im = new Image();
          im.onload = function () {
            try {
              var k = Math.min(1, 800 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
              cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
              cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
              cv.toBlob(function (b) { ok(b); }, 'image/jpeg', 0.86);
            } catch (_) { ok(null); }
          };
          im.onerror = function () { ok(null); };
          im.src = st.photoUrl;
        }).then(function (blob) {
          if (!blob) return;
          var path = uid + '/' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.jpg';
          return CONTA.fileUp('trainer-photos', path, blob).then(function (u) {
            if (!u.ok) return;
            var pub = URL0 + '/storage/v1/object/public/trainer-photos/' + path;
            row.photo_url = pub;
            // a partir daqui o cadastro guarda o endereço do servidor, não a imagem inteira no aparelho
            try { if (window.STORE) { var o = window.STORE.loadOnb('treinador') || {}; if (o.photoUrl === st.photoUrl) window.STORE.saveOnb(Object.assign(o, { photoUrl: pub })); } } catch (_) {}
          });
        });
      }
      var tr = null, cidadeErro = null;
      // cidade: no Brasil, pelo nome e pelo estado (o servidor acha ou cria a partir da base de municípios);
      // fora do Brasil, o perfil guarda o país (ISO) e "Cidade, País"
      var uf = (/, ([A-Z]{2})$/.exec(st.city || '') || [])[1] || '', foraBr = /^[A-Z]{2}$/.test(st.pais || '') && st.pais !== 'BR';
      // o país nunca vai vazio: a coluna é obrigatória e um null explícito anula o padrão do banco (o perfil era recusado)
      row.country = foraBr ? st.pais : 'BR'; row.locality = foraBr ? String(st.city || '').slice(0, 120) : null;
      return photoP.then(function () { return city && uf && !foraBr ? CONTA.rpc('ensure_city', { p_name: city, p_uf: uf }) : Promise.resolve({ ok: true, data: null }); }).then(function (r) {
        if (r.offline) return r;
        // cidade recusada: o resto do perfil é salvo, mas a pessoa fica sabendo (antes seguia calada, e sem cidade não dá para publicar)
        if (!r.ok) cidadeErro = r.msg || ('erro ' + r.status);
        row.city_id = r.ok && r.data ? r.data : null;
        return db('GET', 'trainers?select=id,slug&user_id=eq.' + encodeURIComponent(uid));
      }).then(function (r) {
        if (!r.ok) return r;
        if (r.data && r.data[0]) { tr = r.data[0]; keepSlug(tr.slug); return db('PATCH', 'trainers?id=eq.' + encodeURIComponent(tr.id), row); }
        var base = slugify(st.name) || 'treinador', n = 0;
        var tryInsert = function (slug) {
          return db('POST', 'trainers?select=id,slug', Object.assign({}, row, { slug: slug, user_id: uid, origin: 'cadastro', status: 'rascunho' }), 'return=representation').then(function (x) {
            if (x.ok && x.data && x.data[0]) { tr = x.data[0]; keepSlug(tr.slug); return x; }
            if (!x.ok && /duplicate|unique/i.test(x.raw || x.msg || '') && ++n < 3) return tryInsert(base + '-' + Math.random().toString(36).slice(2, 6));
            return x;
          });
        };
        return tryInsert(base);
      }).then(function (r) {
        if (!r.ok || !tr) return r;
        var slugs = mods.map(function (k) { return SPORT[k] || k; }).filter(function (k) { return REAL_SPORTS.indexOf(k) >= 0; });
        return db('DELETE', 'trainer_sports?trainer_id=eq.' + encodeURIComponent(tr.id) + '&sport_slug=not.in.(' + (slugs.join(',') || 'nenhum') + ')').then(function () {
          return slugs.length ? db('POST', 'trainer_sports?on_conflict=trainer_id,sport_slug', slugs.map(function (k) { return { trainer_id: tr.id, sport_slug: k }; }), 'resolution=ignore-duplicates') : { ok: true };
        }).then(function () {
          // todas as ofertas do cadastro (a primeira é a principal); as que saíram do cadastro são retiradas, não apagadas
          var SV = (st.services || []).filter(function (x) { return x && String(x.title || '').trim(); }).slice(0, 12);
          // tirou todos os serviços: o que estava publicado sai do ar
          if (!SV.length) return Array.isArray(st.services) ? db('PATCH', 'offers?trainer_id=eq.' + encodeURIComponent(tr.id) + '&status=eq.publicada', { status: 'retirada' }) : { ok: true };
          var rows = SV.map(function (s0, i) {
            var mes = s0.kind === 'recorrente', price = s0.kind !== 'consulta' ? CONTA.centavos(s0.price) : null;
            return Object.assign({ trainer_id: tr.id, key: i === 0 ? 'principal' : 'oferta_' + (i + 1), title: String(s0.title).trim(), kind: mes ? 'Recorrente mensal' : (s0.kind === 'consulta' ? 'Sob consulta' : (s0.kind === 'pacote' ? 'Pacote' : 'Avulso')), includes: s0.inc || s0.title,
              format: s0.fmt === 'online' ? 'online' : 'presencial', headline: i === 0, status: 'publicada', sort: i },
              price ? { flow: 'pedido', pricing_mode: mes ? 'recurring' : 'one_time', price_cents: price, unit: mes ? 'mes' : (s0.kind === 'pacote' ? 'pagamento_unico' : 'sessao') } : { flow: 'consulta', pricing_mode: 'one_time', price_cents: null, unit: null });
          });
          var keys = rows.map(function (x) { return x.key; });
          return db('POST', 'offers?on_conflict=trainer_id,key', rows, 'resolution=merge-duplicates').then(function (x) {
            if (!x.ok) return x;
            return db('PATCH', 'offers?trainer_id=eq.' + encodeURIComponent(tr.id) + '&key=not.in.(' + keys.join(',') + ')&status=eq.publicada', { status: 'retirada' }).then(function () { return x; });
          });
        }).then(function (x) { return cidadeErro ? { ok: false, slug: tr.slug, msg: 'a cidade "' + city + '" não foi salva. Confira o nome e o estado e salve de novo.' } : { ok: true, slug: tr.slug, offer: x }; });
      });
    },
    // lê o perfil do treinador desta conta no servidor, no formato do cadastro (para retomar em outro aparelho)
    loadTrainer: function () {
      if (!sess) return Promise.resolve(null);
      var uid = sess.user.id, out = null;
      var BACK = {}; Object.keys(SPORT).forEach(function (k) { BACK[SPORT[k]] = k; });
      var REG_BACK = {}; Object.keys(REGIAO).forEach(function (k) { REG_BACK[REGIAO[k]] = k; });
      return db('GET', 'trainers?select=id,slug,name,city_id,country,locality,photo_url,external_handle,regions,formats,languages,specialty,cref,status,pitch,bio,education,experience,availability,availability_informed_on&user_id=eq.' + encodeURIComponent(uid)).then(function (r) {
        var t = r.ok && r.data && r.data[0]; if (!t) return null;
        keepSlug(t.slug);
        out = { name: t.name || '', cref: t.cref || '', pres: (t.formats || []).indexOf('presencial') >= 0, onl: (t.formats || []).indexOf('online') >= 0,
          regions: {}, langs: {}, sports: {}, published: t.status === 'publicado', dadosSaved: true, serverSlug: t.slug, pubSlug: t.status === 'publicado' ? t.slug : '',
          pitch: t.pitch || '', bio: t.bio || '', formacao: t.education || '', experiencia: t.experience || '', insta: String(t.external_handle || '').replace(/^@/, ''), avail: t.availability === 'aceita' ? 'sim' : (t.availability === 'sem_vaga' ? 'nao' : (t.availability_informed_on ? 'nd' : '')), availOn: t.availability_informed_on || '' };
        [['pitch', 'pitch'], ['bio', 'bio'], ['education', 'formacao'], ['experience', 'experiencia'], ['external_handle', 'insta'], ['cref', 'cref'], ['availability', 'avail'], ['formats', 'pres'], ['formats', 'onl'], ['regions', 'regions'], ['languages', 'langs']].forEach(function (p) { if (t[p[0]] === undefined) delete out[p[1]]; });
        if (t.photo_url === null) out.photoUrl = '';
        // fora do Brasil a cidade vem de locality; a foto já publicada volta como publicada (antes sumia do cadastro)
        if (t.country && t.country !== 'BR') { out.pais = t.country; out.city = t.locality || ''; }
        if (t.photo_url) { out.photoUrl = t.photo_url; out.photoOk = true; }
        (out.regions ? t.regions || [] : []).forEach(function (x) { out.regions[REG_BACK[x] || x] = true; });
        (!out.langs ? [] : t.languages && t.languages.length ? t.languages : ['pt']).forEach(function (x) { out.langs[x] = true; });
        return Promise.all([
          t.city_id ? db('GET', 'cities?select=name,uf&id=eq.' + t.city_id) : Promise.resolve({ ok: false }),
          db('GET', 'trainer_sports?select=sport_slug&trainer_id=eq.' + t.id),
          db('GET', 'offers?select=title,includes,format,price_cents,unit,pricing_mode,flow,sort,key&status=eq.publicada&order=sort.asc&trainer_id=eq.' + t.id)
        ]).then(function (x) {
          var c = x[0].ok && x[0].data && x[0].data[0]; if (c) out.city = c.name + ', ' + c.uf;
          // leitura que falhou não conta como "vazio no servidor"
          if (!x[1].ok) delete out.sports; if (x[2].ok) out.services = [];
          ((x[1].ok && x[1].data) || []).forEach(function (s) { out.sports[BACK[s.sport_slug] || s.sport_slug] = true; });
          var O = (x[2].ok && x[2].data) || [];
          if (O.length) out.services = O.map(function (o) { return { kind: o.flow === 'consulta' ? 'consulta' : (o.pricing_mode === 'recurring' ? 'recorrente' : (o.unit === 'pagamento_unico' ? 'pacote' : 'avulsa')), title: o.title, inc: o.includes || o.title,
            fmt: o.format === 'online' ? 'online' : 'presencial', acc: o.flow === 'pedido' ? 'aceite' : 'direta', price: CONTA.precoTexto(o.price_cents) }; });
          return out;
        });
      });
    },
    // ---------- convites e vínculos (mesmas tabelas e funções do site) ----------
    // código XXXX-XXXX; vale 7 dias; o aceite é único e feito pelo aluno autenticado
    newCode: function () { var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; var r = new Uint32Array(8); (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(r) : r.forEach(function (_, i) { r[i] = Math.random() * 1e9; }); for (var i = 0; i < 8; i++) s += A[r[i] % A.length]; return s.slice(0, 4) + '-' + s.slice(4); },
    createInvite: function (o) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      var code = CONTA.newCode();
      return db('GET', 'trainers?select=id,status&user_id=eq.' + encodeURIComponent(sess.user.id)).then(function (r) {
        var t = r.ok && r.data && r.data[0];
        if (!t) return { ok: false, needPublish: true, msg: 'Crie e publique seu perfil de treinador antes de convidar alunos.' };
        // regra do servidor: só perfil publicado convida (o aluno abre o convite e vê quem é você)
        if (t.status && t.status !== 'publicado') return { ok: false, needPublish: true, msg: 'Para convidar, publique seu perfil primeiro: o aluno abre o convite e vê o seu perfil. Publique em Perfil e volte aqui.' };
        return db('POST', 'invites', { code: code, trainer_id: t.id, kind: 'individual', recipient_name: o.name || null, recipient_email: o.email || null, service: o.service || null, message: o.message || null }, 'return=representation').then(function (x) { x.code = code; x.expiresAt = x.ok && x.data && x.data[0] ? x.data[0].expires_at : null; return x; });
      });
    },
    revokeInvite: function (code) { return db('POST', 'rpc/revoke_invite', { p_code: code }); },
    myInvites: function () { return db('GET', 'invites?select=code,recipient_name,recipient_email,service,status,created_at,expires_at,accepted_at,generation&order=created_at.desc&limit=200'); },
    inviteLink: function (code) { return location.origin + '/app#publico-convite-' + String(code).replace('-', ''); },
    invitePreview: function (code) { return db('POST', 'rpc/invite_preview', { p_code: code }); },
    acceptInvite: function (code) { var k = 'accept:' + String(code).toUpperCase(); return db('POST', 'rpc/accept_invite', { p_code: code, p_idem: intent(k) }).then(function (r) { if (r.ok) window.TRACK('relationship.activated', { origin: 'convite' }, 'acc:' + String(code).toUpperCase());
      // só o aceite concluído encerra a intenção; qualquer outro resultado (idade, e-mail, vagas) pode ser tentado de novo com chave nova
      var d = r.ok && r.data ? (Array.isArray(r.data) ? r.data[0] : r.data) : null; delete pend[k]; return r; }); },
    markEmailVerified: function () { return db('POST', 'rpc/mark_email_verified', {}).then(function (r) { if (r.ok) window.TRACK('identity.verified', { method: 'email' }, 'idv'); return r; }); },
    // vínculos em que esta conta é aluno ou treinador
    links: function () {
      if (!sess) return Promise.resolve([]);
      return db('GET', 'links?select=id,status,origin,prep,prep_request_note,answers,created_at,student_id,trainers(slug,name,user_id),workouts(template_id,title,current_version,workout_versions(version,sessions,schedule,created_at,change_note))&status=in.(ativo,pausado,encerrado)&order=created_at.desc').then(function (r) {
        // falha de leitura NÃO vira "sem vínculo": mantém o que já se sabia e marca como desatualizado
        if (!r.ok || !Array.isArray(r.data)) { linksFailed = true; var prev = []; try { prev = JSON.parse(LS.getItem('c99.vinculos') || '[]'); } catch (_) {} return prev; }
        linksFailed = false;
        var L = r.data;
        var ids = L.map(function (l) { return l.student_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
        return (ids.length ? db('GET', 'profiles?select=id,display_name&id=in.(' + ids.join(',') + ')') : Promise.resolve({ ok: true, data: [] })).then(function (p) {
          var N = {}; ((p.ok && p.data) || []).forEach(function (x) { N[x.id] = x.display_name; });
          var out = L.map(function (l) {
            var w = (l.workouts || [])[0], v = w ? (w.workout_versions || []).filter(function (x) { return x.version === w.current_version; })[0] : null;
            return { id: l.id, status: l.status, origin: l.origin, prep: l.prep, answers: l.answers || {}, prepNote: l.prep_request_note || '', since: l.created_at, studentId: l.student_id, studentName: N[l.student_id] || 'Aluno',
            workout: w && v ? { title: w.title, version: w.current_version, sessions: v.sessions || [], schedule: v.schedule || null, assignedAt: v.created_at, changeNote: v.change_note || null } : null,
            trainerName: l.trainers && l.trainers.name, trainerSlug: l.trainers && l.trainers.slug, trainerUserId: l.trainers && l.trainers.user_id, mine: l.student_id === sess.user.id ? 'aluno' : 'treinador', ended: l.status === 'encerrado' }; });
          try { LS.setItem('c99.vinculos', JSON.stringify(out)); } catch (_) {}
          return out;
        });
      });
    },
    // ---------- preparação, treino e registro (mesmas funções do site) ----------
    answerPrep: function (link, key, value, done) { return db('POST', 'rpc/answer_prep', { p_link: link, p_key: key, p_value: value, p_done: !!done, p_idem: 'prep:' + link + ':' + key + ':' + hash(value) + ':' + (done ? 1 : 0) }); },
    reviewPrep: function (link) { var k = 'review:' + link; return db('POST', 'rpc/review_prep', { p_link: link, p_idem: intent(k) }).then(function (r) { delete pend[k]; return r; }); },
    assignWorkout: function (link, title, sessions, version) {
      // o vídeo escolhido pelo treinador para cada exercício vai junto: o aluno vê no treino
      if (window.VID && Array.isArray(sessions)) sessions = sessions.map(function (x) { return Object.assign({}, x, { items: (x.items || []).map(function (it) { var v = it.video || window.VID.of(it.exerciseId); var o = Object.assign({}, it); if (v) o.video = v; else delete o.video; return o; }) }); });
      var body = { p_link: link, p_title: title, p_template: 'manual', p_sessions: sessions, p_schedule: null, p_idem: 'assign:' + link + ':v' + (version || 0) + ':' + hash(JSON.stringify([title, sessions])) };
      return db('POST', 'rpc/assign_workout', body).then(function (r) { if (r.ok) window.TRACK('workout.assigned', {}); return r; });
    },
    submitSession: function (link, key, logs) { return db('POST', 'rpc/submit_session', { p_link: link, p_key: key, p_logs: logs, p_idem: 'submit:' + key }).then(function (r) { if (r.ok) window.TRACK('workout.completed', { sets: Array.isArray(logs) ? logs.length : ((logs && logs.sets) || []).length }, 'wk:' + key); return r; }); },
    sessions: function (link) { return db('GET', 'sessions?select=id,session_key,status,started_at,submitted_at:received_at,app_state,set_logs(item,set_no,reps,load_kg,exercise_id,exercise_name,rpe,duration_s,distance_m),session_comments(id,side,body,created_at)&link_id=eq.' + encodeURIComponent(link)); },
    // ---------- pedidos de acompanhamento (pedido não é vínculo; o treinador decide) ----------
    createRequest: function (slug, message, search) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      return db('GET', 'trainers?select=id,offers(id,key)&slug=eq.' + encodeURIComponent(slug)).then(function (r) {
        var t = r.ok && r.data && r.data[0]; if (!t) return { ok: false, msg: 'Perfil não encontrado.' };
        var of = (t.offers || []).filter(function (o) { return o.key === 'principal'; })[0];
        return db('POST', 'requests', { trainer_id: t.id, student_id: sess.user.id, offer_id: of ? of.id : null, message: message || null, search_sport: (search && search.esporte) || null, search_city: (search && search.cidade) || null }).then(function (x) { if (x && x.ok) window.TRACK('training_request.started', { source: search && search.esporte ? 'vitrine' : 'perfil' });
          if (!x.ok && /requests_one_pending|duplicate/i.test(x.raw || x.msg || '')) { x.ok = true; x.already = true; }
          return x;
        });
      });
    },
    requests: function () {
      if (!sess) return Promise.resolve([]);
      return db('GET', 'requests?select=id,status,direct,paid_simulated_at,message,decline_reason,created_at,expires_at,student_id,trainers(slug,name,user_id),offers(key,title,price_cents,unit)&order=created_at.desc&limit=100').then(function (r) {
        if (!r.ok || !Array.isArray(r.data)) { reqsFailed = true; return lastReqs; }
        reqsFailed = false;
        // compra direta: já paga virou acompanhamento; sem pagar, só quem começou a compra vê (para terminar)
        var L = r.data.filter(function (x) { return !x.direct || (!x.paid_simulated_at && x.student_id === sess.user.id && Date.now() - new Date(x.created_at).getTime() < 7 * 864e5); });
        var ids = L.map(function (x) { return x.student_id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i && v !== sess.user.id; });
        return (ids.length ? db('GET', 'profiles?select=id,display_name&id=in.(' + ids.join(',') + ')') : Promise.resolve({ ok: true, data: [] })).then(function (p) {
          var N = {}; ((p.ok && p.data) || []).forEach(function (x) { N[x.id] = x.display_name; });
          return (lastReqs = L.map(function (x) { return { id: x.id, status: x.status, direct: !!x.direct, message: x.message || '', reason: x.decline_reason || '', at: x.created_at, due: x.expires_at, mine: x.student_id === sess.user.id ? 'aluno' : 'treinador',
            studentName: N[x.student_id] || 'Aluno', trainerName: x.trainers && x.trainers.name, trainerSlug: x.trainers && x.trainers.slug,
            offer: x.offers ? x.offers.title + ' · ' + (x.offers.price_cents != null && x.offers.unit ? 'R$ ' + (x.offers.price_cents / 100).toLocaleString('pt-BR') + ' / ' + ({ mes: 'mês', sessao: 'sessão', aula: 'aula', pagamento_unico: 'pacote' }[x.offers.unit] || x.offers.unit) : 'Sob consulta') : '' }; }));
        });
      });
    },
    cancelRequest: function (id) { return db('POST', 'rpc/decide_request', { p_id: id, p_decision: 'cancelado', p_idem: 'cancel:' + id }); },
    declineRequest: function (id, reason) { return db('POST', 'rpc/decline_request', { p_id: id, p_reason: reason, p_idem: 'decide:' + id + ':recusado' }).then(function (r) { if (r.ok) window.TRACK('training_request.resolved', { decision: 'recusado' }, 'rq:' + id); return r; }); },
    prepMore: function (link, note) { return db('POST', 'rpc/request_prep_more', { p_link: link, p_note: note }); },
    // aceitar: o pedido aceito inicia o acompanhamento quando não há cobrança pelo app; havendo cobrança, o aluno paga primeiro
    decideRequest: function (id, decision) { return db('POST', 'rpc/decide_request', { p_id: id, p_decision: decision, p_idem: 'decide:' + id + ':' + decision }).then(function (r) { if (r.ok) window.TRACK('training_request.resolved', { decision: decision }, 'rq:' + id);
      var d = (r.ok && r.data && (Array.isArray(r.data) ? r.data[0] : r.data)) || {};
      if (!r.ok || decision !== 'aceito' || d.status !== 'aceito') return r;
      return db('POST', 'rpc/activate_accepted_request', { p_request: id }).then(function (a) { r.start = a.ok ? (a.data || {}) : { outcome: 'falhou' }; return r; });
    }); },
    activateRequest: function (id) { return db('POST', 'rpc/activate_accepted_request', { p_request: id }); },
    // funções do servidor (pagamentos): sempre com a sessão da pessoa
    fn: function (name, body) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      var go = function () { return call('POST', '/functions/v1/' + name, body || {}, true); };
      return go().then(function (r) { return r.status === 401 ? refresh().then(function (ok) { return ok ? go() : r; }) : r; });
    },
    // pagar um pedido aceito: o banco cria a cobrança (valor e comissão vêm de lá) e o servidor devolve a página do Stripe
    payRequest: function (id) { var k = 'pay:' + id; return db('POST', 'rpc/create_checkout', { p_request: id, p_idem: intent(k) }).then(settle(k)).then(function (r) {
      var d = (r.ok && r.data) || {};
      if (!r.ok) return { ok: false, motivo: r.offline ? 'offline' : (/email_nao_confirmado/.test(r.raw || r.msg || '') ? 'email_nao_confirmado' : 'falhou') };
      if (d.outcome !== 'aguardando_pagamento') return { ok: false, motivo: d.outcome || 'falhou', method: d.method };
      return CONTA.fn('pagamentos', { acao: 'checkout', intent: d.intent }).then(function (x) { var y = (x.ok && x.data) || {}; return y.ok && y.url ? { ok: true, url: y.url } : { ok: false, motivo: y.motivo || (x.offline ? 'offline' : 'falhou') }; });
    }); },
    // ---------- vínculo: pausar, retomar, encerrar (com motivo; nada é apagado) ----------
    changeLink: function (link, action, reason, note) {
      var go = function (a) { var k = 'link:' + link + ':' + a; return db('POST', 'rpc/change_link', { p_link: link, p_action: a, p_reason: reason, p_note: note || null, p_idem: intent(k) }).then(settle(k)).then(function (r) { if (r && r.ok && /encerr/.test(a)) window.TRACK('relationship.ended', { reason: reason || null }, 'end:' + link); return r; }); };
      var ALT = { pausar: 'pausado', retomar: 'retomado', encerrar: 'encerrado' };
      return go(action).then(function (r) { return (!r.ok && !r.offline && ALT[action] && /action|ação|acao|invalid|inválid/i.test(r.msg || '')) ? go(ALT[action]) : r; });
    },
    // ---------- agenda (horário livre só existe para quem tem vínculo ativo) ----------
    myAvailability: function () {
      if (!sess) return Promise.resolve({ ok: false });
      return db('GET', 'trainers?select=id&user_id=eq.' + encodeURIComponent(sess.user.id)).then(function (r) {
        var t = r.ok && r.data && r.data[0]; if (!t) return { ok: true, data: [] };
        return db('GET', 'availability_rules?select=weekday,start_min,end_min,slot_min,tz&trainer_id=eq.' + t.id + '&order=weekday.asc,start_min.asc');
      });
    },
    setAvailability: function (rules, tz) { return db('POST', 'rpc/set_availability', { p_rules: rules, p_tz: tz }); },
    freeSlots: function (link, days) { return db('POST', 'rpc/free_slots', { p_link: link, p_days: days || 14 }); },
    bookSlot: function (link, startsAt) { var k = 'book:' + link + ':' + startsAt; return db('POST', 'rpc/book_slot', { p_link: link, p_starts_at: startsAt, p_idem: intent(k) }).then(settle(k)); },
    cancelAppointment: function (id, reason) { return db('POST', 'rpc/cancel_appointment', { p_id: id, p_reason: reason || null }); },
    appointments: function (linkIds) { return linkIds.length ? db('GET', 'appointments?select=id,link_id,starts_at,ends_at,tz,status,booked_by&link_id=in.(' + linkIds.join(',') + ')&status=eq.marcado&ends_at=gte.' + encodeURIComponent(new Date(Date.now() - 36e5).toISOString()) + '&order=starts_at.asc') : Promise.resolve({ ok: true, data: [] }); },
    // ---------- mensagens do vínculo ----------
    messages: function (link) { return db('GET', 'messages?select=id,side,body,client_id,created_at,read_at,edited_at,retracted_at,attachment_path,attachment_name,attachment_type&link_id=eq.' + encodeURIComponent(link) + '&order=created_at.desc&limit=300').then(function (r) { if (r.ok && Array.isArray(r.data)) r.data.reverse(); return r; }); },
    sendMessage: function (link, body) { var k = 'msg:' + link + ':' + hash(body); return db('POST', 'rpc/send_message', { p_link: link, p_body: body, p_client_id: intent(k), p_session: null }).then(settle(k)); },
    intent: intent, settle: settle,
    markRead: function (link) { return db('POST', 'rpc/mark_read', { p_link: link }); },
    // vínculos em andamento (ativo/pausado); encerrados ficam em endedLinks, só para histórico
    cachedLinks: function () { var L = []; try { L = JSON.parse(LS.getItem('c99.vinculos') || '[]'); } catch (_) {} return L.filter(function (l) { return !l.ended; }); },
    endedLinks: function () { var L = []; try { L = JSON.parse(LS.getItem('c99.vinculos') || '[]'); } catch (_) {} return L.filter(function (l) { return l.ended; }); },
    syncFailed: function () { return linksFailed || reqsFailed; },
    // conta 18+ (regra de mercado): registrada no perfil
    confirmAdult: function () { return sess ? db('PATCH', 'profiles?id=eq.' + encodeURIComponent(sess.user.id), { adult_confirmed_at: new Date().toISOString() }) : Promise.resolve({ ok: false }); },
    // retira o perfil da busca (volta a rascunho; nada é apagado)
    unpublish: function () { return sess ? db('PATCH', 'trainers?user_id=eq.' + encodeURIComponent(sess.user.id), { status: 'rascunho' }, 'return=representation').then(function (r) {
      // some na hora também neste aparelho (listas e endereço público); o servidor esconde o endereço para todos em até 5 minutos
      var row = r.ok && Array.isArray(r.data) ? r.data[0] : null; if (row && row.slug && window.REAL && window.REAL.hide) window.REAL.hide(row.slug); return r; }) : Promise.resolve({ ok: false, nosession: true }); },
    // publica o perfil (passa a aparecer na busca do site)
    publish: function () { return sess ? db('PATCH', 'trainers?user_id=eq.' + encodeURIComponent(sess.user.id), { status: 'publicado' }).then(function (r) { if (r.ok) window.TRACK('trainer.published', {}); return r; }) : Promise.resolve({ ok: false, nosession: true }); },
    session: function () { return sess; },
    // leitura pública (o que qualquer visitante pode ver), sem depender de conta
    pub: function (path) { return call('GET', '/rest/v1/' + path); },
    db: function (method, path, body, prefer) { return db(method, path, body, prefer); },
    rpc: function (fn, args) { return db('POST', 'rpc/' + fn, args || {}); },
    // arquivos da conversa (área privada): enviar, abrir por link temporário e apagar o próprio arquivo
    fileUp: function (bucket, path, file) {
      if (!sess) return Promise.resolve({ ok: false, nosession: true });
      return fetch(URL0 + '/storage/v1/object/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.access_token, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: file })
        .then(function (r) { return { ok: r.ok, status: r.status }; }, function () { return { ok: false, offline: true }; });
    },
    fileUrl: function (bucket, path) {
      if (!sess) return Promise.resolve('');
      return fetch(URL0 + '/storage/v1/object/sign/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }) })
        .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(function (d) { var u = d && (d.signedURL || d.signedUrl); return u ? URL0 + '/storage/v1' + u : ''; });
    },
    publicUrl: function (bucket, path) { return URL0 + '/storage/v1/object/public/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/'); },
    fileDel: function (bucket, path) {
      if (!sess) return Promise.resolve({ ok: false });
      return fetch(URL0 + '/storage/v1/object/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'DELETE', headers: { apikey: KEY, Authorization: 'Bearer ' + sess.access_token } }).then(function (r) { return { ok: r.ok }; }, function () { return { ok: false }; });
    },
    // linha de menu "Mostrar quando estou online": lê e grava a preferência no servidor; o sinal é renovado enquanto o app está aberto
    // "online agora" de outra pessoa: o servidor só responde se ela ligou a preferência e há vínculo ou pedido aberto
    presenceText: function (ctx, userId) {
      var ui = ctx.ui, k = 'prs_' + userId;
      if (userId && ui[k] === undefined) { var o = {}; o[k] = null; ctx.setUi(o); db('POST', 'rpc/presence_of', { p_user: userId }).then(function (r) { var d = r.ok && r.data ? (Array.isArray(r.data) ? r.data[0] : r.data) : null, n = {}; n[k] = d || false; ctx.setUi(n); }); }
      var d = ui[k]; if (!d || !d.visible || !d.lastSeen) return '';
      var min = Math.round((Date.now() - new Date(d.lastSeen).getTime()) / 60000);
      return min <= 5 ? 'Online agora' : 'Visto por último ' + (min < 60 ? 'há ' + min + ' min' : min < 1440 ? 'há ' + Math.round(min / 60) + ' h' : 'em ' + new Date(d.lastSeen).toLocaleDateString('pt-BR'));
    },
    presenceRow: function (ctx) {
      var ui = ctx.ui, me = (window.CONTA.user() || {}).id;
      if (me && ui.pres === undefined && !ui.presAsked) { ctx.setUi({ presAsked: true }); db('GET', 'profiles?select=show_online&id=eq.' + encodeURIComponent(me)).then(function (r) { ctx.setUi({ pres: r.ok && r.data && r.data[0] ? !!r.data[0].show_online : null }); }); }
      var on = ui.pres === true, known = ui.pres === true || ui.pres === false;
      return { title: 'Mostrar quando estou online', sub: !known ? (ui.pres === null ? 'Não deu para consultar agora' : 'Consultando…') : (ui.presBusy ? 'Gravando…' : (on ? 'Ligado · só quem tem vínculo ou pedido aberto com você vê. Toque para desligar.' : 'Desligado · ninguém vê quando você está online. Toque para ligar.')), ic: 'ic ic--sm i-eye',
        go: function () { if (!known || ui.presBusy) return; ctx.setUi({ presBusy: true }); db('POST', 'rpc/set_presence_pref', { p_on: !on }).then(function (r) { ctx.setUi({ presBusy: false, pres: r.ok ? !on : on }); if (r.ok && !on) db('POST', 'rpc/touch_presence', {}); ctx.toast(r.ok ? (!on ? 'Agora quem tem vínculo com você vê quando está online.' : 'Ninguém mais vê quando você está online.') : 'Não foi possível gravar agora. Tente de novo.'); }); } };
    },
    // verificação em duas etapas (app autenticador, TOTP) — exigida pelo banco para a administração (aal2)
    aal: function () { try { return JSON.parse(atob(String(sess.access_token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal || 'aal1'; } catch (_) { return 'aal1'; } },
    mfaFactors: function () { return auth('GET', '/auth/v1/user').then(function (r) { return r.ok ? ((r.data && r.data.factors) || []).filter(function (f) { return f.factor_type === 'totp'; }) : null; }); },
    // o servidor devolve o QR como SVG cru dentro de um endereço data: (com #, <, aspas); sem codificar, o navegador não mostra a imagem
    mfaEnroll: function () { return auth('POST', '/auth/v1/factors', { factor_type: 'totp', friendly_name: '99coach ' + new Date().toISOString().slice(0, 10) }).then(function (r) {
      var t = r && r.data && r.data.totp, q = t && t.qr_code, i = q ? q.indexOf('<svg') : -1;
      if (i >= 0) t.qr_code = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.slice(i));
      return r;
    }); },
    mfaUnenroll: function (id) { return auth('DELETE', '/auth/v1/factors/' + id); },
    mfaVerify: function (id, code) {
      return auth('POST', '/auth/v1/factors/' + id + '/challenge', {}).then(function (c) {
        if (!c.ok || !c.data || !c.data.id) return c;
        return auth('POST', '/auth/v1/factors/' + id + '/verify', { challenge_id: c.data.id, code: code }).then(function (v) {
          if (v.ok && v.data && v.data.access_token) keep({ access_token: v.data.access_token, refresh_token: v.data.refresh_token, user: v.data.user || sess.user });
          return v;
        });
      });
    },
    // encerrar a sessão nos outros aparelhos (esta continua)
    signOutOthers: function () { return auth('POST', '/auth/v1/logout?scope=others'); },
    // login com Google: vai ao servidor de contas e volta para esta página já autenticado
    oauth: function (provider, o) {
      try { LS.setItem('c99.oauth', JSON.stringify(o || {})); } catch (_) {}
      location.href = URL0 + '/auth/v1/authorize?provider=' + encodeURIComponent(provider) + '&redirect_to=' + encodeURIComponent(location.origin + (window.__NEXT ? '/app' : location.pathname));
    },
    // chamado pelo cadastro ao abrir: se acabou de voltar do Google, devolve { role, email, name } uma única vez
    oauthBack: function () {
      var v = null; try { v = JSON.parse(LS.getItem('c99.oauthVolta') || 'null'); LS.removeItem('c99.oauthVolta'); } catch (_) {}
      return sess ? v : null;
    },
    user: function () { return sess && sess.user || null; },
    // cria a conta com e-mail e senha; o servidor confirma na hora e já devolve a sessão
    signUp: function (email, password, name) {
      return call('POST', '/auth/v1/signup', { email: String(email || '').trim().toLowerCase(), password: password, data: { name: name || '', lang: siteLang() } }).then(function (r) {
        var d = r.data || {};
        if (r.ok && d.access_token) keep({ access_token: d.access_token, refresh_token: d.refresh_token, user: { id: d.user && d.user.id, email: d.user && d.user.email } });
        r.session = !!(r.ok && d.access_token);
        if (r.ok && !(d.identities && d.identities.length === 0)) window.TRACK('client.registered', { method: 'email' });
        r.exists = /already registered|already exists/i.test(r.msg || '') || (r.ok && !d.access_token && d.identities && d.identities.length === 0);
        return r;
      });
    },
    // entra com e-mail e senha
    signIn: function (email, password) {
      return call('POST', '/auth/v1/token?grant_type=password', { email: String(email || '').trim().toLowerCase(), password: password }).then(function (r) {
        var d = r.data || {};
        if (r.ok && d.access_token) keep({ access_token: d.access_token, refresh_token: d.refresh_token, user: { id: d.user && d.user.id, email: d.user && d.user.email } });
        r.session = !!(r.ok && d.access_token);
        r.wrong = /invalid login credentials/i.test(r.msg || '');
        r.unconfirmed = /not confirmed/i.test(r.msg || '');
        return r;
      });
    },
    // envia o e-mail para criar uma senha nova
    recover: function (email) { return call('POST', '/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { email: String(email || '').trim().toLowerCase() }); },
    // grava a senha nova de quem chegou pelo link do e-mail (já autenticado por ele)
    setPassword: function (pw) { return sess ? call('PUT', '/auth/v1/user', { password: pw }, true) : Promise.resolve({ ok: false, nosession: true }); },
    newPasswordPending: function () { try { return !!sess && LS.getItem('c99.novaSenha') === '1'; } catch (_) { return false; } },
    newPasswordDone: function () { try { LS.removeItem('c99.novaSenha'); } catch (_) {} },
    // nome de exibição da conta
    setName: function (name) { return sess && name ? call('PATCH', '/rest/v1/profiles?id=eq.' + encodeURIComponent(sess.user.id), { display_name: name }, true) : Promise.resolve({ ok: false }); },
    // envia o código de 6 dígitos para o e-mail (cria a conta se ainda não existir)
    sendCode: function (email, name) {
      return call('POST', '/auth/v1/otp', { email: String(email || '').trim().toLowerCase(), create_user: true, data: { name: name || '', lang: siteLang() } });
    },
    // confere o código e abre a sessão
    verify: function (email, token) {
      return call('POST', '/auth/v1/verify', { type: 'email', email: String(email || '').trim().toLowerCase(), token: token }).then(function (r) {
        if (r.ok && r.data && r.data.access_token) { keep({ access_token: r.data.access_token, refresh_token: r.data.refresh_token, user: { id: r.data.user && r.data.user.id, email: r.data.user && r.data.user.email } }); return db('POST', 'rpc/mark_email_verified', {}).then(function () { return r; }, function () { return r; }); }
        return r;
      });
    },
    // papel da conta: 'aluno' ou 'treinador'
    addRole: function (role) {
      if (!sess || !role) return Promise.resolve({ ok: false });
      var q = '/rest/v1/profiles?id=eq.' + encodeURIComponent(sess.user.id);
      return call('GET', q + '&select=roles', null, true).then(function (r) {
        var roles = r.ok && r.data && r.data[0] && r.data[0].roles || [];
        if (!r.ok || roles.indexOf(role) >= 0) return r;
        return call('PATCH', q, { roles: roles.concat([role]) }, true);
      });
    },
    // papéis da conta no servidor, guardados no aparelho (para saber qual área abrir)
    // endereço do perfil do próprio treinador (para o perfil público reconhecer o dono); busca uma vez se ainda não souber
    mySlug: function () {
      var v = ''; try { v = LS.getItem('c99.meuSlug') || ''; } catch (_) {}
      if (!v && sess && !slugAsked && (CONTA.roles().indexOf('treinador') >= 0 || (window.ACCT && window.ACCT.area() === 'treinador'))) {
        slugAsked = true;
        db('GET', 'trainers?select=slug&user_id=eq.' + encodeURIComponent(sess.user.id)).then(function (r) { var t = r.ok && r.data && r.data[0]; if (t && t.slug) { keepSlug(t.slug); if (window.__rerender) window.__rerender(); } });
      }
      return v;
    },
    roles: function () { try { return JSON.parse(LS.getItem('c99.papeis') || '[]'); } catch (_) { return []; } },
    syncRoles: function () {
      return CONTA.me().then(function (r) { var roles = r.ok && r.data && r.data[0] && r.data[0].roles || null; if (r.ok && r.data && r.data[0] && sess) { try { LS.setItem('c99.nome', JSON.stringify({ uid: sess.user.id, n: r.data[0].display_name || '' })); } catch (_) {} } if (roles) { try { LS.setItem('c99.papeis', JSON.stringify(roles)); } catch (_) {} } return roles || CONTA.roles(); });
    },
    // nome da conta que está aberta (guardado na última leitura do perfil)
    nome: function () { try { var v = JSON.parse(LS.getItem('c99.nome') || 'null'); return v && sess && v.uid === sess.user.id ? String(v.n || '').trim() : ''; } catch (_) { return ''; } },
    // a conta tem perfil de treinador no servidor? true, false ou null (não deu para saber)
    temPerfil: function () { return sess ? db('GET', 'trainers?select=id&user_id=eq.' + encodeURIComponent(sess.user.id)).then(function (r) { return r.ok && Array.isArray(r.data) ? r.data.length > 0 : null; }) : Promise.resolve(null); },
    me: function () { return sess ? call('GET', '/rest/v1/profiles?id=eq.' + encodeURIComponent(sess.user.id) + '&select=*', null, true) : Promise.resolve({ ok: false }); },
    signOut: function () { try { if (window.__PH && window.posthog && window.posthog.reset) window.posthog.reset(); } catch (_) {} var p = sess ? call('POST', '/auth/v1/logout', null, true) : Promise.resolve(); keep(null); try { LS.removeItem('c99.papeis'); LS.removeItem('c99.nome'); } catch (_) {} return p; }
  };
  window.CONTA = CONTA;
})();
