// Comprar um serviço pelo perfil, do começo ao fim, com o servidor simulado pelas mesmas regras do banco:
//  A) sem conta, plano mensal: plano → conta (código) → pagamento → volta do Stripe → respostas
//  B) com conta: pula a etapa da conta; aula avulsa; erros; cancelou no Stripe; quem não recebe pelo site não vende
import { linha, ehCatalogo } from './_banco.mjs';
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const FOTO = process.env.FOTOS || '';
let falhas = 0; const ok = (n, c, extra) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || extra == null ? '' : ' → ' + JSON.stringify(extra).slice(0, 400))); };
const O = (id, title, price_cents, unit, includes, i) => ({ id, title, price_cents, unit, includes, format: 'online', status: 'publicada', headline: !i, sort: i });
const OF = [O('OF1', 'Consultoria online', 18000, 'mes', 'Avaliação inicial\nTreino no aplicativo\nAjustes todo mês', 0), O('OF2', 'Aula avulsa', 9050, 'sessao', '60 minutos', 1)];
const lin = (slug, name, recebe) => { const l = linha({ slug, name, initials: 'JT', photo: null, specialty: 'Musculação', sports: ['musculacao'], city: { label: 'São Paulo, SP' }, formats: ['presencial', 'online'], imported: false, receivesRequests: true, headlineOffers: [] }, { pitch: 'Treino adultos.' }); l.offers = OF; l.regions = []; l.recebe = recebe; return l; };
const srv = { log: [], adult: {}, outcome: 'ok', compra: null, prep: [], leituras: 0 };
async function pessoa(logada, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: FOTO ? 2 : 1 });
  await ctx.route('https://checkout.stripe.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>Stripe</h1>' }));
  await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (route) => {
    const rq = route.request(), u = new URL(rq.url()), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    const j = (s, d) => route.fulfill({ status: s, headers: H, body: d == null ? '' : JSON.stringify(d) }); if (rq.method() === 'OPTIONS') return j(200);
    const body = rq.postData() ? JSON.parse(rq.postData()) : {}, path = u.pathname.replace('/rest/v1/', ''), eu = /Bearer tok-al/.test(rq.headers().authorization || '');
    if (path === '/auth/v1/otp') { srv.log.push('otp'); return j(200, {}); }
    if (path === '/auth/v1/verify') return body.token === '123456' ? j(200, { access_token: 'tok-al', refresh_token: 'r', user: { id: 'al', email: body.email } }) : j(403, { msg: 'invalid' });
    if (path === '/functions/v1/pagamentos') { srv.log.push('pagamentos ' + JSON.stringify(body)); return j(200, { ok: true, url: 'https://checkout.stripe.com/c/pay/x' }); }
    if (path === 'rpc/buy_offer') { srv.log.push('buy ' + body.p_offer); const o = OF.find((x) => x.id === body.p_offer); if (!eu) return j(401, {}); if (!srv.adult.al) return j(200, { outcome: 'menor_de_idade' }); return j(200, srv.outcome === 'ok' ? { outcome: 'ok', request: 'RQ1', amountCents: o.price_cents, fullCents: o.price_cents, slug: 'jb-teste' } : { outcome: srv.outcome }); }
    if (path === 'rpc/create_checkout') { srv.log.push('checkout ' + body.p_request); return j(200, { outcome: 'aguardando_pagamento', intent: 'INT1' }); }
    if (path === 'rpc/apply_coupon') return j(200, body.p_code === 'VERAO' ? { outcome: 'aplicado', code: 'VERAO', amountCents: 8050 } : { outcome: 'cupom_invalido' });
    if (path === 'rpc/my_purchase') { srv.leituras++; return j(200, srv.compra && srv.compra()); }
    if (/answer|prep/.test(path)) { srv.prep.push(body); return j(200, { outcome: 'ok' }); }
    if (path === 'trainers' && ehCatalogo(u)) return j(200, [lin('jb-teste', 'JB Teste', true), lin('caio-teste', 'Caio Teste', false)]);
    if (path === 'trainers' && /slug=eq/.test(u.search)) return j(200, [/caio/.test(u.search) ? lin('caio-teste', 'Caio Teste', false) : lin('jb-teste', 'JB Teste', true)]);
    if (path === 'profiles') { if (rq.method() === 'PATCH') { if (body.adult_confirmed_at) srv.adult.al = true; return j(204); } return j(200, [{ id: 'al', roles: ['aluno'], display_name: 'Ana Souza', adult_confirmed_at: srv.adult.al ? '2026-12-01' : null }]); }
    return j(200, []);
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(7000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) p.errs.push(m.text().slice(0, 200)); });
  await p.goto('http://localhost:5173/app', { waitUntil: 'load' });
  if (logada) { await p.evaluate(() => localStorage.setItem('c99.sessao', JSON.stringify({ access_token: 'tok-al', refresh_token: 'r', user: { id: 'al', email: 'ana@exemplo.com' } }))); await p.reload({ waitUntil: 'load' }); }
  await p.waitForFunction(() => window.REAL && window.REAL.has('jb-teste'), null, { timeout: 20000 });
  return p;
}
const txt = (p) => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
const bt = (p, nome, i) => p.locator('#app button:visible', { hasText: nome }).nth(i || 0).click();
const ve = async (p, re, ms) => { const fim = Date.now() + (ms || 7000); let t = ''; while (Date.now() < fim) { t = await txt(p); if (re.test(t)) return true; await p.waitForTimeout(120); } console.log('   tela:', t.slice(0, 600)); return false; };
const foto = async (p, n) => { if (FOTO) { await p.waitForTimeout(500); await p.screenshot({ path: FOTO + '/' + n + '.png', fullPage: true }); } };
const perfil = async (p, slug) => { await p.evaluate((s) => NAV.go('perfil', { id: s, rid: s }, null), slug); await ve(p, /60 minutos/); };
const volta = (p, h) => p.goto('http://localhost:5173/app' + h, { waitUntil: 'load' });
const pago = (o) => () => Object.assign({ status: 'pago', access: 'liberado', trainer: 'JB Teste', slug: 'jb-teste', description: 'Consultoria online', unit: 'mes', method: 'card', linkId: 'L1', prep: 'awaiting_client' }, o);

