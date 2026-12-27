// Compartilhar perfil: copia o link de verdade; no celular, abre o menu do aparelho; se nada der certo, avisa.
import { readFileSync } from 'node:fs';
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 300))); };
const alvo = JSON.parse(readFileSync(new URL('../public/data/treinadores.json', import.meta.url), 'utf8')).items.find((x) => x[9] === 'importado' && x[6])[0], B = 'http://localhost:5173', URLP = B + '/treinador/' + alvo;
const b = await chromium.launch();
const abre = async (cel, init, perm) => { const c = await b.newContext({ viewport: cel ? { width: 390, height: 844 } : { width: 1280, height: 860 }, isMobile: cel, hasTouch: cel, permissions: perm ? ['clipboard-read', 'clipboard-write'] : [] });
  await c.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: r.request().url().includes('slug=eq.' + alvo) ? JSON.stringify([{ slug: alvo, origin: 'importado', external_handle: '@teste', offers: [], reviews: [] }]) : '[]' }));
  await c.addInitScript(init || (() => {})); const p = await c.newPage(); p.setDefaultTimeout(15000); await p.goto(URLP, { waitUntil: 'load' }); await p.waitForSelector('#app .vfp-nvh__sp'); await p.waitForTimeout(800);
  await p.locator('#app button[aria-label="Compartilhar perfil"]:visible').first().click(); await p.waitForSelector('#app .v4-sheet .v4-code'); return p; };
const bot = (p, t) => p.locator('#app .v4-sheet button', { hasText: t });
{ // computador: só copiar, e copia mesmo
  const p = await abre(false, () => { navigator.share = () => Promise.resolve(); }, true); await bot(p, /^Copiar link$/).click(); await bot(p, /^Link copiado$/).waitFor();
  ok('computador: o link certo fica na área de transferência', (await p.evaluate(() => navigator.clipboard.readText())) === URLP, await p.evaluate(() => navigator.clipboard.readText()));
  ok('computador: sem o botão do celular', (await bot(p, /^Compartilhar$/).count()) === 0); await p.context().close(); }
{ // celular: menu do aparelho e copiar
  const p = await abre(true, () => { window.__s = []; navigator.share = (d) => { window.__s.push(d); return window.__recusa ? Promise.reject(Object.assign(new Error('x'), { name: window.__recusa })) : Promise.resolve(); }; }, true);
  if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/compartilhar.png' });
  await bot(p, /^Compartilhar$/).click(); const s = await p.evaluate(() => window.__s); ok('celular: abre o compartilhamento do aparelho com o link', s.length === 1 && s[0].url === URLP && s[0].title.includes('99coach') && s[0].text.length > 3, s);
  await p.evaluate(() => { window.__recusa = 'AbortError'; }); await bot(p, /^Compartilhar$/).click(); await p.waitForTimeout(400); ok('celular: desistir não muda nada', (await bot(p, /^Copiar link$/).count()) === 1);
  await p.evaluate(() => { window.__recusa = 'NotAllowedError'; }); await bot(p, /^Compartilhar$/).click(); await bot(p, /^Link copiado$/).waitFor(); ok('celular: se o aparelho recusar, copia o link', (await p.evaluate(() => navigator.clipboard.readText())) === URLP); await p.context().close(); }
{ // dentro de outro app: sem a API nova, usa o modo clássico
  const p = await abre(true, () => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); Object.defineProperty(navigator, 'share', { value: undefined }); window.__c = ''; document.addEventListener('copy', () => { window.__c = document.activeElement.value; }); }, false);
  ok('sem compartilhamento do aparelho: o botão não aparece', (await bot(p, /^Compartilhar$/).count()) === 0); await bot(p, /^Copiar link$/).click(); await bot(p, /^Link copiado$/).waitFor(); ok('modo clássico copia o link', (await p.evaluate(() => window.__c)) === URLP, await p.evaluate(() => window.__c)); await p.context().close(); }
{ // nada funciona: não finge que copiou
  const p = await abre(true, () => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('x')) } }); Object.defineProperty(navigator, 'share', { value: undefined }); document.execCommand = () => false; }, false);
  await bot(p, /^Copiar link$/).click(); await p.locator('#app .v4-sheet', { hasText: 'Não deu para copiar' }).waitFor(); ok('sem permissão: avisa em vez de dizer que copiou', (await bot(p, /^Link copiado$/).count()) === 0); await p.context().close(); }
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
