# Estrutura: guarda-roupa (app inteiro)

Levantamento de 12/12/2026. Linha de base: `node tests/e2e.js` com 153 ok, 0 falha.
Números de linha da versão `baad60a`.

## Correções

- [técnica] Tirar o que ninguém usa.
  - `js/dados.js:76` `fotos.ids()` não é chamado em lugar nenhum.
  - `js/app.js:72` `state.db` nunca é lido nem gravado.
  - `js/ia.js:169` exporta `texto`, `MODELOS` e `GEMINI`, que só são usados dentro do módulo.
  - `js/clima.js:60` exporta `frase`, só usada dentro do módulo.
  - `js/regras.js` exporta `familia`, só usada dentro do módulo.
  - `js/dados.js:49` e `js/app.js:144` `snap.metadata.fromCache` é sempre `false` (sobra do banco do artifact): a condição é sempre verdadeira.
  - `js/regras.js` `H.fem&&H.fem()` (4 lugares): `fem` é sempre passado em `Regras.init`.

- [técnica] A IA usada direto, sem o "sample" do artifact.
  - `state.sample=IA.ativa()?IA.sample:null` repetido em `js/app.js:130, 316, 350, 515, 986, 1236, 1895, 2264` (e variações em 2251, 2266, 2279).
  - Quantas fotos por chamada: `state.sample.limits()` com `try/catch` e limites em `js/app.js:321, 354, 516`, cada um com um padrão diferente (3, 3 e 5); o número verdadeiro (3 no Gemini, 5 no Claude) está em `js/ia.js:168`. Passa a ser `IA.fotosPorChamada()`.
  - `tests/e2e.js:421` troca `IA.sample.json`; passa a trocar `IA.json`.

- [técnica] Uma regra só para ler a peça que a IA identificou e o giro da foto.
  - `js/app.js:335-337` e `js/app.js:546-549`: a mesma limpeza dos campos (nome até 120, detalhe até 200, formalidade 1 a 5, estação da lista).
  - `[90,180,270].includes(...)` em `js/app.js:334, 367, 536`.
  - `js/app.js:594-602` (`girar`) repete o giro de `rotacionarBlob` (`js/app.js:486`) e não confere se a imagem veio vazia.

- [técnica] Um laço só para "passar as fotos pela IA em lotes".
  - `js/app.js:314-347` (Identificar com a IA) e `js/app.js:349-374` (Endireitar fotos): mesmo aviso, trava, lote, leitura das fotos, relógio, motivo do erro e parada.

- [técnica] Montar a mala: o mesmo laço "pede à IA, confere as regras e pede de novo uma vez" e a mesma leitura do plano.
  - `js/app.js:1040` `lerDias` e `js/app.js:1924` `lerPlano` são iguais.
  - `js/app.js:1052-1058` e `js/app.js:1941-1948`: mesmo laço de duas tentativas.
  - Cabeçalho do inventário `INVENTÁRIO (código | nome | ...)` em `js/app.js:1027` e `1927`.

- [técnica] Botões Salvar e Descartar dos rascunhos da IA.
  - `js/app.js:2352-2363` (tendências) e `js/app.js:2443-2455` (Analisar por foto).

- [técnica] Regras: o fim do "como usar" e as faixas de temperatura num lugar só.
  - `js/regras.js` `comoUsar` e `comoUsarF`: as mesmas frases de chuva e de manhã fria, a mesma primeira letra maiúscula e o mesmo texto padrão.
  - `quente`, `frio` e `muitoFrio` (27, 18 e 12 °C) repetidos em `umLook` e `umLookF`.

- [técnica][compartilhado] Ajudantes comuns em `js/comum.js` (carregado antes dos outros).
  - Tirar acento: `js/app.js:1198` `semAcento`, `js/clima.js:28` e `js/regras.js:9` `sem`, e `js/app.js:925` dentro de `chaveCidade`.
  - Data AAAA-MM-DD: `js/app.js:80` `today`, `js/app.js:969` `addDias` e `js/clima.js:59` `addDia`.

