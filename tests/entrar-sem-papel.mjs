// Quem entra e ainda não escolheu se é aluno ou treinador (caso de quem entra com Google pela tela "Entrar") escolhe
// logo depois de entrar; o cadastro de treinador começa vazio (sem cidade nem modalidade de exemplo); quem já está com a
// conta aberta não vê "criar conta" de novo; e o rascunho que ficou no aparelho é gravado no servidor ao entrar.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const errs = []; let falhas = 0;
const ok = (nome, ...c) => { if (c.some((x) => !x)) falhas++; console.log(nome + ':', c.join(' ')); };
const UID = '22222222-2222-4222-8222-222222222222';
const novo = async (papeis, temPerfil) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const reqs = []; const est = { roles: papeis.slice() };
  await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => {
    const q = r.request(), u = q.url().replace(/^https:\/\/[^/]+/, ''), body = q.postData() || ''; reqs.push([q.method(), u, body]);
    const j = (d, s) => r.fulfill({ status: s || 200, contentType: 'application/json', body: JSON.stringify(d) });
    if (/\/auth\/v1\/token/.test(u)) return j({ access_token: 'tok', refresh_token: 'ref', user: { id: UID, email: 'p@x.com', user_metadata: {} } });
    if (/\/auth\/v1\/user/.test(u)) return j({ id: UID, email: 'p@x.com', user_metadata: {}, factors: [] });
    if (/\/rest\/v1\/profiles/.test(u) && q.method() === 'PATCH') { const d = JSON.parse(body || '{}'); if (d.roles) est.roles = d.roles; return j([]); }
    if (/\/rest\/v1\/profiles/.test(u)) return j([{ id: UID, roles: est.roles, display_name: 'Paulo' }]);
    if (/rpc\/ensure_city/.test(u)) return j(7);
    if (/\/rest\/v1\/rpc\//.test(u)) return j(null);
    if (/\/rest\/v1\/trainers/.test(u) && q.method() === 'GET') return j(temPerfil ? [{ id: 't1', slug: 'paulo', name: 'Paulo', formats: ['online'], languages: ['pt'], status: 'rascunho' }] : []);
    if (/\/rest\/v1\/trainers/.test(u) && q.method() === 'POST') return j([{ id: 't1', slug: 'paulo' }], 201);
    return j([]);
  });
  await ctx.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  const txt = () => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
  const clicar = (re) => p.evaluate((s) => { const r = new RegExp(s, 'i'); const el = [...document.querySelectorAll('#app button')].find((x) => r.test(x.textContent.trim()) && x.offsetParent); if (el) el.click(); return !!el; }, re.source);
  const entrar = async () => { await p.goto('http://localhost:5173/app#onboarding-entrar', { waitUntil: 'load' }); await p.waitForTimeout(3500); await p.fill('#onb-email', 'p@x.com'); await p.fill('#onb-senha', 'senha-forte-123'); await p.focus('#onb-senha'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); };
  return { ctx, p, reqs, est, txt, clicar, entrar };
};

// 1. entra sem papel: escolhe como quer usar, com os Termos, e vira treinador com o cadastro vazio
let s = await novo([], false); await s.entrar(); let t = await s.txt();
ok('1 depois de entrar, pergunta como quer usar', /Como você quer usar o 99Coach/i.test(t), !/Você entrou/.test(t), /Tenho 18 anos ou mais/.test(t), !/Já tem conta/.test(t));
await s.clicar(/^Continuar/); await s.p.waitForTimeout(300); ok('  sem escolher, avisa', /Escolha uma opção para continuar/.test(await s.txt()));
await s.p.evaluate(() => { const x = [...document.querySelectorAll('#app [role=radio]')].find((y) => /Sou treinador/i.test(y.textContent)); if (x) x.click(); }); await s.p.waitForTimeout(300);
await s.clicar(/^Continuar/); await s.p.waitForTimeout(300); ok('  sem aceitar os Termos, avisa', /confirme que tem 18 anos ou mais e aceite os Termos/.test(await s.txt()));
await s.p.evaluate(() => document.querySelector('#app [role=checkbox]').click()); await s.p.waitForTimeout(200); await s.clicar(/^Continuar/); await s.p.waitForTimeout(2000); t = await s.txt();
const st1 = await s.p.evaluate(() => { const x = window.__onbState || {}; return { step: x.step, flow: x.flow, city: x.city, mods: Object.keys(x.sports || {}).filter((k) => x.sports[k]).length, onl: x.onl }; });
ok('  papel gravado e cadastro de treinador aberto', s.est.roles.join() === 'treinador', s.reqs.some((x) => x[0] === 'PATCH' && /adult_confirmed_at/.test(x[2])), st1.step === 'dados' && st1.flow === 'treinador');
ok('  cadastro começa vazio (sem Londrina, sem modalidade marcada)', st1.city === '', st1.mods === 0, st1.onl === false, !/Londrina/.test(t));
await s.ctx.close();

