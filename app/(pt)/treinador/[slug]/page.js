// Perfil público montado no servidor: só o que o catálogo afirma (nome, especialidade, esportes, cidade e formato).
// Regras do plano: perfil importado aparece como importado e não confirmado, sem foto de terceiros, sem avaliação,
// preço ou disponibilidade inventados, e com caminho para corrigir ou retirar sem precisar de conta.
import { notFound } from 'next/navigation';
import Shell, { Cartao } from '../../../../components/Shell.js';
import Visita from '../../../../components/Visita.js';
import Programas from '../../../../components/Programas.js';
import { miniDe, lugarMundo, chaveCidadeMundo, treinador, esportesDe, lista, slug as slugify, curta, SITE, publicadoAgora, treinadorAgora, servicoDe, cidadeUF, caber, resumo, nomeLimpo } from '../../../../lib/catalogo.js';
import { dadosDoPerfil, perfilPronto } from '../../../../lib/perfilPronto.js';
import { versoes } from '../../../../lib/rotas.js';

export const revalidate = 3600; // 1 h: perfil retirado sai em até 1 h; menos regravações de cache (custo na Vercel)
export const dynamicParams = true;
export async function generateStaticParams() { return []; }

// Título e descrição pensados para a busca que a pessoa faz ("personal trainer em Recife", "aulas de judô em Recife"):
// o serviço e a cidade vêm primeiro; o nome fecha. Sem prometer nada que o perfil não diga.
function textos(t, esp) {
  const principal = esp[0];
  const serv = servicoDe(principal && principal.slug, principal ? principal.label : (t.spec || ''));
  const nome = nomeLimpo(t.name);
  const curto = nome.split(' ').length > 2 ? nome.split(' ')[0] + ' ' + nome.split(' ').slice(-1)[0] : nome;
  const onde = t.pres ? ' em ' + cidadeUF(t.city) : (t.pais ? ' em ' + lugarMundo(t, 'pt') : (t.onl ? ' online' : '')), ondeC = t.pres ? ' em ' + curta(t.city) : (t.pais ? ' em ' + curta(lugarMundo(t, 'pt')) : (t.onl ? ' online' : ''));
  const titulo = caber(`${nome}: ${serv}${onde}`, `${nome}: ${serv}${ondeC}`, `${curto}: ${serv}${onde}`, `${curto}: ${serv}${ondeC}`, `${curto}: ${principal ? principal.label : 'Treinador'}${ondeC}`, `${curto.split(' ')[0]}: ${principal ? principal.label : 'Treinador'}${ondeC}`);
  const outros = esp.slice(1, 4).map((s) => s.label);
  const fmt = t.pres && t.onl ? 'Atende presencialmente e online' : (t.pres ? 'Atendimento presencial' : (t.onl ? 'Atendimento online' : ''));
  const descricao = resumo(`${serv}${onde} com ${t.name}.${fmt ? ' ' + fmt + '.' : ''}${outros.length ? ' Também: ' + outros.join(', ') + '.' : ''} Veja o perfil e compare com outros profissionais${t.pres ? ' de ' + curta(t.city) : ''}.`);
  return { titulo, descricao };
}

async function carregar(id) { let k = id; try { k = decodeURIComponent(id); } catch { return null; } const t = treinador(k) || (await treinadorAgora(k)); return t ? { t, esp: esportesDe(t) } : null; }

export async function generateMetadata({ params }) {
  const { slug } = await params; const d = await carregar(slug);
  if (!d || (await publicadoAgora(d.t.id)) === false) return { title: 'Perfil não encontrado', robots: { index: false } };
  const { t, esp } = d;
  const { titulo, descricao } = textos(t, esp);
  return { title: titulo, description: descricao, alternates: { canonical: '/treinador/' + (t.canon || t.id), languages: versoes('/treinador/' + (t.canon || t.id), SITE) }, openGraph: { siteName: '99coach', locale: 'pt_BR', title: titulo, description: descricao, url: '/treinador/' + t.id, type: 'profile', images: [t.photo ? { url: t.photo, alt: 'Foto de ' + t.name } : { url: '/img/og-99coach.png', width: 1200, height: 630, alt: '99coach' }] }, twitter: { card: t.photo ? 'summary' : 'summary', title: titulo, description: descricao, ...(t.photo ? { images: [t.photo] } : {}) } };
}