## Para depois (próxima rodada, nesta ordem)

Achados da conferência final (subagente, conferidos no código os três primeiros); números de linha depois desta rodada.
- [técnica] Mensagens de erro da IA em quatro lugares, já com textos diferentes: `js/ia.js` `erroHttp` e `erroGemini`, `js/app.js` `MSG_IA` e `motivoIA`.
- [técnica] O tratamento de JSON inválido (`extrairJson` e `state.ultimaResposta`) copiado em `jsonDoAssessor` e em mais três lugares de `js/app.js` (tendências e Analisar por foto), com diferenças.
- [técnica] "Resposta cortada" passa de `js/ia.js` para `js/app.js` por texto (`"cut by length"` e uma expressão regular): trocar por um campo `cortada`.
- [técnica] `catch{}` vazio onde a gravação falha sem aviso: escolha do modo na primeira abertura, "fora hoje", correções e aprendizado sugeridos pela IA, par do terno.
- [técnica] Parâmetros que nunca variam: `p=prov` em `IA.formatoOk/salvar/apagar/testar`; `byCode` em `Regras.lerCritica`; `Regras.reverMala` só repassa.
- [técnica] Confirmação "toque de novo" (`botaoConfirma`) copiada em três lugares; relógio de segundos (`comRelogio`) copiado em Analisar por foto.
- [técnica] Lista de estações e expressão do código da peça (`[A-Z]\d{1,4}`) repetidas.
- [técnica] Testes com esperas fixas (`waitForTimeout`): trocar por esperas pelo resultado.

- `js/app.js:1183` `genero()`: os pedidos à IA são escritos no masculino e trocados por expressão regular no feminino. Qualquer frase nova com "homem" escrita de outro jeito escapa. Melhor montar o texto já com o gênero certo.
- `state.col` e `state.assets` são apelidos de `Dados.col` e `Dados.fotos` que também servem de "o armazenamento abriu" (49 usos). Trocar por um indicador próprio.
- `js/app.js:2438` Analisar por foto repete o tratamento de JSON inválido de `jsonDoAssessor`.
- `js/ia.js:66-67` e `js/ia.js:111-112`: a mesma chamada `fetch` com limite de tempo e erro de rede no Claude e no Gemini.
- `js/app.js` tem 2.458 linhas: separar por aba (peças, look, viagem, estilo, configurações).

## Perguntas ao usuário [uso]

- ~~Rodízio de vestidos e saias~~: decidido em 12/12/2026 (ver Feito).
- ~~Previsão: 15 ou 16 dias~~: decidido em 12/12/2026 (ver abaixo).
- Limite de sapatos na mala: escrito no pedido à IA (`BAG`) e nas regras (`limSap`); se mudar, muda nos dois.

## Casos especiais mantidos (regra de negócio)

- `js/app.js:1183` troca "de um homem" por "de uma mulher" no modo feminino: é como o app atende os dois modos hoje (ver "Para depois").
- Rodízio (camisas 10 dias, gravatas 7, calças e sapatos 4, combinação 14): regra descrita na Ajuda (`index.html:292`).

## Feito

