// Quem abre o painel da administração sem estar logado e clica em Entrar volta para o painel depois do login,
// e vê o painel para leitura; o app autenticador só é pedido nas filas de pedidos (onde se decide).
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const errs = []; let falhas = 0;
const ok = (nome, ...c) => { if (c.some((x) => !x)) falhas++; console.log(nome + ':', c.join(' ')); };
const UID = '33333333-3333-4333-8333-333333333333';
await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => {
  const q = r.request(), u = q.url().replace(/^https:\/\/[^/]+/, '');
  const j = (d) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
  if (/\/auth\/v1\/token/.test(u)) return j({ access_token: 'tok', refresh_token: 'ref', user: { id: UID, email: 'equipe@x.com', user_metadata: {} } });
  if (/\/auth\/v1\/user/.test(u)) return j({ id: UID, email: 'equipe@x.com', user_metadata: {}, factors: [] });
  if (/\/auth\/v1\/factors/.test(u) && q.method() === 'POST') return j({ id: 'f1', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ffffff"/><rect x="2" y="2" width="3" height="3" fill="#000000"/></svg>', secret: 'ABCDEF', uri: 'otpauth://totp/x' } });
  if (/\/auth\/v1\/factors/.test(u)) return j([]);
  if (/rpc\/is_admin/.test(u)) return j(true);
  if (/\/rest\/v1\/profiles/.test(u)) return j([{ id: UID, roles: ['aluno'], display_name: 'Equipe' }]);
  if (/\/rest\/v1\/rpc\//.test(u)) return j(null);
  return j([]);
});
await ctx.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const txt = () => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
await p.goto('http://localhost:5173/app#publico-admin', { waitUntil: 'load' }); await p.waitForTimeout(4000);
let t = await txt(); ok('1 sem login, o painel pede para entrar', /Administração/i.test(t), /Entrar/.test(t), !/app autenticador/i.test(t));
await p.evaluate(() => { const x = [...document.querySelectorAll('#app button')].find((y) => /^Entrar$/.test(y.textContent.trim()) && y.offsetParent); x.click(); }); await p.waitForTimeout(1500);
await p.fill('#onb-email', 'equipe@x.com'); await p.fill('#onb-senha', 'senha-forte-123'); await p.focus('#onb-senha'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
t = await txt();
ok('2 depois de entrar, volta para o painel', /publico-admin/.test(p.url()), /Administração/i.test(t), !/Você entrou/.test(t));
ok('3 abre o painel para leitura, sem pedir o app autenticador', /Visão geral/i.test(t) && /Contas/i.test(t), !/Verificação em duas etapas/i.test(t));
// endereço curto /admin: sem login leva à tela de entrar e, depois, ao painel; com login vai direto
const c2 = await b.newContext({ viewport: { width: 1280, height: 900 } });
await c2.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => { const u = r.request().url(); const j = (d) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
  if (/\/auth\/v1\/token/.test(u)) return j({ access_token: 'tok', refresh_token: 'ref', user: { id: UID, email: 'equipe@x.com', user_metadata: {} } });
  if (/\/auth\/v1\/user/.test(u)) return j({ id: UID, email: 'equipe@x.com', user_metadata: {}, factors: [] });
  if (/rpc\/is_admin/.test(u)) return j(true); if (/\/rest\/v1\/profiles/.test(u)) return j([{ id: UID, roles: ['aluno'] }]); if (/\/rest\/v1\/rpc\//.test(u)) return j(null); return j([]); });
await c2.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const r4 = await q.goto('http://localhost:5173/admin', { waitUntil: 'load' }); await q.waitForTimeout(4500);
ok('4 /admin sem login abre a tela de entrar', /onboarding-entrar/.test(q.url()), !!(await q.$('#onb-email')), /noindex/.test((r4.headers()['x-robots-tag']) || ''));
await q.fill('#onb-email', 'equipe@x.com'); await q.fill('#onb-senha', 'senha-forte-123'); await q.focus('#onb-senha'); await q.keyboard.press('Enter'); await q.waitForTimeout(3500);
t = await q.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
ok('  e o login leva ao painel', /publico-admin/.test(q.url()), /Contas/i.test(t));
await q.goto('http://localhost:5173/admin', { waitUntil: 'load' }); await q.waitForTimeout(4000);
t = await q.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
ok('5 /admin com login vai direto ao painel', /publico-admin/.test(q.url()), /Contas/i.test(t));
// o QR do app autenticador aparece como imagem (o servidor manda SVG cru; precisa ser codificado)
await p.evaluate(() => { const x = [...document.querySelectorAll('#app button')].find((y) => /^Filas de pedidos$/.test(y.textContent.trim()) && y.offsetParent); x.click(); }); await p.waitForTimeout(800);
await p.evaluate(() => { const x = [...document.querySelectorAll('#app button')].find((y) => /Cadastrar app autenticador/.test(y.textContent) && y.offsetParent); x.click(); }); await p.waitForTimeout(1500);
ok('6 QR do autenticador carrega como imagem', await p.evaluate(() => { const i = document.querySelector('#app img[alt^="Código QR"]'); return !!i && i.complete && i.naturalWidth > 0; }), /ABCDEF/.test(await txt()));
if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO });
console.log('errs', errs); await b.close(); if (falhas) process.exitCode = 1;
