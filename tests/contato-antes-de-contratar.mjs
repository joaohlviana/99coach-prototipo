// Contato antes de contratar, do começo ao fim, com o servidor simulado pelas mesmas regras do banco:
//  A) treinador sem serviço: escreve sem conta → código → envia → treinador responde e propõe → aluno aceita → vínculo
//  B) treinador com serviço: "Quero este" → já com conta → "Quero começar" → treinador confirma; e "Sem vaga agora"
import { linha, ehCatalogo } from './_banco.mjs';
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const FOTO = process.env.FOTOS || '';
let falhas = 0; const ok = (n, c, extra) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || extra == null ? '' : ' → ' + JSON.stringify(extra).slice(0, 400))); };
const T = (slug, name, offers) => ({ base: { slug, name, initials: 'XX', photo: null, specialty: 'Musculação', sports: ['musculacao'], city: { label: 'São Paulo, SP' }, formats: ['presencial', 'online'], imported: false, receivesRequests: true, headlineOffers: [] }, offers });
const SEM = T('walner-teste', 'Walner Teste', []), COM = T('jb-teste', 'JB Teste', [{ id: 'OF1', title: 'Consultoria online', price_cents: 15000, unit: 'mes', format: 'online', includes: 'Treino semanal, análise de vídeo e ajustes conforme a sua evolução ao longo do mês, com suporte pelo aplicativo e uma chamada de vídeo por mês para revisar o plano inteiro.' }, { id: 'OF2', title: 'Aula avulsa', price_cents: 9050, unit: 'sessao', format: 'presencial', includes: '60 minutos' }]);
const DONO = { 'walner-teste': 'tr1', 'jb-teste': 'tr2' }, NOME = { al: 'Ana Souza', tr1: 'Walner Teste', tr2: 'JB Teste' };
const srv = { cs: [], links: [], log: [], adult: {}, nomes: Object.assign({}, NOME), n: 0 };
const side = (c, u) => c.al === u ? 'aluno' : DONO[c.slug] === u ? 'treinador' : null;
const js = (c, u) => { const s = side(c, u), m = c.ms[c.ms.length - 1], o = c.offer && COM.offers.find((x) => x.id === c.offer); return { id: c.id, mine: s, status: c.status, closeReason: c.why || null, ready: !!c.ready, linkId: c.link || null, who: s === 'aluno' ? NOME[DONO[c.slug]] : srv.nomes[c.al], photo: null, slug: c.slug, offer: o ? { title: o.title, price_cents: o.price_cents, unit: o.unit, includes: o.includes } : null, blocked: !!c.blk, blockedByMe: c.blk === u, createdAt: c.at, lastAt: m.at, last: m.body.slice(0, 120), lastSide: m.side, lastKind: m.kind, unread: c.ms.filter((x) => x.side !== s && !x.read).length }; };
const get = (c, u) => { const s = side(c, u); c.ms.forEach((m) => { if (m.side !== s) m.read = true; }); return Object.assign(js(c, u), { messages: c.ms.map((m) => ({ ...m })) }); };
const add = (c, u, kind, body, proposal, cid) => { if (c.ms.some((m) => m.cid === cid)) return; c.ms.push({ id: 'm' + (++srv.n), side: side(c, u), kind, body, proposal: proposal || null, at: new Date().toISOString(), read: false, cid }); };
const inicia = (c) => { c.status = 'iniciado'; c.link = 'L' + c.id; srv.links.push({ id: c.link, status: 'ativo', origin: 'pedido', prep: 'awaiting_client', answers: {}, created_at: new Date().toISOString(), student_id: c.al, trainers: { slug: c.slug, name: NOME[DONO[c.slug]], user_id: DONO[c.slug] }, workouts: [] }); return { outcome: 'vinculo_ativo', linkId: c.link, changed: true }; };
function rpc(fn, a, u) {
  const E = (m) => [400, { message: m }]; if (!u) return [401, { message: 'Entre para continuar.' }];
  if (fn === 'contacts_list') return [200, srv.cs.filter((c) => side(c, u)).map((c) => js(c, u))];
  if (fn === 'contact_open') { if (!srv.adult[u]) return E('A 99Coach atende só maiores de 18 anos.'); let c = srv.cs.find((x) => x.slug === a.p_slug && x.al === u && x.status === 'aberto'), novo = !c; if (!c) srv.cs.push(c = { id: 'C' + (srv.cs.length + 1), slug: a.p_slug, al: u, status: 'aberto', at: new Date().toISOString(), ms: [] }); if (a.p_offer) c.offer = a.p_offer; add(c, u, 'texto', a.p_body, null, a.p_client_id); return [200, { outcome: novo ? 'novo' : 'continua', contactId: c.id, emailOn: true }]; }
  const c = srv.cs.find((x) => x.id === a.p_contact); if (!c || !side(c, u)) return E('Conversa não encontrada.'); const s = side(c, u);
  if (fn === 'contact_get') return [200, get(c, u)]; if (fn === 'contact_report') return [200, { report: 'r1' }]; if (fn === 'contact_block') { c.blk = a.p_block ? u : null; return [200, {}]; }
  if (c.blk) return E('Conversa bloqueada.'); if (c.status !== 'aberto') return E('Esta conversa já foi encerrada.');
  if (fn === 'contact_send') { if (a.p_proposal) { if (s !== 'treinador') return E('Só o treinador envia proposta.'); c.ready = false; } add(c, u, a.p_proposal ? 'proposta' : 'texto', a.p_body || a.p_proposal.title, a.p_proposal, a.p_client_id); return [200, get(c, u)]; }
  if (fn === 'contact_ready') { c.ready = true; add(c, u, 'texto', a.p_body, null, a.p_client_id); return [200, get(c, u)]; }
  if (fn === 'contact_close') { if (a.p_reason === 'sem_vaga') add(c, u, 'texto', 'Obrigado pelo contato! No momento estou sem vaga para novos alunos.', null, a.p_client_id); c.status = 'encerrado'; c.why = a.p_reason; return [200, {}]; }
  if (fn === 'contact_start') { const p = c.ms.filter((m) => m.kind === 'proposta').pop(); if (s === 'aluno' && (!p || p.id !== a.p_message)) return E('Esta proposta mudou. Confira a mais recente.'); if (s === 'treinador' && !c.ready) return E('A pessoa ainda não confirmou que quer começar.'); return [200, inicia(c)]; }
  return [200, null];
}
const lin = (t) => { const l = linha(t.base, { pitch: 'Treino adultos que querem voltar a se exercitar.' }); l.offers = t.offers.map((o, i) => Object.assign({ status: 'publicada', headline: !i, sort: i }, o)); l.regions = []; return l; };
async function pessoa(uid, papel, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, deviceScaleFactor: FOTO ? 2 : 1 });
  const quem = (rq) => { const m = /Bearer tok-(\w+)/.exec(rq.headers().authorization || ''); return m && m[1]; };
  await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (route) => {
    const rq = route.request(), u = new URL(rq.url()), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
    const j = (s, d) => route.fulfill({ status: s, headers: H, body: d == null ? '' : JSON.stringify(d) }); if (rq.method() === 'OPTIONS') return j(200);
    const body = rq.postData() ? JSON.parse(rq.postData()) : {}, path = u.pathname.replace('/rest/v1/', ''), eu = quem(rq);
    if (path === '/auth/v1/otp') { srv.log.push('otp ' + body.email); return j(200, {}); }
    if (path === '/auth/v1/verify') return body.token === '123456' ? j(200, { access_token: 'tok-al', refresh_token: 'r', user: { id: 'al', email: body.email } }) : j(403, { msg: 'Token has expired or is invalid' });
    if (/^rpc\/contact/.test(path)) { srv.log.push(eu + ' ' + path); const [s, d] = rpc(path.slice(4), body, eu); return j(s, d); }
    if (path === 'trainers' && ehCatalogo(u)) return j(200, [lin(SEM), lin(COM)]);
    if (path === 'trainers') return j(200, papel === 'treinador' ? [{ id: 'T1', slug: Object.keys(DONO).find((k) => DONO[k] === uid), name: NOME[uid], status: 'publicado', offers: [] }] : []);
    if (path === 'profiles') { if (rq.method() === 'PATCH') { if (body.adult_confirmed_at) srv.adult[eu] = true; if (body.display_name) srv.nomes[eu] = body.display_name; return j(204); } return j(200, /id=in/.test(u.search) ? Object.keys(srv.nomes).map((i) => ({ id: i, display_name: srv.nomes[i] })) : [{ id: eu, roles: [papel || 'aluno'], display_name: papel ? srv.nomes[eu] : '' }]); }
    if (path === 'links') return j(200, srv.links.filter((l) => l.student_id === eu || l.trainers.user_id === eu));
    return j(200, []);
  });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.errs = []; p.on('pageerror', (e) => /Transition was skipped/.test(e.message) || p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) p.errs.push(m.text().slice(0, 200)); });
  await p.goto('http://localhost:5173/app', { waitUntil: 'load' });
  if (papel) { await p.evaluate(([u, w, n]) => { localStorage.setItem('c99.sessao', JSON.stringify({ access_token: 'tok-' + u, refresh_token: 'r', user: { id: u, email: u + '@x.com' } })); const C = PAGES.onboarding.Comp; STORE.saveOnb(Object.assign(C.prototype.base.call(C.prototype, w, ''), { name: n, dadosSaved: true, conta: true, step: w === 'treinador' ? 'hoje' : 'pronto', scn: '' })); }, [uid, papel, NOME[uid]]); await p.reload({ waitUntil: 'load' }); }
  await p.waitForFunction(() => window.REAL && window.REAL.has && window.REAL.has('jb-teste'), null, { timeout: 20000 });
  return p;
}
const txt = (p) => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
const bt = (p, nome, i) => p.locator('#app button:visible', { hasText: nome }).nth(i || 0).click();
const ve = async (p, re, ms) => { const fim = Date.now() + (ms || 6000); let t = ''; while (Date.now() < fim) { t = await txt(p); if (re.test(t)) return true; await p.waitForTimeout(120); } console.log('   tela:', t.slice(0, 700)); return false; };
const foto = async (p, n) => { if (FOTO) { await p.waitForTimeout(500); await p.screenshot({ path: FOTO + '/' + n + '.png', fullPage: true }); } };
const perfil = async (p, slug) => { await p.evaluate((s) => NAV.go('perfil', { id: s, rid: s }, null), slug); await p.waitForFunction(() => document.querySelector('.vfp h1') && /Quero este|Entrar em contato/.test(document.querySelector('.vfp').innerText), null, { timeout: 8000 }); };

