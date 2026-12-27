#!/usr/bin/env bash
# Roda os percursos principais contra o servidor local (npm run dev) e mostra a saída de cada um.
# Sai com erro se algum roteiro quebrar ou registrar erro de página.
set -u
cd "$(dirname "$0")"
if ! curl -s -m 3 -o /dev/null http://localhost:5173/; then echo "Suba o app antes: npm run build && npm start (ou npm run dev)"; exit 2; fi
export PW="${PW:-$(NODE_PATH=$(npm root -g) node -e "try{console.log(require.resolve('playwright'))}catch(e){console.log('playwright')}")}"
fail=0
for t in cadastro-e-login login-google senha-nova convite-e-vinculo pedido-de-acompanhamento contato-antes-de-contratar compra-direta perfil-sem-piscar rotina-para-aluno hoje-do-treinador conta-e-descoberta enderecos-e-seo treino-evolucao-mensagens agenda-e-pausa painel-e-sair produto-sem-exemplos texto-malicioso perfil-e-exclusao painel-real comentario-e-seguranca administracao fase1-nada-falso fase2-ciclo fase3-aluno mensagens-caixa busca-e-vitrine fase7-biblioteca fase7-formularios fase7-semana fase8-pagamento avaliacoes-e-movimento duas-etapas admin-painel localizacao assinatura-pro programas-e-mensagens cupons compra-de-programa foto-do-treinador catalogo-em-fatias carregamento-da-lista medicao-de-uso acessibilidade idiomas perfil-de-teste cidade-e-estado cadastro-sem-exemplo espera-da-home enderecos-antigos remover-perfil videos-exercicio auditoria-1711 telas-programas renovacao-mensal suporte paginas-publicas-indexaveis desempenho miniaturas worldwide treinador-de-fora posthog audiencia busca-por-pais busca-bateria app-em-ingles-e-espanhol cadastro-em-outro-idioma entrar-sem-papel publicar-pede-email admin-volta-depois-de-entrar cidades-do-mundo cadastro-do-treinador editar-sem-perder icones-padrao versao-nova compartilhar contato-no-site treinador-sem-perfil esportes-em-outro-idioma sem-transicao; do
  echo "== $t"
  # limite por roteiro: 170 s; a bateria de buscas faz 137 verificações e passa disso na máquina do CI (o corte aos 170 s
  # aparecia como "Target page, context or browser has been closed", porque o Playwright fecha o navegador ao receber o sinal)
  lim=170; [ "$t" = "busca-bateria" ] && lim=420
  out=$(timeout $lim node "$t.mjs" 2>&1); code=$?
  [ $code -eq 124 ] && echo "!! $t passou do limite de ${lim}s e foi cortado"
  echo "$out" | cut -c1-240
  if [ $code -ne 0 ] || echo "$out" | grep -q "executou script: [1-9]"; then echo "!! $t falhou"; fail=1; fi
  # a última linha de cada roteiro lista erros de página: deve vir vazia
  if echo "$out" | grep -E "^errs? " | grep -q "[a-zA-Z]\{4,\}.*[a-zA-Z]"; then if ! echo "$out" | grep -E "^errs? " | grep -qE "^errs? (\[\] ?)+$"; then echo "!! $t registrou erro de página"; fail=1; fi; fi
done
exit $fail
