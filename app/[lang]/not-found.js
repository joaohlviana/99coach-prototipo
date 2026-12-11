// Página não encontrada em inglês e espanhol. Esta página não recebe parâmetros: as duas versões saem prontas e PorIdioma mostra a do endereço.
import PorIdioma from '../../components/PorIdioma.js';
import NotFoundPt from '../(pt)/not-found.js';
import ShellIdioma from '../../components/ShellIdioma.js';
import { esportes } from '../../lib/catalogo.js';
import { esporteNome } from '../../lib/i18n.js';
import { href as hr } from '../../lib/rotas.js';

const T = {
  en: { t: 'Page not found', h1: 'We couldn’t find this page', p: 'The address may have changed, or there are no coaches yet for this sport and city.', esp: 'Search by sport' },
  es: { t: 'Página no encontrada', h1: 'No encontramos esta página', p: 'La dirección puede haber cambiado, o todavía no hay entrenadores para este deporte y ciudad.', esp: 'Buscar por deporte' }
};
export const metadata = { title: 'Página não encontrada · Not found', robots: { index: false, follow: true } };
function Versao({ l }) {
  const x = T[l];
  return (
    <ShellIdioma l={l}>
      <section className="ssr-hero"><h1>{x.h1}</h1><p>{x.p}</p></section>
      <section aria-labelledby="h-esp"><h2 id="h-esp">{x.esp}</h2>
        <ul className="ssr-chips">{esportes().slice(0, 20).map((s) => <li key={s.slug}><a href={hr(l, '/treinadores/' + s.slug)}>{esporteNome(l, s.slug, s.label)}</a></li>)}</ul></section>
    </ShellIdioma>
  );
}
export default function NotFound() { return <PorIdioma pt={<NotFoundPt />} en={<Versao l="en" />} es={<Versao l="es" />} />; }
