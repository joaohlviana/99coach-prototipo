// Voltar, favorito e compartilhar têm um desenho só no site inteiro (public/css/shell.css, "ÍCONES PADRÃO").
import { readFileSync, readdirSync } from 'node:fs';
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 400))); };
const D = new URL('../src/templates/', import.meta.url), ruins = [];
for (const f of readdirSync(D)) for (const m of readFileSync(new URL(f, D), 'utf8').matchAll(/<button([^>]*)>\s*<i class="ic[^"]*\bi-([a-z-]+)[^"]*"[^>]*><\/i>([^<]{0,40})/g)) {
  const volta = /aria-label="Voltar/.test(m[1]) || /^\s*Voltar/.test(m[3]), fav = /favOn|heartPressed/.test(m[1]);
  if (volta && !['arrow-l', 'search'].includes(m[2]) || fav && m[2] !== 'heart') ruins.push(f + ': ' + m[2] + ' ' + m[3]);
}
ok('todo botão de voltar usa a mesma seta e todo favorito usa o coração', !ruins.length, ruins);
{ // cada esporte tem um desenho próprio, da coleção de duas cores
  const js = readFileSync(new URL('../public/js/sports.js', import.meta.url), 'utf8'), w = {}; new Function('window', js)(w); const L = w.SPORTS.list, visto = {}, erro = [];
  for (const e of L) { const src = w.SPORTS.icon(e.id); let svg = ''; try { svg = readFileSync(new URL('../public' + src, import.meta.url), 'utf8'); } catch (_) {} if (!/^\/img\/esportes\//.test(src) || !/#121214/.test(svg) || !/#DF0A3D/.test(svg) || visto[svg]) erro.push(e.id + (visto[svg] ? ' = ' + visto[svg] : '')); visto[svg] = e.id; }
  ok(L.length + ' esportes, cada um com o seu ícone', L.length >= 44 && !erro.length, erro);
}
const b = await chromium.launch();
for (const [w, h] of [[390, 844], [1280, 860]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); await p.goto('http://localhost:5173/app?demo=1'); await p.waitForFunction(() => window.NAV && document.querySelector('#app .tc__fav'), null, { timeout: 15000 });
  for (const [tela, q] of [['home', {}], ['esporte', { sport: 'musculacao' }], ['onboarding', { flow: 'treinador' }]]) {
    await p.evaluate(([t, x]) => NAV.go(t, x, null), [tela, q]); await p.waitForTimeout(1000);
    const r = await p.evaluate(() => [...document.querySelectorAll('#app .ic:is(.i-heart,.i-arrow-l,.i-share)')].filter((e) => e.offsetWidth).map((e) => { const a = getComputedStyle(e, '::before'), d = getComputedStyle(e, '::after'), bt = e.closest('button'), c = bt && bt.closest('.tc__m,.tc,.vf-tc__m'), x = bt && bt.getBoundingClientRect(), y = c && c.getBoundingClientRect();
      return { c: e.className + '|' + (bt ? bt.className : ''), w: e.offsetWidth, duas: a.maskImage !== 'none' && d.maskImage !== 'none' && a.maskImage !== d.maskImage && getComputedStyle(e).maskImage === 'none', dentro: !y || (x.right <= y.right + 1 && x.top >= y.top - 1) }; }));
    ok(`${w} ${tela}: ícones de duas cores, no tamanho e dentro do cartão`, r.length > 0 && r.every((i) => i.duas && i.w >= 18 && i.dentro), r.filter((i) => !i.duas || i.w < 18 || !i.dentro).slice(0, 4));
    if (w < 700 && tela !== 'onboarding') { const m = await p.evaluate(() => [...document.querySelectorAll('#app nav.tabbar .tabbar__it .ic')].filter((e) => e.offsetWidth).map((e) => { const a = getComputedStyle(e, '::before').maskImage, d = getComputedStyle(e, '::after').maskImage; return a !== 'none' && d !== 'none' && a !== d && e.offsetWidth === 23; })); ok(`${w} ${tela}: menu de baixo com os ícones de duas cores`, m.length === 3 && m.every(Boolean), m); }
    if (tela === 'home') { const s = await p.evaluate(async () => { const f = [...document.querySelectorAll('#app .tc__fav')].filter((e) => e.offsetWidth)[0], i = () => { const e = [...document.querySelectorAll('#app .tc__fav')].filter((x) => x.offsetWidth)[0].querySelector('.ic'); return getComputedStyle(e, '::after').maskImage; }, a = i(); f.click(); await new Promise((r) => setTimeout(r, 600)); return [a !== i()]; }); ok(`${w}: salvar enche o coração`, s[0]); }
  }
}
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