// ---------- A ----------
const al = await pessoa('al', '', { width: 390, height: 844 });
await perfil(al, 'walner-teste');
let t = await txt(al); ok('A1 perfil sem serviço: contato, sem "Pedir acompanhamento"', /Entrar em contato/.test(t) && !/Pedir acompanhamento/.test(t), t.slice(0, 500));
await bt(al, /Entrar em contato/); ok('A2 abre a mensagem, vazia', await ve(al, /FALE COM WALNER|Fale com Walner/) && await al.inputValue('#ct-msg') === '');
await foto(al, 'a2-escrever');
await bt(al, /^Continuar$/); ok('A3 não envia vazio', await ve(al, /Escreva sua mensagem ou marque/));
await bt(al, 'Emagrecer'); await bt(al, 'Online'); await al.fill('#ct-msg', 'Tenho 1 hora por dia. Dá certo?');
await bt(al, /^Continuar$/); ok('A4 a conta vem em outra etapa, sem a mensagem embaixo', await ve(al, /Crie sua conta/i) && !(await al.locator('#ct-msg').count()));
await al.locator('.ps-top button[aria-label="Voltar"]').click(); ok('A5 voltar mantém a mensagem', await ve(al, /Fale com Walner/i) && await al.inputValue('#ct-msg') === 'Tenho 1 hora por dia. Dá certo?'); await bt(al, /^Continuar$/); await ve(al, /Crie sua conta/i);
await foto(al, 'a5-conta');
await al.fill('#ct-nm', 'Ana Souza'); await al.fill('#ct-em', 'ana@exemplo.com'); await bt(al, /^Continuar$/); ok('A5b pede 18 anos', await ve(al, /Confirme que você tem 18 anos/)); await bt(al, 'Tenho 18 anos'); await bt(al, /^Continuar$/); ok('A6 código pedido', await ve(al, /Enviamos um código/) && srv.log.includes('otp ana@exemplo.com'));
await al.fill('#ct-cod', '000000'); await bt(al, 'Enviar mensagem'); ok('A7 código errado avisa e nada é enviado', await ve(al, /incorreto ou vencido/) && !srv.cs.length);
await al.fill('#ct-cod', '123456'); await bt(al, 'Enviar mensagem'); ok('A8 mensagem enviada', await ve(al, /mensagem enviada/i) && srv.cs.length === 1 && srv.cs[0].ms.length === 1, srv.log);
ok('A9 opções e texto chegam juntos', srv.cs[0] && srv.cs[0].ms[0].body === 'Objetivo: Emagrecer · Formato: Online\n\nTenho 1 hora por dia. Dá certo?', srv.cs[0] && srv.cs[0].ms[0].body);
await foto(al, 'a8-enviada');
const t1 = await pessoa('tr1', 'treinador');
await t1.evaluate(() => GO('CONT02')); ok('A10 treinador vê o contato', await ve(t1, /Ana Souza.*Quer saber mais.*Responder/i)); await foto(t1, 'a10-contatos');
await bt(t1, 'Ana Souza'); ok('A11 abre a conversa', await ve(t1, /Tenho 1 hora por dia/)); ok('A12 sem início antes do sim', !(await t1.locator('#app button:visible', { hasText: 'Confirmar' }).count()));
await t1.fill('#cv-txt', 'Dá sim! Te mando uma proposta.'); await bt(t1, /^Enviar$/); await t1.waitForFunction(() => document.querySelectorAll('.ct-m').length === 2); ok('A13 resposta enviada e campo limpo', await t1.inputValue('#cv-txt') === '', await t1.inputValue('#cv-txt'));
await bt(t1, 'Enviar proposta'); await bt(t1, 'Enviar proposta', 0); ok('A14 proposta sem dados avisa', await ve(t1, /Dê um nome à proposta/));
await t1.fill('#cv-ft', 'Treino em casa'); await t1.fill('#cv-fd', '4 treinos por semana'); await t1.fill('#cv-fp', '1.180,50'); await foto(t1, 'a14-proposta'); await bt(t1, 'Enviar proposta');
ok('A15 valor com ponto e vírgula certo', await ve(t1, /R\$ 1\.180,50 \/ mês/) && srv.cs[0].ms[2].proposal.price_cents === 118050, srv.cs[0].ms[2]);
await bt(al, 'Ver conversa'); ok('A16 aluno vê a proposta', await ve(al, /Treino em casa.*Aceitar e começar/)); await foto(al, 'a16-aceitar');
await bt(al, 'Aceitar e começar'); await ve(al, /Começar com Walner/); await foto(al, 'a16b-confirma'); await al.locator('.has-sheet button:visible', { hasText: 'Aceitar e começar' }).last().click();
ok('A17 acompanhamento iniciado', await ve(al, /O acompanhamento começou/) && srv.links.length === 1); await foto(al, 'a17-comecou');
await bt(al, 'Abrir meu acompanhamento'); await al.waitForTimeout(900); ok('A18 abre a área do aluno', !/O acompanhamento começou/.test(await txt(al)));

