// Trocar de página é instantâneo: nenhuma animação roda na tela nova, ao avançar ou ao voltar.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); let falhas = 0; const errs = [];
const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c ? '' : ' → ' + JSON.stringify(x))); };
for (const [nome, vp] of [['computador', { width: 1280, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
  const p = await (await b.newContext({ viewport: vp })).newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  await p.goto('http://localhost:5173/app', { waitUntil: 'load' });
  await p.waitForFunction(() => window.NAV && window.REAL && document.querySelector('#app h1'), null, { timeout: 20000 }); await p.waitForTimeout(1500);
  // carrega antes o que cada tela precisa: aqui se mede a troca, não o download
  await p.evaluate(() => window.__needArea('publico')); await p.evaluate(async () => { NAV.go('esporte', {}, null); await new Promise((r) => setTimeout(r, 1500)); NAV.go('home', {}, null); await new Promise((r) => setTimeout(r, 1500)); });
  const troca = (f) => p.evaluate(async (src) => {
    let vt = 0; const o = document.startViewTransition; if (o) document.startViewTransition = function () { vt++; return o.apply(document, arguments); };
    (0, eval)('(' + src + ')')();
    const an = new Set(); const t0 = performance.now();
    while (performance.now() - t0 < 500) { document.getAnimations().forEach((a) => { const e = a.effect && a.effect.target; if (a.animationName && !(e && e.closest && e.closest('.sk,[aria-busy=true]'))) an.add(a.animationName + ' ' + ((e && e.className) || '')); }); await new Promise((r) => requestAnimationFrame(r)); }
    if (o) document.startViewTransition = o; return { vt, an: [...an], barra: !!document.querySelector('#pg-bar.is-run') };
  }, f.toString());
  for (const [q, f] of [['para os treinadores', () => NAV.go('esporte', {}, null)], ['para a ajuda', () => NAV.go('publico', { s: 'ajuda' }, null)], ['voltar', () => history.back()], ['para o início', () => NAV.go('home', {}, null)]]) { const r = await troca(f); ok(nome + ' · ' + q + ' sem animação', !r.vt && !r.an.length && !r.barra, r); }
}
console.log('errs', errs); await b.close(); process.exit(falhas ? 1 : 0);
