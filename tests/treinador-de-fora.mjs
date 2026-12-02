// Treinador de fora do Brasil, só online, em espanhol, sem CREF (o caso de um personal da Colômbia): cada parte do que
// ele precisa para publicar. O servidor simulado recusa o que o banco real recusa (coluna obrigatória vazia, unidade
// e idioma fora da lista, país que não seja a sigla de duas letras).
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW);
const B = process.env.BASE || 'http://localhost:5173';
let falhas = 0; const ok = (n, v, x) => { if (!v) falhas++; console.log((v ? 'ok ' : 'false ') + n + (v ? '' : ' :: ' + JSON.stringify(x))); };
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const reqs = [], recusas = [];
await ctx.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => {
  const q = r.request(), u = q.url().replace(/^https:\/\/[^/]+/, ''), body = q.postData() || ''; reqs.push([q.method(), u, body]);
  const j = (d) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
  const nao = (m) => { recusas.push(m); return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '23514', message: m }) }); };
  if (/\/auth\/v1\/signup/.test(u)) return j({ access_token: 'tok', refresh_token: 'ref', user: { id: '11111111-1111-4111-8111-111111111111', email: JSON.parse(body).email, user_metadata: {} } });
  if (/\/auth\/v1\/user/.test(u)) return j({ id: '11111111-1111-4111-8111-111111111111', email: 'a@b.co', user_metadata: {}, factors: [] });
  if (/\/rest\/v1\/rpc\//.test(u)) return j(null);
  if (/\/rest\/v1\/trainers/.test(u) && (q.method() === 'POST' || q.method() === 'PATCH')) {
    const l = [].concat(JSON.parse(body || '{}'))[0] || {};
    const vazia = ['slug', 'name', 'regions', 'formats', 'languages', 'availability', 'status', 'origin', 'plan', 'country'].find((c) => c in l && l[c] === null);
    if (vazia) return nao('null value in column "' + vazia + '"');
    if ('country' in l && !/^[A-Z]{2}$/.test(l.country)) return nao('trainers_country_check');
    if ((l.languages || []).some((x) => ['pt', 'en', 'es'].indexOf(x) < 0)) return nao('trainers_languages_check');
    if ((l.formats || []).some((x) => ['presencial', 'online'].indexOf(x) < 0)) return nao('trainers_formats_check');
    if (l.locality && l.locality.length > 120) return nao('trainers_locality_check');
    if (l.education && l.education.length > 160) return nao('trainers_education_check');
    if (q.method() === 'POST') return r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify([{ id: 't1', slug: 'samuel-martinez' }]) });
  }
  if (/\/rest\/v1\/offers/.test(u) && q.method() === 'POST') {
    for (const o of [].concat(JSON.parse(body || '[]'))) {
      if ((o.price_cents == null) !== (o.unit == null)) return nao('offers_check');
      if (o.unit != null && ['sessao', 'aula', 'mes', 'pagamento_unico'].indexOf(o.unit) < 0) return nao('offers_unit_check');
      if (o.price_cents != null && !(o.price_cents > 0)) return nao('offers_price_cents_check');
      if (['contratar', 'pedido', 'consulta', 'comprar'].indexOf(o.flow) < 0) return nao('offers_flow_check');
      if (['one_time', 'recurring'].indexOf(o.pricing_mode) < 0) return nao('offers_pricing_mode_check');
      if (['presencial', 'online'].indexOf(o.format) < 0) return nao('offers_format_check');
    }
    return j([]);
  }
  return j([]);
});
await ctx.route('**/api/v1/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' }));
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const txt = () => p.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
const clicar = (re) => p.evaluate((s) => { const r = new RegExp(s, 'i'); const el = [...document.querySelectorAll('#app button, #app [role=option], #app a')].find((x) => r.test(x.textContent.trim()) && x.offsetParent); if (el) el.click(); return !!el; }, re.source);

