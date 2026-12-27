// Moldura das páginas públicas em inglês e espanhol: só o HTML do servidor (leve). As ações levam ao app, em português.
import { t as tr, esporteNome, especialidade } from '../lib/i18n.js';
import { IDIOMA_LINKS } from '../lib/idiomaLinks.js';
import { mapaCliente } from '../lib/rotas.js';
import { miniDe, esportes as listaEsportes, lugarMundo, SITE } from '../lib/catalogo.js';
import { href as hr, abs, versoes } from '../lib/rotas.js';
import { EsperaApp, MontaApp } from './Shell.js';

const F = {
  en: { tag: 'Compare coaches, sports and formats to choose with confidence.', train: 'Train', coaches: 'For coaches', helpH: 'Help', tabE: 'Explore', tabU: 'Account' },
  es: { tag: 'Compara profesionales, deportes y formatos para elegir con claridad.', train: 'Entrenar', coaches: 'Para entrenadores', helpH: 'Ayuda', tabE: 'Explorar', tabU: 'Cuenta' }
};

export default function ShellIdioma({ l, children, route, espera, folha, dados }) {
  const x = tr(l);
  return (
    <>
    {route ? <EsperaApp espera={espera} folha={folha} /> : null}
    <div id="ssr" className={route ? 'ssr' : 'ssr ssr--solo'} lang={x.htmlLang}>
      <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.lang=' + JSON.stringify(x.htmlLang) + ";document.addEventListener('error',function(e){var t=e.target;if(!t||t.tagName!=='IMG')return;var o=t.getAttribute('data-orig');if(o&&t.getAttribute('src')!==o){t.removeAttribute('data-orig');t.src=o;return}if(t.closest&&t.closest('.ssr-ph,.ssr-av,.ssr-perfil'))t.style.visibility='hidden'},true);" }} />
      <a className="ssr-skip" href="#conteudo-ssr">{x.skip}</a>
      <header className="ssr-top">
        <a className="ssr-logo" href={hr(l, '/')} aria-label={'99coach, ' + x.home}><img src="/img/c994186ea30c1564.svg" alt="99coach" width="126" height="32" /></a>
        <form className="ssr-search" action={hr(l, '/buscar')} method="get" role="search"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg><input name="q" type="search" placeholder={x.search} aria-label={x.searchLabel} /></form>
        <nav aria-label="Main">
          <a href={hr(l, '/')}>{x.navCoaches}</a>
          <a href={hr(l, '/') + '#sports'}>{x.navSports}</a>
          <a href="/app#onboarding-treinador">{x.navIamCoach}</a>
        </nav>
        <a className="ssr-btn" href="/app#onboarding-entrar">{x.navLogin}</a>
      </header>
      <main id="conteudo-ssr">
        <p className="ssr-note ssr-lang">{x.appNote} <a href={abs('pt', '/', SITE)} hrefLang="pt-BR" lang="pt-BR">Português</a> · <a href={abs('en', '/', SITE)} hrefLang="en" lang="en">English</a> · <a href={abs('es', '/', SITE)} hrefLang="es" lang="es">Español</a></p>
        {children}
      </main>
      <footer className="ssr-foot">
        <div className="ssr-foot__grid">
          <div className="ssr-foot__brand"><img src="/img/c994186ea30c1564.svg" alt="99coach" width="110" height="28" />
            <p>{F[l].tag}</p>
            <p className="ssr-foot__langs">{[['pt-BR', abs('pt', '/', SITE), 'Português'], ['en', abs('en', '/', SITE), 'English'], ['es', abs('es', '/', SITE), 'Español']].map(([k, h, n]) => k === l ? <b key={k} lang={k}>{n}</b> : <a key={k} href={h} hrefLang={k} lang={k}>{n}</a>)}</p></div>
          <div><b>{F[l].train}</b><a href={hr(l, '/')}>{x.navCoaches}</a><a href={hr(l, '/') + '#sports'}>{x.navSports}</a><a href={hr(l, '/worldwide')}>{x.cities}</a></div>
          <div><b>{F[l].coaches}</b><a href="/app#onboarding-treinador">{x.navIamCoach}</a><a href="/app#onboarding-entrar">{x.navLogin}</a></div>
          <div><b>{x.navSports}</b>{['musculacao', 'funcional', 'pilates', 'corrida'].map((k) => <a key={k} href={hr(l, '/treinadores/' + k)}>{esporteNome(l, k, k)}</a>)}</div>
          <div><b>{F[l].helpH}</b><a href="/app#publico-ajuda">{x.help}</a><a href="/app#publico-ajuda-termos">{x.terms}</a><a href="/app#publico-ajuda-privacidade">{x.privacy}</a><a href="mailto:contato@99coach.com.br">contato@99coach.com.br</a></div>
        </div>
        <div className="ssr-foot__word" aria-hidden="true">99Coach</div>
        <span className="ssr-foot__m">© 2026 99coach</span>
      </footer>
      <script dangerouslySetInnerHTML={{ __html: 'window.__ROTAS=' + JSON.stringify(mapaCliente(listaEsportes().map((e) => e.slug))).replace(/</g, '\\u003c') + ';' + IDIOMA_LINKS }} />
      <nav className="ssr-tab" aria-label="Site">
        <a href={hr(l, '/')}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg><span>{F[l].tabE}</span></a>
        <a href={hr(l, '/worldwide')}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></svg><span>{x.cities}</span></a>
        <a href="/app#onboarding-entrar"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg><span>{F[l].tabU}</span></a>
      </nav>
    </div>
    {route ? <MontaApp route={route} lang={l} espera={espera} dados={dados} /> : null}
    </>
  );
}

