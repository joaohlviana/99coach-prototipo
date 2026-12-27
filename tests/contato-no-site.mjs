// O e-mail de contato aparece (e abre o aplicativo de e-mail) no rodapé, na ajuda e nos textos legais, e nenhum outro endereço da 99coach é divulgado.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); };
const B = 'http://localhost:5173', E = 'contato@99coach.com.br', L = 'href="mailto:' + E + '"';
const outros = (h) => [...new Set((h.match(/[\w.+-]+@99coach\.[a-z.]+/g) || []).map((x) => x.replace(/\.$/, '')))].filter((x) => x !== E);
for (const u of ['/', '/en', '/es', '/treinadores/musculacao', '/ajuda', '/ajuda/privacidade', '/ajuda/termos', '/ajuda/perfil', '/cidades']) { const h = await (await fetch(B + u)).text(); ok('servidor ' + u, h.includes(L) && !outros(h).length, outros(h)); }
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '[]' }));
const p = await c.newPage(); await p.goto(B + '/', { waitUntil: 'load' }); await p.waitForFunction(() => window.NAV && document.querySelector('#app .ftr'), null, { timeout: 20000 });
const link = () => p.evaluate((e) => document.querySelectorAll('#app .ftr a[href="mailto:' + e + '"]').length, E);
ok('app: rodapé da página inicial', (await link()) === 1); await p.evaluate(() => NAV.go('esporte', {}, null)); await p.waitForTimeout(1200); ok('app: rodapé da busca', (await link()) === 1);
await p.goto(B + '/app#publico-ajuda', { waitUntil: 'load' }); await p.locator('#app button:visible', { hasText: 'Falar com o suporte' }).first().click(); await p.locator(`#app a[href="mailto:${E}"]:visible`).first().waitFor({ timeout: 10000 }); ok('app: falar com o suporte mostra o e-mail', true);
const cor = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#app .p2 .btn--primary')); return [s.color, s.backgroundColor]; }); ok('app: texto do botão de enviar aparece', cor[0] === 'rgb(255, 255, 255)' && cor[1] !== cor[0], cor);
if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/contato-ajuda.png' });
const ig = await p.evaluate(() => [...document.querySelectorAll('#app a[href*="instagram.com"], #app a[href*="ig.me"]')].map((a) => a.href)); ok('app: Instagram oficial', ig.length > 0 && ig.every((h) => /\/99coach_(\/|\?|$)/.test(h)), ig);
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