export default async function Page({ params }) {
  const { slug } = await params; const d = await carregar(slug);
  if (!d) notFound();
  // retirado depois do build: some na hora
  if ((await publicadoAgora(d.t.id)) === false) notFound();
  const { t, esp } = d;
  const principal = esp[0];
  const cid = t.pres ? slugify(t.city) : '';
  const parecidos = principal ? lista(principal.slug, cid || (t.onl ? 'online' : '')).filter((x) => x.id !== t.id).slice(0, 6) : [];
  const url = SITE + '/treinador/' + t.id;
  const { descricao: resumoLd } = textos(t, esp);
  const pessoa = {
    '@type': 'Person', name: nomeLimpo(t.name), url, description: resumoLd,
    ...(t.spec ? { jobTitle: t.spec } : {}), ...(t.photo ? { image: t.photo } : {}), ...(t.ig ? { sameAs: ['https://www.instagram.com/' + t.ig + '/'] } : {}), ...(esp.length ? { knowsAbout: esp.map((s) => s.label) } : {}),
    ...(t.pres ? { address: { '@type': 'PostalAddress', addressLocality: curta(t.city), addressRegion: (t.city.split(', ')[1] || ''), addressCountry: 'BR' } } : (t.pais ? { address: { '@type': 'PostalAddress', addressLocality: curta(lugarMundo(t, 'en')), addressCountry: t.pais } } : {}))
  };
  const trilha = [{ name: 'Início', item: SITE + '/' }].concat(principal ? [{ name: principal.label, item: SITE + '/treinadores/' + principal.slug }] : [], principal && cid ? [{ name: t.city, item: SITE + '/treinadores/' + principal.slug + '/' + cid }] : [], [{ name: t.name, item: url }]);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'ProfilePage', url, mainEntity: pessoa },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trilha.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.item })) }
  ];
  // perfil de quem se cadastrou: a tela final já vai desenhada, com os dados junto
  const dados = t.importado || t.teste ? null : await dadosDoPerfil(t.id), espera = perfilPronto(t.id, dados);
  const pronto = espera ? { espera, dados, folha: 'perfil' } : {};
  return (
    <Shell route={{ name: 'perfil', params: { id: t.id } }} {...pronto}>
      <nav className="ssr-crumb" aria-label="Você está em">
        <a href="/">Início</a>{principal ? <> › <a href={'/treinadores/' + principal.slug}>{principal.label}</a></> : null}
        {principal && cid ? <> › <a href={'/treinadores/' + principal.slug + '/' + cid}>{t.city}</a></> : null} › <span>{t.name}</span>
      </nav>
      <section className="ssr-hero ssr-perfil">
        {t.photo ? <img className="ssr-foto" src={miniDe(t.photo)} data-orig={t.photo} alt={'Foto de ' + t.name} width="88" height="88" fetchPriority="high" /> : <span className="ssr-av ssr-av--lg" aria-hidden="true">{t.ini || t.name.slice(0, 1)}</span>}
        <div>
          <h1>{t.name}</h1>
          {t.spec ? <p>{t.spec}</p> : null}
          <p>{t.pais ? <>Atende presencialmente em <a href={'/cidade/' + chaveCidadeMundo(t)}>{lugarMundo(t, 'pt')}</a>{t.onl ? ' · Atende online' : ''}</> : ([t.pres ? 'Atende presencialmente em ' + t.city : '', t.onl ? 'Atende online' : ''].filter(Boolean).join(' · ') || 'Local de atendimento não informado')}</p>
        </div>
      </section>
      {t.teste ? <section className="ssr-aviso" aria-label="Perfil de teste"><p><b>Perfil de teste.</b> Dados inventados para conferir as telas da 99coach. Não é um profissional real e não aparece na busca.</p></section> : null}
      {t.importado ? (
      <section aria-labelledby="h-orig" className="ssr-aviso">
          <h2 id="h-orig">Contato</h2>
          {t.ig ? <p><a href={'https://www.instagram.com/' + t.ig + '/'} rel="noopener" target="_blank">Falar com {t.name.split(' ')[0]} no Instagram (@{t.ig})</a></p> : null}
          <p>Perfil importado de dados públicos{t.pub ? ' coletados em ' + t.pub.split('-').reverse().join('/') : ''}, ainda não confirmado por {t.name.split(' ')[0]}. É você, ou há algo errado? <a href={'/app#publico-perfilpedido-' + t.id}>Corrigir, retirar ou reivindicar</a>.</p>
        </section>
      ) : (
        <section aria-labelledby="h-ped" className="ssr-aviso">
          <h2 id="h-ped">Contato</h2>
          <p>Perfil publicado por {t.name.split(' ')[0]} no 99coach. Tire suas dúvidas por mensagem. Mensagem não é contratação.</p>
          <p><a href={'/app#publico-contato-' + t.id}>Entrar em contato</a></p>
        </section>
      )}
      <Programas slug={t.id} />
      {esp.length ? <section aria-labelledby="h-esp"><h2 id="h-esp">Modalidades</h2>
        <ul className="ssr-chips">{esp.map((s) => <li key={s.slug}><a href={'/treinadores/' + s.slug + (cid ? '/' + cid : '')}>{s.label}{cid ? ' em ' + curta(t.city) : ''}</a></li>)}</ul></section> : null}
      {parecidos.length ? <section aria-labelledby="h-par"><h2 id="h-par">Outros profissionais{principal ? ' de ' + principal.label : ''}{cid ? ' em ' + curta(t.city) : ''}</h2>
        <ul className="ssr-list">{parecidos.map((x) => <Cartao key={x.id} t={x} />)}</ul></section> : null}
      {!t.importado ? <Visita slug={t.id} /> : null}
      {<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />}
    </Shell>
  );
}
