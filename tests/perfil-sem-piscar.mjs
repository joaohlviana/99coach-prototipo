// O perfil de quem se cadastrou aparece pronto desde o primeiro instante e não muda quando o app liga: nada de página
// antiga, "carregando" ou serviço pela metade. Sobe o site numa porta própria, com um banco de mentira.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')(process.env.PW || 'playwright');
const SLUG = 'pessoa-sem-piscar', REAL = 'https://rycaxboqkkiopjdecgld.supabase.co';
const ofertas = [
  { id: 'o1', title: 'Consultoria online', price_cents: 18000, unit: 'mes', status: 'publicada', headline: true, sort: 0, format: 'online', includes: 'Avaliação, planejamento e ajustes toda semana, conforme a sua evolução, com vídeo dos exercícios e conversa pelo aplicativo sempre que precisar de ajuda com a execução.', highlights: ['Avaliação inicial', 'App com vídeos'] },
  { id: 'o2', title: 'Aula individual', price_cents: 15000, unit: 'sessao', status: 'publicada', headline: false, sort: 1, format: 'presencial', includes: '60 minutos', highlights: null },
  { id: 'o3', title: 'Pacote de 8 aulas', price_cents: 120000, unit: 'pagamento_unico', status: 'publicada', headline: false, sort: 2, format: 'presencial', includes: '8 aulas de 60 min', highlights: null },
  { id: 'o4', title: 'Sob medida <b>&', price_cents: null, unit: null, status: 'publicada', headline: false, sort: 3, format: 'presencial', includes: 'Combinado com você', highlights: null }];
const linha = { slug: SLUG, name: 'Pessoa Teste', initials: 'PT', photo_url: null, specialty: 'Musculação', formats: ['presencial', 'online'], published_at: '2026-12-09', origin: 'cadastro', status: 'publicado', cities: { name: 'São Paulo', uf: 'SP' }, trainer_sports: [{ sport_slug: 'musculacao' }], offers: ofertas,
  role_line: null, pitch: 'Atendo iniciantes e quem já treina.\n\nPrimeiro a gente conversa </script><script>window.__XSS=1</script> & combina o plano. ' + 'Depois acompanho de perto e ajusto o que for preciso. '.repeat(4), bio: 'Trabalho com treino há bastante tempo. ' + 'Gosto de explicar o porquê de cada escolha. '.repeat(5), education: 'Educação Física', experience: '10 anos', languages: ['pt'], external_handle: '@pessoateste', cref: null, cref_status: 'nao_informado', availability: 'aceita', availability_informed_on: '2026-12-15', area: null, regions: ['Centro', 'Zona Sul', 'Zona Norte'], reviews: [] };
