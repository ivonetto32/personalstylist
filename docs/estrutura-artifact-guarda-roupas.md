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


## Feito depois

- 12/12/2026: tirada a casca HTML duplicada (versão publicada `1797106576-23d5`). O arquivo começava com um documento de fora (`<!doctype html><html><head>`, com um estilo de fundo branco, letra 14px e `color-scheme: light`) e terminava com `</body></html>` a mais. O estilo do próprio app já define tudo isso; a única regra a mais escondia elementos com o atributo `hidden`, que o app não usa (ele usa a classe `.hidden`). Conferido: 20 fotos de tela (cada aba, tema claro e escuro, celular e computador) idênticas pixel a pixel antes e depois, e o teste comparativo (`tests/artifact-comparativo.js`) igual ao original.
- Ao publicar o arquivo sem a casca, o servidor de artifacts a recoloca quando a versão anterior tinha esse estilo-base; para tirar de vez, é preciso editar a página publicada e apagar o primeiro bloco de estilo (edit_version).
- 12/12/2026, decisão do usuário: os avisos dizem "Recarregue o app", e não "Recarregue a página". Mudaram o aviso de assessor indisponível do Montar look (agora usa `SEM_ASSESSOR`, como os outros dois), "Não foi possível ler os dados (…)", "Não foi possível iniciar o app" e "Sem autorização para consultar o Claude. Recarregue o app para autorizar." Versão publicada `1797107051-9406`. Teste comparativo: só esses textos mudaram.
- Também a Ajuda (item sobre negar o acesso ao Claude): "Recarregue o app para autorizar de novo." Versão publicada `1797107087-6e2f`; não sobrou nenhum "Recarregue a página" no artifact.
- 12/12/2026: melhorias do Personal Stylist aplicadas onde existiam (versão publicada `1797107990-e804`):
  - Gravações que falhavam sem aviso agora avisam: "fora hoje", correção e aprendizado sugeridos pela IA (nos avisos do look) e o par do terno.
  - Mensagens de erro da IA: look e mala usam uma tabela só (`MSG_IA` e `msgErroIA`, no lugar da tabela do look e de `msgErroMala`). Único texto que mudou, com o ok do usuário: na mala, falta de autorização passa a dizer "Sem autorização para consultar o Claude. Recarregue o app para autorizar.", como no Montar look.
  - Leitura da resposta da IA: o artifact já usava um lugar só (`jsonDoAssessor`); nada a fazer.
  - Teste comparativo: cenário novo que simula gravações falhando. Antes não aparecia nada; agora aparecem os quatro avisos. Fora isso, só o texto da mala mudou.
- 19/12/2026: melhorias do Personal Stylist de 16/12 a 18/12/2026 levadas ao artifact (repositório `ivonetto32/guarda-roupas`, ramo `claude/focused-wozniak-6elpzu`; versão do artifact `1797681797-cfec`):
  - Look: sapato social não vai com jeans, calça de cinco bolsos, esportiva ou bermuda (regra no pedido, na mala e troca automática com aviso); com 27 °C ou mais, em ocasião casual, as calças saem do pedido quando há bermuda; rodízio obrigatório (metade parada há mais tempo, no mínimo 4) e sapatos do tribunal descansando como os outros; sugestões guardadas por 30 dias; look principal incompleto é completado com aviso; peças fora do look vão ao assessor só como tipo e cor, para ele não apontar como lacuna o que já existe.
  - "Sessão" e "reunião" de outra coisa (cinema, terapia, escola, condomínio…) não viram trabalho nem dia de terno, no pedido e nos compromissos da Google Agenda.
  - Ajuste: vale para o look na tela, troca só o tipo de peça citado (em "não gosto de X com Y", só X) e guarda a cor recusada ("sapato preto") até mudar o pedido. Correção de ficha e observação tiradas da crítica só são gravadas com Guardar.
  - Meu estilo com quatro campos (Sobre você e seu estilo, Cores e peças, Caimento, Vem das suas críticas); o texto de dress code, estilo, biotipo e cartela é juntado nesses campos. As referências de tendências continuam guardadas no perfil (a tarefa agendada pode gravá-las), mas saíram da tela e dos pedidos; o selo Fora da tendência virou só alerta.
  - Histórico de uso só dos últimos 90 dias; Resumo com "Mais usadas nos últimos 3 meses"; aviso quando nunca houve backup; restauração que renomeia código leva junto looks, mala, terno, sugestões, pedido e revisão; leitura do JSON no meio do texto sem usar pedaço de bloco inválido; Parar na mala; só a Ajuda fecha tocando fora; "você" no lugar de "ti" na mala.
  - Não levadas: pedido em branco como "dia a dia" (no artifact, em branco continua sendo dia de trabalho, e a Ajuda dele não promete outra coisa); backup em partes (cada arquivo do artifact pede uma confirmação de download); erros 5xx, IA reserva, Gemini e Analisar por foto (o artifact usa só o Claude e não tem a análise).
  - Testes: `tests/artifact-comparativo.js` sem erros e com as diferenças esperadas ("Suas escolhas", sapato social trocado, rodízio, pergunta antes de gravar correção e observação); `tests/artifact-melhorias.js`, novo, 18 conferências ok.