12/12/2026 — todas as correções [técnica] da lista acima. Testes: `node tests/e2e.js` 155 ok (eram 153; mais os testes de Girar na ficha e de sem crédito), rodado depois de cada passo.
- Código morto: `fotos.ids`, `state.db`, exportações sem uso de `IA`, `Clima` e `Regras`, `metadata.fromCache`, `H.fem&&`.
- IA direto: `IA.json` e `IA.fotosPorChamada()` no lugar de `state.sample` e `limits()`.
- `giroDaIA` e `camposDaIA` (teste de equivalência com as cópias antigas: 10.648 casos, 0 diferença); `girar` da ficha usa `rotacionarBlob`.
- `fotosPelaIA`: um laço para Identificar com a IA e Endireitar as fotos.
- `lerPlanoVg`, `malaConferida` e `COLUNAS_INV` na mala.
- `acoesRascunho` e `copiaPerfil` nos rascunhos de tendências e de Analisar por foto.
- `regras.js`: `faixaTemp` e `fraseComoUsar` (equivalência: 5.520 looks e malas iguais, masculino e feminino).
- `js/comum.js` com `semAcento`, `dataIso` e `somarDias` (equivalência: 45.019 casos, em UTC e em America/Sao_Paulo). Versão do cache: 2026.12.12-1.
- Bug de teste: "Identificar com a IA: a peça sem dados vira saia" falhava às vezes (2 de 5, também no código original) porque conferia a lista antes de a tela receber a peça gravada. Agora espera a peça.
- Conferência final: `makeMic` (só inseria texto vazio) e a opção `cache:false` (a IA não lê) saíram; a lista de erros que interrompe os lotes ficou uma só (`PARA_LOTES`): sem crédito, Identificar e Endireitar param no primeiro lote em vez de chamar a IA lote por lote (teste novo; com a lista antiga eram 6 chamadas).
- Teste novo: Girar na ficha deixa a foto deitada e apaga a antiga (não havia teste).
- Decisão do usuário (12/12/2026): vestidos e saias descansam 4 dias depois de usados, como calças e bermudas (o vestido descansava 10, como as camisas), e entram no rodízio da semana e no Montar outro. Ajuda atualizada. Testes novos no modo feminino (vestido usado há 4 dias volta e saia usada há 3 dias descansa; saia usada em 3 dias da semana anterior fica de fora; Montar outro deixa de fora o vestido e a saia do look anterior), que falhavam com a regra antiga. `node tests/e2e.js`: 158 ok.

12/12/2026 — segunda rodada (blocos aprovados pelo usuário). `node tests/e2e.js`: 162 ok.
- Bloco 1, parte técnica: `jsonDoAssessor` passa a servir os quatro pedidos que liam JSON (look, mala, tendências e Analisar por foto), com uma ou mais chaves esperadas; "resposta cortada" vira o campo `cortada` do erro de `js/ia.js`, sem depender de texto. Testes novos (resposta fora do formato mostra o que veio; resposta cortada tem aviso próprio), que passavam também antes: nada mudou na tela.
- Bloco 2: as gravações que falhavam sem aviso agora avisam: escolha do guarda-roupa na primeira abertura, "fora hoje", correções e aprendizado sugeridos pela IA (nos avisos do look) e o par do terno ou conjunto. Testes novos simulam a falha (fora hoje e par do terno); falham sem a mudança.
- Bloco 3: sem o parâmetro `p` em `IA.formatoOk/salvar/apagar/testar`; sem `byCode` em `Regras.lerCritica` e sem `Regras.reverMala` (o app passa `incluidas: []` ao rever; equivalência: 5.596 casos); `ESTACOES` e `codigosNoTexto` em `js/comum.js`; Analisar por foto usa `comRelogio` (os segundos aparecem a partir de 5 s, como nas outras esperas da IA); esperas fixas dos testes trocadas por espera pelo resultado onde o teste grava no banco (as que restam esperam a tela depois de um toque).
- Confirmações "toque de novo" (`botaoConfirma` e as três cópias): ficaram como estão. As cópias diferem de propósito (4 ou 5 s, quando o texto volta, o que acontece se a exclusão falhar); juntar pediria um parâmetro para cada diferença sem simplificar.
- Mensagens de erro da IA (aprovadas pelo usuário): o texto de cada erro comum fica em `js/ia.js` e o app mostra a mensagem do próprio erro (`msgErroIA`, sem a tabela `MSG_IA`). Mudaram: limite de consultas do Claude ("Espere um minuto e tente de novo."), sem conexão com o serviço ("Não foi possível falar com o serviço de IA. Confira a internet.", também em Configurações) e demora ("A IA demorou demais para responder. Tente de novo ou monte por regras.", antes a tela mostrava a mensagem genérica). Os erros próprios do Gemini (chave, limite gratuito) continuam com os textos dele. Testes novos para as três. `node tests/e2e.js`: 165 ok.

