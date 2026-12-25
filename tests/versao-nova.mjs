// Publicou versão nova: a aba que já estava aberta se atualiza sozinha na próxima página, uma vez só. E o perfil nunca mostra o modelo antigo, nem carregando.
import { readFileSync } from 'node:fs';
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); };
const cat = JSON.parse(readFileSync(new URL('../public/data/treinadores.json', import.meta.url), 'utf8')).items, alvo = cat.find((x) => x[9] === 'importado' && x[6])[0];
let existe = true; const b = await chromium.launch(), nome = cat.find((x) => x[0] === alvo)[1];
const vazio = (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(existe && r.request().url().includes('slug=eq.' + alvo) ? [{ slug: alvo, origin: 'importado', external_handle: '@teste', offers: [], reviews: [] }] : []) });
const abre = async (init) => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); await c.route('**/rycaxboqkkiopjdecgld.supabase.co/**', vazio); if (init) await c.addInitScript(init); return c; };
{
  const c = await abre(() => { window.__confereMs = 1; }); let no = '"igual"', cargas = 0, pedidos = 0;
  await c.route('**/shell/version.json*', async (r) => { pedidos++; if (no === '"igual"') return r.continue(); return r.fulfill({ contentType: 'application/json', body: '{"v":' + no + '}' }); });
  const p = await c.newPage(); p.on('load', () => cargas++); await p.goto('http://localhost:5173/', { waitUntil: 'load' }); await p.waitForFunction(() => window.NAV && document.querySelector('#app h1'), null, { timeout: 20000 });
  const vai = async (n, q) => { await p.evaluate(([n, q]) => { NAV.go(n, q, null); }, [n, q]); await p.waitForTimeout(1500); await p.waitForFunction(() => window.NAV && document.querySelector('#app h1'), null, { timeout: 20000 }); };
  await vai('esporte', {}); await vai('home', {}); ok('mesma versão: troca de página sem recarregar', cargas === 1 && pedidos > 0, [cargas, pedidos]);
  no = '"abcdef1234"'; await vai('esporte', {}); const antes = cargas; await vai('perfil', { id: alvo, rid: alvo });
  ok('versão nova: a próxima página abre inteira, no endereço certo', antes === 1 && cargas === 2 && p.url().endsWith('/treinador/' + alvo), [antes, cargas, p.url()]);
  await vai('home', {}); await vai('esporte', {}); await vai('home', {}); ok('recarrega uma vez só', cargas === 2, cargas); await c.close();
}
for (const [modo, url] of [['link', '/treinador/' + alvo], ['navegando', '/app']]) {
  const c = await abre(() => { window.__v = []; setInterval(() => { if (document.querySelector('#app .vfp-mhero')) window.__v.push('antigo'); }, 10); });
  await c.route('**/data/treinadores*', async (r) => { await new Promise((k) => setTimeout(k, 1200)); await r.continue().catch(() => {}); });
  const p = await c.newPage(); await p.goto('http://localhost:5173' + url, { waitUntil: 'load' }); await p.waitForFunction(() => window.NAV, null, { timeout: 20000 }); if (modo === 'navegando') await p.waitForFunction((s) => window.REAL && REAL.has(s), alvo, { timeout: 15000 }); if (modo === 'navegando') await p.evaluate((s) => NAV.go('perfil', { id: s, rid: s }, null), alvo);
  await p.waitForFunction(() => document.querySelector('#app .vfp-nvh .vfp-nvh__sp'), null, { timeout: 15000 }).catch(() => {});
  const r = await p.evaluate(() => [window.__v.length, !!document.querySelector('#app .vfp-nvh .vfp-nvh__sp'), location.pathname, document.getElementById('app').innerText.replace(/\s+/g, ' ').slice(0, 120)]); ok('perfil importado (' + modo + '): sempre o modelo novo, também carregando', r[0] === 0 && r[1], r); await c.close();
}
{
  existe = false; const c = await abre(null), p = await c.newPage(); await p.goto('http://localhost:5173/treinador/' + alvo, { waitUntil: 'load' }); await p.waitForFunction(() => window.__RETIRADOS && document.querySelector('#app h1'), null, { timeout: 20000 }); await p.waitForTimeout(1500);
  const t = await p.evaluate(() => document.getElementById('app').innerText); ok('perfil retirado do ar: a tela explica, sem ficar carregando', /não está mais|retirad|indispon|removid/i.test(t) && !(await p.locator('#app .vfp-nvh').count()), t.replace(/\s+/g, ' ').slice(0, 200)); await c.close();
}
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
