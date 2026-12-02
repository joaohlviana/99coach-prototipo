// Orçamento de peso das páginas: as que ficam só com o HTML do servidor não podem baixar o app,
// e nenhuma página pública pode passar do peso combinado. Mede o que trafega (comprimido), em tela de celular.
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
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; pedidos.push(url[e.requestId] || ''); });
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
// com app: o app chega (o aviso de baixar junto continua valendo) e a página cabe em 1,5 MB
for (const pg of ['/', '/treinadores/crossfit']) {
  const r = await mede(pg);
  ok(pg + ' baixa o app', r.pedidos.some((u) => /\/shell\/app\.js/.test(u)), null);
  ok(pg + ' pesa até 1500 KB (' + r.kb + ' KB)', r.kb <= 1500, r.kb);
}
const html = await (await fetch(BASE + '/treinadores/crossfit')).text();
ok('página com app avisa o navegador para baixar o app junto', /<link rel="preload" href="\/shell\/app\.js[^>]*as="script"/.test(html), null);
console.log(falhas ? falhas + ' FALHAS' : 'tudo certo');
await b.close();
process.exit(falhas ? 1 : 0);
