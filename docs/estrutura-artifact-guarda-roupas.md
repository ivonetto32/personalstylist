# Estrutura: artifact Guarda-roupas

Levantamento de 12/12/2026 sobre a versão 1796861555-5bb6 (2.566 linhas, um arquivo); a versão limpa foi publicada como 1797088624-7db1. É a versão anterior do Personal Stylist: usa o banco, as fotos, a IA e os conectores do próprio Claude (`window.claude.use`). Não tem montagem por regras nem Gemini.

Teste comparativo (`tests/artifact-comparativo.js`): roda o mesmo roteiro no original e no limpo, com banco, fotos, IA e conectores simulados e dados fictícios, e compara tudo: pedidos à IA e aos conectores, o que foi gravado e o texto na tela. Cenários: abrir com 28 peças; montar a mala com a IA errando a regra do terno na 1ª resposta; ajustar e rever a mala; previsão sem autorização; conector que pede nova tentativa e depois falha; look de trabalho com a agenda pedindo reconexão; app sem o assessor. O original deu o mesmo resultado em 3 rodadas.

## Correções [técnica] (feitas)

- Sobras: `state.db` (gravado, nunca lido) e `state.perfilLoaded` (idem).
- Conectores: as mensagens de erro da AccuWeather e da Google Agenda eram duas listas iguais trocando o nome; agora `errosConector(...)` (14 mensagens conferidas, todas iguais). A "nova tentativa quando o conector pede" estava copiada na previsão e na agenda; agora `mcpRepete(...)`.
- Mala: `lerDias` e `lerPlano` eram iguais (`lerPlanoVg`); o laço "pede ao assessor, confere as regras e pede de novo uma vez" estava em montar e em ajustar/rever (`malaConferida`); a mensagem de erro também (`msgErroMala`); o cabeçalho do inventário em dois pedidos (`COLUNAS_INV`).
- O aviso "O assessor não está disponível. Recarregue o app…" repetido em dois lugares (`SEM_ASSESSOR`).
- Datas: `today` e `addDias` com a mesma formatação (`dataIso`); `chaveCidade` repetia `semAcento`.
- Descrição de busca (`claude:search`) acrescentada, como pedem as regras de publicação de artifacts.

Resultado: teste comparativo idêntico ao original.

## Para depois

- O arquivo tem dois documentos um dentro do outro: começa com `<!doctype html><html><head>` e um estilo (fundo branco, letra 14px, `color-scheme: light`), e logo depois vem outro `<!doctype html><html lang="pt-BR">`. Ao final, `</body></html>` duas vezes. Tirar a casca de fora é técnico, mas pode mudar o tema escuro e as margens do celular: conferir na tela antes.
- O aviso de assessor indisponível do Montar look diz "Recarregue a página"; os outros dois dizem "Recarregue o app" (texto: decisão de uso).
- As mesmas melhorias que ficaram para depois no Personal Stylist (mensagens de erro da IA, JSON inválido, `catch{}` vazios), onde existirem aqui.
