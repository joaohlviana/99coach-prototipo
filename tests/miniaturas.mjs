// Fotos nas listas: o site pede a miniatura (mini/<caminho>) e, se ela não existir, cai para a foto original.
// O armazenamento é simulado: numa volta as miniaturas existem; na outra, respondem 404.
const { chromium, devices } = (await import('node:module')).createRequire('/')(process.env.PW);
const BASE = 'http://localhost:5173';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch();
let falhas = 0;
const ok = (nome, cond, extra) => { if (!cond) falhas++; console.log((cond ? 'ok   ' : 'FALHA') + ' ' + nome + (cond ? '' : ' → ' + JSON.stringify(extra))); };
const volta = async (temMini) => {
  const ctx = await b.newContext(devices['Pixel 5']); const pedidos = [];
  await ctx.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
  await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (route) => {
    const u = route.request().url();
    if (/\/storage\/v1\/object\/public\/trainer-photos\//.test(u)) { pedidos.push(u); if (/trainer-photos\/mini\//.test(u) && !temMini) return route.fulfill({ status: 404, body: 'x' }); return route.fulfill({ status: 200, contentType: 'image/png', body: PNG }); }
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: '[]' });
  });
  return { ctx, pedidos };
};
const fotos = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].slice(0, 6).map((i) => ({ src: i.getAttribute('src') || '', ok: i.complete && i.naturalWidth > 0, vis: getComputedStyle(i).visibility })), sel);

for (const temMini of [true, false]) {
  const nome = temMini ? 'com miniatura' : 'sem miniatura';
  // página só de servidor (cidade)
  let { ctx, pedidos } = await volta(temMini); let p = await ctx.newPage();
  await p.goto(BASE + '/cidade/sao-paulo-sp', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  let f = await fotos(p, '.ssr-ph img');
  ok(nome + ' · cidade: há fotos nos cartões', f.length > 0, f.length);
  ok(nome + ' · cidade: primeiro pedido de cada foto é a miniatura', pedidos.length > 0 && /trainer-photos\/mini\//.test(pedidos[0]), pedidos.slice(0, 2));
  ok(nome + ' · cidade: as fotos carregam e ficam visíveis', f.every((x) => x.ok && x.vis === 'visible'), f.filter((x) => !x.ok));
  ok(nome + ' · cidade: ' + (temMini ? 'fica na miniatura' : 'cai para a original'), f.every((x) => /trainer-photos\/mini\//.test(x.src) === temMini), f.map((x) => x.src.slice(-60)));
  if (temMini) ok('com miniatura · cidade: não pede a foto original', !pedidos.some((u) => !/trainer-photos\/mini\//.test(u)), pedidos.filter((u) => !/mini\//.test(u)).length);
  await ctx.close();
  // página com app (lista de um esporte)
  ({ ctx, pedidos } = await volta(temMini)); p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.goto(BASE + '/treinadores/crossfit', { waitUntil: 'load' }); await p.waitForFunction(() => document.documentElement.classList.contains('app-on'), null, { timeout: 20000 }); await p.waitForTimeout(2500);
  f = await fotos(p, '#app img[src*="trainer-photos"]');
  ok(nome + ' · esporte (app): há fotos na lista', f.length > 0, f.length);
  ok(nome + ' · esporte (app): ' + (temMini ? 'usa a miniatura' : 'cai para a original'), f.length > 0 && f.every((x) => /trainer-photos\/mini\//.test(x.src) === temMini), f.map((x) => x.src.slice(-60)));
  ok(nome + ' · esporte (app): as fotos carregam', f.every((x) => x.ok), f.filter((x) => !x.ok).length);
  ok(nome + ' · esporte (app): sem erro de página', errs.length === 0, errs);
  await ctx.close();
}
// perfil: a foto grande continua sendo a original
{ const { ctx, pedidos } = await volta(true); const p = await ctx.newPage();
  const slug = ((await (await fetch(BASE + '/sitemap-trainers.xml')).text()).match(/\/treinador\/[a-z0-9-]+/) || [''])[0];
  await p.goto(BASE + slug, { waitUntil: 'load' }); await p.waitForFunction(() => document.documentElement.classList.contains('app-on'), null, { timeout: 20000 }); await p.waitForTimeout(2500);
  const grandes = await p.evaluate(() => [...document.querySelectorAll('#app img[src*="trainer-photos"]')].filter((i) => i.getBoundingClientRect().width >= 150).map((i) => i.getAttribute('src')));
  // a primeira foto grande é a do próprio treinador; os cartões de "parecidos" logo abaixo usam miniatura
  ok('perfil (app): a foto do próprio treinador é a original', !grandes.length || !/trainer-photos\/mini\//.test(grandes[0]), grandes.slice(0, 2));
  await ctx.close(); }
console.log(falhas ? falhas + ' FALHAS' : 'tudo certo');
await b.close();
process.exit(falhas ? 1 : 0);
