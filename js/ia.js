/* IA opcional: chamada direta do navegador à API da Anthropic, com a chave do próprio usuário,
   guardada só neste aparelho. Sem servidor intermediário. A resposta é tratada como dado:
   o app lê o JSON, confere e só grava com um toque do usuário. */
"use strict";
const IA=(()=>{
  const URL_API="https://api.anthropic.com/v1/messages",URL_MODELOS="https://api.anthropic.com/v1/models?limit=1";
  const VERSAO_API="2026-10-21";
  /* default: pedidos de trabalho, viagem, eventos e ajustes; quick: pedidos simples do dia a dia e o teste da chave */
  const MODELOS={default:"claude-opus-5-5",quick:"claude-haiku-5-5"};
  const ESFORCO={default:"medium",quick:"low"};
  const CHAVE_CFG="anthropic_key";
  let chave="";
  async function carregar(){try{const k=await Dados.config.get(CHAVE_CFG);chave=typeof k==="string"?k:""}catch{chave=""}return !!chave}
  const ativa=()=>!!chave;
  const formatoOk=k=>/^sk-ant-[A-Za-z0-9_\-]{20,300}$/.test(String(k||"").trim());
  async function salvar(k){k=String(k||"").trim();if(!formatoOk(k))throw {code:"formato"};await Dados.config.set(CHAVE_CFG,k);chave=k}
  async function apagar(){await Dados.config.delete(CHAVE_CFG);chave=""}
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
  async function blobBase64(b){const buf=new Uint8Array(await b.arrayBuffer());let s="";for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));return btoa(s)}

  /* Uma consulta: texto (e fotos, no cadastro) → texto da resposta */
  async function texto(prompt,opts={}){
    if(!chave)throw {code:"sem_chave",msg:"Sem chave da API."};
    if(typeof navigator!=="undefined"&&navigator.onLine===false)throw {code:"offline",msg:"Sem conexão com a internet."};
    const tier=opts.modelTier==="quick"?"quick":"default";
    const conteudo=[];
    for(const img of (opts.images||[])){const tipo=/^image\/(jpeg|png|webp|gif)$/.test(img.type)?img.type:"image/jpeg";conteudo.push({type:"image",source:{type:"base64",media_type:tipo,data:await blobBase64(img)}})}
    conteudo.push({type:"text",text:String(prompt)});
    const corpo={model:MODELOS[tier],max_tokens:16000,output_config:{effort:ESFORCO[tier]},messages:[{role:"user",content:conteudo}]};
    const h=cab();
    /* Recusa por segurança no Opus: a própria API refaz no modelo de reserva */
    if(tier==="default"){corpo.fallbacks="default";h["anthropic-beta"]="server-side-fallback-2026-07-01"}
    let r;
    try{r=await fetch(URL_API,{method:"POST",headers:h,body:JSON.stringify(corpo),signal:opts.signal,credentials:"omit",referrerPolicy:"no-referrer"})}
    catch(e){if(e&&e.name==="AbortError")throw {code:"cancelled"};throw {code:"rede",msg:"Não foi possível falar com a Anthropic (sem conexão?)."}}
    let j=null;try{j=await r.json()}catch{}
    if(!r.ok)throw erroHttp(r.status,j);
    if(!j||!Array.isArray(j.content))throw {code:"invalid_json",text:"",message:"resposta vazia"};
    if(j.stop_reason==="refusal")throw {code:"refusal",msg:"A Anthropic recusou este pedido."};
    const t=j.content.filter(b=>b&&b.type==="text"&&typeof b.text==="string").map(b=>b.text).join("");
    return {texto:t,cortada:j.stop_reason==="max_tokens",modelo:String(j.model||MODELOS[tier]),uso:j.usage||null};
  }
  /* JSON da resposta: aceita objeto ou array, com ou sem bloco de código; senão, erro invalid_json com o texto */
  function lerJson(t){
    t=String(t||"").trim();const m=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);if(m)t=m[1].trim();
    try{const v=JSON.parse(t);if(v&&typeof v==="object")return v}catch{}
    return undefined;
  }
  async function json(prompt,opts){
    const r=await texto(prompt,opts);const v=lerJson(r.texto);
    if(v===undefined)throw {code:"invalid_json",text:r.texto,message:r.cortada?"cut by length":"json inválido"};
    return v;
  }
  /* Testar: lista de modelos (não gera texto, não custa tokens) */
  async function testar(k){
    k=String(k||chave||"").trim();if(!k)throw {code:"sem_chave",msg:"Cole a chave antes de testar."};
    let r;try{r=await fetch(URL_MODELOS,{headers:cab(k),credentials:"omit",referrerPolicy:"no-referrer"})}catch{throw {code:"rede",msg:"Sem conexão com a Anthropic. Confira a internet."}}
    if(!r.ok){let j=null;try{j=await r.json()}catch{}throw erroHttp(r.status,j)}
    return true;
  }
  /* Mesma interface do "sample" do artifact, para mexer pouco no resto do app */
  const sample={json,limits:async()=>({images:{maxCount:5}})};
  return {carregar,ativa,salvar,apagar,testar,formatoOk,sample,texto,json,MODELOS};
})();
