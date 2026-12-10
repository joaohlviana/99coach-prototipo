// Endereço curto da administração: /admin. Quem já está com a conta aberta vai direto para o painel; quem não está
// vai para a tela de entrar e volta para o painel depois do login. Nada sensível aqui: o painel só mostra dados
// para conta da equipe com a segunda etapa confirmada (regra do banco).
export const dynamic = 'force-static';
const HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Administração | 99coach</title></head><body><script>
try {
  if (localStorage.getItem('c99.sessao')) location.replace('/app#publico-admin');
  else { localStorage.setItem('c99.depoisEntrar', '#publico-admin'); localStorage.setItem('c99.depoisEntrarAte', String(Date.now() + 15 * 60000)); location.replace('/app#onboarding-entrar'); }
} catch (e) { location.replace('/app#publico-admin'); }
</script><noscript><a href="/app#publico-admin">Abrir a administração</a></noscript></body></html>`;
export function GET() {
  return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'public, max-age=300' } });
}