// 2. entra sem papel e escolhe treinar: papel de aluno e segue
s = await novo([], false); await s.entrar();
await s.p.evaluate(() => { const x = [...document.querySelectorAll('#app [role=radio]')].find((y) => /Quero treinar/i.test(y.textContent)); if (x) x.click(); document.querySelector('#app [role=checkbox]').click(); }); await s.p.waitForTimeout(300);
await s.clicar(/^Continuar/); await s.p.waitForTimeout(2000);
ok('2 quem quer treinar vira aluno', s.est.roles.join() === 'aluno', !/Como você quer usar/i.test(await s.txt()));
await s.ctx.close();

// 3. quem já tem papel entra direto, como antes
s = await novo(['aluno'], false); await s.entrar(); t = await s.txt();
ok('3 quem já tem papel não vê a pergunta', /Você entrou/.test(t), !/Como você quer usar/i.test(t));
await s.ctx.close();

// 4. conta aberta, sem papel, abre o cadastro de treinador: não vê "criar conta" de novo
s = await novo([], false);
await s.p.goto('http://localhost:5173/', { waitUntil: 'load' }); await s.p.waitForTimeout(500);
await s.p.evaluate((id) => { localStorage.setItem('c99.sessao', JSON.stringify({ access_token: 't', refresh_token: 'r', user: { id: id, email: 'p@x.com' } })); localStorage.setItem('c99.papeis', '[]'); }, UID);
await s.p.goto('http://localhost:5173/app#onboarding-treinador', { waitUntil: 'load' }); await s.p.waitForTimeout(4000); t = await s.txt();
ok('4 conta aberta não pede para criar conta de novo', /Como você quer usar o 99Coach/i.test(t), !/Crie sua conta de treinador/.test(t), await s.p.evaluate(() => { const x = document.querySelector('#app [role=radio][aria-checked="true"]'); return !!x && /Sou treinador/i.test(x.textContent); }));
await s.ctx.close();

// 5. escolher "Sou treinador" a partir da tela Entrar (sem conta): o cadastro não herda cidade nem modalidade de exemplo
s = await novo([], false);
await s.p.goto('http://localhost:5173/app#onboarding-entrar', { waitUntil: 'load' }); await s.p.waitForTimeout(3500);
await s.p.evaluate(() => { const C = PAGES.onboarding.Comp; const x = Object.assign(C.prototype.base.call(C.prototype, 'entrar', ''), { step: 'escolha', intent: 'treinador' }); STORE.saveOnb(x); NAV.go('onboarding', { flow: 'entrar' }, null); }); await s.p.waitForTimeout(1200);
await s.clicar(/^Continuar/); await s.p.waitForTimeout(800);
const st5 = await s.p.evaluate(() => { const x = window.__onbState || {}; return { step: x.step, flow: x.flow, city: x.city, mods: Object.keys(x.sports || {}).filter((k) => x.sports[k]).length }; });
ok('5 "Sou treinador" pela tela Entrar começa vazio', st5.step === 'conta' && st5.flow === 'treinador', st5.city === '', st5.mods === 0);
await s.ctx.close();

// 6. rascunho de treinador que ficou no aparelho e o servidor não tem: é gravado ao entrar
s = await novo(['treinador'], false);
await s.p.goto('http://localhost:5173/', { waitUntil: 'load' }); await s.p.waitForTimeout(500);
await s.p.evaluate(() => { const C = PAGES.onboarding.Comp; STORE.saveOnb(Object.assign(C.prototype.base.call(C.prototype, 'treinador', ''), { name: 'Paulo', sports: { musculacao: true }, city: 'São Paulo, SP', pres: true, onl: true, dadosSaved: true, step: 'sec', sec: 'foto', scn: '' })); });
await s.entrar();
const post = s.reqs.find((x) => /\/rest\/v1\/trainers/.test(x[1]) && x[0] === 'POST');
ok('6 rascunho do aparelho vai para o servidor ao entrar', !!post, !!post && /"name":"Paulo"/.test(post[2]) && /"country":"BR"/.test(post[2]));
await s.ctx.close();

console.log('errs', errs); await b.close(); if (falhas) process.exitCode = 1;