// ---------- B ----------
srv.links.length = 0; srv.cs.length = 0;
const a2 = await pessoa('al', 'aluno'); await perfil(a2, 'jb-teste');
// a descrição dos serviços chega logo depois do resto da página
await a2.waitForFunction(() => /60 minutos/.test(document.getElementById('app').innerText), null, { timeout: 8000 }).catch(() => {}); t = await txt(a2);
ok('B1 serviços com descrição, preço e botão', /Consultoria online/.test(t) && /R\$ 150/.test(t) && /R\$ 90,50/.test(t) && /60 minutos/.test(t) && /Quero este/.test(t), t.slice(0, 900));
await a2.locator('article', { hasText: 'Consultoria online' }).locator('button', { hasText: 'Quero este' }).click(); ok('B2 abre com o serviço escolhido', await ve(a2, /Consultoria online R\$ 150 \/ mês · com JB/)); await foto(a2, 'b2-escrever');
await bt(a2, 'Este mês'); await bt(a2, 'Tenho 18 anos'); await bt(a2, 'Enviar mensagem'); ok('B3 envia sem pedir conta de novo', await ve(a2, /mensagem enviada/i) && srv.cs[0].offer === 'OF1' && srv.cs[0].ms[0].body === 'Início: Este mês', srv.cs[0]);
await bt(a2, 'Ver conversa'); await ve(a2, /Quero começar/); await foto(a2, 'b4-conversa'); await bt(a2, 'Quero começar'); await a2.waitForTimeout(300); await a2.locator('.has-sheet button:visible', { hasText: 'Quero começar' }).last().click(); ok('B4 aluno quer começar', await ve(a2, /Falta a confirmação/) && srv.cs[0].ready);
const t2 = await pessoa('tr2', 'treinador', { width: 390, height: 844 }); await t2.evaluate(() => GO('CONT02')); ok('B5 lista mostra o serviço e "Quer começar"', await ve(t2, /Consultoria online · R\$ 150 \/ mês(?:.*)Quer começar 2/i)); await foto(t2, 'b5-contatos');
await bt(t2, 'Ana Souza'); await ve(t2, /quer começar/); await foto(t2, 'b6-treinador'); await bt(t2, 'Confirmar início'); await t2.waitForTimeout(300); await t2.locator('.has-sheet button:visible', { hasText: 'Confirmar início' }).last().click(); ok('B6 treinador confirma e começa', await ve(t2, /O acompanhamento começou/) && srv.links.length === 1);
// segundo contato: confirmar o serviço vira proposta; sem vaga encerra
srv.links.length = 0; srv.cs = [{ id: 'C9', slug: 'jb-teste', al: 'al', offer: 'OF2', status: 'aberto', at: new Date().toISOString(), ms: [{ id: 'm90', side: 'aluno', kind: 'texto', body: 'Oi!', at: new Date().toISOString(), cid: 'x' }] }];
await t2.evaluate(() => GO('CONT03', { id: 'C9' })); await ve(t2, /Oi!/); await bt(t2, 'Confirmar este serviço'); await t2.waitForTimeout(300); await bt(t2, 'Enviar confirmação'); ok('B7 confirmar sem o sim da pessoa vira proposta', await ve(t2, /Proposta Aula avulsa R\$ 90,50 \/ sessão/) && srv.cs[0].status === 'aberto' && !srv.links.length);
await bt(t2, 'Sem vaga agora'); await t2.waitForTimeout(300); await bt(t2, 'Avisar e encerrar'); ok('B8 sem vaga avisa e encerra', await ve(t2, /Você avisou que está sem vaga/) && srv.cs[0].status === 'encerrado');
await a2.evaluate(() => GO('CONT03', { id: 'C9' })); ok('B9 aluno é levado a outros treinadores', await ve(a2, /JB está sem vaga agora Ver outros treinadores/)); await foto(a2, 'b9-semvaga');
await a2.evaluate(() => GO('CONT03', { id: 'nao-existe' })); ok('B10 conversa de outra pessoa não abre', await ve(a2, /Conversa não encontrada/));
await a2.evaluate(() => { location.hash = '#publico-pedir-walner-teste'; }); ok('B11 link antigo de pedido abre o contato', await ve(a2, /FALE COM WALNER/i));
await perfil(a2, 'jb-teste'); await a2.locator('.vfp-side button', { hasText: 'Entrar em contato' }).click(); ok('B12 escrever de novo ao mesmo treinador começa do zero', await ve(a2, /FALE COM JB/i) && await a2.inputValue('#ct-msg') === '');
await a2.setViewportSize({ width: 390, height: 844 }); ok('celular: tela de contato sem a barra de baixo', await a2.evaluate(() => !document.querySelector('.onb-tabbar') || getComputedStyle(document.querySelector('.onb-tabbar')).display === 'none')); await a2.setViewportSize({ width: 1280, height: 900 });
const larg = await Promise.all([al, t2].map((p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))); ok('sem rolagem lateral no celular', larg.every(Boolean), larg);
const errs = [al, t1, a2, t2].flatMap((p) => p.errs); ok('sem erro de script', !errs.length, errs);
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
