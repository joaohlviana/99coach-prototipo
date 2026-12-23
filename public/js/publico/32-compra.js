/* CMP · Comprar um serviço pelo perfil (conta real).
   CMP01 passo a passo: plano, conta e pagamento. O valor e a comissão vêm do banco; o cartão é digitado na página do Stripe.
   CMP02 depois de pagar: espera a confirmação do Stripe e leva as primeiras respostas para o treinador. */
(function () {
  var MEM = {}, P = window.PASSOS;
  var tela = function (ctx, chave) { var S = MEM[chave] = MEM[chave] || {}; return { S: S, set: function (o) { Object.assign(S, o); ctx.refresh(); } }; };
  var real = function (c, cheio) { return 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: cheio || c % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
  var prim = function (n) { return String(n || '').trim().split(/\s+/)[0] || ''; };
  var POR = { mes: 'Por mês', sessao: 'Por sessão', aula: 'Por aula', pagamento_unico: 'Pagamento único' };
  var ERRO = {
    menor_de_idade: 'Confirme que você tem 18 anos ou mais.', email_nao_confirmado: 'Confirme seu e-mail antes de pagar: abra Conta e confirme pelo código.',
    servico_indisponivel: 'Este serviço não está mais disponível. Nada foi cobrado.', servico_proprio: 'Este serviço é seu.', vendedor_sem_recebimento: 'Este treinador não recebe pelo site agora. Nada foi cobrado.',
    ja_assinante: 'Você já tem um plano mensal ativo com este treinador.', sem_vaga: 'Este treinador está sem vaga agora. Nada foi cobrado.', conta_bloqueada: 'Sua conta não pode comprar agora.',
    pagina_vencida: 'A página de pagamento venceu. Tente de novo em alguns instantes. Nada foi cobrado.', pagamento_em_confirmacao: 'Seu pagamento está sendo confirmado. Não pague de novo.', aguardando_confirmacao: 'Já existe um pagamento desta compra aguardando confirmação. Não pague de novo.',
    cupom_invalido: 'Cupom não encontrado, vencido ou esgotado.', cobranca_ja_aberta: 'O pagamento desta compra já foi aberto; o cupom não pode mais ser trocado.', offline: 'Sem conexão. Nada foi cobrado.'
  };
  var erro = function (m) { return ERRO[m] || 'Não foi possível abrir o pagamento agora. Nada foi cobrado.'; };

  // ---------- CMP01 · comprar ----------
  REG.screen({
    page: 'publico', key: 'comprar', id: 'CMP01', title: 'Comprar', nav: 'explorar',
    vals: function (ctx) {
      var C = window.CONTA, slug = String(ctx.id || ''), k = tela(ctx, 'compra:' + slug), S = k.S, set = k.set, LSK = 'c99.compra.' + slug, logged = !!(C && C.session());
      if (!S.d) { S.d = {}; try { S.d = JSON.parse(localStorage.getItem(LSK) || '{}') || {}; } catch (_) {} }
      var lido = {}; try { lido = JSON.parse(localStorage.getItem(LSK) || '{}') || {}; } catch (_) {}
      if (lido.offer && lido.offer !== S.d.offer) { S.d = lido; S.cp = null; S.err = ''; S.sub = ''; }   // escolheu outro serviço no perfil
      var d = S.d, guarda = function (o) { Object.assign(d, o || {}); try { localStorage.setItem(LSK, JSON.stringify(d)); } catch (_) {} };
      var t = window.REAL ? window.REAL.get(slug) : null, x = window.REAL && window.REAL.perfil ? window.REAL.perfil(slug) : null;
      var of = x ? (x.realOffers || []).filter(function (o) { return o.id === d.offer; })[0] : null, nome = t ? t.name : 'o treinador', p1 = t ? prim(t.name) : 'o treinador';
      var base = { passo: true, first: p1, backL: 'Voltar', back: function () { window.scrollTo(0, 0); GO('@perfil', { id: slug }); }, err: S.err || '', hasErr: !!S.err };
      // o perfil ainda não chegou, ou o serviço saiu do ar
      if (!of || !x || !x.recebe || of.priceCents == null) {
        var esperando = !x || (x.realOffers || []).some(function (o) { return !o.id; }) || (!of && !(x.realOffers || []).length);
        if (esperando && !S.desde) { S.desde = Date.now(); setTimeout(function () { ctx.refresh(); }, 8200); }
        var demora = esperando && Date.now() - (S.desde || Date.now()) < 8000;
        return Object.assign(base, { h1: demora ? 'Abrindo seu plano' : 'Serviço indisponível', hasP: true, p: demora ? 'Só um instante.' : 'Este serviço não está à venda pelo site agora. Nada foi cobrado.', pe: { on: !demora, b: 'Voltar ao perfil', cls: 'btn btn--brand btn--lg btn--block', go: base.back } });
      }
      var mes = of.unit === 'mes', et = d.etapa || 'plano';
      if (et === 'conta' && logged) et = 'pagar'; if (et === 'pagar' && !logged) et = 'conta';
      if (logged) P.adulto(S, set);
      var L = logged && !S.criou ? ['Plano', 'Pagamento'] : ['Plano', 'Conta', 'Pagamento'], ir = function (e) { guarda({ etapa: e }); set({ err: '', sub: '' }); window.scrollTo(0, 0); };
      var itens = (Array.isArray(of.highlights) && of.highlights.length ? of.highlights : String(of.includes || '').split(/\n+/)).map(function (v) { return String(v).trim(); }).filter(Boolean).slice(0, 8);
      base.steps = P.etapas(L, et === 'plano' ? 'Plano' : et === 'conta' ? 'Conta' : 'Pagamento'); base.hasSteps = true;
      var mini = P.mini(t, of.title, 'com ' + nome), total = S.cp ? S.cp.total : of.priceCents;
      var pe = function (b, go, extra) { return Object.assign({ on: true, b: b, go: go, seta: !S.busy, cls: 'btn btn--brand btn--lg btn--block' }, extra || {}); };

      if (et === 'plano') return Object.assign(base, { h1: 'Confira seu plano', plano: true, mini: mini, itens: itens.map(function (v) { return { v: v }; }), hasItens: itens.length > 0,
        info: [mes ? { ic: 'k k-recorrente', t: 'Renova todo mês', x: 'Cancele a renovação quando quiser' } : { ic: 'k k-pagamento', t: 'Pagamento único', x: 'Não renova sozinho' }, { ic: 'k k-seguranca', t: '7 dias para desistir', x: 'Você recebe o valor de volta' }],
        pe: pe('Continuar', function () { if (window.TRACK) window.TRACK('checkout.started', { trainer_slug: slug }); ir(logged ? 'pagar' : 'conta'); }, { hasTot: true, totK: POR[of.unit] || 'Total', totV: real(of.priceCents) }) });

      if (et === 'conta') {
        var c = P.conta({ S: S, set: set, d: d, guarda: guarda, sub: 'É por ela que você fala com ' + p1 + ' e recebe seu treino.', volta: '#publico-comprar-' + slug, antes: function () { guarda({ etapa: 'pagar' }); }, confirmar: 'Confirmar', pronto: function () { S.criou = true; ir('pagar'); } });
        base.back = function () { if (c.cod) return c.trocar(); ir('plano'); };
        return Object.assign(base, { h1: c.titulo, hasP: !!c.sub, p: c.sub, conta: c.dados, cod: c.cod, c: c, adulto: c.dados, adultOn: String(!!d.adult), adultCls: 'check' + (d.adult ? ' is-on' : ''), toggleAdult: function () { guarda({ adult: !d.adult }); set({ err: '' }); }, pe: pe(c.botao, c.go) });
      }

      // ---------- pagamento ----------
      var pedido = function (depois) {
        set({ busy: true, err: '' });
        C.confirmAdult().then(function () { return C.addRole('aluno'); }).then(function () { return C.rpc('buy_offer', { p_offer: of.id }); }).then(function (r) {
          var v = r.ok ? (Array.isArray(r.data) ? r.data[0] : r.data) || {} : {};
          if (!r.ok || v.outcome !== 'ok') return set({ busy: false, err: erro(r.offline ? 'offline' : v.outcome) });
          C.syncRoles(); depois(v);
        });
      };
      var pronto = function () { if (S.busy) return false; if (!S.adulto && !d.adult) { set({ err: 'Confirme que você tem 18 anos ou mais.' }); return false; } return true; };
      var pagar = function () {
        if (!pronto()) return;
        pedido(function (v) {
          // o preço que a pessoa viu tem de ser o que será cobrado
          if (v.amountCents != null && +v.amountCents !== +total) { S.cp = +v.amountCents < +v.fullCents ? { code: v.coupon || '', total: +v.amountCents } : null; of.priceCents = +v.fullCents; return set({ busy: false, err: 'O valor desta compra mudou. Confira e toque em pagar de novo.' }); }
          C.payRequest(v.request).then(function (y) { if (!y.ok) return set({ busy: false, err: erro(y.motivo) }); if (window.TRACK) window.TRACK('checkout.opened', { trainer_slug: slug }); location.href = y.url; });
        });
      };
      var cupom = function () {
        var code = String(S.cpCode || '').trim().toUpperCase(); if (!code || !pronto()) return;
        pedido(function (v) { C.rpc('apply_coupon', { p_request: v.request, p_code: code }).then(function (r) {
          var y = r.ok ? (Array.isArray(r.data) ? r.data[0] : r.data) || {} : {};
          if (y.outcome !== 'aplicado') return set({ busy: false, err: y.outcome ? erro(y.outcome) : 'Não foi possível conferir o cupom agora.' });
          set({ busy: false, cpAberto: false, cpCode: '', cp: { code: y.code, total: +y.amountCents } });
        }); });
      };
      base.back = function () { ir('plano'); };
      return Object.assign(base, { h1: 'Revise e pague', pagar: true, mini: mini,
        linha: mes ? 'Plano mensal' : (POR[of.unit] || 'Serviço'), valor: real(of.priceCents, 1), hasCp: !!S.cp, semCp: !S.cp && !S.cpAberto, cpAberto: !S.cp && !!S.cpAberto, cpT: S.cp ? 'Cupom ' + S.cp.code : '', cpV: S.cp ? '− ' + real(of.priceCents - S.cp.total, 1) : '',
        cpAbre: function () { set({ cpAberto: true, err: '' }); }, cpCode: S.cpCode || '', cpSet: function (e) { set({ cpCode: String(U.val(e)).toUpperCase().slice(0, 40), err: '' }); }, cpUsa: cupom,
        hoje: real(total, 1), mes: mes, depois: 'Depois, ' + real(total, 1) + ' por mês até você cancelar.',
        meioT: mes ? 'Cartão de crédito' : 'Cartão ou outro meio disponível', meioX: 'Você paga na página segura do Stripe',
        adulto: !S.adulto && !d.adult || !!S.mostrouAdulto, adultOn: String(!!d.adult), adultCls: 'check' + (d.adult ? ' is-on' : ''), toggleAdult: function () { S.mostrouAdulto = true; guarda({ adult: !d.adult }); set({ err: '' }); },
        pe: pe(S.busy ? 'Aguarde…' : 'Pagar ' + real(total, 1), pagar) });
    }
  });

  // ---------- CMP02 · depois de pagar ----------
  var QS = [['objetivo', 'Seu objetivo', ['Emagrecer', 'Ganhar massa', 'Condicionamento', 'Saúde']], ['dias', 'Quantos dias por semana', ['1 a 2 dias', '3 dias', '4 dias ou mais']], ['local', 'Onde vai treinar', ['Academia', 'Em casa', 'Ao ar livre']]];
  REG.screen({
    page: 'publico', key: 'comprado', id: 'CMP02', title: 'Compra', nav: 'conta',
    vals: function (ctx) {
      var C = window.CONTA, id = String(ctx.id || ''), k = tela(ctx, 'comprado:' + id), S = k.S, set = k.set, logged = !!(C && C.session());
      var area = function () { window.scrollTo(0, 0); if (window.__refreshLinks) window.__refreshLinks(); GO('H10'); };
      var base = { passo: true, semVolta: true, back: area, backL: 'Ir para minha área', err: S.err || '', hasErr: !!S.err };
      var bt = function (b, go, extra) { return Object.assign({ on: true, b: b, go: go, cls: 'btn btn--brand btn--lg btn--block' }, extra || {}); };
      if (!logged) return Object.assign(base, { h1: 'Entre na sua conta', hasP: true, p: 'A compra fica na conta em que você pagou.', pe: bt('Entrar', function () { try { localStorage.setItem('c99.depoisEntrar', '#publico-comprado-' + id); localStorage.setItem('c99.depoisEntrarAte', String(Date.now() + 864e5)); } catch (_) {} GO('@onboarding', { flow: 'entrar' }); }) });
      var ler = function () {
        S.n = (S.n || 0) + 1; C.rpc('my_purchase', { p_order: id }).then(function (r) {
          var v = r.ok ? (Array.isArray(r.data) ? r.data[0] : r.data) : null, sai = v && (v.status === 'pago' || v.status === 'aguardando_confirmacao' || v.status === 'estornado');
          if (v && v.status === 'pago' && !S.contou) { S.contou = true; C.syncRoles(); if (window.__refreshLinks) window.__refreshLinks(); if (window.TRACK) window.TRACK('checkout.paid', { trainer_slug: v.slug }); try { localStorage.removeItem('c99.compra.' + v.slug); } catch (_) {} }
          set({ v: v || S.v, leu: true, falha: !r.ok });
          if (!sai && S.n < 40) setTimeout(ler, S.n < 15 ? 2000 : 6000);
        });
      };
      if (!S.n) ler();
      var v = S.v, p1 = v ? prim(v.trainer) : '', t = v && window.REAL ? window.REAL.get(v.slug) : null;
      if (!v && S.leu && !S.falha) return Object.assign(base, { h1: 'Compra não encontrada', hasP: true, p: 'Entre com a mesma conta que você usou para pagar.', pe: bt('Ir para minha área', area) });
      if (!v || v.status === 'aguardando_pagamento') return Object.assign(base, { h1: 'Confirmando seu pagamento', hasP: true, p: S.n > 14 ? 'Está demorando mais que o normal. Se você já pagou, não pague de novo: a confirmação aparece aqui e na sua área.' : 'Leva alguns segundos. Não feche esta tela.', pe: S.n > 14 ? bt('Ir para minha área', area) : { on: false } });
      base.mini = P.mini(t || { ini: p1.charAt(0) }, v.description, 'com ' + v.trainer);
      if (v.status === 'aguardando_confirmacao') return Object.assign(base, { h1: 'Falta confirmar o pagamento', hasP: true, p: (v.method === 'boleto' ? 'Depois que você paga o boleto, a confirmação pode levar até 2 dias úteis.' : 'O pagamento ainda não foi confirmado.') + ' O acompanhamento começa assim que ele cair.', soMini: true, pe: bt('Ir para minha área', area) });
      if (v.status === 'estornado') return Object.assign(base, { h1: 'Compra reembolsada', hasP: true, p: 'O valor volta pelo mesmo meio de pagamento.', soMini: true, pe: bt('Ir para minha área', area) });
      if (v.status !== 'pago') return Object.assign(base, { h1: 'O pagamento não foi concluído', hasP: true, p: 'Nada foi cobrado. Você pode tentar de novo.', soMini: true, pe: bt('Voltar ao perfil', function () { GO('@perfil', { id: v.slug }); }) });
      if (v.access === 'bloqueado_capacidade') return Object.assign(base, { h1: 'Pagamento recebido', hasP: true, p: p1 + ' ficou sem vaga enquanto você pagava. Você pode pedir o valor de volta na sua área, em Pagamentos.', soMini: true, pe: bt('Ir para minha área', area) });
      base.ok = true; base.h1 = v.unit === 'mes' ? 'Plano comprado' : 'Compra confirmada'; base.hasP = true;
      if (S.enviou || v.prep !== 'awaiting_client' || !v.linkId) return Object.assign(base, { p: S.enviou ? 'Suas respostas chegaram. ' + p1 + ' vai montar seu treino.' : p1 + ' já foi avisado da sua compra.', soMini: true, pe: bt('Ir para minha área', area) });
      var a = S.a || {}, manda = function () {
        if (S.busy) return; var falta = QS.filter(function (q) { return !a[q[0]]; })[0]; if (falta) return set({ err: 'Escolha uma opção em "' + falta[1] + '".' });
        set({ busy: true, err: '' });
        QS.reduce(function (c, q, i) { return c.then(function (r) { return r.ok ? C.answerPrep(v.linkId, q[0], a[q[0]], i === QS.length - 1) : r; }); }, Promise.resolve({ ok: true }))
          .then(function (r) { if (!r.ok) return set({ busy: false, err: r.offline ? 'Sem conexão. Suas respostas continuam aqui.' : 'Não foi possível enviar agora. Tente de novo.' }); set({ busy: false, enviou: true }); window.scrollTo(0, 0); });
      };
      return Object.assign(base, { p: 'Responda para ' + p1 + ' montar seu treino. Se você tem dor ou lesão, conte na conversa.', noCard: true,
        grupos: QS.map(function (q) { return { id: 'cp-' + q[0], t: q[1], items: q[2].map(function (o) { return P.chip(o, a[q[0]] === o, function () { var n = Object.assign({}, a); n[q[0]] = o; set({ a: n, err: '' }); }); }) }; }), hasGrupos: true,
        pe: bt(S.busy ? 'Enviando…' : 'Enviar para ' + p1, manda, { seta: !S.busy, tem2: true, b2: 'Responder depois', go2: area }) });
    }
  });
})();