const responde = (u) => (/\/trainers\?/.test(u) && (u.includes('slug=eq.' + SLUG) || /origin[.=]eq\.cadastro/.test(u)) ? [linha] : []);
const banco = createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(responde(q.url))); });
await new Promise((ok) => banco.listen(0, '127.0.0.1', ok));
const porta = 5300 + (process.pid % 400), B = 'http://localhost:' + porta;
const site = spawn('node', ['node_modules/next/dist/bin/next', 'start', '-p', String(porta)], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, SB_TESTE: 'http://127.0.0.1:' + banco.address().port }, stdio: 'ignore' });
let falhas = 0; const ok = (n, v, x) => { console.log((v ? '✓ ' : '✗ ') + n + (v || x === undefined ? '' : ' → ' + JSON.stringify(x))); if (!v) falhas++; };
let b;
try {
  for (let i = 0; i < 100; i++) { try { await fetch(B + '/icon.svg'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  b = await chromium.launch(); const errs = [];
  const abre = async (vp, app, url) => {
    const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 }), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
    await ctx.route(REAL + '/**', async (r) => { await new Promise((k) => setTimeout(k, 700)); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(responde(r.request().url())) }).catch(() => {}); });
    if (!app) await ctx.route('**/shell/app.js*', () => new Promise(() => {}));
    // guarda cada texto diferente que apareceu na tela, e o quanto as coisas saltaram
    await p.addInitScript(() => {
      window.__telas = []; window.__salto = 0;
      try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__salto += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch (_) { }
      const olha = () => { const m = document.querySelector('#app .vfp-main'), s = document.getElementById('ssr'); const v = [s && s.offsetHeight ? 'SERVIDOR' : '', m && m.offsetHeight && getComputedStyle(m).visibility !== 'hidden' ? [...m.querySelectorAll('.vfp-top,.cx-serv')].map((x) => x.innerText).join(' ').replace(/\s+/g, ' ') : ''].join('|'); if (v !== '|' && window.__telas[window.__telas.length - 1] !== v) window.__telas.push(v); requestAnimationFrame(olha); };
      requestAnimationFrame(olha);
    });
    await p.goto(B + url, { waitUntil: 'domcontentloaded' }); return p;
  };
  const DOM = () => { const c = document.querySelector('#app .vfp').cloneNode(true); c.querySelectorAll('.vfp-main ~ *, .v4-demo, header, .vf-sec:not(.cx-serv)').forEach((e) => e.remove()); c.normalize(); return c.innerHTML.replace(/<(\/?)h1/g, '<$1div').replace(/ (data-ini|data-minha-area|loading|decoding|href|data-nav)="[^"]*"/g, '').replace(/>\s+/g, '>').replace(/\s+</g, '<'); };
  for (const [n, vp] of [['computador', { width: 1280, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
    const s = await abre(vp, false, '/treinador/' + SLUG); await s.waitForTimeout(1200);
    const antes = await s.evaluate(DOM), visto = await s.evaluate(() => ({ ssr: document.getElementById('ssr').offsetHeight, t: document.querySelector('#app .vfp-main').innerText, h1: document.querySelectorAll('h1').length }));
    ok(n + ': sem o app, o perfil final já está na tela', !visto.ssr && /Consultoria online/.test(visto.t) && /R\$ 1\.200/.test(visto.t) && /60 minutos/.test(visto.t), visto);
    ok(n + ': um título principal só', visto.h1 === 1, visto.h1);
    await s.context().close();
    const a = await abre(vp, true, '/treinador/' + SLUG); await a.waitForFunction(() => document.documentElement.classList.contains('app-on'), null, { timeout: 15000 }); await a.waitForTimeout(2200);
    const r = await a.evaluate(() => ({ telas: window.__telas, salto: window.__salto, espera: !!document.querySelector('[data-espera],[inert]'), xss: window.__XSS }));
    ok(n + ': uma tela só do começo ao fim', r.telas.length === 1, r.telas.map((x) => x.slice(0, 500)));
    ok(n + ': nada salta', r.salto < 0.02, r.salto);
    const depois = await a.evaluate(DOM); let i = 0; while (i < antes.length && antes[i] === depois[i]) i++;
    ok(n + ': servidor e app desenham o mesmo', antes === depois, [antes.slice(i - 60, i + 120), depois.slice(i - 60, i + 120)]);
    ok(n + ': o app assumiu e o texto do treinador não vira código', !r.espera && !r.xss, r);
    if (vp.width < 500) { const f = await a.evaluate(() => { const r = document.querySelector('.vfp-nvh .vfp-av').getBoundingClientRect(), n = document.querySelector('.vfp-dh1').getBoundingClientRect(); return { w: r.width, h: r.height, livre: n.top >= r.bottom, icones: [...document.querySelectorAll('.vfp-ios .vfp-ib')].map((e) => e.offsetWidth) }; }); ok(n + ': foto 1:1 sem nada por cima e ícones do topo iguais', Math.abs(f.w - f.h) < 1 && f.w > 250 && f.livre && f.icones.length === 3 && new Set(f.icones).size === 1, f); }
    await a.locator('.cx-ler:visible').first().click(); ok(n + ': botões respondem', /Ler menos/.test(await a.locator('.cx-ler:visible').first().innerText()));
    await a.context().close();
  }
  for (const [u, pt, tx] of [['/en/coach/', 'Serviços', /Services/], ['/es/entrenador/', 'Serviços', /Servicios/]]) {
    const a = await abre({ width: 1280, height: 900 }, true, u + SLUG); await a.waitForFunction(() => document.documentElement.classList.contains('app-on'), null, { timeout: 15000 }); await a.waitForTimeout(2200);
    const r = await a.evaluate(() => window.__telas);
    ok(u + ' no idioma desde o começo, numa tela só', r.length === 1 && new RegExp(tx.source, 'i').test(r[0]) && !r[0].includes(pt) && !/Ler mais|Contato|Atende|Sob consulta|Aceita novos/i.test(r[0]), r.map((x) => x.slice(0, 900)));
    await a.context().close();
  }
  ok('sem erro de página', !errs.length, errs);
} finally { if (b) await b.close(); site.kill(); banco.close(); }
console.log(falhas ? falhas + ' FALHA(S)' : 'PASSOU'); process.exit(falhas ? 1 : 0);
