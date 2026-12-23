// Catálogo lido no servidor para montar as páginas públicas (o que o Google lê).
// Fonte: public/data/treinadores.json (a mesma cópia que o app usa) e public/js/sports.js (cadastro único de esportes).
// Regras do plano: nada inventado; perfil importado é identificado como importado; sem treinador, a página não existe (404).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
// Endereço oficial: quando o domínio 99coach.com.br está ligado ao projeto na Vercel, o site assume www.99coach.com.br
// e libera a indexação sozinho (vale a partir da publicação seguinte). SITE_URL e INDEXAR continuam valendo se definidos.
// A publicação de produção na Vercel (VERCEL_ENV=production) é sempre o site oficial: o domínio principal do projeto
// pode aparecer como o endereço *.vercel.app, e aí o site inteiro ficava com noindex e canônicas erradas (achado em 18/11).
// Prévias (VERCEL_ENV=preview) e o ambiente local continuam fora do Google.
const NO_DOMINIO = process.env.VERCEL_ENV === 'production' || /(^|\.)99coach\.com\.br$/.test(process.env.VERCEL_PROJECT_PRODUCTION_URL || '');
export const SITE = process.env.SITE_URL || (NO_DOMINIO ? 'https://www.99coach.com.br' : 'https://99coach-prototipo-39pr.vercel.app');
// homologação não é indexada; no domínio oficial (ou com INDEXAR=1) é
export const INDEXAR = process.env.INDEXAR === '1' || (NO_DOMINIO && process.env.INDEXAR !== '0');

const UF = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' };
// mesmas equivalências do app: quem ensina boxe também aparece em Lutas, etc.
const ALIAS = { 'jiu-jitsu': ['lutas'], boxe: ['lutas'], 'muay-thai': ['lutas'], judo: ['lutas'], karate: ['lutas'], taekwondo: ['lutas'], mma: ['lutas'], 'krav-maga': ['lutas'], capoeira: ['lutas'], ballet: ['danca'], triatlo: ['corrida', 'natacao', 'ciclismo'], hidroginastica: ['natacao'], esgrima: ['lutas'], futsal: ['futebol'], 'volei-de-praia': ['volei'] };

