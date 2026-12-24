// Editar só um campo num aparelho novo não pode mudar o resto do que já está no servidor (serviços, preço, cidade, país, foto).
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 400))); };
const b = await chromium.launch();
const T = { br: { id: 'T1', slug: 'ze', name: 'Zé Silva', city_id: 7, country: 'BR', locality: null, regions: ['Centro'], formats: ['presencial', 'online'], languages: ['pt', 'en'], specialty: 'Musculação', cref: null, status: 'publicado', pitch: 'Oi', bio: 'Bio antiga', education: 'USP', experience: '10 anos', availability: 'aceita', availability_informed_on: '2026-12-01', photo_url: 'https://x/f.jpg' } };
T.fora = { ...T.br, city_id: null, country: 'PT', locality: 'Lisboa, Portugal' };
const OF = [{ key: 'principal', title: 'Mensal', includes: 'a\nb', format: 'online', price_cents: 18050, unit: 'mes', pricing_mode: 'recurring', flow: 'pedido', sort: 0 }, { key: 'oferta_2', title: 'Pacote 8', includes: '8 aulas', format: 'presencial', price_cents: 120000, unit: 'pagamento_unico', pricing_mode: 'one_time', flow: 'pedido', sort: 1 }, { key: 'oferta_3', title: 'Consulta', includes: 'x', format: 'presencial', price_cents: null, unit: null, pricing_mode: 'one_time', flow: 'consulta', sort: 2 }];
for (const k of ['br', 'fora']) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }), log = [];
  await c.route('**/rycaxboqkkiopjdecgld.supabase.co/**', async (r) => { const q = r.request(), u = new URL(q.url()), p = u.pathname.replace('/rest/v1/', ''), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' }, j = (d, s) => r.fulfill({ status: s || 200, headers: H, body: JSON.stringify(d) });
    if (q.method() === 'OPTIONS') return j({}); const body = q.postData() ? JSON.parse(q.postData()) : null; if (q.method() !== 'GET' && /^(trainers|offers|trainer_sports)|ensure_city/.test(p)) log.push([q.method(), p + u.search, body]);
    if (/auth\/v1\/token/.test(p)) return j({ access_token: 't', refresh_token: 'r', user: { id: 'u1', email: 'z@x.com' } });
    if (p === 'trainers') return j(/user_id=eq/.test(u.search) ? [T[k]] : []); if (p === 'offers') return j(q.method() === 'GET' ? OF : []); if (p === 'trainer_sports') return j([{ sport_slug: 'musculacao' }]);
    if (p === 'cities') return j([{ name: 'Londrina', uf: 'PR' }]); if (p === 'rpc/ensure_city') return j(7); if (p === 'profiles') return j([{ id: 'u1', roles: ['treinador'], display_name: 'Zé' }]); return j([]); });
  const p = await c.newPage(); await p.goto('http://localhost:5173/app#onboarding-entrar'); await p.waitForSelector('#onb-senha'); await p.fill('#onb-email', 'z@x.com'); await p.fill('#onb-senha', 'senha-forte-1'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  log.length = 0; await p.evaluate(() => CONTA.saveTrainer(Object.assign({}, STORE.loadOnb('treinador'), { bio: 'Bio nova' })));
  const row = (log.find((l) => l[0] === 'PATCH' && /^trainers/.test(l[1])) || [])[2] || {}, of = (log.find((l) => l[0] === 'POST' && /^offers/.test(l[1])) || [])[2] || [];
  ok(k + ': só a biografia muda no perfil', row.bio === 'Bio nova' && ['name', 'city_id', 'country', 'locality', 'pitch', 'education', 'experience', 'availability', 'photo_url'].every((f) => row[f] === T[k][f]), row);
  ok(k + ': serviços iguais (preço com centavos, pacote, sob consulta)', of.length === OF.length && of.every((o, i) => ['key', 'title', 'includes', 'format', 'price_cents', 'unit', 'pricing_mode', 'flow'].every((f) => o[f] === OF[i][f])), of);
  if (k === 'br') {
    ok('preço digitado vira centavos certos', await p.evaluate(() => [['90,50', 9050], ['1.200', 120000], ['1.200,5', 120050], ['80', 8000], ['90.5', 9050], ['', null], ['abc', null], [',', null]].every(([v, c]) => CONTA.centavos(v) === c)));
    log.length = 0; await p.evaluate(() => CONTA.saveTrainer(Object.assign({}, STORE.loadOnb('treinador'), { services: [] })));
    ok('tirar todos os serviços tira do ar', log.some((l) => l[0] === 'PATCH' && /^offers\?trainer_id=eq\.T1&status=eq\.publicada/.test(l[1]) && l[2].status === 'retirada'), log.map((l) => l[1]));
  }
  await c.close();
}
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