12/12/2026 — terceira rodada.
- `genero()`: além de "de um homem" e "guarda-roupa masculino", troca todos os "ele", "dele", "Ele" e "DELE" do pedido (49 nos textos do app). Reescrever os pedidos com o gênero em cada ponto traria mais risco que benefício; no lugar, um teste vigia o risco real: no modo feminino, nenhum pedido enviado à IA (cadastro, look, tendências, mala e ajuste da mala, 10 pedidos) fala em homem, masculino, ele ou dele. Com a troca de "de um homem" desligada de propósito, o teste falha.
- `js/app.js` (2.458 linhas) dividido por aba, em trechos seguidos e na mesma ordem: `app-base` (modos, categorias, usos, estado, abas, tema), `app-pecas`, `app-backup`, `app-look`, `app-viagem` (com a revisão da mala, que estava no meio do Look), `app-salvos`, `app-config`, `app-estilo` (perfil, tendências e Analisar por foto) e `app-inicio`, carregado por último: a inicialização e o embrulho de `renderPecas` e `renderViagem` chamam funções de todos os arquivos, e num arquivo só isso funcionava porque as funções eram içadas. `uniq` foi para `js/comum.js`. Um script confere que todas as linhas do arquivo antigo estão nos novos. Sem modo estrito, como antes. `node tests/e2e.js`: 166 ok, três rodadas.

12/12/2026 — decisão do usuário: a previsão vale "até 16 dias" em todos os textos (a Open-Meteo devolve hoje e mais 15 dias). Mudaram o aviso do Montar look ("A previsão só cobre até 16 dias."), o aviso da mala ("…a previsão cobre só até 16 dias.") e a Ajuda (Outra data e Viagem). Para os textos valerem, os limites também foram para o 16º dia: a data do Montar look vai até hoje mais 15 dias (antes 14), a data citada no pedido também, e a mala só usa o clima típico quando a viagem começa depois do 16º dia (antes, depois do 15º). Testes novos: data máxima do Montar look, mala no 16º dia com previsão, mala depois dele com clima típico e aviso. Versão do cache 2026.12.12-2. `node tests/e2e.js`: 169 ok.

12/12/2026 — regras do trabalho e funções da IA em arquivos próprios (sem mudança na tela).
- `js/app-trabalho.js`: o que define o traje de trabalho e o terno, usado pelo Montar look e pela mala (`ehTrabalho`, `FORMAL`, `ehBlazer`, `ehGravata`, `livreTrib`, `okTribP`, `regraTerno`, `RE_SEM_BLZ`, `calcaSemPaleto`). Estava dividido entre `app-look.js` e `app-viagem.js`.
- `js/app-ia.js`: pedidos e respostas da IA comuns às abas (`PARA_LOTES`, `motivoIA`, `comRelogio`, `extrairJson`, `msgErroIA`, `botaoRegras`, `jsonDoAssessor`, `acoesRascunho`, `erroJson`, `COMO_USAR`, `genero`, `FIM_JSON`, `regraTend`). Estava dividido entre `app-look.js`, `app-pecas.js` e `app-viagem.js`.
- De volta ao lugar: `RE_SIMPLES` e `salvarDiag` (do Montar look) saíram de `app-viagem.js` para `app-look.js`; `copiaPerfil` foi para `app-estilo.js`.
- Os dois arquivos novos carregam logo depois de `app-base.js`. Um script conferiu que nenhuma linha se perdeu. Versão do cache 2026.12.12-3. `node tests/e2e.js`: 169 ok.
