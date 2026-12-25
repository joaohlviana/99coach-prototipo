// Nomes de esportes e títulos de perfil em inglês e espanhol: índice de esportes, página "não encontrada" e títulos traduzidos no app.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const ctx = await b.newContext(); let falhas = 0; const errs = [];
const ok = (nome, ...c) => { if (c.some((x) => !x)) falhas++; console.log(nome + ':', c.join(' ')); };
await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (r) => { const m = /slug=eq\.([a-z0-9-]+)/.exec(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: m && /role_line/.test(r.request().url()) ? JSON.stringify([{ slug: m[1], origin: 'importado', external_handle: '@teste', offers: [], reviews: [] }]) : '[]' }); });
const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e)));
const PT = /Musculação|Corrida|Alongamento|Lutas|Natação/;
for (const [u, h, nome] of [['/en/sports', /sports and activities/i, 'Strength training'], ['/es/deportes', /deportes y modalidades/i, 'Musculación']]) {
  const r = await p.goto('http://localhost:5173' + u, { waitUntil: 'load' }); const t = await p.locator('main').innerText();
  ok('índice ' + u, r.status() === 200, h.test(t), t.includes(nome), !PT.test(t));
}
for (const [u, h, nome] of [['/en/nao-existe', /couldn’t find/i, 'Strength training'], ['/es/no-existe', /no encontramos/i, 'Musculación'], ['/nao-existe', /não encontramos/i, 'Musculação']]) {
  const r = await p.goto('http://localhost:5173' + u, { waitUntil: 'load' }); await p.waitForSelector('h1'); const t = await p.locator('body').innerText();
  ok('não encontrada ' + u, r.status() === 404, h.test(t), t.includes(nome), u === '/nao-existe' || !PT.test(t));
}
const X = { 'Treinador de Musculação': ['Strength training coach', 'Entrenador de Musculación'], 'Personal Trainer de Musculação e Condicionamento': ['Strength training and Conditioning personal trainer', 'Entrenador personal de Musculación y Acondicionamiento'], 'Nutricionista': ['Nutritionist', 'Nutricionista'], 'Instrutora de Pilates': ['Pilates instructor', 'Instructor de Pilates'], 'Fisioterapeuta e Instrutora de Pilates': ['Physiotherapist and Pilates instructor', 'Fisioterapeuta y instructor de Pilates'] };
for (const [i, l] of ['en', 'es'].entries()) {
  await p.goto('http://localhost:5173/' + l, { waitUntil: 'load' }); await p.waitForFunction(() => typeof window.__tr === 'function', null, { timeout: 20000 });
  const r = await p.evaluate((k) => k.map((s) => window.__tr(s)), Object.keys(X));
  ok('títulos ' + l, ...Object.values(X).map((v, j) => r[j] === v[i] || (console.log('  ', Object.keys(X)[j], '→', r[j]), false)));
}
// perfil em espanhol e inglês: carrega os dados reais (sem cartões de demonstração com nota e preço) e sem textos em português
for (const u of ['/es/entrenador/francine-cavalaro-braganca-paulista-sp', '/en/coach/francine-cavalaro-braganca-paulista-sp']) {
  await p.goto('http://localhost:5173' + u, { waitUntil: 'load' }); await p.waitForTimeout(3000);
  const t = await p.locator('#app').innerText();
  ok('perfil ' + u, !/23 (reseñas|reviews)|R\$ 90|Diego Moraes|informado em|voltar para|Voltar para a busca|Sem credencial|Ainda sem serviços/.test(t), /Bragança Paulista/.test(t));
}
ok('sem erro de página', errs.length === 0 || (console.log(errs), false));
await b.close(); if (falhas) { console.log('FALHAS:', falhas); process.exit(1); } console.log('tudo certo');