// 1. conta sem CPF nem CREF
await p.goto(B + '/app#onboarding-treinador', { waitUntil: 'load' }); await p.waitForTimeout(4000);
let t = await txt();
ok('1 criar conta não pede CPF nem CREF', !/CPF|CREF/.test(t), (t.match(/.{0,30}(CPF|CREF).{0,30}/) || [])[0]);
await p.fill('#onb-nome', 'Samuel Martinez'); await p.fill('#onb-email', 'samuel@teste.co'); await p.fill('#onb-senha', 'senha-forte-123');
await p.evaluate(() => document.querySelector('#app [role=checkbox]').click()); await p.focus('#onb-senha'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
// 2. só online, em espanhol, fora do Brasil
await clicar(/^Musculação$/); await clicar(/^Online/); await p.waitForTimeout(200); await clicar(/^Presencial/); await clicar(/^Espanhol$/); await clicar(/^Português$/); await p.waitForTimeout(300);
ok('2 "Atendo fora do Brasil" está à vista sem digitar nada', await p.evaluate(() => [...document.querySelectorAll('#app button')].some((x) => /^Atendo fora do Brasil$/.test(x.textContent.trim()) && x.offsetParent)));
await clicar(/^Atendo fora do Brasil$/); await p.waitForTimeout(700);
const paises = await p.evaluate(() => [...document.querySelectorAll('#cv-pais option')].map((o) => o.value));
ok('3 a Colômbia está na lista de países', paises.indexOf('CO') >= 0, paises.length);
await p.selectOption('#cv-pais', 'CO'); await p.waitForTimeout(1500);
await p.fill('#cv-cid-fora', 'Medellín'); await p.waitForTimeout(600); await clicar(/^Usar esta cidade$/); await p.waitForTimeout(700);
t = await txt();
ok('4 cidade da Colômbia aceita (Medellín)', /Medellín, Colômbia/.test(t), (t.match(/ONDE VOCÊ ATENDE.{0,120}/) || [])[0]);
ok('5 nada falta para continuar', !/Para continuar falta/.test(t), (t.match(/Para continuar falta[^.]*/) || [])[0]);
// 3. formação, serviços (sessão e pacotes) e gravação
await p.evaluate(() => { const o = window.STORE.loadOnb('treinador');
  window.STORE.saveOnb(Object.assign(o, { formacao: 'Tecnólogo en Actividad Física — SENA (Colombia)', pitch: 'Clases individuales online en vivo, 60 minutos.', cref: '',
    services: [{ kind: 'avulsa', title: 'Clase individual online', inc: '60 minutos en vivo', fmt: 'online', acc: 'aceite', price: '90' }].concat([8, 10, 12, 16].map((n, i) => ({ kind: 'pacote', title: 'Pacote de ' + n + ' aulas', inc: n + ' aulas individuais de 60 minutos', fmt: 'online', acc: 'aceite', price: String(600 + i * 150) }))) })); });
const o0 = await p.evaluate(() => { const o = window.STORE.loadOnb('treinador'); return { pais: o.pais, city: o.city, pres: !!o.pres, onl: !!o.onl, langs: o.langs }; });
ok('6 cadastro guardou: Colômbia, só online, espanhol', o0.pais === 'CO' && o0.city === 'Medellín, Colômbia' && !o0.pres && o0.onl && o0.langs.es && !o0.langs.pt, o0);
reqs.length = 0;
const res = await p.evaluate(() => window.CONTA.saveTrainer(window.STORE.loadOnb('treinador')).then((r) => ({ ok: r && r.ok, msg: r && (r.msg || r.status) }))); await p.waitForTimeout(800);
const tr = reqs.filter((x) => /\/rest\/v1\/trainers/.test(x[1]) && /POST|PATCH/.test(x[0])).pop(), linha = tr ? [].concat(JSON.parse(tr[2]))[0] : {};
ok('7 o banco aceita o perfil (nenhuma regra recusada)', recusas.length === 0 && !!res.ok, { recusas, res });
ok('8 perfil vai com país CO, cidade, só online e espanhol', linha.country === 'CO' && linha.locality === 'Medellín, Colômbia' && linha.city_id === null && JSON.stringify(linha.formats) === '["online"]' && JSON.stringify(linha.languages) === '["es"]', linha);
ok('9 sem CREF, e a formação colombiana vai junto', linha.cref === null && linha.education === 'Tecnólogo en Actividad Física — SENA (Colombia)', [linha.cref, linha.education]);
const of = reqs.filter((x) => /\/rest\/v1\/offers/.test(x[1]) && x[0] === 'POST').pop(), ofs = of ? JSON.parse(of[2]) : [];
ok('10 cinco ofertas: a aula avulsa e os pacotes de 8, 10, 12 e 16', ofs.length === 5 && ofs.map((x) => x.title).join('|') === 'Clase individual online|Pacote de 8 aulas|Pacote de 10 aulas|Pacote de 12 aulas|Pacote de 16 aulas', ofs.map((x) => x.title));
ok('11 aula avulsa com preço por sessão', ofs[0] && ofs[0].unit === 'sessao' && ofs[0].price_cents === 9000 && ofs[0].format === 'online' && ofs[0].key === 'principal', ofs[0]);
ok('12 pacote é pagamento único com o preço total', ofs.slice(1).every((x) => x.unit === 'pagamento_unico' && x.pricing_mode === 'one_time' && x.kind === 'Pacote' && x.format === 'online') && ofs[1].price_cents === 60000 && ofs[4].price_cents === 105000, ofs.slice(1).map((x) => [x.unit, x.price_cents]));
// 4. perfil público: formação declarada e o preço do pacote com a unidade certa
const slug = await (await fetch(B + '/dados/inicio')).json().then((d) => d.items[0][0]);
const c2 = await b.newContext({ viewport: { width: 1280, height: 900 } });
await c2.route('**/rycaxboqkkiopjdecgld.supabase.co/**', (r) => { const u = r.request().url();
  if (/\/rest\/v1\/trainers\?select=slug,role_line/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ slug, role_line: '', pitch: 'Clases individuales online en vivo.', bio: '', education: 'Tecnólogo en Actividad Física — SENA (Colombia)', external_handle: '', origin: 'cadastro', cref: null, cref_status: 'nao_informado', availability: 'aceita', availability_informed_on: null, area: null, regions: [], offers: [{ title: 'Pacote de 8 aulas', price_cents: 60000, unit: 'pagamento_unico', status: 'publicada', headline: true, sort: 0 }, { title: 'Clase individual online', price_cents: 9000, unit: 'sessao', status: 'publicada', headline: false, sort: 1 }, { title: 'Pacote de 16 aulas', price_cents: 105000, unit: 'pagamento_unico', status: 'publicada', headline: false, sort: 4 }, { title: 'Rascunho', price_cents: 5000, unit: 'aula', status: 'rascunho', headline: false, sort: 5 }], reviews: [] }]) });
  return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '[]' }); });