export function CartaoIdioma({ l, t }) {
  const x = tr(l);
  const onde = [t.pres ? x.inPersonIn(t.city) : (t.pais ? x.inPersonIn(lugarMundo(t, l)) : ''), t.onl ? x.onlineCard : ''].filter(Boolean).join(' · ') || (t.city ? t.city : x.noPlace);
  return (
    <li className="ssr-card">
      <a className="ssr-ph" href={hr(l, '/treinador/' + t.id)} tabIndex={-1} aria-hidden="true"><span>{t.ini || t.name.slice(0, 1)}</span>{t.photo ? <img src={miniDe(t.photo)} data-orig={t.photo} alt="" width="320" height="320" loading="lazy" decoding="async" /> : null}</a>
      <div><a href={hr(l, '/treinador/' + t.id)}><b>{t.name}</b></a>{t.spec ? (() => { const e = especialidade(l, t.spec, listaEsportes()); return <span lang={e.pt ? 'pt-BR' : undefined}>{e.txt}</span>; })() : null}<span>{onde}</span></div>
    </li>
  );
}

export function PaginacaoIdioma({ l, base, pagina, paginas, total, ini, n }) {
  if (paginas <= 1) return null;
  const x = tr(l);
  const ks = new Set([1, 2, 3, paginas - 2, paginas - 1, paginas]);
  for (let i = pagina - 3; i <= pagina + 3; i++) ks.add(i);
  for (let i = 10; i < paginas; i += 10) ks.add(i);
  const nums = [...ks].filter((i) => i >= 1 && i <= paginas).sort((a, b) => a - b);
  const href = (i) => hr(l, base + (i > 1 ? '/pagina/' + i : ''));
  const out = []; let prev = 0;
  nums.forEach((i) => { if (i - prev > 1) out.push(<li key={'g' + i} aria-hidden="true">…</li>); out.push(<li key={i}>{i === pagina ? <b aria-current="page">{i}</b> : <a href={href(i)}>{i}</a>}</li>); prev = i; });
  return (
    <nav className="ssr-pag" aria-label={x.pagesLabel}>
      <p className="ssr-note">{x.shown(ini + 1, ini + n, total, pagina, paginas)}</p>
      <ol className="ssr-pages">
        {pagina > 1 ? <li><a rel="prev" href={href(pagina - 1)}>{x.prev}</a></li> : null}
        {out}
        {pagina < paginas ? <li><a rel="next" href={href(pagina + 1)}>{x.next}</a></li> : null}
      </ol>
    </nav>
  );
}
