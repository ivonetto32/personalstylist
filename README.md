# Personal Stylist

Assessor de guarda-roupa pessoal: cadastre as peças com fotos e peça o look do dia ou a mala da viagem.
PWA sem servidor: instala no celular, funciona sem internet e guarda tudo **só no aparelho** (IndexedDB).

- **Dois modos:** guarda-roupa feminino ou masculino (escolhido na primeira abertura; muda em Meu estilo). O feminino tem vestidos e macacões (V), saias (J), bolsas (L) e acessórios variados, e monta cada look com bolsa e acessórios, com um ponto de destaque e metais coerentes.
- **Sem IA:** os looks e a mala são montados por regras no próprio aparelho (formalidade da ocasião, clima, rodízio, cores, regras de trabalho, blazer, gravata e terno).
- **IA opcional:** em Configurações, cada pessoa escolhe a IA e cadastra a própria chave: **Gemini** (Google, faixa gratuita; o Google pode usar os dados enviados para melhorar os produtos dele e não há pesquisa na web), **Claude** (Anthropic, pago por uso) ou uma das IAs com a API no formato da OpenAI: **ChatGPT** (OpenAI), **Grok** (xAI), **Mistral**, **Groq** e **OpenRouter** (que dá acesso a DeepSeek, Qwen, Llama e outras). Nessas outras, o modelo é escolhido no teste da chave pela lista de modelos da própria conta (um que leia fotos) e pode ser trocado em Configurações; elas não pesquisam na web. A chamada vai direto do navegador para o endereço da IA escolhida (veja a CSP abaixo), com a chave do usuário, guardada só no aparelho e fora do backup. O modelo gratuito do Gemini fica em `js/ia.js` (`GEMINI.modelo`). O teste da chave do Gemini usa o Flash-Lite (rápido); se o Google aceitar a chave e só a resposta do teste passar de 30 s, a chave é salva com aviso de lentidão. Com a chave ativa, vão à Anthropic a lista de peças, o perfil de Meu estilo, o pedido e as fotos das peças (no cadastro e em Atualizar tendências, que também pesquisa as tendências da estação na web). Em Meu estilo, **Analisar por foto** envia uma foto de corpo inteiro e/ou do rosto da pessoa (reduzidas a 1024 px e regravadas em JPEG, sem metadados) para a IA sugerir o biotipo e a cartela de cores; as fotos ficam só na memória e não são gravadas nem vão para o backup, e o texto volta como rascunho editável que só é gravado com Salvar.
- **IA reserva:** em Configurações, uma das IAs no formato da OpenAI com chave salva (a Groq, gratuita, por exemplo) pode ser a reserva: quando a principal devolve sobrecarga (5xx) ou limite (429), o mesmo pedido vai uma única vez para ela (`IA.texto` em `js/ia.js`), e o app avisa quem respondeu. Não vale para pedidos com pesquisa na web nem com mais fotos do que a reserva aceita. No Gemini, antes da reserva, uma sobrecarga leva a uma única nova tentativa, 2 s depois, num Flash-Lite. Se a reserva também falhar, o Montar look vai direto para as regras, sem as novas tentativas de 3 s e 8 s.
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
| `js/app-*.js` | O app, um arquivo por aba (`app-pecas`, `app-backup`, `app-look`, `app-viagem`, `app-salvos`, `app-config`, `app-estilo`); antes delas, `app-base` (modos, categorias, abas, tema), `app-trabalho` (regras do traje de trabalho e do terno) e `app-ia` (pedidos e respostas da IA comuns às abas); `app-inicio.js` vem por último e liga tudo |
| `sw.js`, `js/registro-sw.js` | Service worker (cache versionado) |

## Versão anterior: artifact Guarda-roupas

O Personal Stylist veio do artifact Guarda-roupas, que roda dentro do Claude e continua em uso. O código do artifact fica num repositório privado à parte, [ivonetto32/guarda-roupas](https://github.com/ivonetto32/guarda-roupas), e não neste, que é público. O levantamento da limpeza do artifact está em `docs/estrutura-artifact-guarda-roupas.md`, e o teste que compara duas versões dele em `tests/artifact-comparativo.js`.

## Publicar uma versão nova

1. Mude `VERSAO` em `sw.js` e `VERSAO_APP` em `js/registro-sw.js` (mesmo valor, por exemplo `2026.12.20-1`).
2. Rode os testes: `node tests/e2e.js` (precisa do Playwright com Chromium; os dados são fictícios e a rede é simulada).
3. Faça commit na `main`: o GitHub Pages publica sozinho. Quem estiver com o app aberto recebe o aviso "Há uma versão nova".

## Segurança

- Sem dependências externas: nem CDN, nem biblioteca. A fonte (Schibsted Grotesk, licença OFL) está em `fonts/`.
- CSP: scripts só do próprio site; conexões só com as IAs (`api.anthropic.com`, `generativelanguage.googleapis.com`, `api.openai.com`, `api.x.ai`, `api.mistral.ai`, `api.groq.com`, `openrouter.ai`), `api.open-meteo.com` e `geocoding-api.open-meteo.com`.
- Respostas da IA e arquivos importados são tratados como dado: JSON validado, exibido como texto, e nada é gravado sem um toque do usuário.
- Nada de chave, token, foto real ou backup real no repositório (veja `.gitignore`).
