import PaginaEsporteIdioma, { metadadosIdioma } from '../../../../components/PaginaEsporteIdioma.js';
export const revalidate = 86400; // listas mudam pouco: 1 dia (cada regeneração é uma gravação paga na Vercel)
export const dynamicParams = true;
export async function generateStaticParams() { return []; }
export async function generateMetadata({ params }) { const { lang, esporte } = await params; return metadadosIdioma(lang, esporte, ''); }
export default async function Page({ params }) { const { lang, esporte } = await params; return <PaginaEsporteIdioma l={lang} esporteSlug={esporte} ondeSlug="" />; }
