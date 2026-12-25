// Inglês e espanhol: o mesmo app do português (mesmo design), traduzido; links e endereços nos caminhos traduzidos.
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const fs = await import('node:fs');
const cat = JSON.parse(fs.readFileSync(new URL('../public/data/treinadores.json', import.meta.url), 'utf8')).items;
const B = 'http://localhost:5173', id = cat[0][0];
const b = await chromium.launch(); const errs = [];
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'America/Sao_Paulo' })).newPage();
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
let ruim = 0; const diz = (n, ...v) => { if (v.some((x) => x !== true)) ruim++; console.log(n, ...v); };
const ve = async (u) => { await p.goto(B + u); await p.waitForFunction(() => document.documentElement.classList.contains('app-on'), null, { timeout: 25000 }).catch(() => {}); await p.waitForTimeout(3000); return p.evaluate(() => ({ on: document.documentElement.classList.contains('app-on'), t: document.getElementById('app').innerText, lang: document.getElementById('app').lang, links: [...document.querySelectorAll('#app a[href^="/"]')].map((a) => a.getAttribute('href')) })); };
let r = await ve('/en');
diz('1 início em inglês é o app:', r.on, r.lang === 'en', /FIND YOUR/i.test(r.t), !/ENCONTRE SEU/i.test(r.t), /All sports/.test(r.t));
diz('  links do app em inglês:', r.links.length > 0 && r.links.every((h) => !/^\/(treinador|treinadores|cidade)\//.test(h)), r.links.some((h) => /^\/en\/coaches\//.test(h)));
r = await ve('/es/entrenadores/musculacion/sao-paulo-sp');
diz('2 modalidade em espanhol:', r.on, /Musculación/.test(r.t), /Todos los deportes/.test(r.t), !/Todos os esportes/.test(r.t));
r = await ve('/en/coach/' + id);
diz('3 perfil em inglês:', r.on, /Open Instagram|No public contact/.test(r.t), /About this profile/i.test(r.t), !/Sobre este perfil|Abrir Instagram|Sem contato público|Atende presencial/.test(r.t));
r = await ve('/treinadores/musculacao');
diz('4 português continua em português:', r.on, r.lang === 'pt-BR', /Todos os esportes/.test(r.t));
// painel do treinador e área do aluno (modo demonstração) no idioma: menu, botões e saudação traduzidos, sem frase meio a meio
const c2 = await b.newContext({ viewport: { width: 1280, height: 900 } });
await c2.addInitScript(() => { window.__LANG = 'en'; });
const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
await q.goto(B + '/app#demo', { waitUntil: 'load' }); await q.waitForFunction(() => window.GO && window.PAGES && document.querySelector('#app button'), null, { timeout: 25000 }); await q.waitForTimeout(3000);
const tela = async (id) => { await q.evaluate((i) => GO(i, {}), id); await q.waitForFunction(() => document.querySelector('#app .snav__it'), null, { timeout: 15000 }).catch(() => {}); await q.waitForTimeout(1500); return q.evaluate(() => document.getElementById('app').innerText); };
let t = await tela('TRE01');
diz('5 painel do treinador em inglês:', /Clients/.test(t) && /Schedule/.test(t) && /Routines/.test(t), /GOOD MORNING|Good morning/i.test(t), !/\bAlunos\b/.test(t) && !/Mensagens/.test(t));
t = await tela('ALU01');
diz('6 área do aluno em inglês:', /Workouts/.test(t) && /Progress/.test(t), /Log out/.test(t), !/\bTreinos\b/.test(t));
diz('7 mensagem de pessoa não é traduzida:', await q.evaluate(() => window.__tr('Oi Rafael! Posso trocar o treino de quarta? Vou viajar.') === 'Oi Rafael! Posso trocar o treino de quarta? Vou viajar.'));
console.log('errs', errs);
await b.close();
if (ruim || errs.length) { console.log(ruim + ' item(ns) errado(s)'); process.exit(1); }
