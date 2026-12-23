// Perfil do próprio treinador desenhado no servidor com a MESMA tela e a MESMA lógica do app (src/templates/perfil.html,
// public/js/real.js e public/js/pages/perfil.js). O visitante vê o perfil final de imediato; quando o app liga, ele assume
// por cima sem trocar nada de lugar. Se algo falhar aqui, devolve null e a página simples do servidor continua valendo.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const ler = (p) => readFileSync(path.join(/* turbopackIgnore: true */ ROOT, p), 'utf8');
const SB = process.env.SB_TESTE || 'https://rycaxboqkkiopjdecgld.supabase.co', KEY = 'sb_publishable_dPQ0596gx0ok94wUE4POtw_T-QjY8Cq';

// os mesmos campos públicos que o app pede (REAL.CAMPOS em public/js/real.js), de uma vez só
export async function dadosDoPerfil(slug) {
  try {
    const { lista, detalhe } = motor().REAL.CAMPOS;
    const pede = (q) => fetch(`${SB}/rest/v1/trainers?select=${q}&status=eq.publicado&origin=eq.cadastro&slug=eq.${encodeURIComponent(slug)}`, { headers: { apikey: KEY }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(2500) }).then((r) => (r.ok ? r.json() : []));
    const [a, b] = await Promise.all([pede(lista), pede(detalhe + '&reviews.status=eq.publicada')]);
    return a[0] && b[0] ? { lista: a[0], detalhe: b[0] } : null;
  } catch { return null; }
}

// ---------- os scripts do app, num ambiente sem navegador ----------
let M = null;
function motor() {
  if (M) return M;
  const nada = () => {};
  const el = { classList: { contains: () => false, add: nada, remove: nada }, content: null };
  const w = { NAV: { go: nada, toSearch: nada, ctxLabel: () => '' }, GO: nada };
  w.DCLogic = class { constructor(p) { this.props = p || {}; this.state = {}; } setState() {} forceUpdate() {} };
  const amb = { window: w, fetch: () => new Promise(nada), // aqui ninguém busca nada: os dados chegam por REAL.semente
    PAGES: {}, DCLogic: w.DCLogic, console, URL, encodeURIComponent, decodeURIComponent,
    document: { documentElement: el, addEventListener: nada, querySelector: () => null, querySelectorAll: () => [], getElementById: () => el, createElement: () => ({}) },
    location: { pathname: '/', hash: '', search: '', hostname: '', host: '' }, navigator: { userAgent: '' }, setTimeout: nada, clearTimeout: nada, setInterval: nada, clearInterval: nada, sessionStorage: undefined, localStorage: undefined };
  w.addEventListener = nada; w.location = amb.location;
  vm.createContext(amb);
  for (const f of ['img.js', 'sports.js', 'real.js', 'pages/perfil.js']) vm.runInContext(ler('public/js/' + f), amb, { filename: f });
  M = { REAL: w.REAL, IMG: w.__IMG || {}, Comp: amb.PAGES.perfil.Comp, tela: arvore(ler('src/templates/perfil.html')) };
  return M;
}

