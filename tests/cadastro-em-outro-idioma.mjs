// Cadastro do treinador em inglês e espanhol: os contadores e resumos montados no código também saem no idioma,
// e o aviso de perfil fora do ar aparece traduzido.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const b = await chromium.launch(); const errs = []; let falhas = 0;
const ok = (nome, ...c) => { if (c.some((x) => !x)) falhas++; console.log(nome + ':', c.join(' ')); };
const ESPERA = {
  en: { hoje: /isn't visible to clients yet/, atalho: /Publish my profile/, secoes: /\d+ of 11 sections · not published yet/, sec: /Section 10 of 11 · To sell/i, sec2: /Section 2 of 11 · Optional/i, resumo: /Ready to publish · recommended \d of 4 · sales not yet enabled/, regioes: /Areas in Miami/i },
  es: { hoje: /todavía no aparece para los alumnos/, atalho: /Publicar mi perfil/, secoes: /\d+ de 11 secciones · falta publicar/, sec: /Sección 10 de 11 · Para vender/i, sec2: /Sección 2 de 11 · Opcional/i, resumo: /Listo para publicar · recomendadas \d de 4 · ventas aún no habilitadas/, regioes: /Zonas de Miami/i }
};
for (const l of ['en', 'es']) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript((x) => { window.__LANG = x; }, l);
  await c.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  await p.goto('http://localhost:5173/app', { waitUntil: 'load' }); await p.waitForTimeout(2500);
  const vai = async (extra) => { await p.evaluate((e) => { const C = PAGES.onboarding.Comp; const st = Object.assign(C.prototype.base.call(C.prototype, 'treinador', ''), { name: 'Teste Silva', sports: { crossfit: true }, city: 'Miami, Estados Unidos', pais: 'US', pres: true, onl: true, dadosSaved: true, conta: true, scn: '' }, e); STORE.saveOnb(st); NAV.go('onboarding', { flow: 'treinador' }, null); }, extra); await p.waitForTimeout(1500); return p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' ')); };
  const E = ESPERA[l]; let t = await vai({ step: 'hoje' });
  ok(l + ' 1 painel avisa que falta publicar, no idioma', E.hoje.test(t), E.atalho.test(t), E.secoes.test(t), !/Seu perfil|seções/.test(t));
  t = await vai({ step: 'cad' }); ok(l + ' 2 resumo do cadastro', E.resumo.test(t), !/recomendadas \d de 4 · vendas/.test(t));
  t = await vai({ step: 'sec', sec: 'recebimentos' }); ok(l + ' 3 contador da seção', E.sec.test(t), !/Seção/.test(t));
  t = await vai({ step: 'sec', sec: 'foto' }); ok(l + '   seção opcional', E.sec2.test(t));
  t = await vai({ step: 'sec', sec: 'atendimento' }); ok(l + ' 4 regiões da cidade', E.regioes.test(t), !/Regiões de/.test(t));
  await c.close();
}
console.log('errs', errs); await b.close(); if (falhas) process.exitCode = 1;
