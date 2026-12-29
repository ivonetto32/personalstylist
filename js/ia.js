/* IA opcional: chamada direta do navegador à API da Anthropic (Claude, pago por uso), do Google (Gemini, faixa gratuita)
   ou de outra IA com a API no formato da OpenAI (ChatGPT, Grok, Mistral, Groq, OpenRouter), com a chave do próprio usuário, guardada só neste aparelho. Sem servidor intermediário. A resposta é tratada como dado:
   o app lê o JSON, confere e só grava com um toque do usuário. */
"use strict";
const IA=(()=>{
  /* Textos dos erros iguais nos dois fornecedores: o app mostra a mensagem do próprio erro */
  const MSG={rede:"Não foi possível falar com o serviço de IA. Confira a internet.",timeout:"A IA demorou demais para responder. Tente de novo ou monte por regras.",
    sobrecarga:"O serviço de IA está sobrecarregado agora. Tente daqui a pouco ou monte por regras.",recusa:"A IA recusou este pedido. Reformule ou monte por regras."};
  const URL_API="https://api.anthropic.com/v1/messages",URL_MODELOS="https://api.anthropic.com/v1/models?limit=1";
  const VERSAO_API="2026-10-21";
  /* default: pedidos de trabalho, viagem, eventos e ajustes; quick: pedidos simples do dia a dia e o teste da chave */
  const MODELOS={default:"claude-opus-5-5",quick:"claude-haiku-5-5"};
  const ESFORCO={default:"medium",quick:"low"};
  /* Gemini: modelo da faixa gratuita (a lista do Google muda: troque aqui se ele sair da faixa gratuita) */
  const GEMINI={modelo:"gemini-3.8-flash",url:m=>"https://generativelanguage.googleapis.com/v1beta/models/"+m+":generateContent",modelos:"https://generativelanguage.googleapis.com/v1beta/models?pageSize=1"};
  const PROVS={anthropic:{cfg:"anthropic_key",re:/^sk-ant-[A-Za-z0-9_\-]{20,300}$/},/* Gemini: chaves novas do AI Studio (desde maio de 2026) começam com "AQ." (cerca de 53 caracteres); as antigas, com "AIza" */
    gemini:{cfg:"gemini_key",re:/^(AIza[0-9A-Za-z_\-]{30,45}|AQ\.[0-9A-Za-z_\-.]{30,120})$/}};
  /* Outras IAs com a API no formato da OpenAI (chat/completions com fotos): muda só o endereço, a chave e o modelo.
     Os nomes dos modelos mudam com frequência: no teste da chave, o app pede a lista ao serviço e escolhe pela ordem de "pref"
     (o mais novo de cada padrão), e a pessoa pode trocar em Configurações. tok: nome do limite de tamanho da resposta. */
  const OAI={
    openai:{base:"https://api.openai.com/v1",re:/^sk-(?!ant-|or-)[A-Za-z0-9_\-]{20,300}$/,tok:"max_completion_tokens",esforco:true,
      pref:[/^gpt-[\d.]+-terra$/,/^gpt-[\d.]+-mini$/,/^gpt-[\d.]+-sol$/,/^gpt-[\d.]+$/]},
    xai:{base:"https://api.x.ai/v1",re:/^xai-[A-Za-z0-9_\-]{20,200}$/,tok:"max_completion_tokens",pref:[/^grok-[\d.\-]+fast/,/^grok-[\d.]+$/,/^grok-/]},
    mistral:{base:"https://api.mistral.ai/v1",re:/^[A-Za-z0-9]{24,64}$/,tok:"max_tokens",pref:[/^mistral-medium-latest$/,/^mistral-small-latest$/,/^mistral-large-latest$/,/^pixtral-large-latest$/]},
    /* Groq: o Qwen3.6-27B lê fotos (dez/2026); os Llama 4 ficam como alternativa se ainda estiverem na conta */
    groq:{base:"https://api.groq.com/openai/v1",re:/^gsk_[A-Za-z0-9]{20,200}$/,tok:"max_completion_tokens",pref:[/^qwen\/qwen3\.\d+-\d+b$/i,/qwen.*(vl|vision|3\.6)/i,/llama-4-maverick/,/llama-4-scout/,/(vision|-vl\b)/i],fotos:3},
    openrouter:{base:"https://openrouter.ai/api/v1",re:/^sk-or-[A-Za-z0-9_\-]{20,200}$/,tok:"max_tokens",pref:[/^openrouter\/auto$/],padrao:"openrouter/auto"}};
  Object.keys(OAI).forEach(p=>{PROVS[p]={cfg:p+"_key",re:OAI[p].re}});
  /* Textos de cada IA para Configurações, Ajuda e avisos (só texto, exibido com textContent) */
  const INFO={
    anthropic:{nome:"Claude",destino:"a Anthropic (Claude)",ph:"sk-ant-…",rotulo:"Chave da API do Claude (Claude Console)",
      como:"Crie a chave em platform.claude.com (API Keys). É paga por uso; veja na Ajuda quanto custa e como outra pessoa pode pagar.",
      formato:"A chave não parece uma chave da API da Anthropic (começa com sk-ant-)."},
    gemini:{nome:"Gemini",destino:"o Google (Gemini)",ph:"AQ.… (ou AIza…)",rotulo:"Chave da API do Gemini (Google AI Studio)",pausa:true,
      como:"Crie a chave grátis em aistudio.google.com (Get API key), com uma conta Google. A chave começa com AQ. e tem cerca de 53 caracteres: abra a chave e toque em “Copy key” para copiar inteira. Veja na Ajuda as ressalvas da faixa gratuita.",
      formato:"A chave não parece uma chave do Gemini (começa com AQ. ou AIza).",semPesquisa:"O Gemini gratuito não pesquisa na web",
      avisoFotos:"Na faixa gratuita do Gemini, o Google pode usar as fotos para melhorar os produtos dele, e pessoas podem revisá-las. Se preferir, preencha os campos à mão."},
    openai:{nome:"ChatGPT",empresa:"OpenAI",destino:"a OpenAI (ChatGPT)",ph:"sk-…",rotulo:"Chave da API da OpenAI (platform.openai.com)",
      como:"Crie a chave em platform.openai.com (API keys). É paga por uso, à parte da assinatura do ChatGPT, e começa com sk-.",
      formato:"A chave não parece uma chave da API da OpenAI (começa com sk-).",dados:"A OpenAI informa que não usa os dados enviados pela API para treinar modelos."},
    xai:{nome:"Grok",empresa:"xAI",destino:"a xAI (Grok)",ph:"xai-…",rotulo:"Chave da API do Grok (console.x.ai)",
      como:"Crie a chave em console.x.ai (API Keys). É paga por uso e começa com xai-.",
      formato:"A chave não parece uma chave da API da xAI (começa com xai-).",dados:"Confira na xAI como ela usa os dados enviados pela API."},
    mistral:{nome:"Mistral",empresa:"Mistral AI",destino:"a Mistral AI",ph:"32 letras e números",rotulo:"Chave da API da Mistral (console.mistral.ai)",
      como:"Crie a chave em console.mistral.ai (API Keys). Há o plano gratuito Experiment, com limites de uso; a chave tem 32 letras e números.",
      formato:"A chave não parece uma chave da API da Mistral (32 letras e números).",dados:"No plano gratuito (Experiment), a Mistral pode usar os dados enviados para treinar modelos.",
      avisoFotos:"No plano gratuito da Mistral, as fotos podem ser usadas para treinar modelos. Se preferir, preencha os campos à mão."},
    groq:{nome:"Groq",empresa:"Groq",destino:"a Groq",ph:"gsk_…",rotulo:"Chave da API da Groq (console.groq.com)",pausa:true,
      como:"Crie a chave em console.groq.com (API Keys). Há uma faixa gratuita, com limites por minuto e por dia; a chave começa com gsk_.",
      formato:"A chave não parece uma chave da API da Groq (começa com gsk_).",dados:"A Groq informa que não usa os dados enviados pela API para treinar modelos."},
    openrouter:{nome:"OpenRouter",empresa:"OpenRouter",destino:"o OpenRouter e a empresa do modelo escolhido",ph:"sk-or-v1-…",rotulo:"Chave da API do OpenRouter (openrouter.ai)",
      como:"Crie a chave em openrouter.ai (Keys). Uma chave só dá acesso a modelos de várias empresas (DeepSeek, Qwen, Llama e outros), alguns gratuitos (nome terminado em :free); começa com sk-or-.",
      formato:"A chave não parece uma chave do OpenRouter (começa com sk-or-).",dados:"O OpenRouter repassa os dados à empresa dona do modelo escolhido; nos modelos gratuitos (:free), essa empresa pode usar os dados para treinar modelos.",
      avisoFotos:"Nos modelos gratuitos (:free) do OpenRouter, a empresa do modelo pode usar as fotos para treinar modelos. Se preferir, preencha os campos à mão."}};
  let prov="anthropic",chave="",oaiModelo="",modeloUsado="",reserva="",reservasProntas=[],usouReserva="";
  const modeloOk=m=>typeof m==="string"&&/^[\w.\-\/:@]{1,120}$/.test(m);
  async function carregar(){
    try{const p=await Dados.config.get("ia_provedor");prov=PROVS[p]?p:"anthropic"}catch{prov="anthropic"}
    oaiModelo="";if(OAI[prov]){try{const m=await Dados.config.get(prov+"_modelo");if(modeloOk(m))oaiModelo=m}catch{}}
    try{const k=await Dados.config.get(PROVS[prov].cfg);chave=typeof k==="string"?k:""}catch{chave=""}
    try{const r=await Dados.config.get("ia_reserva");reserva=OAI[r]?r:""}catch{reserva=""}
    await atualizarReservas();return !!chave}
  /* ===== IA reserva: quando a principal está sobrecarregada ou no limite, o mesmo pedido vai uma vez para outra IA
     (só as do formato da OpenAI, com chave e modelo já testados neste aparelho). Escolhida em Configurações. ===== */
  async function ctxDe(p){
    if(!OAI[p])return null;let k="",m="";
    try{const x=await Dados.config.get(PROVS[p].cfg);k=typeof x==="string"&&PROVS[p].re.test(x)?x:""}catch{}
    try{const x=await Dados.config.get(p+"_modelo");m=modeloOk(x)?x:""}catch{}
    m=m||OAI[p].padrao||"";return k&&m?{p,k,m}:null}
  async function atualizarReservas(){const l=[];for(const p of Object.keys(OAI))if(await ctxDe(p))l.push(p);reservasProntas=l}
  /* IAs que podem ser reserva agora (com chave e modelo salvos, fora a principal) */
  const reservasDisponiveis=()=>reservasProntas.filter(p=>p!==prov).map(p=>({id:p,nome:INFO[p].nome}));
  const reservaAtual=()=>reserva&&reserva!==prov?reserva:"";
  async function definirReserva(p){p=OAI[p]?p:"";reserva=p;if(p)await Dados.config.set("ia_reserva",p);else await Dados.config.delete("ia_reserva")}
  /* Nome da IA reserva que respondeu à última consulta ("" se foi a principal) */
  const ultimaReserva=()=>usouReserva;
  const ativa=()=>!!chave;
  const provedor=()=>prov;
  const info=()=>INFO[prov];
  const infoDe=p=>INFO[p]||{};
  /* Modelo das outras IAs (vazio no Claude e no Gemini, que escolhem sozinhos) */
  const modelo=()=>OAI[prov]?oaiModelo||OAI[prov].padrao||"":"";
  async function definirModelo(m){if(!OAI[prov])return;m=String(m||"").trim();
    if(!m){oaiModelo="";await Dados.config.delete(prov+"_modelo");return}
    if(!modeloOk(m))throw {code:"modelo",msg:"Nome de modelo inválido."};oaiModelo=m;await Dados.config.set(prov+"_modelo",m)}
  const formatoOk=k=>PROVS[prov].re.test(String(k||"").trim());
  /* Trocar de fornecedor: a chave de cada um fica guardada à parte */
  async function usar(p){if(!PROVS[p])return;prov=p;await Dados.config.set("ia_provedor",p);await carregar()}
  async function salvar(k,m){k=String(k||"").trim();if(!formatoOk(k))throw {code:"formato"};await Dados.config.set(PROVS[prov].cfg,k);chave=k;if(m!==undefined)await definirModelo(m);await atualizarReservas()}
  async function apagar(){await Dados.config.delete(PROVS[prov].cfg);chave="";await atualizarReservas()}
  const cab=k=>({"content-type":"application/json","x-api-key":k||chave,"anthropic-version":VERSAO_API,"anthropic-dangerous-direct-browser-access":"true"});

  /* Erros com os mesmos códigos que o app já tratava (not_granted, rate_limited, invalid_json, cancelled) */
  function erroHttp(st,corpo){
    const tipo=corpo&&corpo.error&&corpo.error.type;
    if(st===401||st===403)return {code:"not_granted",msg:"A chave da API foi recusada. Confira em Configurações."};
    if(st===429)return {code:"rate_limited",msg:"Muitas consultas seguidas. Espere um minuto e tente de novo."};
    /* 529 e qualquer erro 5xx do serviço (500, 502, 503, 504) valem como sobrecarga: nova tentativa e IA reserva, como no Gemini e nas outras IAs (desde 18/12/2026) */
    if(st===529||st>=500||tipo==="overloaded_error")return {code:"overloaded",msg:MSG.sobrecarga};
    if(st===400&&/credit|billing|balance/i.test(String(corpo&&corpo.error&&corpo.error.message||"")))return {code:"sem_credito",msg:"A conta da chave está sem crédito. Confira no Console da Anthropic."};
    return {code:"http_"+st,msg:"A Anthropic respondeu com erro ("+st+")."};
  }
  /* Foto reduzida para a IA (até 1024 px): menos tokens, mesma leitura da peça */
  async function reduzir(b,max=1024){
    try{const bmp=await createImageBitmap(b);const sc=Math.min(1,max/Math.max(bmp.width,bmp.height));if(sc>=1&&b.size<600000)return b;
      const cv=document.createElement("canvas");cv.width=Math.round(bmp.width*sc);cv.height=Math.round(bmp.height*sc);cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);
      const r=await new Promise(res=>cv.toBlob(res,"image/jpeg",0.85));return r||b}catch{return b}}
  async function blobBase64(b){const buf=new Uint8Array(await b.arrayBuffer());let s="";for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));return btoa(s)}

  /* Uma consulta: texto (e fotos) → texto da resposta. Com opts.pesquisa, a IA pode pesquisar na web (até 3 buscas);
     as fontes encontradas voltam em "fontes" (título e endereço, exibidos só como texto). */
  async function texto(prompt,opts={}){
    if(!chave)throw {code:"sem_chave",msg:"Sem chave da API."};
    if(typeof navigator!=="undefined"&&navigator.onLine===false)throw {code:"offline",msg:"Sem conexão com a internet."};
    usouReserva="";
    try{return await textoPrincipal(prompt,opts)}
    catch(e){
      /* Só sobrecarga e limite passam para a reserva, uma vez; pesquisa na web e lotes com mais fotos do que a reserva aceita, não */
      if(!e||(e.code!=="overloaded"&&e.code!=="rate_limited")||opts.pesquisa||(opts.signal&&opts.signal.aborted))throw e;
      const rp=reservaAtual();const c=rp?await ctxDe(rp):null;
      if(!c||(opts.images||[]).length>(OAI[c.p].fotos||5))throw e;
      try{const r=await textoOai(prompt,opts,c);usouReserva=INFO[c.p].nome;return r}
      catch(e2){if(e2&&e2.code==="cancelled")throw e2;
        const d2=semChave(e2&&(e2.detalhe||e2.code)||"erro",c.k);
        throw {...e,reservaTentada:true,detalhe:(e.detalhe?e.detalhe+"; ":"")+"reserva "+INFO[c.p].nome+": "+d2,
          msg:String(e.msg||MSG.sobrecarga)+" A IA reserva ("+INFO[c.p].nome+") também não respondeu."}}
    }
  }
  async function textoPrincipal(prompt,opts){
    if(prov==="gemini")return textoGemini(prompt,opts);
    if(OAI[prov])return textoOai(prompt,opts);
    const tier=opts.modelTier==="quick"?"quick":"default";
    const conteudo=[];
    for(const img0 of (opts.images||[])){const img=await reduzir(img0);const tipo=/^image\/(jpeg|png|webp|gif)$/.test(img.type)?img.type:"image/jpeg";
      if(opts.rotulos&&opts.rotulos[conteudo.length/2|0]!=null)conteudo.push({type:"text",text:"Foto da peça "+opts.rotulos[conteudo.length/2|0]+":"});
      conteudo.push({type:"image",source:{type:"base64",media_type:tipo,data:await blobBase64(img)}})}
    conteudo.push({type:"text",text:String(prompt)});
    const corpo={model:MODELOS[tier],max_tokens:16000,output_config:{effort:ESFORCO[tier]},messages:[{role:"user",content:conteudo}]};
    if(opts.pesquisa)corpo.tools=[{type:"web_search_20250305",name:"web_search",max_uses:3,user_location:{type:"approximate",country:"BR"}}];
    const h=cab();
    /* Recusa por segurança no Opus: a própria API refaz no modelo de reserva */
    if(tier==="default"){corpo.fallbacks="default";h["anthropic-beta"]="server-side-fallback-2026-07-01"}
    let j=null,t="";const fontes=[];
    /* Com pesquisa, a API pode pausar o turno (pause_turn): devolve-se a resposta como está e ela continua (até 4 vezes) */
    for(let volta=0;volta<5;volta++){
      let r;const lim=comLimite({...opts,limiteMs:opts.limiteMs||(opts.pesquisa?240000:180000)});j=null;
      try{r=await fetch(URL_API,{method:"POST",headers:h,body:JSON.stringify(corpo),signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"});
        try{j=await r.json()}catch(e){const x=lim.erro(e);if(x)throw x;j=null}}
      catch(e){lim.fim();if(e&&typeof e.code==="string")throw e;throw lim.erro(e)||{code:"rede",msg:MSG.rede}}
      lim.fim();
      if(!r.ok){const e=erroHttp(r.status,j);if(opts.pesquisa&&r.status===400&&e.code!=="sem_credito")e.code="pesquisa_indisponivel";throw e}
      if(!j||!Array.isArray(j.content))throw {code:"invalid_json",text:"",message:"resposta vazia"};
      if(j.stop_reason==="refusal")throw {code:"refusal",msg:MSG.recusa};
      j.content.forEach(b=>{if(b&&b.type==="text"&&typeof b.text==="string")t+=b.text;
        if(b&&b.type==="web_search_tool_result"&&Array.isArray(b.content))b.content.forEach(x=>{if(x&&typeof x.url==="string"&&/^https:\/\//.test(x.url))fontes.push({titulo:String(x.title||"").slice(0,120),url:x.url.slice(0,300)})})});
      if(j.stop_reason!=="pause_turn")break;
      corpo.messages=[...corpo.messages,{role:"assistant",content:j.content}];
    }
    return {texto:t,fontes:[...new Map(fontes.map(f=>[f.url,f])).values()].slice(0,8),cortada:j.stop_reason==="max_tokens",modelo:String(j.model||MODELOS[tier]),uso:j.usage||null};
  }
  /* Gemini (Google): mesma entrada e saída da função texto. A faixa gratuita não pesquisa na web. */
  /* Erro do Gemini com o detalhe que o Google devolveu (sem a chave), para a pessoa poder informar */
  const semChave=(t,k)=>{t=String(t||"");if(k&&k.length>8)t=t.split(k).join("[chave]");return t.replace(/AQ\.[\w.\-]+|AIza[\w\-]+|\b(sk-|xai-|gsk_)[\w\-]{8,}/g,"[chave]")};
  function erroGemini(st,corpo){
    const e=corpo&&corpo.error||{},m=String(e.message||""),stt=String(e.status||"");
    const razao=JSON.stringify(e.details||[]);const detalhe=semChave(`Gemini ${st}${stt?" "+stt:""}${m?": "+m.slice(0,180):""}`);
    if(/FREE_TIER_VERIFICATION_REQUIRED/i.test(m+stt+razao))
      return {code:"not_granted",detalhe,msg:"O Google pede a verificação do projeto antes de liberar a faixa gratuita. No AI Studio, abra Projects e conclua a verificação do projeto da chave; depois, teste de novo."};
    if(st===401||st===403||/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED/i.test(m+stt+razao))
      return {code:"not_granted",detalhe,msg:"A chave do Gemini foi recusada. Confira se copiou a chave inteira: no AI Studio, abra a chave e use “Copy key” (a lista mostra só um pedaço). Se continuar, crie uma chave nova."};
    if(st===429||stt==="RESOURCE_EXHAUSTED")return {code:"rate_limited",detalhe,msg:"Limite gratuito do Gemini atingido. Espere um minuto (ou, se for o limite do dia, até amanhã)."};
    if(st>=500)return {code:"overloaded",detalhe,msg:MSG.sobrecarga};
    return {code:"http_"+st,detalhe,msg:"O Gemini respondeu com erro ("+detalhe+")."};
  }
  const esperar=ms=>new Promise(r=>setTimeout(r,ms));
  /* Limite de tempo de cada chamada (padrão 2 minutos): a tela nunca fica presa esperando para sempre */
  function comLimite(opts){const ctl=new AbortController();let estourou=false;
    const t=setTimeout(()=>{estourou=true;ctl.abort()},opts.limiteMs||120000);
    if(opts.signal){if(opts.signal.aborted)ctl.abort();else opts.signal.addEventListener("abort",()=>ctl.abort(),{once:true})}
    return {signal:ctl.signal,fim:()=>clearTimeout(t),erro:e=>estourou?{code:"timeout",msg:MSG.timeout}:(e&&e.name==="AbortError"?{code:"cancelled"}:null)}}
  /* Modelos gratuitos, em ordem de preferência: se o Google recusar um (fora da conta ou fora da faixa gratuita), tenta o seguinte
     e lembra o que funcionou neste aparelho. Cada modelo tem o seu limite gratuito (o 3.8 Flash, por exemplo, só 20 consultas
     por dia; os Flash-Lite, 500): no limite de um, a consulta vai para o seguinte, sem trocar o preferido */
  const GEM_RESERVA=["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-3-flash-preview"];
  let gemModelo="";
  /* Looks, malas e ajustes (com as fotos em pranchas, opts.rapido) e pedidos só de texto: o Flash-Lite lê imagens, responde em poucos segundos e tem 500 consultas grátis
     por dia; o 3.8 Flash, na faixa gratuita, levou de 36 a 112 s por look e tem só 20 por dia. O cadastro e a revisão das peças, que
     olham cada foto, continuam no modelo preferido, que enxerga melhor */
  const GEM_TEXTO="gemini-3.5-flash-lite";
  async function modelosGemini(texto){if(!gemModelo){try{const m=await Dados.config.get("gemini_modelo");if(typeof m==="string"&&/^gemini-[\w.\-]+$/.test(m))gemModelo=m}catch{}}
    return [...new Set([texto?GEM_TEXTO:"",gemModelo,GEMINI.modelo,...GEM_RESERVA].filter(Boolean))]}
  const modeloRecusado=(st,j)=>{const m=String(j&&j.error&&j.error.message||"");return st===404||(st===400&&/model/i.test(m)&&/not found|not supported|is not available|no longer available|unsupported|does not exist/i.test(m))};
  const pensamentoRecusado=(st,j)=>st===400&&/thinking/i.test(String(j&&j.error&&j.error.message||""));
  /* Uma chamada generateContent com troca de modelo, ajuste do raciocínio e troca de modelo no limite gratuito
     (se todos estiverem no limite por minuto, espera uma vez, até 40 s) */
  async function gerarGemini(k,corpo,opts={}){
    const fila=await modelosGemini(!!opts.soTexto);let i=0,esperou=false,ultimo=null,limite=null,trocouSobrecarga=false;
    for(let volta=0;volta<14&&i<fila.length;volta++){
      const modelo=fila[i];const lim=comLimite(opts);let r,j=null;
      try{r=await fetch(GEMINI.url(modelo),{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":k},body:JSON.stringify(corpo),signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"});
        try{j=await r.json()}catch(e){const x=lim.erro(e);if(x)throw x;j=null}}
      catch(e){lim.fim();if(e&&typeof e.code==="string")throw e;throw lim.erro(e)||{code:"rede",msg:MSG.rede}}
      lim.fim();
      if(r.ok){if(modelo!==gemModelo&&!limite&&!trocouSobrecarga&&!(opts.soTexto&&modelo===GEM_TEXTO)){gemModelo=modelo;try{await Dados.config.set("gemini_modelo",modelo)}catch{}}return {j,modelo}}
      ultimo=erroGemini(r.status,j);
      if(modeloRecusado(r.status,j)){i++;continue}
      if(pensamentoRecusado(r.status,j)&&corpo.generationConfig&&corpo.generationConfig.thinkingConfig){delete corpo.generationConfig.thinkingConfig;continue}
      if(r.status===429){
        const ri=(((j&&j.error&&j.error.details)||[]).find(d=>d&&typeof d.retryDelay==="string")||{}).retryDelay;const seg=ri?parseFloat(ri):NaN;
        if(!limite)limite={erro:ultimo,seg};
        if(i+1<fila.length){i++;continue}
        if(!esperou&&limite.seg>0&&limite.seg<=40){esperou=true;await esperar(limite.seg*1000+500);i=0;continue}
      }
      /* Sobrecarga (5xx): uma única segunda tentativa, 2 s depois, num Flash-Lite (outra fila do Google); se falhar de novo,
         o erro sobe (e vai para a IA reserva, se houver). Sem repetir: cada tentativa conta no limite gratuito */
      if(r.status>=500&&!trocouSobrecarga&&!limite){trocouSobrecarga=true;
        const j2=fila.findIndex((m,x)=>x!==i&&/flash-lite/.test(m));if(j2<0&&i+1>=fila.length)throw ultimo;
        await esperar(2000);if(opts.signal&&opts.signal.aborted)throw {code:"cancelled"};i=j2>=0?j2:i+1;continue}
      /* Depois de um limite, o erro que importa é o do limite (o modelo seguinte pode falhar por outro motivo) */
      throw limite?limite.erro:ultimo;
    }
    throw limite?limite.erro:ultimo||{code:"http_404",msg:"Nenhum modelo gratuito do Gemini respondeu."};
  }
  async function textoGemini(prompt,opts={}){
    if(opts.pesquisa)throw {code:"pesquisa_indisponivel",msg:"A faixa gratuita do Gemini não pesquisa na web."};
    const parts=[];
    for(let i=0;i<(opts.images||[]).length;i++){const img=await reduzir(opts.images[i]);const tipo=/^image\/(jpeg|png|webp)$/.test(img.type)?img.type:"image/jpeg";
      if(opts.rotulos&&opts.rotulos[i]!=null)parts.push({text:"Foto da peça "+opts.rotulos[i]+":"});
      parts.push({inline_data:{mime_type:tipo,data:await blobBase64(img)}})}
    parts.push({text:String(prompt)});
    const corpo={contents:[{role:"user",parts}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:16000}};
    /* Raciocínio: baixo nos pedidos simples e no cadastro; médio nos demais (sem ajuste, o modelo pensa no máximo e demora bem mais).
       Modelo que não aceitar o ajuste: gerarGemini tira e refaz */
    corpo.generationConfig.thinkingConfig={thinkingLevel:opts.modelTier==="quick"||opts.pensar==="low"?"low":"medium"};
    const {j,modelo}=await gerarGemini(chave,corpo,{...opts,soTexto:!(opts.images||[]).length||!!opts.rapido});
    if(j&&j.promptFeedback&&j.promptFeedback.blockReason)throw {code:"refusal",msg:MSG.recusa};
    const c=j&&Array.isArray(j.candidates)&&j.candidates[0];
    if(!c)throw {code:"invalid_json",text:"",message:"resposta vazia"};
    if(/SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(String(c.finishReason||"")))throw {code:"refusal",msg:MSG.recusa};
    const t=((c.content&&c.content.parts)||[]).filter(p=>p&&typeof p.text==="string"&&!p.thought).map(p=>p.text).join("");
    return {texto:t,fontes:[],cortada:c.finishReason==="MAX_TOKENS",modelo,uso:j.usageMetadata||null};
  }
  /* ===== Outras IAs (formato da OpenAI) ===== */
  const msgOai=j=>{const e=j&&j.error;const m=e&&typeof e==="object"?e.message:e;return String(m||(j&&(j.message||(j.detail&&JSON.stringify(j.detail))))||"").slice(0,400)};
  function erroOai(st,j,mod,k,pv=prov){
    const P=INFO[pv],e=j&&j.error&&typeof j.error==="object"?j.error:{},m=msgOai(j),c=String(e.code||e.type||(j&&j.type)||"");
    const detalhe=semChave(`${P.nome} ${st}${c&&!/^\d+$/.test(c)?" "+c:""}${m?": "+m.slice(0,180):""}`,k);
    if(st===402||/insufficient_quota|billing|credit|balance/i.test(c+" "+m))return {code:"sem_credito",detalhe,msg:"A conta da chave do "+P.nome+" está sem crédito. Confira no site da "+P.empresa+"."};
    if(st===401||st===403)return {code:"not_granted",detalhe,msg:"A chave do "+P.nome+" foi recusada. Confira se copiou a chave inteira, em Configurações."};
    if(st===429)return {code:"rate_limited",detalhe,msg:"Muitas consultas seguidas. Espere um minuto e tente de novo."};
    if(st===404||/model_not_found/i.test(c)||(/model/i.test(m)&&/not found|does not exist|not exist|invalid model|unknown model|no endpoints|not available|decommissioned/i.test(m)))
      return {code:"modelo",detalhe,msg:"O modelo "+(mod||"escolhido")+" não está disponível nesta conta do "+P.nome+". Em Configurações, toque em Testar para escolher outro."};
    if((st===400||st===422)&&/image|vision|multimodal/i.test(m))return {code:"sem_visao",detalhe,msg:"O modelo "+(mod||"escolhido")+" não lê fotos. Em Configurações, escolha um modelo que leia imagens."};
    if(st>=500)return {code:"overloaded",detalhe,msg:MSG.sobrecarga};
    return {code:"http_"+st,detalhe,msg:"O "+P.nome+" respondeu com erro ("+detalhe+")."};
  }
  /* Ajustes que alguns modelos recusam: sai o ajuste citado no erro e a chamada é refeita (no máximo uma vez cada) */
  const AJUSTES=["reasoning_effort","response_format","max_completion_tokens","max_tokens","temperature"];
  async function chamarOai(k,corpo,opts={},pv=prov){
    const P=OAI[pv];let esperou=false,ultimo=null;
    for(let volta=0;volta<7;volta++){
      const lim=comLimite(opts);let r,j=null;
      try{r=await fetch(P.base+"/chat/completions",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+k},body:JSON.stringify(corpo),signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"});
        try{j=await r.json()}catch(e){const x=lim.erro(e);if(x)throw x;j=null}}
      catch(e){lim.fim();if(e&&typeof e.code==="string")throw e;throw lim.erro(e)||{code:"rede",msg:MSG.rede}}
      lim.fim();
      if(r.ok)return j;
      ultimo=erroOai(r.status,j,corpo.model,k,pv);
      if(r.status===400||r.status===422){const m=msgOai(j);
        let a=AJUSTES.find(x=>x in corpo&&m.includes(x));if(!a&&"response_format" in corpo&&/json/i.test(m)&&!/image/i.test(m))a="response_format";
        if(a){if(a==="max_completion_tokens"&&/unsupported|not supported|unrecognized|unknown|extra/i.test(m)&&!("max_tokens" in corpo))corpo.max_tokens=corpo.max_completion_tokens;delete corpo[a];continue}}
      const ra=parseFloat(r.headers&&r.headers.get("retry-after"));
      if(r.status===429&&ultimo.code==="rate_limited"&&!esperou&&ra>0&&ra<=40){esperou=true;await esperar(ra*1000+500);continue}
      throw ultimo;
    }
    throw ultimo||{code:"rede",msg:MSG.rede};
  }
  const SIS_JSON="Responda sempre só com JSON válido (o objeto ou o array pedido), sem texto fora dele.";
  /* O modo JSON desses serviços só devolve objeto: nos pedidos de array (cadastro pelas fotos), ele fica desligado */
  const pedeArray=t=>/\barray JSON\b/.test(String(t));
  /* ctx: a IA reserva ({p,k,m}); sem ele, a IA principal */
  async function textoOai(prompt,opts={},ctx=null){
    const pv=ctx?ctx.p:prov,k=ctx?ctx.k:chave;
    if(opts.pesquisa)throw {code:"pesquisa_indisponivel",msg:INFO[pv].nome+" não pesquisa na web pelo app."};
    const P=OAI[pv],mod=ctx?ctx.m:modelo();
    if(!mod)throw {code:"modelo",msg:"Escolha o modelo do "+INFO[pv].nome+" em Configurações (toque em Testar para ver a lista)."};
    const conteudo=[];
    for(let i=0;i<(opts.images||[]).length;i++){const img=await reduzir(opts.images[i]);const tipo=/^image\/(jpeg|png|webp|gif)$/.test(img.type)?img.type:"image/jpeg";
      if(opts.rotulos&&opts.rotulos[i]!=null)conteudo.push({type:"text",text:"Foto da peça "+opts.rotulos[i]+":"});
      conteudo.push({type:"image_url",image_url:{url:"data:"+tipo+";base64,"+await blobBase64(img)}})}
    conteudo.push({type:"text",text:String(prompt)});
    const corpo={model:mod,messages:[{role:"system",content:SIS_JSON},{role:"user",content:conteudo}]};
    if(!pedeArray(prompt))corpo.response_format={type:"json_object"};
    corpo[P.tok]=16000;
    if(P.esforco&&(opts.modelTier==="quick"||opts.pensar==="low"))corpo.reasoning_effort="low";
    const j=await chamarOai(k,corpo,{...opts,limiteMs:opts.limiteMs||180000},pv);
    const c=j&&Array.isArray(j.choices)&&j.choices[0];
    if(!c||!c.message)throw {code:"invalid_json",text:"",message:"resposta vazia"};
    if(c.message.refusal||c.finish_reason==="content_filter")throw {code:"refusal",msg:MSG.recusa};
    const ct=c.message.content;
    const t=typeof ct==="string"?ct:Array.isArray(ct)?ct.filter(x=>x&&typeof x.text==="string").map(x=>x.text).join(""):"";
    return {texto:t,fontes:[],cortada:c.finish_reason==="length",modelo:String(j.model||mod).slice(0,120),uso:j.usage||null};
  }
  /* Modelos da lista do serviço que servem para o app: sem os de áudio, imagem, busca, lote e os "pro" (caros);
     quando o serviço informa, só os que leem fotos (Mistral: capabilities.vision; OpenRouter: architecture.input_modalities) */
  const FORA=/embed|whisper|tts|audio|realtime|transcri|moderation|image|imagine|dall-e|sora|video|search|batch|codex|guard|ocr|rerank|cyber|research|-pro\b/i;
  function modelosUteis(lista){
    return lista.filter(m=>m&&modeloOk(m.id)&&!FORA.test(m.id)&&!(m.capabilities&&m.capabilities.vision===false)
      &&!(m.architecture&&Array.isArray(m.architecture.input_modalities)&&!m.architecture.input_modalities.includes("image")))
      .sort((a,b)=>(+b.created||0)-(+a.created||0));
  }
  function escolherModelo(uteis){
    for(const re of OAI[prov].pref){const m=uteis.find(x=>re.test(x.id));if(m)return m.id}
    return OAI[prov].padrao||(uteis[0]&&uteis[0].id)||"";
  }
  /* Teste: a lista de modelos (não custa nada) e uma resposta curtinha do modelo escolhido */
  async function testarOai(k,pedido){
    const P=OAI[prov];let r,j=null;
    const lim=comLimite({limiteMs:20000});
    try{r=await fetch(P.base+"/models",{headers:{authorization:"Bearer "+k},signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"})}catch(e){throw lim.erro(e)||{code:"rede",msg:MSG.rede}}finally{lim.fim()}
    try{j=await r.json()}catch{}
    if(!r.ok)throw erroOai(r.status,j,"",k);
    const uteis=modelosUteis(Array.isArray(j&&j.data)?j.data:[]);
    const m=String(pedido||"").trim()||(k===chave&&oaiModelo)||escolherModelo(uteis);
    if(!modeloOk(m))throw {code:"modelo",msg:"Não achei um modelo que leia fotos nesta conta do "+INFO[prov].nome+". Digite o nome do modelo no campo Modelo."};
    const corpo={model:m,messages:[{role:"user",content:'Responda só com o JSON {"ok":true}'}],response_format:{type:"json_object"}};
    corpo[P.tok]=300;if(P.esforco)corpo.reasoning_effort="low";
    await chamarOai(k,corpo,{limiteMs:30000});
    return {modelo:m,modelos:uteis.map(x=>x.id).slice(0,100)};
  }
  /* JSON da resposta: aceita objeto ou array, com ou sem bloco de código; senão, erro invalid_json com o texto */
  function lerJson(t){
    t=String(t||"").trim();const m=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);if(m)t=m[1].trim();
    try{const v=JSON.parse(t);if(v&&typeof v==="object")return v}catch{}
    /* Texto antes ou depois do JSON ("Aqui está o JSON: [...]"), comum nas IAs sem modo JSON: usa o primeiro array ou objeto
       completo que se deixa ler (desde 18/12/2026; antes, o lote inteiro do cadastro ia para Outros) */
    /* Um trecho que não fecha (resposta cortada) encerra a busca; um trecho que fecha mas não se lê é pulado inteiro, sem olhar dentro */
    for(let i=0;i<t.length;i++){if(t[i]!=="["&&t[i]!=="{")continue;
      let d=0,str=false,es=false,fim=-1;
      for(let k=i;k<t.length;k++){const c=t[k];
        if(str){if(es)es=false;else if(c==="\\")es=true;else if(c==='"')str=false;continue}
        if(c==='"')str=true;else if(c==="["||c==="{")d++;else if(c==="]"||c==="}"){d--;if(!d){fim=k;break}}}
      if(fim<0)return undefined;
      try{const v=JSON.parse(t.slice(i,fim+1));if(v&&typeof v==="object")return v}catch{}
      i=fim;
    }
    return undefined;
  }
  async function json(prompt,opts){
    const r=await texto(prompt,opts);modeloUsado=String((usouReserva?"reserva "+usouReserva+" ":"")+(r.modelo||"")).slice(0,60);let v=lerJson(r.texto);
    /* Pedido de array respondido com um objeto que só embrulha o array ({"pecas":[...]}): usa o array */
    if(v&&!Array.isArray(v)&&pedeArray(prompt)){const vs=Object.values(v);if(vs.length===1&&Array.isArray(vs[0]))v=vs[0]}
    if(v===undefined)throw {code:"invalid_json",text:r.texto,cortada:!!r.cortada,message:r.cortada?"cut by length":"json inválido",fontes:r.fontes};
    if(opts&&opts.comFontes)return {valor:v,fontes:r.fontes};
    return v;
  }
  /* Testar: lista de modelos (não gera texto, não custa tokens) */
  async function testar(k,modeloPedido){
    k=String(k||chave||"").trim();if(!k)throw {code:"sem_chave",msg:"Cole a chave antes de testar."};
    if(OAI[prov])return testarOai(k,modeloPedido);
    if(prov==="gemini"){let r;const lim=comLimite({limiteMs:20000});try{r=await fetch(GEMINI.modelos,{headers:{"x-goog-api-key":k},signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"})}catch(e){throw lim.erro(e)||{code:"rede",msg:MSG.rede}}finally{lim.fim()}
      if(!r.ok){let j=null;try{j=await r.json()}catch{}throw erroGemini(r.status,j)}
      /* Teste completo: uma resposta curtinha, no Flash-Lite (rápido; o 3.8 Flash gratuito leva de 36 a 112 s e estourava o limite).
         A chave já foi aceita pelo Google na lista de modelos: se só a resposta demorar, a chave vale e o aviso fala da lentidão */
      let j,modelo;
      try{({j,modelo}=await gerarGemini(k,{contents:[{role:"user",parts:[{text:'Responda só com o JSON {"ok":true}'}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:200,thinkingConfig:{thinkingLevel:"low"}}},{limiteMs:30000,soTexto:true}))}
      catch(e){if(e&&e.code==="timeout")return {modelo:"",lento:true};throw e}
      const c=j&&j.candidates&&j.candidates[0];if(!c)throw {code:"invalid_json",msg:"O Gemini respondeu vazio ao teste."};
      return {modelo}}
    let r;const lim=comLimite({limiteMs:20000});try{r=await fetch(URL_MODELOS,{headers:cab(k),signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"})}catch(e){throw lim.erro(e)||{code:"rede",msg:MSG.rede}}finally{lim.fim()}
    if(!r.ok){let j=null;try{j=await r.json()}catch{}throw erroHttp(r.status,j)}
    return true;
  }
  /* Fotos por chamada: menos no Gemini gratuito, para responder rápido e caber no limite por minuto */
  const fotosPorChamada=()=>prov==="gemini"?3:OAI[prov]&&OAI[prov].fotos||5;
  /* Lista das IAs, na ordem de Configurações */
  const provedores=()=>Object.keys(PROVS);
  /* Modelo que respondeu à última consulta (para o diagnóstico) */
  const ultimoModelo=()=>modeloUsado;
  return {ultimoModelo,ultimaReserva,infoDe,reservasDisponiveis,reservaAtual,definirReserva,carregar,ativa,provedor,info,provedores,modelo,definirModelo,usar,salvar,apagar,testar,formatoOk,fotosPorChamada,json};
})();