const p2 = await c2.newPage(); p2.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
await p2.goto(B + '/treinador/' + slug, { waitUntil: 'load' });
await p2.waitForFunction(() => /SENA/.test(document.getElementById('app').innerText), null, { timeout: 20000 }).catch(() => {});
const t2 = await p2.evaluate(() => document.getElementById('app').innerText.replace(/\s+/g, ' '));
ok('13 perfil público mostra a formação como declarada pelo treinador', /Formação.{0,10}Tecnólogo en Actividad Física — SENA \(Colombia\).{0,10}Declarada pelo treinador/i.test(t2), (t2.match(/.{0,60}SENA.{0,60}/) || ['sem formação na tela'])[0]);
const sv = await p2.evaluate(() => [...document.querySelectorAll('#app .vfp-plans .plan')].map((e) => e.innerText.replace(/\s+/g, ' ')));
ok('14a seção de serviços lista os 3 publicados (sem o rascunho), o principal primeiro', sv.length === 3 && /Pacote de 8 aulas/.test(sv[0]) && /Clase individual online/.test(sv[1]) && /Pacote de 16 aulas/.test(sv[2]) && !sv.some((x) => /Rascunho/.test(x)), sv);
ok('14b cada serviço com preço e unidade', /R\$ ?600.{0,4}\/ pacote/i.test(sv[0] || '') && /R\$ ?90.{0,4}\/ sessão/i.test(sv[1] || '') && /R\$ ?1\.050.{0,4}\/ pacote/i.test(sv[2] || ''), sv);
ok('14c a seção não diz que não há serviços', !/Ainda sem serviços publicados/.test(t2), (t2.match(/.{0,40}Ainda sem serviços.{0,40}/) || [''])[0]);
ok('14 preço do pacote aparece como "/ pacote"', /Pacote de 8 aulas · R\$ ?600[^/]{0,6}\/ pacote/.test(t2), (t2.match(/Pacote de 8 aulas.{0,40}/) || ['sem pacote na tela'])[0]);
await c2.close();
ok('15 sem erro na página', errs.length === 0, errs);
await b.close();
console.log(falhas ? '!! ' + falhas + ' falha(s)' : 'treinador de fora: tudo certo'); process.exit(falhas ? 1 : 0);
