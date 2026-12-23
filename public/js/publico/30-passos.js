/* PASSOS · passo a passo de quem compra ou escreve para um treinador: um assunto por tela, com a etapa no topo e o botão embaixo.
   Aqui fica o que as telas têm em comum: a etapa "Conta" (Google, ou nome e e-mail com código) e os pedaços da tela. */
window.PASSOS = (function () {
  var entrar = function (volta) { try { localStorage.setItem('c99.depoisEntrar', volta); localStorage.setItem('c99.depoisEntrarAte', String(Date.now() + 864e5)); } catch (_) {} };
  var foco = function (id) { setTimeout(function () { var el = document.getElementById(id); if (el) el.focus(); }, 60); };
  var P = {
    chip: function (l, on, f) { return { label: l, on: String(!!on), cls: 'chip' + (on ? ' is-on' : ''), pick: f }; },
    etapas: function (L, atual) {
      var i = L.indexOf(atual);
      return L.map(function (t, k) { return { t: t, cls: 'ps__i' + (k < i ? ' is-ok' : k === i ? ' is-on' : ''), cur: k === i ? 'step' : 'false', ok: k < i }; });
    },
    mini: function (t, titulo, sub) { return { on: true, ini: t ? t.ini : '', photo: (t && (t.mini || t.photo)) || '', hasPhoto: !!(t && t.photo), noPhoto: !(t && t.photo), t: titulo, s: sub }; },
    // já confirmou 18 anos nesta conta? Sem resposta do banco, a pergunta aparece
    adulto: function (S, set) {
      var C = window.CONTA; if (S.adPediu || !C || !C.session()) return; S.adPediu = true;
      C.db('GET', 'profiles?select=adult_confirmed_at&id=eq.' + encodeURIComponent((C.user() || {}).id || '')).then(function (r) { if (r.ok && r.data && r.data[0] && r.data[0].adult_confirmed_at) set({ adulto: true }); });
    },
    // o: { S, set, d, guarda, sub, volta (endereço para o Google devolver a pessoa), antes (o que guardar antes de sair), pronto }
    conta: function (o) {
      var C = window.CONTA, S = o.S, d = o.d, set = o.set, guarda = o.guarda, cod = S.sub === 'codigo';
      var pedir = function () {
        if (S.busy) return; var em = String(d.email || '').trim();
        if (!String(d.name || '').trim()) return set({ err: 'Escreva seu nome.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return set({ err: 'Confira o e-mail.' });
        if (!d.adult) return set({ err: 'Confirme que você tem 18 anos ou mais.' });
        set({ busy: true, err: '' });
        C.sendCode(em, String(d.name).trim()).then(function (r) {
          if (!r.ok) return set({ busy: false, err: r.offline ? 'Sem conexão. Tente de novo.' : (r.status === 429 ? 'Aguarde um minuto para pedir outro código.' : 'Não foi possível enviar o código. Confira o e-mail.') });
          set({ busy: false, sub: 'codigo', code: '', err: '' }); window.scrollTo(0, 0); foco('ct-cod');
        });
      };
      var conferir = function () {
        if (S.busy) return; if (String(S.code || '').length !== 6) return set({ err: 'O código tem 6 números.' });
        set({ busy: true, err: '' });
        C.verify(d.email, S.code).then(function (r) {
          if (!r.ok) return set({ busy: false, err: r.offline ? 'Sem conexão. Tente de novo.' : 'Código incorreto ou vencido.' });
          var fim = function () { S.busy = false; S.sub = ''; C.syncRoles(); o.pronto(); };
          // conta que já existia mantém o nome que tem
          C.db('GET', 'profiles?select=display_name&id=eq.' + encodeURIComponent((C.user() || {}).id || '')).then(function (q) { var n = q.ok && q.data && q.data[0] && q.data[0].display_name; if (q.ok && !n) return C.setName(String(d.name).trim()); }).then(fim, fim);
        });
      };
      return {
        titulo: cod ? 'Confirme seu e-mail' : 'Crie sua conta', sub: cod ? '' : o.sub, dados: !cod, cod: cod,
        google: function () { if (!d.adult) return set({ err: 'Confirme que você tem 18 anos ou mais.' }); o.antes(); entrar(o.volta); C.oauth('google', { flow: 'aluno', role: 'aluno' }); },
        login: function () { o.antes(); entrar(o.volta); GO('@onboarding', { flow: 'entrar' }); },
        nm: d.name || '', setNm: function (e) { guarda({ name: U.val(e) }); set({ err: '' }); }, em: d.email || '', setEm: function (e) { guarda({ email: U.val(e) }); set({ err: '' }); },
        code: S.code || '', setCode: function (e) { set({ code: String(U.val(e)).replace(/\D/g, '').slice(0, 6), err: '' }); }, trocar: function () { set({ sub: '', err: '' }); }, outro: pedir,
        go: cod ? conferir : pedir, botao: S.busy ? 'Aguarde…' : (cod ? o.confirmar : 'Continuar')
      };
    }
  };
  return P;
})();
