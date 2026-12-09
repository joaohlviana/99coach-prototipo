// Orçamento de peso das páginas: as que ficam só com o HTML do servidor não podem baixar o app,
// e nenhuma página pública pode passar do peso combinado. Mede o que o próprio site serve (comprimido), em tela de celular;
// fotos de treinadores hospedadas fora não entram na conta.
const { chromium, devices } = (await import('node:module')).createRequire('/')(process.env.PW);
const BASE = 'http://localhost:5173';
const b = await chromium.launch();
let falhas = 0;
const ok = (nome, cond, extra) => { if (!cond) falhas++; console.log((cond ? 'ok   ' : 'FALHA') + ' ' + nome + (cond ? '' : ' → ' + JSON.stringify(extra))); };
const mede = async (pg) => {
  const ctx = await b.newContext(devices['Pixel 5']); const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable');
  const url = {}, pedidos = []; let bytes = 0;
  cdp.on('Network.requestWillBeSent', (e) => { url[e.requestId] = e.request.url.replace(BASE, ''); });
  // só conta o que o próprio site serve: fotos de treinadores vêm de outro endereço e variam de um dia para o outro
  // o catálogo inteiro é baixado de propósito alguns segundos depois de a página abrir; em máquina lenta ele cai dentro da medição, então fica de fora
  cdp.on('Network.loadingFinished', (e) => { const u = url[e.requestId] || ''; if (u.charAt(0) === '/' && !/\/data\/treinadores\.json/.test(u)) bytes += e.encodedDataLength; pedidos.push(u); });
  await p.goto(BASE + pg, { waitUntil: 'load' }); await p.waitForTimeout(2500);
  const hero = await p.evaluate(() => { const h = document.querySelector('.ssr--solo .ssr-hero'); return h ? getComputedStyle(h).backgroundImage : ''; });
  await ctx.close();
  return { kb: Math.round(bytes / 1024), pedidos, hero };
};
// só servidor: sem app, sem telas do app, até 600 KB
for (const pg of ['/sou-treinador', '/buscar', '/cidade/sao-paulo-sp', '/ajuda/fora', '/cidades']) {
  const r = await mede(pg);
  ok(pg + ' não baixa o app', !r.pedidos.some((u) => /\/shell\/(app\.js|templates\.html)/.test(u)), r.pedidos.filter((u) => /shell/.test(u)));
  ok(pg + ' pesa até 600 KB (' + r.kb + ' KB)', r.kb <= 600, r.kb);
  if (r.hero) ok(pg + ' usa a foto menor do topo no celular', /-m\.webp/.test(r.hero), r.hero);
}
// com app: o app chega (o aviso de baixar junto continua valendo) e a página cabe em 900 KB
for (const pg of ['/', '/treinadores/crossfit']) {
  const r = await mede(pg);
  ok(pg + ' baixa o app', r.pedidos.some((u) => /\/shell\/app\.js/.test(u)), null);
  ok(pg + ' não baixa telas de outras áreas na chegada', !r.pedidos.some((u) => /\/shell\/(area|tpl)-/.test(u)), r.pedidos.filter((u) => /\/shell\/(area|tpl)-/.test(u)));
  ok(pg + ' pesa até 900 KB (' + r.kb + ' KB)', r.kb <= 900, r.kb);
  if (pg === '/') ok('início no celular não baixa a foto grande do topo', !r.pedidos.some((u) => /570416df9063df47\.webp/.test(u)), null);
}
// o pacote inicial do app não cresce sem ninguém ver: código até 540 KB e telas até 320 KB (sem compressão)
for (const [arq, teto] of [['/shell/app.js', 540], ['/shell/templates.html', 320]]) { const kb = Math.round((await (await fetch(BASE + arq)).arrayBuffer()).byteLength / 1024); ok(arq + ' até ' + teto + ' KB (' + kb + ' KB)', kb <= teto, kb); }
// o conteúdo do servidor aparece antes de o app chegar (esporte e perfil), e não fica escondido
{ const ctx = await b.newContext(devices['Pixel 5']); await ctx.route('**/shell/app.js*', () => {}); const p = await ctx.newPage();
  await p.goto(BASE + '/treinadores/crossfit', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
  ok('esporte: o título do servidor está visível enquanto o app não chega', await p.evaluate(() => { const h = document.querySelector('#ssr h1'); return !!h && getComputedStyle(h).visibility === 'visible' && h.getBoundingClientRect().height > 0; }), null);
  await p.goto(BASE + '/app', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800);
  ok('/app: sem conteúdo de visitante enquanto a área abre', await p.evaluate(() => getComputedStyle(document.getElementById('ssr')).visibility === 'hidden'), null);
  await ctx.close(); }
// dicionário de idioma com versão no endereço fica guardado no navegador; sem versão, continua curto
{ const cc = async (u) => (await fetch(BASE + u)).headers.get('cache-control') || '';
  ok('dicionário com versão: um ano no navegador', /immutable/.test(await cc('/data/i18n-en.json?v=abc')), await cc('/data/i18n-en.json?v=abc'));
  ok('dicionário sem versão: cache curto', !/immutable/.test(await cc('/data/i18n-en.json')), await cc('/data/i18n-en.json'));
  ok('catálogo: cache curto', !/immutable/.test(await cc('/data/versao-catalogo.txt')), await cc('/data/versao-catalogo.txt')); }
const html = await (await fetch(BASE + '/treinadores/crossfit')).text();
ok('conexão com o Supabase começa junto com a página', (html.match(/<link rel="preconnect" href="https:\/\/rycaxboqkkiopjdecgld\.supabase\.co"/g) || []).length === 2, null);
ok('página com app avisa o navegador para baixar o app junto', /<link rel="preload" href="\/shell\/app\.js[^>]*as="script"/.test(html), null);
console.log(falhas ? falhas + ' FALHAS' : 'tudo certo');
await b.close();
process.exit(falhas ? 1 : 0);
