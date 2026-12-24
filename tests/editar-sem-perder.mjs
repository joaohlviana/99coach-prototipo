// Editar só um campo num aparelho novo não pode mudar o resto do que já está no servidor (serviços, preço, cidade, país, foto).
const { chromium } = (await import('node:module')).createRequire('/')(process.env.PW); let falhas = 0; const ok = (n, c, x) => { if (!c) falhas++; console.log((c ? '✓ ' : '✗ ') + n + (c || x == null ? '' : ' → ' + JSON.stringify(x).slice(0, 400))); };
const b = await chromium.launch();
const T = { br: { id: 'T1', slug: 'ze', name: 'Zé Silva', city_id: 7, country: 'BR', locality: null, regions: ['Centro'], formats: ['presencial', 'online'], languages: ['pt', 'en'], specialty: 'Musculação', cref: null, status: 'publicado', pitch: 'Oi', bio: 'Bio antiga', education: 'USP', experience: '10 anos', availability: 'aceita', availability_informed_on: '2026-12-01', photo_url: 'https://x/f.jpg', external_handle: '@ze.treina' } };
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
  ok(k + ': só a biografia muda no perfil', row.bio === 'Bio nova' && ['name', 'city_id', 'country', 'locality', 'pitch', 'education', 'experience', 'availability', 'availability_informed_on', 'photo_url', 'external_handle'].every((f) => row[f] === T[k][f]), row);
  ok(k + ': serviços iguais (preço com centavos, pacote, sob consulta)', of.length === OF.length && of.every((o, i) => ['key', 'title', 'includes', 'format', 'price_cents', 'unit', 'pricing_mode', 'flow'].every((f) => o[f] === OF[i][f])), of);
  if (k === 'br') {
    // o cadastro só pede o que é salvo na conta, e não oferece aceite (a compra pelo site cobra na hora)
    const visto = []; for (const sec of ['apresentacao', 'atendimento', 'disponibilidade', 'servicos']) { await p.evaluate((x) => { const s = STORE.loadOnb('treinador'); STORE.saveOnb(Object.assign(s, { step: 'sec', sec: x, svcEdit: x === 'servicos' ? 0 : null, svcDraft: x === 'servicos' ? s.services[0] : null })); }, sec); await p.goto('http://localhost:5173/?s=' + sec); await p.goto('http://localhost:5173/app#onboarding-treinador', { waitUntil: 'load' }); await p.waitForSelector('#app .onb-sec'); await p.waitForTimeout(500); visto.push(await p.evaluate(() => document.getElementById('app').innerText)); if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/cad-' + sec + '.png', fullPage: true }); }
    ok('a data das vagas é a que foi informada', /Informado em 01\/12\./.test(visto[2]), visto[2]); ok('sem campo que não é salvo e sem "sujeito ao seu aceite"', /Como você trabalha/i.test(visto[0]) && /Regiões de/i.test(visto[1]) && /aceita novos alunos/i.test(visto[2]) && /Salvar serviço/i.test(visto[3]) && !visto.some((t) => /Treina alunos desde|Onde acontecem as sessões|Só no Paraná|horários livres|Períodos|aceite|Como o aluno contrata/i.test(t)), visto.map((t) => t.slice(0, 300)));
    ok('Instagram: aceita @, usuário ou endereço; recusa o resto', await p.evaluate(() => [['@Ze.Treina', 'ze.treina'], ['ze_1', 'ze_1'], ['https://www.instagram.com/ze.treina/?hl=pt', 'ze.treina'], ['', ''], ['ze treina', null], ['instagram.com/p/abc', null], ['<b>', null]].every(([v, c]) => CONTA.instagram(v) === c)));
    ok('preço digitado vira centavos certos', await p.evaluate(() => [['90,50', 9050], ['1.200', 120000], ['1.200,5', 120050], ['80', 8000], ['90.5', 9050], ['', null], ['abc', null], [',', null]].every(([v, c]) => CONTA.centavos(v) === c)));
    // campo do Instagram no cadastro: vem preenchido, recusa o que não é usuário e grava o certo
    const abreIg = async () => { await p.evaluate(() => { const st = STORE.loadOnb('treinador'); STORE.saveOnb(Object.assign(st, { step: 'sec', sec: 'instagram', scn: null, svcEdit: null })); NAV.go('home', {}, null); }); await p.waitForTimeout(400); await p.evaluate(() => NAV.go('onboarding', { flow: 'treinador' }, null)); await p.waitForSelector('#cg-ig', { timeout: 8000 }); await p.waitForTimeout(1200); };
    await abreIg(); ok('o Instagram salvo aparece no campo', (await p.inputValue('#cg-ig')) === 'ze.treina', await p.inputValue('#cg-ig'));
    if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/ig-cadastro.png' });
    const salva = () => p.locator('#app button:visible', { hasText: /^\s*Salvar/ }).first().click();
    log.length = 0; await p.fill('#cg-ig', 'nome com espaço'); await salva(); await p.waitForTimeout(500);
    ok('usuário inválido: avisa e não grava', (await p.locator('#app .field__err:visible').count()) === 1 && !log.length, log);
    await p.fill('#cg-ig', 'https://instagram.com/Novo.Ze/'); await salva(); await p.waitForTimeout(1500);
    ok('usuário novo é gravado com @', log.some((l) => l[0] === 'PATCH' && /^trainers/.test(l[1]) && l[2].external_handle === '@novo.ze'), log.map((l) => [l[1], l[2] && l[2].external_handle]));
    // alguém (administração ou outro aparelho) muda a apresentação e o preço; este aparelho, com a versão antiga, muda só a formação
    const guarda = { t: { ...T.br }, o: OF[0].price_cents }; T.br.pitch = 'Texto novo da administração'; OF[0].price_cents = 20000;
    log.length = 0; const r = await p.evaluate(() => CONTA.saveTrainer(Object.assign({}, STORE.loadOnb('treinador'), { formacao: 'Unicamp' })));
    const w = (log.find((l) => l[0] === 'PATCH' && /^trainers/.test(l[1])) || [])[2] || {}, wo = (log.find((l) => l[0] === 'POST' && /^offers/.test(l[1])) || [])[2] || [{}];
    ok('dado antigo não passa por cima do novo', w.pitch === 'Texto novo da administração' && wo[0].price_cents === 20000 && w.education === 'Unicamp', [w, wo[0]]);
    ok('o aparelho recebe o que mudou', r.novos && r.novos.pitch === 'Texto novo da administração' && r.novos.services[0].price === '200', r.novos);
    log.length = 0; await p.evaluate(() => CONTA.saveTrainer(Object.assign({}, STORE.loadOnb('treinador'), { pitch: 'Mudei aqui' })));
    ok('mudou nos dois lugares: vale o que a pessoa acabou de escrever', ((log.find((l) => l[0] === 'PATCH' && /^trainers/.test(l[1])) || [])[2] || {}).pitch === 'Mudei aqui');
    // abrir o cadastro com a cópia antiga guardada (sem base, como nos aparelhos de hoje): a tela mostra o que está no servidor
    T.br.bio = 'Bio do servidor'; await p.evaluate(() => { localStorage.removeItem('c99.cadastro.base'); const s = STORE.loadOnb('treinador'); s.bio = 'Bio velha'; STORE.saveOnb(s); });
    log.length = 0; await p.reload({ waitUntil: 'load' }); await p.evaluate(() => NAV.go('onboarding', { flow: 'treinador' }, null)); await p.waitForTimeout(1800);
    const d = await p.evaluate(() => { const s = STORE.loadOnb('treinador'); return { bio: s.bio, pitch: s.pitch, preco: (s.services[0] || {}).price, cidade: s.city }; });
    ok('ao abrir, o cadastro mostra o que está no servidor e não grava nada', d.bio === 'Bio do servidor' && d.pitch === 'Texto novo da administração' && d.preco === '200' && d.cidade === 'Londrina, PR' && !log.length, [d, log.map((l) => l[1])]);
    Object.assign(T.br, guarda.t); OF[0].price_cents = guarda.o;
    log.length = 0; await p.evaluate(() => CONTA.saveTrainer(Object.assign({}, STORE.loadOnb('treinador'), { services: [] })));
    ok('tirar todos os serviços tira do ar', log.some((l) => l[0] === 'PATCH' && /^offers\?trainer_id=eq\.T1&status=eq\.publicada/.test(l[1]) && l[2].status === 'retirada'), log.map((l) => l[1]));
  }
  await c.close();
}
await b.close(); console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO OK'); process.exit(falhas ? 1 : 0);
