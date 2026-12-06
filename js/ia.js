/* IA opcional: chamada direta do navegador à API da Anthropic (Claude, pago por uso) ou do Google (Gemini, faixa gratuita),
   com a chave do próprio usuário, guardada só neste aparelho. Sem servidor intermediário. A resposta é tratada como dado:
   o app lê o JSON, confere e só grava com um toque do usuário. */
"use strict";
const IA=(()=>{
  const URL_API="https://api.anthropic.com/v1/messages",URL_MODELOS="https://api.anthropic.com/v1/models?limit=1";
  const VERSAO_API="2026-10-21";
  /* default: pedidos de trabalho, viagem, eventos e ajustes; quick: pedidos simples do dia a dia e o teste da chave */
  const MODELOS={default:"claude-opus-5-5",quick:"claude-haiku-5-5"};
  const ESFORCO={default:"medium",quick:"low"};
  /* Gemini: modelo da faixa gratuita (a lista do Google muda: troque aqui se ele sair da faixa gratuita) */
  const GEMINI={modelo:"gemini-3.8-flash",url:m=>"https://generativelanguage.googleapis.com/v1beta/models/"+m+":generateContent",modelos:"https://generativelanguage.googleapis.com/v1beta/models?pageSize=1"};
  const PROVS={anthropic:{cfg:"anthropic_key",re:/^sk-ant-[A-Za-z0-9_\-]{20,300}$/},/* Gemini: chaves novas do AI Studio (desde maio de 2026) começam com "AQ." (cerca de 53 caracteres); as antigas, com "AIza" */
    gemini:{cfg:"gemini_key",re:/^(AIza[0-9A-Za-z_\-]{30,45}|AQ\.[0-9A-Za-z_\-.]{30,120})$/}};
  let prov="anthropic",chave="";
  async function carregar(){
    try{const p=await Dados.config.get("ia_provedor");prov=PROVS[p]?p:"anthropic"}catch{prov="anthropic"}
    try{const k=await Dados.config.get(PROVS[prov].cfg);chave=typeof k==="string"?k:""}catch{chave=""}return !!chave}
  const ativa=()=>!!chave;
  const provedor=()=>prov;
  const formatoOk=(k,p=prov)=>PROVS[p].re.test(String(k||"").trim());
  /* Trocar de fornecedor: a chave de cada um fica guardada à parte */
  async function usar(p){if(!PROVS[p])return;prov=p;await Dados.config.set("ia_provedor",p);await carregar()}
  async function salvar(k,p=prov){k=String(k||"").trim();if(!formatoOk(k,p))throw {code:"formato"};await Dados.config.set(PROVS[p].cfg,k);if(p===prov)chave=k}
  async function apagar(p=prov){await Dados.config.delete(PROVS[p].cfg);if(p===prov)chave=""}
  const cab=k=>({"content-type":"application/json","x-api-key":k||chave,"anthropic-version":VERSAO_API,"anthropic-dangerous-direct-browser-access":"true"});

  /* Erros com os mesmos códigos que o app já tratava (not_granted, rate_limited, invalid_json, cancelled) */
  function erroHttp(st,corpo){
    const tipo=corpo&&corpo.error&&corpo.error.type;
    if(st===401||st===403)return {code:"not_granted",msg:"A chave da API foi recusada. Confira em Configurações."};
    if(st===429)return {code:"rate_limited",msg:"Muitas consultas seguidas. Espere um minuto."};
    if(st===529||tipo==="overloaded_error")return {code:"overloaded",msg:"O serviço da Anthropic está sobrecarregado agora."};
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
    if(prov==="gemini")return textoGemini(prompt,opts);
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
      catch(e){lim.fim();if(e&&typeof e.code==="string")throw e;throw lim.erro(e)||{code:"rede",msg:"Não foi possível falar com a Anthropic (sem conexão?)."}}
      lim.fim();
      if(!r.ok){const e=erroHttp(r.status,j);if(opts.pesquisa&&r.status===400&&e.code!=="sem_credito")e.code="pesquisa_indisponivel";throw e}
      if(!j||!Array.isArray(j.content))throw {code:"invalid_json",text:"",message:"resposta vazia"};
      if(j.stop_reason==="refusal")throw {code:"refusal",msg:"A Anthropic recusou este pedido."};
      j.content.forEach(b=>{if(b&&b.type==="text"&&typeof b.text==="string")t+=b.text;
        if(b&&b.type==="web_search_tool_result"&&Array.isArray(b.content))b.content.forEach(x=>{if(x&&typeof x.url==="string"&&/^https:\/\//.test(x.url))fontes.push({titulo:String(x.title||"").slice(0,120),url:x.url.slice(0,300)})})});
      if(j.stop_reason!=="pause_turn")break;
      corpo.messages=[...corpo.messages,{role:"assistant",content:j.content}];
    }
    return {texto:t,fontes:[...new Map(fontes.map(f=>[f.url,f])).values()].slice(0,8),cortada:j.stop_reason==="max_tokens",modelo:String(j.model||MODELOS[tier]),uso:j.usage||null};
  }
  /* Gemini (Google): mesma entrada e saída da função texto. A faixa gratuita não pesquisa na web. */
  /* Erro do Gemini com o detalhe que o Google devolveu (sem a chave), para a pessoa poder informar */
  const semChave=t=>String(t||"").replace(/AQ\.[\w.\-]+|AIza[\w\-]+/g,"[chave]");
  function erroGemini(st,corpo){
    const e=corpo&&corpo.error||{},m=String(e.message||""),stt=String(e.status||"");
    const razao=JSON.stringify(e.details||[]);const detalhe=semChave(`Gemini ${st}${stt?" "+stt:""}${m?": "+m.slice(0,180):""}`);
    if(st===401||st===403||/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED/i.test(m+stt+razao))
      return {code:"not_granted",detalhe,msg:"A chave do Gemini foi recusada. Confira se copiou a chave inteira: no AI Studio, abra a chave e use “Copy key” (a lista mostra só um pedaço). Se continuar, crie uma chave nova."};
    if(st===429||stt==="RESOURCE_EXHAUSTED")return {code:"rate_limited",detalhe,msg:"Limite gratuito do Gemini atingido. Espere um minuto (ou, se for o limite do dia, até amanhã)."};
    if(st>=500)return {code:"overloaded",detalhe,msg:"O Gemini está sobrecarregado agora."};
    return {code:"http_"+st,detalhe,msg:"O Gemini respondeu com erro ("+detalhe+")."};
  }
  const esperar=ms=>new Promise(r=>setTimeout(r,ms));
  /* Limite de tempo de cada chamada (padrão 2 minutos): a tela nunca fica presa esperando para sempre */
  function comLimite(opts){const ctl=new AbortController();let estourou=false;
    const t=setTimeout(()=>{estourou=true;ctl.abort()},opts.limiteMs||120000);
    if(opts.signal){if(opts.signal.aborted)ctl.abort();else opts.signal.addEventListener("abort",()=>ctl.abort(),{once:true})}
    return {signal:ctl.signal,fim:()=>clearTimeout(t),erro:e=>estourou?{code:"timeout",msg:"A IA demorou demais para responder."}:(e&&e.name==="AbortError"?{code:"cancelled"}:null)}}
  /* Modelos gratuitos, em ordem de preferência: se o Google recusar um (fora da conta ou fora da faixa gratuita), tenta o seguinte
     e lembra o que funcionou neste aparelho */
  const GEM_RESERVA=["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-3-flash"];
  let gemModelo="";
  async function modelosGemini(){if(!gemModelo){try{const m=await Dados.config.get("gemini_modelo");if(typeof m==="string"&&/^gemini-[\w.\-]+$/.test(m))gemModelo=m}catch{}}
    return [...new Set([gemModelo,GEMINI.modelo,...GEM_RESERVA].filter(Boolean))]}
  const modeloRecusado=(st,j)=>{const m=String(j&&j.error&&j.error.message||"");return st===404||(st===400&&/model/i.test(m)&&/not found|not supported|is not available|no longer available|unsupported|does not exist/i.test(m))};
  const pensamentoRecusado=(st,j)=>st===400&&/thinking/i.test(String(j&&j.error&&j.error.message||""));
  /* Uma chamada generateContent com troca de modelo, ajuste do raciocínio e espera no limite por minuto */
  async function gerarGemini(k,corpo,opts={}){
    const fila=await modelosGemini();let i=0,esperou=false,ultimo=null;
    for(let volta=0;volta<8&&i<fila.length;volta++){
      const modelo=fila[i];const lim=comLimite(opts);let r,j=null;
      try{r=await fetch(GEMINI.url(modelo),{method:"POST",headers:{"content-type":"application/json","x-goog-api-key":k},body:JSON.stringify(corpo),signal:lim.signal,credentials:"omit",referrerPolicy:"no-referrer"});
        try{j=await r.json()}catch(e){const x=lim.erro(e);if(x)throw x;j=null}}
      catch(e){lim.fim();if(e&&typeof e.code==="string")throw e;throw lim.erro(e)||{code:"rede",msg:"Não foi possível falar com o Gemini (sem conexão?)."}}
      lim.fim();
      if(r.ok){if(modelo!==gemModelo){gemModelo=modelo;try{await Dados.config.set("gemini_modelo",modelo)}catch{}}return {j,modelo}}
      ultimo=erroGemini(r.status,j);
      if(modeloRecusado(r.status,j)){i++;continue}
      if(pensamentoRecusado(r.status,j)&&corpo.generationConfig&&corpo.generationConfig.thinkingConfig){delete corpo.generationConfig.thinkingConfig;continue}
      const ri=(((j&&j.error&&j.error.details)||[]).find(d=>d&&typeof d.retryDelay==="string")||{}).retryDelay;const seg=ri?parseFloat(ri):NaN;
      if(r.status===429&&!esperou&&seg>0&&seg<=40){esperou=true;await esperar(seg*1000+500);continue}
      throw ultimo;
    }
    throw ultimo||{code:"http_404",msg:"Nenhum modelo gratuito do Gemini respondeu."};
  }
  async function textoGemini(prompt,opts={}){
    if(opts.pesquisa)throw {code:"pesquisa_indisponivel",msg:"A faixa gratuita do Gemini não pesquisa na web."};
    const parts=[];
    for(let i=0;i<(opts.images||[]).length;i++){const img=await reduzir(opts.images[i]);const tipo=/^image\/(jpeg|png|webp)$/.test(img.type)?img.type:"image/jpeg";
      if(opts.rotulos&&opts.rotulos[i]!=null)parts.push({text:"Foto da peça "+opts.rotulos[i]+":"});
      parts.push({inline_data:{mime_type:tipo,data:await blobBase64(img)}})}
    parts.push({text:String(prompt)});
    const corpo={contents:[{role:"user",parts}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:16000}};
    if(opts.modelTier==="quick"||opts.pensar==="low")corpo.generationConfig.thinkingConfig={thinkingLevel:"low"};
    const {j,modelo}=await gerarGemini(chave,corpo,opts);
    if(j&&j.promptFeedback&&j.promptFeedback.blockReason)throw {code:"refusal",msg:"O Gemini recusou este pedido."};
    const c=j&&Array.isArray(j.candidates)&&j.candidates[0];
    if(!c)throw {code:"invalid_json",text:"",message:"resposta vazia"};
    if(/SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(String(c.finishReason||"")))throw {code:"refusal",msg:"O Gemini recusou este pedido."};
    const t=((c.content&&c.content.parts)||[]).filter(p=>p&&typeof p.text==="string"&&!p.thought).map(p=>p.text).join("");
    return {texto:t,fontes:[],cortada:c.finishReason==="MAX_TOKENS",modelo,uso:j.usageMetadata||null};
  }
  /* JSON da resposta: aceita objeto ou array, com ou sem bloco de código; senão, erro invalid_json com o texto */
  function lerJson(t){
    t=String(t||"").trim();const m=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);if(m)t=m[1].trim();
    try{const v=JSON.parse(t);if(v&&typeof v==="object")return v}catch{}
    return undefined;
  }
  async function json(prompt,opts){
    const r=await texto(prompt,opts);const v=lerJson(r.texto);
    if(v===undefined)throw {code:"invalid_json",text:r.texto,message:r.cortada?"cut by length":"json inválido",fontes:r.fontes};
    if(opts&&opts.comFontes)return {valor:v,fontes:r.fontes};
    return v;
  }
  /* Testar: lista de modelos (não gera texto, não custa tokens) */
  async function testar(k,p=prov){
    k=String(k||(p===prov?chave:"")||"").trim();if(!k)throw {code:"sem_chave",msg:"Cole a chave antes de testar."};
    if(p==="gemini"){let r;try{r=await fetch(GEMINI.modelos,{headers:{"x-goog-api-key":k},credentials:"omit",referrerPolicy:"no-referrer"})}catch{throw {code:"rede",msg:"Sem conexão com o Google. Confira a internet."}}
      if(!r.ok){let j=null;try{j=await r.json()}catch{}throw erroGemini(r.status,j)}
      /* Teste completo: uma resposta curtinha do modelo (gratuito), para conferir a chave e o modelo de verdade */
      const {j,modelo}=await gerarGemini(k,{contents:[{role:"user",parts:[{text:'Responda só com o JSON {"ok":true}'}]}],generationConfig:{responseMimeType:"application/json",maxOutputTokens:200,thinkingConfig:{thinkingLevel:"low"}}},{limiteMs:60000});
      const c=j&&j.candidates&&j.candidates[0];if(!c)throw {code:"invalid_json",msg:"O Gemini respondeu vazio ao teste."};
      return {modelo}}
    let r;try{r=await fetch(URL_MODELOS,{headers:cab(k),credentials:"omit",referrerPolicy:"no-referrer"})}catch{throw {code:"rede",msg:"Sem conexão com a Anthropic. Confira a internet."}}
    if(!r.ok){let j=null;try{j=await r.json()}catch{}throw erroHttp(r.status,j)}
    return true;
  }
  /* Mesma interface do "sample" do artifact, para mexer pouco no resto do app */
  /* Fotos por chamada no cadastro: menos no Gemini gratuito, para responder rápido e caber no limite por minuto */
  const sample={json,limits:async()=>({images:{maxCount:prov==="gemini"?3:5}})};
  return {carregar,ativa,provedor,usar,salvar,apagar,testar,formatoOk,sample,texto,json,MODELOS,GEMINI};
})();