export const slug = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const FOTOS = 'https://rycaxboqkkiopjdecgld.supabase.co/storage/v1/object/public/trainer-photos/';
export const miniDe = (u) => (u && u.startsWith(FOTOS) && !u.startsWith(FOTOS + 'mini/') ? FOTOS + 'mini/' + u.slice(FOTOS.length) : (u || ''));
export const fotoDe = (v) => !v ? '' : (/^https?:/.test(v) ? v : FOTOS + (v.startsWith('legado/') ? v : 'legado/' + v));
// Textos de busca: o serviço que a pessoa digita ("personal trainer", "aulas de judô") e a cidade vêm primeiro.
// Cada esporte com o nome do serviço como a pessoa busca (e como se diz em português): "aulas de nutrição" não existe.
const SERVICO = {
  musculacao: 'Personal trainer de musculação', funcional: 'Personal trainer de treino funcional', calistenia: 'Personal trainer de calistenia',
  crossfit: 'Coach de CrossFit', condicionamento: 'Preparador físico', nutricao: 'Nutricionista esportivo', fisioterapia: 'Fisioterapeuta',
  'bem-estar': 'Profissional de bem-estar', corrida: 'Assessoria de corrida', ciclismo: 'Treinador de ciclismo', triatlo: 'Treinador de triatlo',
  lpo: 'Treinador de LPO', hyrox: 'Treinador de Hyrox', futebol: 'Treinador de futebol', futsal: 'Treinador de futsal', basquete: 'Treinador de basquete',
  volei: 'Treinador de vôlei', 'volei-de-praia': 'Treinador de vôlei de praia', lutas: 'Aulas de lutas', alongamento: 'Aulas de alongamento', danca: 'Aulas de dança',
  natacao: 'Aulas de natação', ginastica: 'Aulas de ginástica', hidroginastica: 'Aulas de hidroginástica', patinacao: 'Aulas de patinação', escalada: 'Aulas de escalada',
  tenis: 'Aulas de tênis', 'tenis-de-mesa': 'Aulas de tênis de mesa', esgrima: 'Aulas de esgrima', golfe: 'Aulas de golfe', capoeira: 'Aulas de capoeira', boxe: 'Aulas de boxe'
};
export const servicoDe = (slugEsporte, rotulo) => SERVICO[slugEsporte] || (rotulo ? 'Aulas de ' + rotulo : 'Treinador');
// sem treino pelo app nestes (não são treino)
export const semTreino = (slugEsporte) => slugEsporte === 'nutricao' || slugEsporte === 'fisioterapia' || slugEsporte === 'bem-estar';
// nome vindo de rede social: tira letras enfeitadas, emoji e o que vem depois de barra ou traço vertical
export const nomeLimpo = (n) => { const s = String(n || '').normalize('NFKC').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').split(/\s*[|/•·]\s*/)[0].replace(/\s+/g, ' ').trim(); return s || String(n || '').trim(); };
export const cidadeUF = (label) => { const [c, uf] = String(label || '').split(', '); return uf ? `${c} (${uf})` : c; };
// o Google corta perto de 60 caracteres: escolhe a primeira versão que cabe junto com " | 99coach"
export const caber = (...opcoes) => opcoes.find((o) => o.length <= 50) || opcoes[opcoes.length - 1] || '';
// descrição: até 155 caracteres, cortando em fim de frase ou de palavra
export const resumo = (txt, max = 155) => { const t = String(txt).replace(/\s+/g, ' ').trim(); if (t.length <= max) return t; const c = t.slice(0, max); const p = c.lastIndexOf('. '); return p > 80 ? c.slice(0, p + 1) : c.slice(0, c.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…'; };
let cache = null;
// perfis tirados do ar depois do último build (pausados por pedido de remoção ou retirados pela equipe):
// somem das listas na hora, sem esperar um novo build. A lista é conferida no banco a cada 5 minutos.
let OCULTOS = new Set(), ocultosEm = 0, ocultosP = null;
const SBX = 'https://rycaxboqkkiopjdecgld.supabase.co', SBXKEY = 'sb_publishable_dPQ0596gx0ok94wUE4POtw_T-QjY8Cq';
function atualizarOcultos() {
  if (ocultosP) return ocultosP;
  ocultosP = fetch(SBX + '/rest/v1/rpc/hidden_trainer_slugs', { headers: { apikey: SBXKEY }, next: { revalidate: 300 }, signal: AbortSignal.timeout(2500) })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (Array.isArray(d)) { const novo = new Set(d.map((x) => (typeof x === 'string' ? x : x && x.hidden_trainer_slugs)).filter(Boolean)); if (novo.size !== OCULTOS.size || [...novo].some((x) => !OCULTOS.has(x))) { OCULTOS = novo; cache = null; } } })
    .catch(() => {}).finally(() => { ocultosEm = Date.now(); ocultosP = null; });
  return ocultosP;
}
await atualizarOcultos();
export const ocultoAgora = (id) => OCULTOS.has(id);
function linha(r, bySlug) {
  const own = (r[5] || []).filter((s) => bySlug[s]);
  const all = new Set(own); (r[5] || []).forEach((s) => (ALIAS[s] || []).forEach((a) => all.add(a)));
  return { id: r[0], name: r[1], ini: r[2] || '', photo: fotoDe(r[3]), spec: r[4] || '', sports: [...all], city: r[6] || '', pres: (r[7] || '').includes('p') && !!r[6], onl: (r[7] || '').includes('o'), pub: r[8] || '', importado: (r[9] || 'importado') === 'importado', teste: r[9] === 'demonstracao', ig: /^@?[A-Za-z0-9._]{1,30}$/.test(r[10] || '') ? String(r[10]).replace(/^@/, '') : '',
    // fora do Brasil: país (ISO) e local por extenso; não entram nas páginas por cidade/estado do Brasil, só na busca "Worldwide"
    pais: /^[A-Z]{2}$/.test(r[11] || '') ? r[11] : '', local: r[11] ? String(r[12] || '') : '' };
}
function load() {
  if (Date.now() - ocultosEm > 300000) atualizarOcultos();
  if (cache) return cache;
  // cadastro de esportes: o arquivo do navegador é avaliado com um "window" de mentira
  const w = { __IMG: {} };
  new Function('window', readFileSync(path.join(ROOT, 'public/js/sports.js'), 'utf8'))(w);
  const sports = w.SPORTS.list.map((s) => ({ slug: s.slug, label: s.label, group: s.group, photo: s.photo || '', foto: ['webp', 'jpg', 'png'].map((e) => s.photo ? 'img/' + s.photo + '.' + e : '').find((f) => f && existsSync(path.join(ROOT, 'public', f))) ? '/' + ['webp', 'jpg', 'png'].map((e) => 'img/' + s.photo + '.' + e).find((f) => existsSync(path.join(ROOT, 'public', f))) : '' }));
  const bySlug = Object.fromEntries(sports.map((s) => [s.slug, s]));
  const raw = JSON.parse(readFileSync(path.join(ROOT, 'public/data/treinadores.json'), 'utf8'));
  const trainers = (raw.items || []).filter((r) => !OCULTOS.has(r[0])).map((r) => linha(r, bySlug)).filter((t) => t.id && t.name && !(INDEXAR && t.teste)); // perfil de teste não existe no site oficial (nem com noindex)
  const byId = new Map(trainers.map((t) => [t.id, t]));
  const cities = new Map(); // slug -> { label, n }
  trainers.forEach((t) => { if (!t.city) return; const k = slug(t.city); const c = cities.get(k) || { slug: k, label: t.city, n: 0 }; c.n++; cities.set(k, c); });
  const bySport = new Map(sports.map((s) => [s.slug, []]));
  trainers.forEach((t) => t.sports.forEach((s) => bySport.get(s) && bySport.get(s).push(t)));
  // mesmo profissional importado duas vezes (mesmo nome e mesma cidade): vale o publicado primeiro
  const grupo = new Map();
  trainers.forEach((t) => { const k = slug(t.name) + '|' + slug(t.city); const g = grupo.get(k); if (!g || (t.pub || '9') < (g.pub || '9') || ((t.pub || '9') === (g.pub || '9') && t.id < g.id)) grupo.set(k, t); });
  trainers.forEach((t) => { const g = grupo.get(slug(t.name) + '|' + slug(t.city)); t.canon = g && g.id !== t.id ? g.id : ''; });
  cache = { sports, bySlug, trainers, byId, cities, bySport, baixadoEm: raw.baixadoEm || '', rows: raw.items || [], fotos: raw.fotos || '' };
  return cache;
}

export function esportes() { const c = load(); return c.sports.map((s) => ({ ...s, n: lista(s.slug, '').length })).filter((s) => s.n > 0); }
export function esporte(s) { return load().bySlug[s] || null; }
export function cidade(k) { return load().cities.get(k) || null; }
export function treinador(id) { return load().byId.get(id) || null; }
export function todos() { return load().trainers; }
// quantos treinadores publicados e em quantos países (o Brasil conta como um): o número do topo da página inicial
export function totais() { const T = load().trainers, p = new Set(); let br = false; T.forEach((t) => { if (t.pais) p.add(t.pais); else br = true; }); return { n: T.length, modalidades: esportes().filter((s) => s.n > 0).length, paises: p.size + (br ? 1 : 0) }; }
export const fraseTotaisCurta = (x) => x.n.toLocaleString('pt-BR') + ' treinadores · ' + x.paises + (x.paises === 1 ? ' país' : ' países');
export const fraseTotais = (x) => x.n.toLocaleString('pt-BR') + ' treinadores · ' + x.modalidades + ' modalidades · ' + x.paises + (x.paises === 1 ? ' país' : ' países');
// treinadores fora do Brasil, agrupados por país (para a página Worldwide)
export function mundo() {
  const g = new Map();
  load().trainers.filter((t) => t.pais).forEach((t) => { const k = t.pais; const pais = (t.local.split(', ').slice(-1)[0]) || k; const x = g.get(k) || { codigo: k, pais, itens: [] }; x.itens.push(t); g.set(k, x); });
  return [...g.values()].sort((a, b) => b.itens.length - a.itens.length || a.pais.localeCompare(b.pais, 'pt-BR'));
}
// Cidades próximas com profissional presencial: distância em linha reta entre os centros dos municípios (base pública de coordenadas).
let coords = null;
function coordenadas() {
  if (coords) return coords;
  coords = new Map();
  try { JSON.parse(readFileSync(path.join(ROOT, 'public/data/municipios.json'), 'utf8')).items.forEach((m) => coords.set(slug(m[0] + ', ' + m[1]), [m[2], m[3]])); } catch (_) {}
  return coords;
}
const km = (a, b) => { const r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r, h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
export function cidadesProximas(k, n = 6, maxKm = 150) {
  const c = coordenadas(), eu = c.get(k); if (!eu) return [];
  return cidades(1).filter((x) => x.slug !== k && c.has(x.slug)).map((x) => ({ ...x, km: Math.round(km(eu, c.get(x.slug))) })).filter((x) => x.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, n);
}
export function todasCidades() { return [...load().cities.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')); }
export function atualizadoEm() { return load().baixadoEm; }
export const nomeUF = (label) => { const uf = (label.split(', ')[1] || ''); return UF[uf] || uf; };
export const curta = (label) => String(label || '').split(',')[0];
// estados: código em minúsculas no endereço (/treinadores/musculacao/pr) e a preposição certa ("no Paraná", "em Goiás", "na Bahia")
const NA = { BA: 'na', PB: 'na' }, EM = { AL: 1, GO: 1, MT: 1, MS: 1, MG: 1, PE: 1, RO: 1, RR: 1, SC: 1, SP: 1, SE: 1 };
export const ehUF = (k) => typeof k === 'string' && /^[a-z]{2}$/.test(k) && !!UF[k.toUpperCase()];
export const nomeDoUF = (k) => UF[String(k).toUpperCase()] || '';
export const noUF = (k) => { const U = String(k).toUpperCase(); return (NA[U] || (EM[U] ? 'em' : 'no')) + ' ' + (UF[U] || U); };
const doUF = (t, k) => !!t.city && t.city.slice(-4) === ', ' + String(k).toUpperCase();
// estados com profissional presencial daquele esporte (ou de qualquer esporte), do mais numeroso para o menos
export function estadosDo(sportSlug) {
  const n = new Map(), base = sportSlug ? (load().bySport.get(sportSlug) || []) : load().trainers;
  base.forEach((t) => { if (t.pres && t.city) { const k = t.city.slice(-2).toLowerCase(); if (ehUF(k)) n.set(k, (n.get(k) || 0) + 1); } });
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => ({ uf: k, nome: nomeDoUF(k), n: v }));
}
export function listaUF(k) { return load().trainers.filter((t) => t.pres && doUF(t, k)); }
export function cidadesDoUF(k, sportSlug) { return (sportSlug ? cidadesDo(sportSlug, 1) : cidades(1)).filter((c) => c.label.slice(-2).toLowerCase() === k); }
export function esportesNoUF(k) { const c = load(); return c.sports.map((s) => ({ ...s, n: (c.bySport.get(s.slug) || []).filter((t) => t.pres && doUF(t, k)).length })).filter((s) => s.n > 0).sort((a, b) => b.n - a.n); }

// treinadores de um esporte; com cidade: só quem atende presencialmente lá; 'online': só quem atende online
export function lista(sportSlug, onde) {
  const base = load().bySport.get(sportSlug) || [];
  if (onde === 'online') return base.filter((t) => t.onl);
  // "Worldwide": Brasil e outros países
  if (onde === 'mundo') return base.filter((t) => t.pres || t.onl || t.pais || !t.city);
  if (ehUF(onde)) return base.filter((t) => t.pres && doUF(t, onde));
  if (onde) return base.filter((t) => t.pres && slug(t.city) === onde);
  // "qualquer formato", Brasil inteiro: quem atende presencialmente ou online, e também o perfil do Brasil sem cidade informada
  // (ele não entra em página de cidade nem de estado, mas existe e aparece na lista geral, igual ao app)
  return base.filter((t) => t.pres || t.onl || (!t.city && !t.pais));
}
// cidades com treinadores presenciais daquele esporte, da mais numerosa para a menos
export function cidadesDo(sportSlug, min = 1) {
  const n = new Map();
  (load().bySport.get(sportSlug) || []).forEach((t) => { if (t.pres) { const k = slug(t.city); n.set(k, (n.get(k) || 0) + 1); } });
  return [...n.entries()].filter(([, v]) => v >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => ({ ...load().cities.get(k), n: v }));
}
export function esportesDe(t) {
  const c = load(); const low = (t.spec || '').toLowerCase();
  const pos = (s) => { const i = low.indexOf(s.label.toLowerCase()); return i < 0 ? 1e6 : i; };
  return t.sports.map((s) => c.bySlug[s]).filter(Boolean).map((s, i) => [s, i]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map((x) => x[0]);
}
export const plural = (n, a, b) => `${n.toLocaleString('pt-BR')} ${n === 1 ? a : b}`;

// Situação atual no banco (a retirada vale na hora, sem esperar o próximo build).
// Responde true/false; null quando o banco não respondeu (aí vale o catálogo do build).
const SB = process.env.SB_TESTE || 'https://rycaxboqkkiopjdecgld.supabase.co', SBKEY = 'sb_publishable_dPQ0596gx0ok94wUE4POtw_T-QjY8Cq';
export async function publicadoAgora(id) {
  try {
    const r = await fetch(`${SB}/rest/v1/trainers?select=status&slug=eq.${encodeURIComponent(id)}`, { headers: { apikey: SBKEY }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    const d = await r.json();
    return !!(d[0] && d[0].status === 'publicado');
  } catch { return null; }
}

// Perfil publicado depois do último build: busca direto no banco para a página existir na hora.
export async function treinadorAgora(id) {
  try {
    const q = `${SB}/rest/v1/trainers?select=slug,name,initials,photo_url,specialty,formats,published_at,origin,status,external_handle,cities(name,uf),trainer_sports(sport_slug)&status=eq.publicado&slug=eq.${encodeURIComponent(id)}`;
    const r = await fetch(q, { headers: { apikey: SBKEY }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(2500) });
    if (!r.ok) return null;
    const t = (await r.json())[0]; if (!t) return null;
    const city = t.cities ? t.cities.name + ', ' + t.cities.uf : '';
    const f = (t.formats || []).includes('presencial') && city ? 'p' : '';
    return linha([t.slug, t.name, t.initials || '', (t.photo_url || '').startsWith(FOTOS) || t.origin !== 'importado' ? (t.photo_url || '') : '', t.specialty || '', (t.trainer_sports || []).map((x) => x.sport_slug), city, f + ((t.formats || []).includes('online') ? 'o' : ''), (t.published_at || '').slice(0, 10), t.origin || '', t.external_handle || ''], load().bySlug);
  } catch { return null; }
}

// todos os profissionais presenciais de uma cidade (qualquer esporte) e os esportes com gente ali
export function listaCidade(k) { return load().trainers.filter((t) => t.pres && slug(t.city) === k); }
export function esportesNaCidade(k) { const c = load(); return c.sports.map((s) => ({ ...s, n: (c.bySport.get(s.slug) || []).filter((t) => t.pres && slug(t.city) === k).length })).filter((s) => s.n > 0).sort((a, b) => b.n - a.n); }
export function cidades(min = 1) { return [...load().cities.values()].map((c) => ({ ...c, n: listaCidade(c.slug).length })).filter((c) => c.n >= min).sort((a, b) => b.n - a.n); }

// Fatias do catálogo para o navegador: só as linhas de uma modalidade, ou de um perfil e seus vizinhos,
// em vez do arquivo inteiro. Mesmo formato de linha do arquivo completo.
export function fatiaEsporte(k) {
  const c = load(); if (!c.bySlug[k]) return null;
  const ids = new Set((c.bySport.get(k) || []).map((t) => t.id));
  const pos = [], items = c.rows.filter((r, i) => ids.has(r[0]) && (pos.push(i), true));
  return { fotos: c.fotos, baixadoEm: c.baixadoEm, esporte: k, items, pos };
}
// começo do catálogo (ordem de relevância) para a página inicial mostrar os primeiros sem baixar tudo
export function fatiaInicio(n = 160) {
  const c = load(), pos = [], items = [];
  // perfil tirado do ar depois do último build não vai para o navegador
  for (let i = 0; i < c.rows.length && items.length < n; i++) if (!OCULTOS.has(c.rows[i][0])) { items.push(c.rows[i]); pos.push(i); }
  return { fotos: c.fotos, baixadoEm: c.baixadoEm, total: c.rows.length, items, pos };
}
export function fatiaPerfil(id) {
  const c = load(), t = c.byId.get(id); if (!t) return null;
  const viz = new Set([id]);
  t.sports.forEach((s) => (c.bySport.get(s) || []).filter((x) => x.city && x.city === t.city).slice(0, 40).forEach((x) => viz.add(x.id)));
  const pos = [], items = c.rows.filter((r, i) => viz.has(r[0]) && (pos.push(i), true));
  return { fotos: c.fotos, baixadoEm: c.baixadoEm, perfil: id, items, pos };
}

// ── Cidades fora do Brasil ──────────────────────────────────────────────────────────────────────────────
// Cada cidade tem endereço próprio (/cidade/miami-us, /en/city/miami-us): nome da cidade em inglês + país (ISO).
// O local vem por extenso da fonte pública ("Miami, Estados Unidos"); o país, do código ISO.
const CID_MUNDO = {
  'Lisboa': { pt: 'Lisboa', en: 'Lisbon', es: 'Lisboa' }, 'Cidade do Cabo': { pt: 'Cidade do Cabo', en: 'Cape Town', es: 'Ciudad del Cabo' },
  'Amsterdã': { pt: 'Amsterdã', en: 'Amsterdam', es: 'Ámsterdam' }, 'London': { pt: 'Londres', en: 'London', es: 'Londres' },
  'New York': { pt: 'Nova York', en: 'New York', es: 'Nueva York' }, 'New York City': { pt: 'Nova York', en: 'New York', es: 'Nueva York' }, 'Edinburgh': { pt: 'Edimburgo', en: 'Edinburgh', es: 'Edimburgo' },
  'Berlin': { pt: 'Berlim', en: 'Berlin', es: 'Berlín' }, 'Abu Dhabi': { pt: 'Abu Dhabi', en: 'Abu Dhabi', es: 'Abu Dabi' },
  'Dublin': { pt: 'Dublin', en: 'Dublin', es: 'Dublín' }, 'Barcelona': { pt: 'Barcelona', en: 'Barcelona', es: 'Barcelona' },
  'Madrid': { pt: 'Madri', en: 'Madrid', es: 'Madrid' }, 'Porto': { pt: 'Porto', en: 'Porto', es: 'Oporto' },
  'Dubai': { pt: 'Dubai', en: 'Dubai', es: 'Dubái' }, 'Medellín': { pt: 'Medellín', en: 'Medellín', es: 'Medellín' }
};
const LOC = { pt: 'pt-BR', en: 'en', es: 'es' };
const paisNome = new Map();
export function nomePais(code, l = 'pt') {
  const k = l + code; if (paisNome.has(k)) return paisNome.get(k);
  let n = code; try { n = new Intl.DisplayNames([LOC[l] || l], { type: 'region' }).of(code) || code; } catch {}
  paisNome.set(k, n); return n;
}
// "Currently in Dallas, Estados Unidos" -> "Dallas"
const cidadeDoLocal = (local) => { const s = String(local || '').replace(/^currently in\s+/i, '').trim(); const i = s.lastIndexOf(', '); return (i > 0 ? s.slice(0, i) : s).trim(); };
export const nomeCidadeMundo = (cid, l = 'pt') => (CID_MUNDO[cid] && CID_MUNDO[cid][l]) || cid;
export const chaveCidadeMundo = (t) => t && t.pais && t.local ? slug(nomeCidadeMundo(cidadeDoLocal(t.local), 'en')) + '-' + t.pais.toLowerCase() : '';
// "Miami, United States" no idioma pedido
export const lugarMundo = (t, l = 'pt') => t && t.pais ? [t.local ? nomeCidadeMundo(cidadeDoLocal(t.local), l) : '', nomePais(t.pais, l)].filter(Boolean).join(', ') : '';
let mundoCache = null, mundoDe = null;
function cidadesDoMundo() {
  const c = load(); if (mundoCache && mundoDe === c) return mundoCache;
  const m = new Map();
  c.trainers.forEach((t) => { const k = chaveCidadeMundo(t); if (!k) return; const x = m.get(k) || { slug: k, cid: cidadeDoLocal(t.local), pais: t.pais, itens: [] }; x.itens.push(t); m.set(k, x); });
  mundoCache = m; mundoDe = c; return m;
}
export function cidadesMundo(min = 1) { return [...cidadesDoMundo().values()].filter((x) => x.itens.length >= min).map((x) => ({ slug: x.slug, cid: x.cid, pais: x.pais, n: x.itens.length })).sort((a, b) => b.n - a.n || a.slug.localeCompare(b.slug)); }
export function cidadeMundo(k) { const x = cidadesDoMundo().get(k); return x ? { slug: x.slug, cid: x.cid, pais: x.pais, n: x.itens.length } : null; }
export function listaCidadeMundo(k) { const x = cidadesDoMundo().get(k); return x ? x.itens : []; }
