/* CONT · Contato antes de contratar (conta real).
   CONT01 escrever para o treinador: a conta só é pedida na hora de enviar, sem sair da tela, e a mensagem não se perde.
   CONT02 lista de conversas: "Contatos" para o treinador, "Minhas conversas" para quem procura.
   CONT03 a conversa: mensagens, proposta e início. O acompanhamento só começa com o sim dos dois lados (regra no banco). */
(function () {
  var MEM = {}; // o que está em andamento em cada tela, por contato: não some quando a tela é redesenhada
  var tela = function (ctx, chave) {
    var S = MEM[chave] = MEM[chave] || {};
    return { S: S, set: function (o) { Object.assign(S, o); ctx.refresh(); } };
  };
  var nid = function () { return 'ct-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); };
  var brl = function (c) { return 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
  var PER = { mes: ' / mês', sessao: ' / sessão', aula: ' / aula', pagamento_unico: ' · pagamento único' };
  var valor = function (o) { return o && o.price_cents != null ? brl(o.price_cents) + (PER[o.unit] || '') : 'Sob consulta'; };
  var prim = function (n) { return String(n || '').trim().split(/\s+/)[0] || ''; };
  var quando = function (s) { var t = new Date(s), h = { hour: '2-digit', minute: '2-digit' }; return t.toDateString() === new Date().toDateString() ? t.toLocaleTimeString('pt-BR', h) : t.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' · ' + t.toLocaleTimeString('pt-BR', h); };
  var erro = function (r) { return r.offline ? 'Sem conexão. O que você escreveu continua aqui.' : (r.msg || 'Não foi possível concluir agora.'); };
  // o que o app escreve em nome da pessoa vai no idioma em que ela está usando o site
  var T = function (x) { return window.__tr ? window.__tr(x) : x; };
  var chip = function (l, on, f) { return { label: l, on: String(!!on), cls: 'chip' + (on ? ' is-on' : ''), pick: f }; };
  var entrar = function (volta) { try { localStorage.setItem('c99.depoisEntrar', volta); localStorage.setItem('c99.depoisEntrarAte', String(Date.now() + 864e5)); } catch (_) {} };

  // ---------- CONT01 · escrever ----------
  REG.screen({
    page: 'publico', key: 'contato', id: 'CONT01', title: 'Entrar em contato', nav: 'explorar',
    vals: function (ctx) {
      var C = window.CONTA, slug = String(ctx.id || ''), k = tela(ctx, 'novo:' + slug), S = k.S, set = k.set, LSK = 'c99.contato.' + slug;
      var lido = {}; try { lido = JSON.parse(localStorage.getItem(LSK) || '{}') || {}; } catch (_) {}
      // tocou de novo em "Entrar em contato" ou "Quero este" depois de enviar: começa uma mensagem nova
      if (S.done && lido.offer !== undefined) { S.done = null; S.d = null; S.ja = null; S.jaPediu = false; S.auto = false; S.conta = ''; }
      if (!S.d) S.d = lido; else S.d.offer = lido.offer !== undefined ? lido.offer : S.d.offer;
      var d = S.d, logged = !!(C && C.session());
      var guarda = function (o) { Object.assign(d, o || {}); try { localStorage.setItem(LSK, JSON.stringify(d)); } catch (_) {} };
      var muda = function (o) { guarda(o); set({ err: '' }); };
      var t = window.REAL ? window.REAL.get(slug) : null, x = window.REAL && window.REAL.perfil ? window.REAL.perfil(slug) : null;
      var nome = t ? t.name : 'o treinador', p1 = t ? prim(t.name) : 'o treinador';
      var of = d.offer && x ? (x.realOffers || []).filter(function (o) { return o.id === d.offer; })[0] : null;
      var ofV = of ? { price_cents: of.priceCents, unit: of.unit } : null;
      var ch = d.ch || {}, marca = function (g, v) { return function () { var n = Object.assign({}, ch); n[g] = n[g] === v ? '' : v; muda({ ch: n }); }; };
      var grupo = function (g, rot, L) { return { id: 'ct-g-' + g, t: rot, items: L.map(function (v) { return chip(v, ch[g] === v, marca(g, v)); }) }; };
      var grupos = of ? [grupo('Início', 'Quando quer começar', ['Esta semana', 'Este mês', 'Ainda vendo'])]
        : [grupo('Objetivo', 'Seu objetivo', ['Emagrecer', 'Ganhar massa', 'Condicionamento', 'Saúde'])]
          .concat(x && /presencial e online/i.test(x.formats || '') ? [grupo('Formato', 'Formato', ['Presencial', 'Online'])] : [])
          .concat([grupo('Frequência', 'Quantas vezes por semana', ['1 a 2', '3', '4 ou mais'])]);
      var corpo = function () {
        var linha = grupos.map(function (g) { var v = ch[g.id.slice(5)]; return v ? T(g.id.slice(5)) + ': ' + T(v) : ''; }).filter(Boolean).join(' · ');
        var m = String(d.msg || '').trim();
        return [linha, m].filter(Boolean).join('\n\n') || (of ? T('Tenho interesse em') + ': ' + of.title : '');
      };
      var mandar = function () {
        if (S.busy) return; var b = corpo();
        if (!b) return set({ err: 'Escreva sua mensagem ou marque uma opção acima.' });
        guarda({ send: false, cid: d.cid || nid() }); set({ busy: true, err: '' });
        C.confirmAdult().then(function () { return C.addRole('aluno'); }).then(function () {
          return C.rpc('contact_open', { p_slug: slug, p_body: b, p_client_id: d.cid, p_offer: of ? of.id : null });
        }).then(function (r) {
          if (!r.ok) return set({ busy: false, err: erro(r) });
          var v = r.data || {};
          if (v.outcome === 'vinculo_ativo') { MEM['novo:' + slug] = {}; try { localStorage.removeItem(LSK); } catch (_) {} if (window.__refreshLinks) window.__refreshLinks(); ctx.toast('Você já treina com ' + p1 + '. A conversa fica em Mensagens.'); return GO('ALU05'); }
          C.syncRoles(); if (window.TRACK) window.TRACK('contact.sent', { trainer_slug: slug, canal: of ? 'servico' : 'mensagem' });
          try { localStorage.removeItem(LSK); } catch (_) {}
          S.d = { offer: '' }; set({ busy: false, conta: '', done: v }); window.scrollTo(0, 0);
        });
      };
      // voltou do Google com a mensagem pronta: envia uma vez só
      if (logged && d.send && !S.auto) { S.auto = true; setTimeout(mandar, 0); }
      if (logged && !S.jaPediu) { S.jaPediu = true; C.rpc('contacts_list').then(function (r) { if (r.ok && Array.isArray(r.data)) set({ ja: r.data.filter(function (c) { return c.slug === slug && c.mine === 'aluno' && c.status === 'aberto'; })[0] || null }); }); }
      var enviar = function () {
        if (!corpo()) return set({ err: 'Escreva sua mensagem ou marque uma opção acima.' });
        if (!d.adult) return set({ adultErr: true });
        if (logged) return mandar();
        set({ conta: 'dados', err: '' });
        setTimeout(function () { var el = document.getElementById('ct-conta'); if (el) { try { el.scrollIntoView({ block: 'center' }); } catch (_) {} el.focus({ preventScroll: true }); } }, 60);
      };
      var codigo = function () {
        if (S.busy) return; var em = String(d.email || '').trim();
        if (!String(d.name || '').trim()) return set({ cErr: 'Escreva seu nome.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return set({ cErr: 'Confira o e-mail.' });
        set({ busy: true, cErr: '' });
        C.sendCode(em, String(d.name).trim()).then(function (r) { if (!r.ok) return set({ busy: false, cErr: r.offline ? 'Sem conexão. Tente de novo.' : (r.status === 429 ? 'Aguarde um minuto para pedir outro código.' : 'Não foi possível enviar o código. Confira o e-mail.') }); set({ busy: false, conta: 'codigo', code: '' }); setTimeout(function () { var el = document.getElementById('ct-cod'); if (el) el.focus(); }, 60); });
      };
      var confere = function () {
        if (S.busy) return; if (String(S.code || '').length !== 6) return set({ cErr: 'O código tem 6 números.' });
        set({ busy: true, cErr: '' });
        C.verify(d.email, S.code).then(function (r) {
          if (!r.ok) return set({ busy: false, cErr: r.offline ? 'Sem conexão. Tente de novo.' : 'Código incorreto ou vencido.' });
          // conta que já existia mantém o nome que tem
          C.db('GET', 'profiles?select=display_name&id=eq.' + encodeURIComponent((C.user() || {}).id || '')).then(function (q) { var n = q.ok && q.data && q.data[0] && q.data[0].display_name; if (q.ok && !n) return C.setName(String(d.name).trim()); }).then(function () { S.busy = false; mandar(); }, function () { S.busy = false; mandar(); });
        });
      };
      var done = S.done || null;
      var outros = done && window.REAL && window.REAL.similar ? window.REAL.similar(slug, 3).map(function (o) { return { name: o.name, sub: [o.spec, o.city].filter(Boolean).join(' · '), ini: o.ini, photo: o.mini || o.photo || '', hasPhoto: !!(o.mini || o.photo), noPhoto: !(o.mini || o.photo), go: function () { window.scrollTo(0, 0); GO('@perfil', { id: o.id }); } }; }) : [];
      return {
        name: nome, first: p1, ini: t ? t.ini : '', photo: t && t.photo || '', hasPhoto: !!(t && t.photo), noPhoto: !(t && t.photo), meta: t ? [t.spec, t.city || 'Atende online'].filter(Boolean).join(' · ') : '',
        form: !done, done: !!done, title: 'Fale com ' + p1,
        hasOf: !!of, noOf: !of, ofT: of ? of.title : '', ofP: valor(ofV), ofX: function () { muda({ offer: '' }); },
        ja: !!S.ja, jaGo: function () { GO('CONT03', { id: S.ja.id }); },
        grupos: grupos, msg: d.msg || '', setMsg: function (e) { muda({ msg: U.val(e) }); }, ph: of ? 'Ex.: treino à noite, tenho halteres em casa.' : 'Ex.: quero voltar a treinar, tenho 1 hora por dia.',
        adultOn: String(!!d.adult), adultCls: 'check' + (d.adult ? ' is-on' : ''), toggleAdult: function () { guarda({ adult: !d.adult }); set({ adultErr: false }); }, adultErr: !!S.adultErr,
        termos: !logged, hasErr: !!S.err, err: S.err || '', send: enviar, sendLabel: S.busy && !S.conta ? 'Enviando…' : 'Enviar mensagem', podeEnviar: logged || !S.conta,
        conta: !logged && S.conta === 'dados', cod: !logged && S.conta === 'codigo',
        google: function () { guarda({ send: true, cid: d.cid || nid() }); entrar('#publico-contato-' + slug); C.oauth('google', { flow: 'aluno', role: 'aluno' }); },
        nm: d.name || '', setNm: function (e) { guarda({ name: U.val(e) }); set({ cErr: '' }); }, em: d.email || '', setEm: function (e) { guarda({ email: U.val(e) }); set({ cErr: '' }); },
        cErr: S.cErr || '', hasCErr: !!S.cErr, pedir: codigo, pedirL: S.busy ? 'Enviando…' : 'Receber código',
        code: S.code || '', setCode: function (e) { set({ code: String(U.val(e)).replace(/\D/g, '').slice(0, 6), cErr: '' }); }, conf: confere, confL: S.busy ? 'Enviando…' : 'Confirmar e enviar mensagem', trocar: function () { set({ conta: 'dados', cErr: '' }); },
        back: function () { window.scrollTo(0, 0); GO('@perfil', { id: slug }); },
        doneT: 'Mensagem enviada', doneX: done && done.emailOn ? 'Quando ' + p1 + ' responder, avisamos no seu e-mail.' : 'A resposta aparece em Minhas conversas.',
        steps: [{ n: '1', t: p1 + ' responde', x: 'Se passarem 48 horas sem resposta, lembramos ' + p1 + ' e avisamos você.' }, { n: '2', t: 'Vocês combinam', x: 'Serviço, horários e pagamento, direto entre vocês.' }, { n: '3', t: 'O acompanhamento começa', x: 'Só quando os dois confirmarem. Nada é cobrado pela 99Coach.' }],
        ver: function () { GO('CONT03', { id: done.contactId }); }, outros: outros, hasOutros: outros.length > 0
      };
    }
  });

  // ---------- CONT02 · lista ----------
  REG.screen({
    page: 'publico', key: 'contatos', id: 'CONT02', title: 'Conversas', nav: 'conta',
    vals: function (ctx) {
      var C = window.CONTA, logged = !!(C && C.session()), k = tela(ctx, 'lista'), S = k.S, set = k.set;
      var ler = function () { S.em = Date.now(); C.rpc('contacts_list').then(function (r) { set({ ok: r.ok || !!S.L, fail: !r.ok, L: r.ok && Array.isArray(r.data) ? r.data : S.L }); }); };
      if (logged && (!S.em || Date.now() - S.em > 15000)) ler();
      clearTimeout(window.__ctListaT); window.__ctListaT = setTimeout(function () { if (document.querySelector('[data-contatos]')) ler(); }, 20000);
      var L = S.L || [], pro = !!(window.ACCT && window.ACCT.area && window.ACCT.area() === 'treinador') || L.some(function (c) { return c.mine === 'treinador'; });
      var aba = S.aba || 'abertos', ab = L.filter(function (c) { return c.status === 'aberto'; }), fe = L.filter(function (c) { return c.status !== 'aberto'; });
      var V = aba === 'abertos' ? ab : fe;
      return {
        anon: !logged, logged: logged, login: function () { entrar('#publico-contatos'); GO('@onboarding', { flow: 'entrar' }); },
        title: pro ? 'Contatos' : 'Minhas conversas', sub: pro ? 'Quem escreveu para você antes de começar o acompanhamento.' : 'Treinadores com quem você falou antes de começar.',
        loading: logged && !S.ok && !S.fail, fail: !!S.fail && !S.L, retry: ler, has: V.length > 0, empty: !!S.ok && !V.length,
        abas: [chip('Em aberto · ' + ab.length, aba === 'abertos', function () { set({ aba: 'abertos' }); }), chip('Encerradas · ' + fe.length, aba !== 'abertos', function () { set({ aba: 'fechadas' }); })], hasAbas: fe.length > 0,
        emptyT: aba !== 'abertos' ? 'Nenhuma conversa encerrada' : pro ? 'Ninguém escreveu ainda' : 'Nenhuma conversa ainda', emptyX: aba !== 'abertos' ? '' : pro ? 'Quando alguém escrever pelo seu perfil, a conversa aparece aqui e avisamos por e-mail.' : 'Escolha um treinador e toque em Entrar em contato.', canFind: !pro && aba === 'abertos', find: function () { GO('@home'); },
        rows: V.map(function (c) { var tr = c.mine === 'treinador', st = c.status === 'iniciado' ? ['Acompanhamento iniciado', 'badge badge--ok'] : c.status === 'encerrado' ? ['Encerrada', 'badge badge--plain'] : c.blocked ? ['Bloqueada', 'badge badge--plain'] : tr && c.ready ? ['Quer começar', 'badge badge--ok'] : c.lastSide !== c.mine ? [tr ? 'Responder' : 'Respondeu', 'badge badge--info'] : ['Aguardando resposta', 'badge badge--plain'];
          return { name: c.who, ini: U.ini(c.who), photo: c.photo || '', hasPhoto: !!c.photo, noPhoto: !c.photo, of: c.offer ? c.offer.title + ' · ' + valor(c.offer) : (tr ? 'Quer saber mais' : 'Mensagem'), last: (c.lastSide === c.mine ? 'Você: ' : '') + (c.lastKind === 'proposta' ? 'proposta · ' : '') + String(c.last || '').replace(/\s*\n+\s*/g, ' · '), when: quando(c.lastAt), st: st[0], stCls: st[1], hasN: c.unread > 0, n: String(c.unread), cls: 'v4-reset ct-row' + (c.unread > 0 ? ' is-new' : ''), go: function () { window.scrollTo(0, 0); GO('CONT03', { id: c.id }); } }; }),
        back: function () { var a = window.ACCT && window.ACCT.area(); window.NAV.go(a || 'home', {}, null); }
      };
    }
  });

  // ---------- CONT03 · conversa ----------
  REG.screen({
    page: 'publico', key: 'conversa', id: 'CONT03', title: 'Conversa', nav: 'conta',
    vals: function (ctx) {
      var C = window.CONTA, id = String(ctx.id || ''), logged = !!(C && C.session()), k = tela(ctx, 'c:' + id), S = k.S, set = k.set;
      var recebe = function (r) { if (r.ok && r.data && r.data.id) { set({ c: r.data, fail: false }); if (MEM.lista) MEM.lista.em = 0; } else if (!S.c) set({ fail: true, failMsg: erro(r) }); return r; };
      var ler = function () { S.em = Date.now(); return C.rpc('contact_get', { p_contact: id }).then(recebe); };
      if (logged && id && !S.em) ler();
      clearTimeout(window.__ctConvT); window.__ctConvT = setTimeout(function () { if (document.querySelector('[data-conversa="' + id + '"]') && !document.hidden) ler(); }, 12000);
      var c = S.c || null, tr = !!c && c.mine === 'treinador', w = c ? prim(c.who) : '', aberto = !!c && c.status === 'aberto' && !c.blocked, M = c ? c.messages || [] : [];
      var props = M.filter(function (m) { return m.kind === 'proposta' && m.proposal && m.proposal.title; }), ult = props[props.length - 1] || null;
      var acao = function (p, ok) { if (S.busy) return; set({ busy: true, err: '' }); p.then(function (r) { if (!r.ok) { set({ busy: false, err: erro(r) }); return; } S.busy = false; ok(r); }); };
      var mandar = function () { var b = String(S.txt || '').trim(); if (!b) return; if (b.length > 2000) return set({ err: 'A mensagem passou de 2.000 caracteres.' }); S.cid = S.cid || nid(); acao(C.rpc('contact_send', { p_contact: id, p_body: b, p_client_id: S.cid }), function (r) { S.cid = ''; S.txt = ''; recebe(r); }); };
      var comecou = function (r) { var o = r.data || {}; if (o.outcome === 'vinculo_ativo') { if (window.TRACK) window.TRACK('contact.started', {}); if (window.__refreshLinks) window.__refreshLinks(); C.links(); ler(); return ctx.toast('Acompanhamento iniciado.'); }
        if (o.outcome === 'capacidade_esgotada') return set({ err: tr ? 'Você já usa todas as ' + o.limit + ' vagas do seu plano. Encerre um acompanhamento para começar este.' : w + ' está sem vagas agora. Avise na conversa.' });
        if (o.outcome === 'pagamento_necessario') { ler(); return ctx.toast('Falta o pagamento para começar. Abra Meu acompanhamento.'); } ler(); };
      var F = S.f || {}, abreProp = function () { var o = c.offer; set({ prop: true, err: '', f: S.f || { t: o ? o.title : '', d: o ? o.includes || '' : '', p: o && o.price_cents ? String(o.price_cents / 100).replace('.', ',') : '', u: o && o.unit || 'mes' } }); };
      var fset = function (n) { return function (e) { var f = Object.assign({}, S.f); f[n] = U.val(e); set({ f: f, err: '' }); }; };
      // "1.200,50", "1200" e "180,5" viram centavos; o ponto só vale como milhar quando vem com três números
      var cent = function (s) { var v = String(s || '').replace(/[^\d.,]/g, ''); v = v.indexOf(',') >= 0 ? v.replace(/\./g, '').replace(',', '.') : v.replace(/\.(?=\d{3}(\D|$))/g, ''); var n = Math.round(parseFloat(v) * 100); return n > 0 ? n : 0; };
      var mandaProp = function (pr) { S.pid = S.pid || nid(); acao(C.rpc('contact_send', { p_contact: id, p_body: '', p_client_id: S.pid, p_proposal: pr }), function (r) { S.pid = ''; S.prop = false; S.f = null; recebe(r); ctx.toast('Proposta enviada. ' + w + ' pode aceitar com um toque.'); }); };
      var envProp = function () { var n = cent(F.p); if (!String(F.t || '').trim()) return set({ err: 'Dê um nome à proposta.' }); if (n < 100) return set({ err: 'Informe o valor da proposta.' }); mandaProp({ title: String(F.t).trim(), details: String(F.d || '').trim().slice(0, 1200), price_cents: n, unit: F.u || 'mes' }); };
      var iniciar = function () {
        if (c.ready) return ctx.ask({ title: 'Começar com ' + w + '?', ok: 'Confirmar início', lines: [w + ' já disse que quer começar.', w + ' entra na sua lista de alunos e recebe as perguntas da preparação.', 'O pagamento é combinado direto entre vocês.'], onOk: function () { acao(C.rpc('contact_start', { p_contact: id }), comecou); } });
        var o = c.offer; ctx.ask({ title: 'Confirmar o serviço?', ok: 'Enviar confirmação', lines: [o.title + ' · ' + valor(o), w + ' recebe a confirmação e aceita com um toque. O acompanhamento começa nessa hora.'], onOk: function () { mandaProp({ title: String(o.title).slice(0, 120), details: String(o.includes || '').slice(0, 1200), price_cents: o.price_cents, unit: o.unit === 'aula' ? 'sessao' : o.unit }); } });
      };
      var fechar = function (motivo, tit, linhas, ok) { ctx.ask({ title: tit, ok: ok, lines: linhas, onOk: function () { acao(C.rpc('contact_close', { p_contact: id, p_reason: motivo, p_body: motivo === 'sem_vaga' ? T('Obrigado pelo contato! No momento estou sem vaga para novos alunos.') : null, p_client_id: nid() }), function () { ler(); ctx.toast('Conversa encerrada.'); }); } }); };
      var MOT = [['spam', 'Spam'], ['assedio', 'Assédio ou ameaça'], ['conteudo_improprio', 'Conteúdo impróprio'], ['golpe_ou_cobranca_por_fora', 'Golpe'], ['outro', 'Outro']];
      return {
        anon: !logged, login: function () { entrar('#publico-conversa-' + id); GO('@onboarding', { flow: 'entrar' }); },
        loading: logged && !c && !S.fail, fail: logged && !c && !!S.fail, failMsg: S.failMsg || '', retry: ler, on: !!c, id: id,
        who: c ? c.who : '', ini: c ? U.ini(c.who) : '', photo: c && c.photo || '', hasPhoto: !!(c && c.photo), noPhoto: !(c && c.photo), sub: !c ? '' : tr ? 'Entrou em contato pelo seu perfil' : 'Treinador', verPerfil: !!c && !tr, perfil: function () { window.scrollTo(0, 0); GO('@perfil', { id: c.slug }); },
        hasOf: !!(c && c.offer), ofK: tr ? 'Interesse' : 'Você perguntou sobre', ofT: c && c.offer ? c.offer.title : '', ofP: c && c.offer ? valor(c.offer) : '',
        msgs: M.map(function (m) { var meu = m.side === c.mine, p = m.kind === 'proposta' && m.proposal && m.proposal.title ? m.proposal : null, atual = !!p && ult && m.id === ult.id;
          return { cls: 'ct-m' + (meu ? ' is-mine' : '') + (p ? ' is-prop' : ''), who: meu ? 'Você' : prim(c.who), when: quando(m.at) + (meu && m.read ? ' · lida' : ''), txt: !p, body: m.body, prop: !!p, pt: p ? p.title : '', pd: p ? p.details : '', hasPd: !!(p && p.details), pp: p ? valor(p) : '',
            aceitar: !!p && !tr && atual && aberto, velha: !!p && !atual, go: function () { ctx.ask({ title: 'Começar com ' + w + '?', ok: 'Aceitar e começar', brand: true, lines: p ? [p.title + ' · ' + valor(p), 'O pagamento é combinado direto com ' + w + '. A 99Coach não cobra nada agora.', 'Depois você responde a algumas perguntas para ' + w + ' montar seu treino.'] : [], onOk: function () { acao(C.rpc('contact_start', { p_contact: id, p_message: m.id }), comecou); } }); } }; }),
        aberto: aberto, txt: S.txt || '', setTxt: function (e) { set({ txt: U.val(e), err: '' }); }, send: mandar, sendL: S.busy ? 'Enviando…' : 'Enviar', ph: tr ? 'Responda ' + w : 'Escreva para ' + w,
        hasErr: !!S.err, err: S.err || '',
        // treinador
        tr: tr && aberto, pronto: tr && aberto && c.ready, prontoT: w + ' quer começar.', podeIni: tr && aberto && !S.prop && (c.ready || !!(c.offer && c.offer.price_cents && !(ult && ult.proposal.title === c.offer.title))), iniL: c && c.ready ? 'Confirmar início' : 'Confirmar este serviço', iniciar: iniciar,
        podeProp: tr && aberto && !S.prop, abreProp: abreProp, propL: props.length ? 'Enviar outra proposta' : 'Enviar proposta', prop: !!S.prop && tr && aberto, fT: F.t || '', setFT: fset('t'), fD: F.d || '', setFD: fset('d'), fP: F.p || '', setFP: fset('p'),
        us: [['mes', 'Por mês'], ['sessao', 'Por sessão'], ['pagamento_unico', 'Pagamento único']].map(function (u) { return chip(u[1], (F.u || 'mes') === u[0], function () { set({ f: Object.assign({}, S.f, { u: u[0] }) }); }); }), envProp: envProp, propCanc: function () { set({ prop: false, err: '' }); },
        semVaga: function () { fechar('sem_vaga', 'Avisar que está sem vaga?', [w + ' recebe uma mensagem gentil dizendo que você está sem vaga agora.', 'A conversa é encerrada.'], 'Avisar e encerrar'); },
        // aluno
        querComecar: !tr && aberto && !c.ready && !ult, quero: function () { ctx.ask({ title: 'Quer começar com ' + w + '?', ok: 'Quero começar', brand: true, lines: ['Avisamos ' + w + '. O acompanhamento começa quando ' + w + ' confirmar.', 'Nada é cobrado pela 99Coach.'], onOk: function () { acao(C.rpc('contact_ready', { p_contact: id, p_body: T('Quero começar.'), p_client_id: nid() }), recebe); } }); },
        espera: !tr && aberto && c.ready, esperaT: 'Avisamos ' + w + ' que você quer começar. Falta a confirmação.',
        // fim
        ini2: !!c && c.status === 'iniciado', iniT: 'O acompanhamento começou', iniX: tr ? 'A conversa continua na tela do aluno.' : 'A conversa continua em Mensagens. Responda à preparação para receber seu treino.', iniB: tr ? 'Abrir aluno' : 'Abrir meu acompanhamento', iniGo: function () { if (tr) return window.NAV.go('treinador', { s: 'alunoreal', id: 'lk_' + c.linkId }, null); if (window.ACCT && window.ACCT.pickTrainer && c.linkId) window.ACCT.pickTrainer(c.linkId); GO('H10'); },
        fim: !!c && c.status === 'encerrado', fimT: c && c.closeReason === 'sem_vaga' ? (tr ? 'Você avisou que está sem vaga' : w + ' está sem vaga agora') : 'Conversa encerrada', outros: !!c && c.status === 'encerrado' && !tr, buscar: function () { GO('@home'); },
        bloq: !!(c && c.blocked), bloqT: c && c.blockedByMe ? 'Você bloqueou esta conversa.' : 'Esta conversa está bloqueada.', podeBloq: !!c && c.status !== 'iniciado' && (!c.blocked || c.blockedByMe), bloqL: c && c.blockedByMe ? 'Desbloquear' : 'Bloquear',
        bloquear: function () { var on = !c.blockedByMe, f = function () { acao(C.rpc('contact_block', { p_contact: id, p_block: on }), function () { ler(); ctx.toast(on ? 'Conversa bloqueada.' : 'Conversa desbloqueada.'); }); }; if (!on) return f(); ctx.ask({ title: 'Bloquear ' + w + '?', ok: 'Bloquear', danger: true, lines: ['Ninguém consegue enviar mensagem nesta conversa.', 'Você pode desbloquear depois.'], onOk: f }); },
        encerrar: function () { fechar(tr ? 'treinador' : 'aluno', 'Encerrar a conversa?', ['As mensagens continuam guardadas em Encerradas.'], 'Encerrar'); },
        denAbre: function () { set({ den: !S.den, mot: '' }); }, den: !!S.den && !S.denOk, denOk: !!S.denOk, mots: MOT.map(function (m) { return chip(m[1], S.mot === m[0], function () { set({ mot: m[0] }); }); }), nota: S.nota || '', setNota: function (e) { set({ nota: U.val(e) }); },
        denunciar: function () { if (!S.mot) return set({ err: 'Escolha o motivo da denúncia.' }); acao(C.rpc('contact_report', { p_contact: id, p_reason: S.mot, p_note: String(S.nota || '').trim() || null }), function () { set({ den: false, denOk: true }); }); },
        back: function () { GO('CONT02'); }
      };
    }
  });
})();
