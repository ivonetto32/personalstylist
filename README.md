# Personal Stylist

Assessor de guarda-roupa pessoal: cadastre as peças com fotos e peça o look do dia ou a mala da viagem.
PWA sem servidor: instala no celular, funciona sem internet e guarda tudo **só no aparelho** (IndexedDB).

- **Conversa com a IA** (com chave ativa, como no artifact Guarda-roupas): nas abas Look e Viagem, um campo só recebe o pedido e os ajustes. A IA lê o pedido e separa as candidatas; outra consulta vê as fotos em pranchas (várias peças numa imagem) e monta. O app confere só o que não depende de gosto (look completo, traje de trabalho, terno) e pede a correção uma vez. A mala vem por ocasião, sem look por dia. Descanso, rodízio e peças marcadas para o trabalho não filtram nada nesse modo.
- **Com e sem IA:** trocar ou tirar peça com um toque, Desfazer, Usei hoje (tira o look da tela), modo viagem automático nas datas e busca de peças.
- **Dois modos:** guarda-roupa feminino ou masculino (escolhido na primeira abertura; muda em Meu estilo). O feminino tem vestidos e macacões (V), saias (J), bolsas (L) e acessórios variados, e monta cada look com bolsa e acessórios, com um ponto de destaque e metais coerentes.
- **Sem IA:** formulário nas abas Look e Viagem; os looks e a mala são montados por regras no próprio aparelho (formalidade da ocasião, clima, rodízio, cores, regras de trabalho, blazer, gravata e terno).
- **IA opcional:** em Configurações, cada pessoa escolhe a IA e cadastra a própria chave: **Gemini** (Google, faixa gratuita; o Google pode usar os dados enviados para melhorar os produtos dele e não há pesquisa na web), **Claude** (Anthropic, pago por uso) ou uma das IAs com a API no formato da OpenAI: **ChatGPT** (OpenAI), **Grok** (xAI), **Mistral**, **Groq** e **OpenRouter** (que dá acesso a DeepSeek, Qwen, Llama e outras). Nessas outras, o modelo é escolhido no teste da chave pela lista de modelos da própria conta (um que leia fotos) e pode ser trocado em Configurações; elas não pesquisam na web. A chamada vai direto do navegador para o endereço da IA escolhida (veja a CSP abaixo), com a chave do usuário, guardada só no aparelho e fora do backup. O modelo gratuito do Gemini fica em `js/ia.js` (`GEMINI.modelo`). O teste da chave do Gemini usa o Flash-Lite (rápido); se o Google aceitar a chave e só a resposta do teste passar de 30 s, a chave é salva com aviso de lentidão. Com a chave ativa, vão para a IA escolhida a lista de peças, o perfil de Meu estilo, a conversa do pedido e as fotos das peças (candidatas ao look ou à mala, no cadastro e em Revisar peças, no Resumo, que também pesquisa as tendências da estação na web).
- **IA reserva:** em Configurações, uma das IAs no formato da OpenAI com chave salva (a Groq, gratuita, por exemplo) pode ser a reserva: quando a principal devolve sobrecarga (5xx) ou limite (429), o mesmo pedido vai uma única vez para ela (`IA.texto` em `js/ia.js`), e o app avisa quem respondeu. Não vale para pedidos com pesquisa na web nem com mais fotos do que a reserva aceita. No Gemini, antes da reserva, uma sobrecarga leva a uma única nova tentativa, 2 s depois, num Flash-Lite. Se a reserva também falhar, a conversa avisa e oferece montar por regras, sem as novas tentativas de 3 s e 8 s.
- **Previsão do tempo:** Open-Meteo (sem chave). Sai do aparelho só o nome da cidade e as coordenadas.
- **Backup:** arquivo `.json` baixado no aparelho; a restauração aceita também os backups do app Guarda-roupas que rodava no Claude (inclusive em partes).

## Estrutura

| Arquivo | Papel |
|---|---|
| `index.html` | Tela, Ajuda, Configurações e CSP |
| `js/comum.js` | Ajudantes usados por mais de um arquivo (tirar acento, datas) |
| `js/dados.js` | Banco local (IndexedDB) e fotos como blobs |
| `js/ia.js` | Chamada opcional à IA (Anthropic, Google ou outra no formato da OpenAI) |
| `js/clima.js` | Previsão Open-Meteo |
| `js/regras.js` | Montagem de looks e malas por regras |
| `js/app-*.js` | O app, um arquivo por aba (`app-pecas`, `app-backup`, `app-look`, `app-viagem`, `app-salvos`, `app-conversa` (conversa com a IA, textos enviados, pranchas de fotos e troca com um toque), `app-config`, `app-estilo`); antes delas, `app-base` (modos, categorias, abas, tema), `app-trabalho` (regras do traje de trabalho e do terno) e `app-ia` (pedidos e respostas da IA comuns às abas); `app-inicio.js` vem por último e liga tudo |
| `sw.js`, `js/registro-sw.js` | Service worker (cache versionado) |

## Versão anterior: artifact Guarda-roupas

O Personal Stylist veio do artifact Guarda-roupas, que roda dentro do Claude e continua em uso. O código do artifact fica num repositório privado à parte, [ivonetto32/guarda-roupas](https://github.com/ivonetto32/guarda-roupas), e não neste, que é público. O levantamento da limpeza do artifact está em `docs/estrutura-artifact-guarda-roupas.md`, e o teste que compara duas versões dele em `tests/artifact-comparativo.js`.

## Publicar uma versão nova

1. Mude `VERSAO` em `sw.js` e `VERSAO_APP` em `js/registro-sw.js` (mesmo valor, por exemplo `2026.12.20-1`).
2. Rode os testes, que podem ir juntos: `node tests/e2e.js` (regras, IAs, backup, offline) e `node tests/conversa.js` (conversa, mala, troca com um toque) (precisam do Playwright com Chromium; os dados são fictícios e a rede é simulada).
3. Abra um pull request: o GitHub roda os mesmos testes. Ao juntar na `main`, eles rodam de novo e o site só é publicado se passarem (`.github/workflows/testar-e-publicar.yml`). Se falharem, continua no ar a versão anterior. Quem estiver com o app aberto recebe o aviso "Há uma versão nova".

A trava depende de **Settings > Pages > Source** estar em **GitHub Actions**. Só os arquivos do app vão para o site: arquivo ou pasta nova na raiz precisa entrar na lista do passo "Montar o site".

## Segurança

- Sem dependências externas: nem CDN, nem biblioteca. A fonte (Figtree, licença OFL) está em `fonts/`; as fotos do alto de Look e Viagem, em `img/` (Pexels 7679438 e 7368218, licença livre, sem exigir crédito).
- CSP: scripts só do próprio site; conexões só com as IAs (`api.anthropic.com`, `generativelanguage.googleapis.com`, `api.openai.com`, `api.x.ai`, `api.mistral.ai`, `api.groq.com`, `openrouter.ai`), `api.open-meteo.com` e `geocoding-api.open-meteo.com`.
- Respostas da IA e arquivos importados são tratados como dado: JSON validado, exibido como texto, e nada é gravado sem um toque do usuário.
- Nada de chave, token, foto real ou backup real no repositório (veja `.gitignore`).
