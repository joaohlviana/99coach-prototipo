// Todas as modalidades em inglês e espanhol (/en/sports e /es/...; no .com: /sports). Mesmo conteúdo de /esportes.
import { notFound } from 'next/navigation';
import ShellIdioma from '../../../components/ShellIdioma.js';
import { esportes, lista, SITE } from '../../../lib/catalogo.js';
import { ok, esporteNome } from '../../../lib/i18n.js';
import { href as hr, abs, versoes } from '../../../lib/rotas.js';

export const revalidate = 86400; // listas mudam pouco: 1 dia (cada regeneração é uma gravação paga na Vercel)
export const dynamicParams = true;
export async function generateStaticParams() { return []; }
const T = {
  en: { t: 'Sports and activities', d: 'Every sport with personal trainers and coaches on 99coach: strength training, pilates, running, CrossFit, martial arts and more, in person or online.', h1: 'Sports and activities', n: (n) => n + (n === 1 ? ' sport' : ' sports') + ' with published coaches. Pick one to see who coaches in your city or online.', todas: 'All sports', on: 'Online coaching', online: (s) => s + ' online', inicio: 'Home' },
  es: { t: 'Deportes y modalidades', d: 'Todos los deportes con entrenadores personales en 99coach: musculación, pilates, running, CrossFit, artes marciales y más, presencial u online.', h1: 'Deportes y modalidades', n: (n) => n + (n === 1 ? ' deporte' : ' deportes') + ' con entrenadores publicados. Elige uno para ver quién atiende en tu ciudad u online.', todas: 'Todos los deportes', on: 'Atención online', online: (s) => s + ' online', inicio: 'Inicio' }
};
export async function generateMetadata({ params }) {
  const { lang: l } = await params; if (!ok(l)) return { title: 'Not found', robots: { index: false } };
  return { title: T[l].t, description: T[l].d, alternates: { canonical: abs(l, '/esportes', SITE), languages: versoes('/esportes', SITE) } };
}
export default async function Esportes({ params }) {
  const { lang: l } = await params; if (!ok(l)) notFound();
  const x = T[l], E = esportes().map((s) => ({ ...s, nome: esporteNome(l, s.slug, s.label) })).sort((a, b) => b.n - a.n);
  return (
    <ShellIdioma l={l}>
      <nav className="ssr-crumb" aria-label="breadcrumb"><a href={hr(l, '/')}>{x.inicio}</a> › <span>{x.h1}</span></nav>
      <section className="ssr-hero"><h1>{x.h1}</h1><p>{x.n(E.length)}</p></section>
      <section aria-labelledby="h-mods"><h2 id="h-mods">{x.todas}</h2>
        <ul className="ssr-chips">{E.map((s) => <li key={s.slug}><a href={hr(l, '/treinadores/' + s.slug)}>{s.nome} <small>{s.n}</small></a></li>)}</ul></section>
      <section aria-labelledby="h-on"><h2 id="h-on">{x.on}</h2>
        <ul className="ssr-chips">{E.filter((s) => lista(s.slug, 'online').length).map((s) => <li key={s.slug}><a href={hr(l, '/treinadores/' + s.slug + '/online')}>{x.online(s.nome)} <small>{lista(s.slug, 'online').length}</small></a></li>)}</ul></section>
    </ShellIdioma>
  );
}
