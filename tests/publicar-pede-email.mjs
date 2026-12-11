// Treinador que criou a conta com e-mail e senha ainda não confirmou o e-mail: ao publicar, o servidor recusa com
// "email_nao_confirmado", o app envia o código, a pessoa digita, o e-mail fica confirmado e a publicação segue.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const errs = []; let falhas = 0;
const ok = (nome, ...c) => { if (c.some((x) => !x)) falhas++; console.log(nome + ':', c.join(' ')); };
const UID = '44444444-4444-4444-8444-444444444444'; const srv = { verificado: false, status: 'rascunho', otp: 0, verify: [], marcou: 0 }; const reqs = [];
await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => {
  const q = r.request(), u = q.url().replace(/^https:\/\/[^/]+/, ''), body = q.postData() || ''; reqs.push(q.method() + ' ' + u.split('?')[0]);
  const j = (d, s) => r.fulfill({ status: s || 200, contentType: 'application/json', body: JSON.stringify(d) });
  if (/\/auth\/v1\/otp/.test(u)) { srv.otp++; return j({}); }
  if (/\/auth\/v1\/verify/.test(u)) { const d = JSON.parse(body); srv.verify.push(d.token); if (d.token !== '123456') return j({ msg: 'Token has expired or is invalid' }, 403); return j({ access_token: 'tok2', refresh_token: 'ref2', user: { id: UID, email: 'ju@x.com' } }); }
  if (/\/auth\/v1\/user/.test(u)) return j({ id: UID, email: 'ju@x.com', user_metadata: {}, factors: [] });
  if (/rpc\/mark_email_verified/.test(u)) { srv.marcou++; srv.verificado = true; return j({ verified: true }); }
  if (/rpc\/ensure_city/.test(u)) return j(7);
  if (/\/rest\/v1\/rpc\//.test(u)) return j(null);
  if (/\/rest\/v1\/profiles/.test(u)) return j([{ id: UID, roles: ['treinador'], display_name: 'Juliana Teste' }]);
  if (/\/rest\/v1\/trainers/.test(u) && q.method() === 'PATCH' && /"status":"publicado"/.test(body)) {
    if (!srv.verificado) return j({ code: '42501', message: 'email_nao_confirmado', hint: 'confirme o e-mail para publicar' }, 403);
    srv.status = 'publicado'; return j([]); }
  if (/\/rest\/v1\/trainers/.test(u) && q.method() === 'GET') return j([{ id: 't9', slug: 'juliana-teste', name: 'Juliana Teste', status: srv.status, formats: ['online'], languages: ['pt'], city_id: 7 }]);
  if (/\/rest\/v1\/trainers/.test(u)) return j([{ id: 't9', slug: 'juliana-teste' }], q.method() === 'POST' ? 201 : 200);
  return j([]);
});
await ctx.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const txt = () => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
const press = (re) => p.evaluate((s) => { const r = new RegExp(s); const el = [...document.querySelectorAll('#app button')].find((x) => r.test(x.textContent.trim()) && x.offsetParent); if (el) el.click(); return !!el; }, re.source);
await p.goto('http://localhost:5173/', { waitUntil: 'load' }); await p.waitForTimeout(500);
await p.evaluate((id) => { localStorage.setItem('c99.sessao', JSON.stringify({ access_token: 't', refresh_token: 'r', user: { id: id, email: 'ju@x.com' } })); localStorage.setItem('c99.papeis', '["treinador"]');
  const C = PAGES.onboarding.Comp; STORE.saveOnb(Object.assign(C.prototype.base.call(C.prototype, 'treinador', ''), { name: 'Juliana Teste', email: 'ju@x.com', sports: { musculacao: true }, city: 'São Paulo, SP', pres: false, onl: true, dadosSaved: true, conta: true, real: true, step: 'hoje', scn: '' })); }, UID);
await p.goto('http://localhost:5173/app#onboarding-treinador', { waitUntil: 'load' }); await p.waitForTimeout(4000);
let t = await txt(); ok('1 painel avisa que falta publicar', /ainda não aparece para alunos/.test(t), /Revisar e publicar/.test(t));
await press(/^Revisar e publicar/); await p.waitForTimeout(900); ok('  tela de publicação', /Publicar perfil/.test(await txt()));
await press(/^Publicar perfil/); await p.waitForTimeout(2500); t = await txt();
ok('2 servidor recusa por e-mail não confirmado e o app envia o código', srv.otp === 1, /confirme seu e-mail/i.test(t) && /ju@x\.com/.test(t), !!(await p.$('#app input')), srv.status === 'rascunho');
const campo = await p.evaluate(() => { const i = [...document.querySelectorAll('#app input')].find((x) => x.offsetParent); return i ? (i.id || i.getAttribute('autocomplete') || i.type) : ''; });
const digita = async (c) => { const i = await p.$('#app input:visible'); await i.fill(c); await p.waitForTimeout(200); await i.press('Enter'); await p.waitForTimeout(2200); };
await digita('000000'); t = await txt();
ok('3 código errado não confirma', srv.verify[0] === '000000', !srv.verificado, !/Agora é só publicar/.test(t), campo);
await digita('123456'); t = await txt();
ok('4 código certo confirma o e-mail e volta para publicar', srv.verify[1] === '123456', srv.marcou === 1, /E-mail confirmado\. Agora é só publicar/.test(t), /Publicar perfil/.test(t));
await press(/^Publicar perfil/); await p.waitForTimeout(3000); t = await txt();
ok('5 publica', srv.status === 'publicado', /publicado|no ar/i.test(t), !/email_nao_confirmado|O servidor não publicou/.test(t));
if (falhas) console.log('tela final:', t.slice(0, 400), '\n', reqs.slice(-14).join('\n'));
console.log('errs', errs); await b.close(); if (falhas) process.exitCode = 1;