const a = await pessoa(false);
await perfil(a, 'caio-teste'); let t = await txt(a); ok('0 quem não recebe pelo site não mostra compra', !/Comprar/.test(t) && /Quero este/.test(t), t.slice(0, 400));
await perfil(a, 'jb-teste'); t = await txt(a); ok('A1 perfil: comprar é o principal e dúvida é a segunda opção', /Comprar plano/.test(t) && /Tirar uma dúvida/.test(t) && !/Quero este/.test(t), t.slice(0, 600)); await foto(a, '1-perfil');
await a.locator('article', { hasText: 'Consultoria online' }).locator('button', { hasText: 'Comprar plano' }).click();
ok('A2 etapa do plano', await ve(a, /Plano Conta Pagamento.*Confira seu plano.*Renova todo mês.*7 dias para desistir.*R\$ 180/i)); await foto(a, '2-plano');
ok('A2b uma barra só no celular', await a.evaluate(() => { const e = document.querySelector('.onb-tabbar'); return !e || getComputedStyle(e).display === 'none'; }));
await bt(a, /^Continuar$/); ok('A3 etapa da conta', await ve(a, /Crie sua conta/i)); ok('A3b idade no texto, sem caixinha', /você confirma que tem 18 anos ou mais e aceita os Termos/.test(await txt(a)) && !(await a.locator('#app [role=checkbox]').count())); await foto(a, '3-conta');
await a.fill('#ct-nm', 'Ana Souza'); await a.fill('#ct-em', 'ana@exemplo.com'); await bt(a, /^Continuar$/); await ve(a, /Confirme seu e-mail/i); await foto(a, '4-codigo');
await a.fill('#ct-cod', '000000'); await bt(a, 'Confirmar'); ok('A4 código errado não passa', await ve(a, /incorreto ou vencido/));
await a.fill('#ct-cod', '123456'); await bt(a, 'Confirmar'); ok('A5 revisão com o valor de hoje e o de depois', await ve(a, /Revise e pague.*Hoje R\$ 180,00 Depois, R\$ 180,00 por mês/i)); await foto(a, '5-pagar');
ok('A6 nada é criado antes de tocar em pagar', !srv.log.some((l) => /^buy/.test(l)));
await bt(a, 'Pagar R$'); await a.waitForURL(/checkout\.stripe\.com/); ok('A7b idade fica registrada', srv.adult.al === true); ok('A7 vai para o Stripe com o pedido certo', srv.log.includes('buy OF1') && srv.log.some((l) => /pagamentos.*INT1/.test(l)) && srv.log.includes('checkout RQ1'), srv.log);
srv.leituras = 0; srv.compra = () => srv.leituras < 2 ? pago({ status: 'aguardando_pagamento' })() : pago()();
await volta(a, '#publico-comprado-ORD1'); ok('A8 espera a confirmação', await ve(a, /Confirmando seu pagamento/i));
ok('A9 confirma e pergunta', await ve(a, /Plano comprado.*Seu objetivo.*Onde vai treinar/i, 9000)); await foto(a, '6-pronto');
await bt(a, 'Emagrecer'); await bt(a, 'Enviar para JB'); ok('A10 cobra o que falta', await ve(a, /Escolha uma opção em "Quantos dias/));
await bt(a, '3 dias'); await bt(a, 'Academia'); await bt(a, 'Enviar para JB'); ok('A11 respostas chegam', await ve(a, /Suas respostas chegaram/) && srv.prep.length === 3, srv.prep);

const c = await pessoa(true, { width: 1280, height: 900 }); srv.log.length = 0;
await perfil(c, 'jb-teste'); await c.locator('article', { hasText: 'Aula avulsa' }).locator('button', { hasText: /^Comprar$/ }).click();
ok('B1 com conta são só duas etapas', await ve(c, /Confira seu plano|Pagamento único/i) && !/Plano Conta Pagamento/.test(await txt(c))); await foto(c, '7-desktop');
await bt(c, /^Continuar$/); ok('B2 pagamento único, sem falar de mês', await ve(c, /Revise e pague/i) && !/por mês até/.test(await txt(c)));
await bt(c, 'Adicionar cupom'); await c.fill('#cp-cod', 'nada'); await bt(c, 'Usar'); ok('B3 cupom errado avisa', await ve(c, /Cupom não encontrado/));
await c.fill('#cp-cod', 'verao'); await bt(c, 'Usar'); ok('B4 cupom muda o total', await ve(c, /Cupom VERAO − R\$ 10,00.*Hoje R\$ 80,50.*Pagar R\$ 80,50/));
await bt(c, 'Pagar R$'); ok('B5 valor diferente do mostrado não cobra', await ve(c, /O valor desta compra mudou/) && !srv.log.some((l) => /^pagamentos/.test(l)));
srv.outcome = 'sem_vaga'; await bt(c, 'Pagar R$'); ok('B6 sem vaga não cobra', await ve(c, /sem vaga agora\. Nada foi cobrado/)); srv.outcome = 'ok';
await volta(c, '#publico-comprar-jb-teste'); ok('B7 cancelou no Stripe: volta para a compra', await ve(c, /Revise e pague/i));
srv.compra = () => null; await volta(c, '#publico-comprado-OUTRA'); await c.reload(); ok('B8 compra de outra pessoa não aparece', await ve(c, /Compra não encontrada/i));
srv.compra = pago({ access: 'bloqueado_capacidade' }); await volta(c, '#publico-comprado-ORD3'); await c.reload(); ok('B9 ficou sem vaga: explica o reembolso', await ve(c, /ficou sem vaga.*valor de volta/i));
ok('sem rolagem lateral no celular', await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
const errs = [...a.errs, ...c.errs]; ok('sem erro de script', !errs.length, errs);
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