// ---------- modelo de tela → HTML (mesmas regras de public/js/runtime.js) ----------
const VAZIO = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'wbr']);
const SVG_VAZIO = /\/\s*$/;
function arvore(html) {
  const raiz = { kids: [] }, pilha = [raiz], re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+/g;
  let m;
  while ((m = re.exec(html))) {
    const topo = pilha[pilha.length - 1];
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) { if (topo.tag !== m[1]) throw new Error('modelo: </' + m[1] + '> fecha <' + topo.tag + '>'); pilha.pop(); continue; }
    if (!m[2]) { topo.kids.push(m[0]); continue; }
    const attrs = []; let a; const ra = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
    while ((a = ra.exec(m[3]))) attrs.push([a[1], a[2] ?? a[3] ?? '']);
    const n = { tag: m[2], attrs, kids: [] }; topo.kids.push(n);
    if (!VAZIO.has(m[2]) && !SVG_VAZIO.test(m[3])) pilha.push(n);
  }
  return raiz;
}
const FURO = /\{\{\s*([^}]*?)\s*\}\}/g, INTEIRO = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// o texto do modelo já está em HTML; só o que vem dos dados precisa de proteção
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
const desfaz = (s) => s.replace(/&(amp|lt|gt|quot|nbsp);/g, (_, k) => ENT[k]);
function busca(c, esc0) {
  if (c === 'true') return true; if (c === 'false') return false; if (c === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(c)) return Number(c);
  if (/^'.*'$|^".*"$/.test(c)) return c.slice(1, -1);
  const p = c.split('.'); let v = esc0[p[0]];
  for (let i = 1; i < p.length && v != null; i++) v = v[p[i]];
  return v;
}
const txt = (v) => (v == null || typeof v === 'boolean' ? '' : String(v));
const troca = (s, e) => s.replace(FURO, (_, p) => txt(busca(p, e)));
const TRADUZ = new Set(['placeholder', 'aria-label', 'title', 'alt', 'data-tip']);
function html(no, e, IMG, tr, cru) {
  let o = '';
  for (const k of no.kids) {
    if (typeof k === 'string') { const v = troca(desfaz(k), e); o += esc(cru ? v : tr(v)); continue; }
    const at = (n) => (k.attrs.find((x) => x[0] === n) || [])[1];
    if (k.tag === 'sc-if') { const m = INTEIRO.exec(at('value') || ''); if (m && busca(m[1], e)) o += html(k, e, IMG, tr, cru); continue; }
    if (k.tag === 'sc-for') {
      const m = INTEIRO.exec(at('list') || ''), L = (m && busca(m[1], e)) || [], nome = at('as') || 'item';
      L.forEach((x, i) => { const s = Object.create(e); s[nome] = x; s.$index = i; o += html(k, s, IMG, tr, cru); }); continue;
    }
    const dentro = cru || at('data-no-tr') !== undefined;
    o += '<' + k.tag;
    for (const [n, val0] of k.attrs) {
      if (n.startsWith('hint-') || /^on[A-Z]/.test(n)) continue;
      const val = desfaz(val0), m = INTEIRO.exec(val); let v = m ? busca(m[1], e) : troca(val, e);
      if (typeof v === 'string' && v.startsWith('@@IMG:')) v = IMG[v.slice(6, -2)] || '';
      const livre = n.startsWith('aria-') || n.startsWith('data-');
      if (v == null || typeof v === 'function' || typeof v === 'object' || (v === false && !livre)) continue;
      if (v === true && !livre) v = '';
      v = String(v); o += ' ' + n + '="' + esc(!dentro && TRADUZ.has(n) ? tr(v) : v) + '"';
    }
    o += '>'; if (!VAZIO.has(k.tag)) o += html(k, e, IMG, tr, dentro) + '</' + k.tag + '>';
  }
  return o;
}

// ---------- idioma: o mesmo dicionário que o app baixa (textos inteiros e padrões) ----------
const DIC = {};
function tradutor(lang) {
  if (!lang) return (s) => s;
  if (!DIC[lang]) { const d = JSON.parse(ler('public/data/i18n-' + lang + '.json')); DIC[lang] = { t: d.t || {}, p: (d.p || []).map((x) => [new RegExp('^' + x[0] + '$'), x[1]]) }; }
  const D = DIC[lang];
  const tr = (s) => {
    const k = s.replace(/\s+/g, ' ').trim(); if (!k || k.length > 400) return s;
    let v = Object.hasOwn(D.t, k) ? D.t[k] : undefined;
    if (v === undefined) for (const [re, para] of D.p) { const m = re.exec(k); if (m) { v = para.replace(/\$([tl]?)(\d)/g, (_, t, n) => { const g = m[+n] || ''; return !t ? g : t === 't' ? tr(g).trim() : g.split(', ').map((x) => tr(x).trim()).join(', '); }); break; } }
    return v === undefined ? s : /^\s*/.exec(s)[0] + v + /\s*$/.exec(s)[0];
  };
  return tr;
}

// dados: { lista, detalhe } de dadosDoPerfil. Devolve o HTML pronto para o #app.
export function perfilPronto(slug, dados, lang) {
  if (!dados) return null;
  try {
    const { REAL, IMG, Comp, tela } = motor();
    REAL.semente(dados.lista, dados.detalhe);
    if (!REAL.perfil(slug)) return null;
    const v = new Comp({ rid: slug }).renderVals();
    if (!v.nv) return null;
    // a cópia não responde a toque nem é lida por leitores de tela: o conteúdo acessível está na versão do servidor e, logo depois, no app
    return html(tela, v, IMG, tradutor(lang)).replace(/<div class="/, '<div inert aria-hidden="true" data-espera="" class="').replace(/ loading="lazy"/g, '')
      // o título de verdade (h1) é o da versão do servidor: a cópia não repete
      .replace(/<(\/?)h1(?=[ >])/g, '<$1div').trim();
  } catch (e) { console.error('perfilPronto', slug, e); return null; }
}
