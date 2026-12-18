/* Testes headless (Playwright + Chromium) com guarda-roupa fictício.
   Uso: na pasta do projeto, `node tests/e2e.js` (sobe um servidor local na porta 8766).
   A Open-Meteo e a API da Anthropic são simuladas; qualquer outro endereço externo faz o teste falhar. */
"use strict";
const {chromium}=require("playwright");
const http=require("http"),fs=require("fs"),path=require("path"),os=require("os");
const {backup,backupEmPartes,png,PECAS_F}=require("./dados-ficticios");
const RAIZ=path.resolve(__dirname,"..");const PORTA=8766;const URL_APP=`http://127.0.0.1:${PORTA}/index.html`;
const TIPOS={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",".woff2":"font/woff2"};
let swAlterado=null;/* para o teste de versão nova do service worker */
const srv=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split("?")[0]);if(p==="/")p="/index.html";
  const f=path.join(RAIZ,p);if(!f.startsWith(RAIZ)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  let corpo=fs.readFileSync(f);if(p==="/sw.js"&&swAlterado)corpo=Buffer.from(swAlterado(corpo.toString()));
  r.writeHead(200,{"content-type":TIPOS[path.extname(f)]||"application/octet-stream","cache-control":"no-cache"});r.end(corpo)});

let ok=0,falhas=0;const log=[];
function confere(cond,msg,extra){if(cond){ok++;log.push("  ok  "+msg)}else{falhas++;log.push("  FALHOU  "+msg+(extra?" — "+extra:""))}}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"ps-teste-"));
function arquivo(nome,obj){const f=path.join(tmp,nome);fs.writeFileSync(f,typeof obj==="string"?obj:JSON.stringify(obj));return f}

/* Previsão simulada: 16 dias a partir de hoje */
let clima={max:24,min:15,codigo:1,chuva:10};
function hojeIso(off=0){const d=new Date();d.setDate(d.getDate()+off);return d.toISOString().slice(0,10)}
function previsaoSimulada(){const dias=[...Array(16)].map((_,i)=>hojeIso(i));const horas=[];dias.forEach(d=>{for(let h=0;h<24;h++)horas.push(d+"T"+String(h).padStart(2,"0")+":00")});
  return {daily:{time:dias,temperature_2m_max:dias.map(()=>clima.max),temperature_2m_min:dias.map(()=>clima.min),weather_code:dias.map(()=>clima.codigo),precipitation_probability_max:dias.map(()=>clima.chuva),wind_speed_10m_max:dias.map(()=>12)},
    hourly:{time:horas,temperature_2m:horas.map(()=>clima.max-2),precipitation_probability:horas.map(()=>clima.chuva),weather_code:horas.map(()=>clima.codigo)},
    current:{time:hojeIso()+"T09:00",temperature_2m:clima.max-3,apparent_temperature:clima.max-3,relative_humidity_2m:60,wind_speed_10m:10,weather_code:clima.codigo}}}
/* Anthropic simulada: fila de respostas programadas; guarda o que foi enviado */
const CHAVE_TESTE="sk-ant-api03-"+"x".repeat(40);
let filaIA=[];const enviados=[];let pesquisaWeb=true;
let gemRecusa=new Set(),gemSemPensar=false,gemLimite=new Set(),gemVerif=false;
const GEM_TODOS=["gemini-3.8-flash","gemini-3.6-flash","gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-3-flash-preview"];
const CHAVE_GEMINI="AQ.Ab8"+"Teste_x-9".repeat(5)+"Zk";/* formato novo do AI Studio (53 caracteres) */let filaGem=[];const enviadosGem=[];let gemTesteAtraso=0;const enviadosTesteGem=[];
/* Outras IAs (formato da OpenAI) simuladas: lista de modelos por serviço, fila de respostas e o que foi enviado */
const OAI_BASE={"api.openai.com":"/v1","api.x.ai":"/v1","api.mistral.ai":"/v1","api.groq.com":"/openai/v1","openrouter.ai":"/api/v1"};
const CHAVES_OAI={"api.openai.com":"sk-proj-"+"Tt9_".repeat(12),"api.mistral.ai":"Mx7"+"k".repeat(29),"api.groq.com":"gsk_"+"Gq7".repeat(10)};
const modelosOai={"api.openai.com":[{id:"gpt-6.1-terra",created:1},{id:"whisper-1",created:9},{id:"gpt-6.2-astra-pro",created:8},{id:"gpt-6.2-terra",created:5},{id:"gpt-6.2-sol",created:5},{id:"gpt-6.2-image",created:7}],
  "api.groq.com":[{id:"openai/gpt-oss-120b",created:9},{id:"qwen/qwen3.6-27b",created:5},{id:"llama-3.1-8b-instant",created:7}],
  "api.mistral.ai":[{id:"codestral-latest",created:9,capabilities:{vision:false}},{id:"mistral-small-latest",created:5,capabilities:{vision:true}},{id:"mistral-medium-latest",created:4,capabilities:{vision:true}}]};
let filaOai=[],oaiRecusa=new Set(),oaiSemJson=false;const enviadosOai=[];
async function prepararRotas(ctx,externos){
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,async rt=>{const u=new URL(rt.request().url());
    if(u.hostname==="geocoding-api.open-meteo.com")return rt.fulfill({json:{results:[{name:"Cidade Exemplo",latitude:-25.4,longitude:-49.2,admin1:"Estado Exemplo",country:"Brasil",country_code:"BR"}]}});
    if(u.hostname==="api.open-meteo.com")return rt.fulfill({json:previsaoSimulada()});
    if(u.hostname==="generativelanguage.googleapis.com"){const h=rt.request().headers();
      if(u.searchParams.has("key"))return rt.fulfill({status:400,json:{error:{message:"chave na URL"}}});
      if(h["x-goog-api-key"]!==CHAVE_GEMINI&&/^AQ\./.test(h["x-goog-api-key"]||""))return rt.fulfill({status:401,json:{error:{code:401,message:"Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.",status:"UNAUTHENTICATED",details:[{reason:"ACCESS_TOKEN_TYPE_UNSUPPORTED"}]}}});
      if(h["x-goog-api-key"]!==CHAVE_GEMINI)return rt.fulfill({status:400,json:{error:{code:400,message:"API key not valid. Please pass a valid API key.",status:"INVALID_ARGUMENT"}}});
      if(/\/models$/.test(u.pathname))return rt.fulfill({json:{models:[{name:"models/gemini-3.8-flash"}]}});
      const corpo=JSON.parse(rt.request().postData()||"{}");
      const mod=(/models\/([^:]+):/.exec(u.pathname)||[])[1];
      if(gemRecusa.has(mod))return rt.fulfill({status:404,json:{error:{code:404,status:"NOT_FOUND",message:`models/${mod} is not found for API version v1beta, or is not supported for generateContent.`}}});
      if(gemVerif)return rt.fulfill({status:403,json:{error:{code:403,status:"PERMISSION_DENIED",message:"This project must be verified before using the free tier.",details:[{reason:"FREE_TIER_VERIFICATION_REQUIRED"}]}}});
      if(gemLimite.has(mod))return rt.fulfill({status:429,json:{error:{code:429,status:"RESOURCE_EXHAUSTED",message:"Quota exceeded for metric: generate_content_free_tier_requests, limit: 20",details:[{"@type":"type.googleapis.com/google.rpc.RetryInfo",retryDelay:"36000s"}]}}});
      if(gemSemPensar&&corpo.generationConfig&&corpo.generationConfig.thinkingConfig)return rt.fulfill({status:400,json:{error:{code:400,status:"INVALID_ARGUMENT",message:"Invalid value at 'generation_config.thinking_config.thinking_level'"}}});
      if(/\{\\?"ok\\?":true\}/.test(JSON.stringify(corpo.contents))){enviadosTesteGem.push(mod);if(gemTesteAtraso){await new Promise(r=>setTimeout(r,gemTesteAtraso));try{await rt.fulfill({json:{}})}catch{}return}}
      if(/\{\\?"ok\\?":true\}/.test(JSON.stringify(corpo.contents)))return rt.fulfill({json:{candidates:[{content:{parts:[{text:'{"ok":true}'}]},finishReason:"STOP"}]}});
      enviadosGem.push({url:u.href,corpo,modelo:mod});
      const prox=filaGem.shift();if(!prox)return rt.fulfill({status:500,json:{error:{message:"fila vazia"}}});
      if(prox.status)return rt.fulfill({status:prox.status,json:prox.json||{}});
      if(prox.atraso){await new Promise(r=>setTimeout(r,prox.atraso));try{return await rt.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify(prox.resp)}]},finishReason:"STOP"}]}})}catch{return}}
      return rt.fulfill({json:{candidates:[{content:{role:"model",parts:[{text:"pensando",thought:true},{text:JSON.stringify(prox)}]},finishReason:"STOP"}],usageMetadata:{}}})}
    if(u.hostname==="api.anthropic.com"){const h=rt.request().headers();
      if(h["x-api-key"]!==CHAVE_TESTE)return rt.fulfill({status:401,json:{type:"error",error:{type:"authentication_error",message:"invalid x-api-key"}}});
      if(h["anthropic-dangerous-direct-browser-access"]!=="true")return rt.fulfill({status:400,json:{error:{message:"cors"}}});
      if(u.pathname==="/v1/models")return rt.fulfill({json:{data:[{id:"modelo"}],has_more:false}});
      const corpo=JSON.parse(rt.request().postData()||"{}");enviados.push(corpo);
      if(corpo.tools&&!pesquisaWeb)return rt.fulfill({status:400,json:{type:"error",error:{type:"invalid_request_error",message:"web search is not enabled for this organization"}}});
      if(corpo.tools&&pesquisaWeb){const prox0=filaIA.shift();return rt.fulfill({json:{id:"msg_t",type:"message",role:"assistant",model:corpo.model,stop_reason:"end_turn",
        content:[{type:"server_tool_use",id:"srv_1",name:"web_search",input:{query:"tendências"}},{type:"web_search_tool_result",tool_use_id:"srv_1",content:[{type:"web_search_result",url:"https://revista.exemplo/tendencias",title:"Tendências da estação"},{type:"web_search_result",url:"javascript:alert(1)",title:"x"}]},
        {type:"text",text:"Pesquisei. "},{type:"text",text:JSON.stringify(prox0)}],usage:{input_tokens:1,output_tokens:1}}})}
      const prox=filaIA.shift();if(!prox)return rt.fulfill({status:500,json:{error:{message:"fila vazia"}}});
      if(prox.status)return rt.fulfill({status:prox.status,json:prox.json||{}});
      /* {rede:true}: conexão cai; {atraso:ms}: responde depois do limite de tempo do app */
      if(prox.rede)return rt.abort("connectionfailed");
      if(prox.atraso){await new Promise(r=>setTimeout(r,prox.atraso));try{await rt.fulfill({json:{}})}catch{}return}
      /* {cortada:"texto"}: resposta interrompida pelo limite de tamanho */
      if(typeof prox.cortada==="string")return rt.fulfill({json:{id:"msg_teste",type:"message",role:"assistant",model:corpo.model,stop_reason:"max_tokens",content:[{type:"text",text:prox.cortada}],usage:{input_tokens:1,output_tokens:1}}});
      return rt.fulfill({json:{id:"msg_teste",type:"message",role:"assistant",model:corpo.model,stop_reason:"end_turn",content:[{type:"text",text:typeof prox==="string"?prox:JSON.stringify(prox)}],usage:{input_tokens:1,output_tokens:1}}})}
    if(OAI_BASE[u.hostname]){const h=rt.request().headers(),base=OAI_BASE[u.hostname];
      if(h.authorization!=="Bearer "+CHAVES_OAI[u.hostname])return rt.fulfill({status:401,json:{error:{message:"Incorrect API key provided: "+String(h.authorization||"").slice(7),type:"invalid_request_error",code:"invalid_api_key"}}});
      if(u.pathname===base+"/models")return rt.fulfill({json:{object:"list",data:modelosOai[u.hostname]||[]}});
      if(u.pathname!==base+"/chat/completions")return rt.fulfill({status:404,json:{error:{message:"rota"}}});
      const corpo=JSON.parse(rt.request().postData()||"{}");
      if(oaiRecusa.has(corpo.model))return rt.fulfill({status:404,json:{error:{message:`The model \`${corpo.model}\` does not exist or you do not have access to it.`,type:"invalid_request_error",code:"model_not_found"}}});
      if(/\{\\?"ok\\?":true\}/.test(JSON.stringify(corpo.messages)))return rt.fulfill({json:{model:corpo.model,choices:[{index:0,message:{role:"assistant",content:'{"ok":true}'},finish_reason:"stop"}]}});
      enviadosOai.push({host:u.hostname,corpo});
      if(oaiSemJson&&corpo.response_format)return rt.fulfill({status:400,json:{error:{message:"Invalid parameter: 'response_format' of type 'json_object' is not supported with this model.",type:"invalid_request_error",param:"response_format"}}});
      const prox=filaOai.shift();if(!prox)return rt.fulfill({status:500,json:{error:{message:"fila vazia"}}});
      if(prox.status)return rt.fulfill({status:prox.status,json:prox.json||{}});
      return rt.fulfill({json:{id:"c1",object:"chat.completion",model:corpo.model,choices:[{index:0,message:{role:"assistant",content:typeof prox==="string"?prox:JSON.stringify(prox)},finish_reason:"stop"}],usage:{}}})}
    externos.push(u.href);return rt.abort()});
}
/* Espera o app abrir; na primeira abertura, escolhe o tipo de guarda-roupa */
async function esperaPronto(p,modo="masculino"){
  await p.waitForFunction(()=>typeof state!=="undefined"&&state.ready&&state.perfilLoaded!==undefined);
  const abriu=await p.waitForFunction(()=>document.querySelector("#modoDlg").open||state.pieces.length>0||(state.perfil&&state.perfil.modo),null,{timeout:3000}).then(()=>true,()=>false);
  if(abriu&&await p.evaluate(()=>document.querySelector("#modoDlg").open)){await p.click(`#modoDlg [data-modo="${modo}"]`);await p.waitForFunction(m=>state.perfil&&state.perfil.modo===m,modo)}
}
async function restaurarArquivos(p,arqs){
  await p.click('nav button[data-tab="perfil"]');await p.setInputFiles("#bk-file",arqs);
  await p.waitForSelector("#bk-status button.btn:not(.ghost)",{timeout:10000});await p.click("#bk-status button.btn:not(.ghost)");
  await p.waitForFunction(()=>/restaurad|Restaura[çc][aã]o conclu|registros restaurados/i.test(document.querySelector("#bk-status").textContent),null,{timeout:30000});
  return p.textContent("#bk-status");
}
async function montar(p,{pedido="",quando="0",evento=false,critica,outro}={}){
  await p.click('nav button[data-tab="look"]');
  /* Marca o fim de cada montagem (montar() tem passos assíncronos antes de ligar state.montando) */
  await p.evaluate(()=>{if(!window.__emb){const orig=montar;montar=async(...a)=>{try{return await orig(...a)}finally{window.__fim=true}};window.__emb=true}window.__fim=false});
  if(critica!==undefined||outro){await p.evaluate(([c,o])=>{montar(c,o?{novo:true}:undefined)},[critica,outro])}
  else{
    await p.evaluate(()=>{const e=document.querySelector("#askEdit");if(e&&!document.querySelector("#askRes").classList.contains("hidden"))e.click()});
    await p.fill("#ocasiao",pedido);await p.click(`.qchip[data-q="${quando}"]`);
    await p.setChecked("#evento",evento);await p.click("#montarBtn");
  }
  await p.waitForFunction(()=>window.__fim===true,null,{timeout:30000});await p.waitForTimeout(100);
  return p.evaluate(()=>state.current&&{principal:state.current.principal,alternativa:state.current.alternativa,avisos:state.current.avisos,notas:state.current.notas,previsao:state.current.previsao,prevErro:state.current.prevErro,agenda:state.current.agenda,status:document.querySelector("#lookStatus").textContent});
}
const cods=l=>(l&&l.pecas)||[];
/* Zera o histórico e a memória do pedido entre os cenários (looks usados, recusas, sugestões recentes) */
/* Revisão das peças fora da moda: fica em Salvos, Resumo (desde 18/12/2026) */
async function abreRevisao(p){await p.click('nav button[data-tab="salvos"]');await p.evaluate(()=>document.querySelector('#svAba [data-a="resumo"]').click());await p.waitForSelector("#pf-tend-btn",{state:"visible"})}
async function limparHistorico(p){await p.evaluate(async()=>{const snap=await state.col.get();
  for(const d of snap.docs){const v=d.data();if(v.kind==="look"||["pedido","fora_hoje","sugestoes"].includes(d.id))await state.col.doc(d.id).delete()}
  state.feitos=new Set();state.current=null;state.pedido=null});
  await p.waitForFunction(()=>!state.looks.length&&!state.foraHoje&&!state.sugestoes,null,{timeout:5000})}
const temCat=(l,c)=>cods(l).some(x=>x[0]===c);

(async()=>{
  await new Promise(r=>srv.listen(PORTA,"127.0.0.1",r));
  const nav=await chromium.launch();const externos=[];const erros=[];
  const novaPagina=async ctx=>{const p=await ctx.newPage();p.on("pageerror",e=>erros.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource|net::ERR|example\.com/.test(m.text()))erros.push(m.text())});return p};
  try{
    /* ---------- 1. Restaurar backup no formato atual (arquivo único, com fotos) ---------- */
    log.push("Backup: arquivo único");
    let ctx=await nav.newContext({serviceWorkers:"block"});await prepararRotas(ctx,externos);let p=await novaPagina(ctx);
    await p.goto(URL_APP);await esperaPronto(p);
    const txt=await restaurarArquivos(p,[arquivo("guarda-roupas-backup-teste.json",backup())]);
    await p.waitForFunction(()=>state.pieces.length>=28);
    confere(await p.evaluate(()=>state.pieces.length)===28,"28 peças restauradas",txt);
    /* Meu estilo com quatro campos (desde 17/12/2026): os campos antigos saíram da tela; o texto que havia neles vai para os principais */
    await p.click('nav button[data-tab="perfil"]');
    confere(await p.evaluate(()=>["#pf-dress","#pf-estilo","#pf-acessorios","#pf-biotipo","#pf-paleta","#pf-tendencias"].every(q=>!document.querySelector(q))&&["#pf-cidade","#pf-sobre","#pf-cores","#pf-caimento","#pf-aprendizados"].every(q=>document.querySelector(q).offsetParent!==null)&&!document.querySelector("#pf-corpo-btn")&&!document.querySelector("#corpoDlg")&&!document.querySelector("#tab-perfil #pf-tend-btn")),"Meu estilo: só os quatro campos e a cidade, sem botões da IA");
    const sobreTela=await p.inputValue("#pf-sobre");
    confere(/Pessoa fictícia de teste/.test(sobreTela)&&/Trabalho: social no trabalho/.test(sobreTela)&&/Estilo: clássico/.test(sobreTela)&&!(await p.isHidden("#pf-legado")),"Meu estilo: o texto dos campos antigos aparece no campo Sobre, com aviso",sobreTela);
    confere(await p.evaluate(()=>/Trabalho: social no trabalho/.test(perfilTxt())&&!/Dress code/.test(perfilTxt())),"Meu estilo: o assessor recebe o texto antigo dentro de Sobre");
    await p.click("#salvarPerfil");await p.waitForFunction(()=>state.perfil&&!("dress" in state.perfil)&&!("estilo" in state.perfil));
    confere(await p.evaluate(()=>/Estilo: clássico/.test(state.perfil.sobre)&&!["dress","estilo","acessorios","biotipo","paleta","tendencias"].some(k=>k in state.perfil)),"Meu estilo: ao salvar, os campos antigos deixam de existir e nada se perde");
    confere(await p.isHidden("#pf-legado"),"Meu estilo: depois de salvar, o aviso some");
    confere(/ainda não baixou nenhum backup/.test(await p.textContent("#bk-ultimo"))&&!(await p.isHidden("#bk-ultimo")),"backup: sem nenhum backup feito, o app avisa",await p.textContent("#bk-ultimo"));
    await p.click('nav button[data-tab="pecas"]');await p.waitForTimeout(500);
    const fotosOk=await p.evaluate(()=>[...document.querySelectorAll("#pecasGrid img")].filter(i=>i.complete&&i.naturalWidth>0).length);
    confere(fotosOk===28,"fotos restauradas aparecem (blob no IndexedDB)",String(fotosOk));
    confere(await p.evaluate(()=>state.perfil.cidade)==="Cidade Exemplo","perfil restaurado");

    /* ---------- 2. Cadastro de foto sem chave ---------- */
    log.push("Cadastro sem chave");
    await p.setInputFiles("#fileIn",[{name:"nova1.png",mimeType:"image/png",buffer:png([200,30,30])},{name:"nova2.png",mimeType:"image/png",buffer:png([30,200,30])}]);
    await p.waitForFunction(()=>state.pieces.length===30,null,{timeout:15000});
    const novas=await p.evaluate(()=>state.pieces.filter(x=>x.cat==="O").map(x=>x.code));
    confere(novas.length===2,"2 peças novas entram em Outros, sem IA",novas.join(","));
    confere(/Sem a chave/.test(await p.textContent("#addStatus")),"aviso explica o cadastro sem IA",await p.textContent("#addStatus"));
    confere(await p.evaluate(()=>[...document.querySelectorAll("#pecasGrid img")].filter(i=>i.complete&&i.naturalWidth>0).length)===30,"fotos novas aparecem");
    /* Arquivo que não é imagem é recusado */
    await p.setInputFiles("#fileIn",[{name:"x.txt",mimeType:"text/plain",buffer:Buffer.from("teste")}]);await p.waitForTimeout(400);
    confere(await p.evaluate(()=>state.pieces.length)===30,"arquivo que não é imagem não vira peça");
    await p.evaluate(async()=>{for(const x of state.pieces.filter(x=>x.cat==="O"))await state.col.doc(x._id).delete()});

    /* ---------- 3. Montar look por regras ---------- */
    log.push("Montar look sem chave (regras)");
    const TRAB=new Set(["C1","C2","C3","P1","P2","P3","K1","K2","K3","S1","S2","A1","A2","A3","A4","A5"]);
    await p.click('nav button[data-tab="perfil"]');await p.click("#salvarPerfil");await p.waitForTimeout(200);
    await p.click('nav button[data-tab="look"]');await p.waitForTimeout(200);
    confere(await p.evaluate(()=>{const o=document.querySelector("#ocasiao");return o.offsetHeight>=44&&o.offsetHeight>=o.scrollHeight}),"caixa Para onde? inteira depois de salvar o estilo com outra aba aberta",await p.evaluate(()=>document.querySelector("#ocasiao").offsetHeight+"px"));
    let r=await montar(p,{pedido:"trabalho"});
    confere(!!r&&temCat(r.principal,"C")&&temCat(r.principal,"P")&&temCat(r.principal,"S"),"trabalho: look completo",JSON.stringify(r&&r.principal));
    confere(cods(r.principal).every(c=>TRAB.has(c))&&cods(r.alternativa).every(c=>TRAB.has(c)),"trabalho: só peças marcadas (e cintos/relógio)",cods(r.principal)+" / "+cods(r.alternativa));
    confere(cods(r.principal).some(c=>["K1","K2","K3"].includes(c)),"trabalho: com blazer");
    confere(cods(r.principal).some(c=>["A1","A2"].includes(c)),"trabalho: com gravata");
    confere(!(cods(r.principal).includes("P2")&&!cods(r.principal).includes("K2")),"calça do terno só com o paletó");
    confere(r.agenda&&r.agenda.evento===false,"sem marcação: expediente comum");
    confere(/Cidade Exemplo|máxima/.test(String(r.previsao)),"previsão usada (Open-Meteo simulada)",String(r.previsao).slice(0,80));
    confere(cods(r.alternativa).length>0&&cods(r.alternativa).join()!==cods(r.principal).join(),"alternativa diferente do principal");
    confere(await p.evaluate(()=>!!document.querySelector("#lookOut img")),"look aparece com fotos");
    confere(!(await p.textContent("#lookStatus")).includes("undefined"),"sem 'undefined' na tela");

    r=await montar(p,{pedido:"trabalho",evento:true});
    confere(cods(r.principal).includes("K2")&&cods(r.principal).includes("P2"),"reunião marcada: terno completo",cods(r.principal).join());
    confere(cods(r.principal).some(c=>["A1","A2"].includes(c)),"reunião: gravata no look");
    confere(r.agenda&&r.agenda.evento===true,"reunião marcada vai para o contexto");
    /* "Sessão" e "reunião" de outra coisa não são trabalho nem dia de terno (desde 17/12/2026) */
    const casos=await p.evaluate(()=>["sessão de cinema","Sessão de terapia","reunião de pais na escola","reuniao de condominio","reunião com amigos no bar",
      "sessão","reunião","reunião no tribunal","sessão do pleno","reunião com cliente","trabalho, depois sessão de cinema"].map(t=>[t,ehTrabalho(t)]));
    const esperado=[false,false,false,false,false,true,true,true,true,true,true];
    confere(casos.every(([,v],i)=>v===esperado[i]),"sessão e reunião: só de trabalho quando não dizem que são de outra coisa",casos.filter(([,v],i)=>v!==esperado[i]).map(c=>c.join("=")).join("; "));
    r=await montar(p,{pedido:"sessão de cinema"});
    confere(!r.agenda&&!cods(r.principal).some(c=>["A1","A2"].includes(c))&&!(cods(r.principal).includes("K2")&&cods(r.principal).includes("P2")),"sessão de cinema: sem terno nem gravata",cods(r.principal).join());
    r=await montar(p,{pedido:"reunião de pais na escola"});
    confere(!r.agenda&&!cods(r.principal).some(c=>["A1","A2"].includes(c)),"reunião de pais na escola: sem terno nem gravata",cods(r.principal).join());
    r=await montar(p,{pedido:"reunião no tribunal"});
    confere(r.agenda&&r.agenda.evento===true&&cods(r.principal).includes("K2")&&cods(r.principal).includes("P2"),"reunião no tribunal: continua dia de terno",cods(r.principal).join());
    await limparHistorico(p);
    r=await montar(p,{pedido:"trabalho",evento:true});
    confere(/Amanh/.test(await p.evaluate(()=>{document.querySelector('.qchip[data-q="1"]').click();return document.querySelector("#eventoTxt").textContent})),"texto da opção muda com a data (Amanhã)");
    await p.click('.qchip[data-q="0"]');

    r=await montar(p,{pedido:"passeio no parque"});
    confere(!!r&&temCat(r.principal,"S")&&!cods(r.principal).some(c=>["A1","A2"].includes(c)),"passeio: sem gravata",cods(r.principal).join());
    confere(!cods(r.principal).some(c=>["C6","C7","P5","B2","S4"].includes(c)),"passeio: sem peças de academia");

    r=await montar(p,{pedido:"academia"});
    const ACAD=new Set(["C6","C7","P5","B2","S4"]);
    confere(cods(r.principal).filter(c=>/^[CPBS]/.test(c)).every(c=>ACAD.has(c)),"academia: só peças de academia",cods(r.principal).join());

    r=await montar(p,{pedido:""});
    confere(!!r&&temCat(r.principal,"S")&&(temCat(r.principal,"P")||temCat(r.principal,"B")),"pedido em branco: monta look do dia a dia",cods(r.principal).join());
    confere(!r.agenda&&!cods(r.principal).some(c=>["A1","A2"].includes(c))&&!cods(r.principal).some(c=>["K1","K2","K3"].includes(c)),"pedido em branco: não é dia de trabalho (sem blazer nem gravata)",cods(r.principal).join());

    /* Calor (desde 16/12/2026): com máxima de 25 °C ou mais, nada de casaco, jaqueta ou malha; no trabalho, só o blazer exigido */
    const temp=v=>p.evaluate(x=>{document.querySelector("#temp").value=x},v);
    const semK=l=>!cods(l).some(c=>c[0]==="K");
    for(const t of ["25","28"]){await temp(t);
      for(const ped of ["médico","jantar","passeio no parque"]){r=await montar(p,{pedido:ped});
        confere(semK(r.principal)&&semK(r.alternativa),`calor ${t} °C, regras, "${ped||"em branco"}": sem casaco, jaqueta nem malha`,cods(r.principal)+" / "+cods(r.alternativa))}
      r=await montar(p,{pedido:"trabalho"});
      confere(cods(r.principal).some(c=>["K1","K2","K3"].includes(c))&&!cods(r.principal).includes("K4"),`calor ${t} °C, regras, trabalho: só o blazer`,cods(r.principal).join())}
    await temp("10");r=await montar(p,{pedido:"passeio no parque"});
    confere(cods(r.principal).includes("K4"),"frio 10 °C, regras, passeio: leva agasalho",cods(r.principal).join());
    await temp("");

    /* Sapatos de trabalho também descansam (desde 17/12/2026): o usado hoje fica fora amanhã; se todos descansam, volta o mais parado */
    log.push("Descanso dos sapatos de trabalho");
    await limparHistorico(p);
    const usarEm=(id,pecas,d)=>p.evaluate(async([id,pecas,d])=>{await state.col.doc(id).set({kind:"look",pecas,ocasiao:"trabalho",porque:"",criadoEm:d+"T10:00:00.000Z",usadoEm:d})},[id,pecas,d]);
    await usarEm("look_sap1",["K1","C1","P1","S1","A1"],hojeIso());await p.waitForFunction(()=>state.looks.some(l=>(l.pecas||[]).includes("S1")));
    r=await montar(p,{pedido:"trabalho",quando:"1"});
    confere(!cods(r.principal).includes("S1")&&!cods(r.alternativa).includes("S1")&&cods(r.principal).includes("S2"),"sapato de trabalho usado hoje descansa amanhã",cods(r.principal).join()+" / "+cods(r.alternativa).join());
    await usarEm("look_sap2",["K3","C2","P3","S2","A2"],hojeIso(-1));await p.waitForFunction(()=>state.looks.some(l=>(l.pecas||[]).includes("S2")));
    r=await montar(p,{pedido:"trabalho",quando:"1"});
    confere(cods(r.principal).includes("S2")&&r.avisos.some(a=>/S2/.test(a)),"todos os sapatos de trabalho descansando: volta o mais parado, com aviso",cods(r.principal).join()+" — "+r.avisos.join(" | "));
    await limparHistorico(p);

    /* Histórico de 90 dias (desde 18/12/2026): datas mais antigas saem; look sem nenhuma data sai, menos os favoritos */
    log.push("Histórico de 90 dias");
    await limparHistorico(p);
    await p.evaluate(async([d200,d50,d5])=>{const lk=(id,pecas,usos,fav)=>state.col.doc(id).set({kind:"look",pecas,ocasiao:"",porque:"",criadoEm:usos[0]+"T10:00:00.000Z",usadoEm:usos[usos.length-1],usos,favorito:fav});
      await lk("look_velho",["C1","P1","S1"],[d200],false);await lk("look_fav",["C2","P3","S2"],[d200,d5],true);
      await lk("look_fav_velho",["C3","P3","S2"],[d200],true);await lk("look_meio",["C3","P1","S1"],[d50],false)},[hojeIso(-200),hojeIso(-50),hojeIso(-5)]);
    await p.waitForFunction(()=>["look_velho","look_fav","look_fav_velho","look_meio"].every(id=>state.looks.some(l=>l._id===id)));
    await p.evaluate(()=>podarHistorico());
    await p.waitForFunction(()=>!state.looks.some(l=>l._id==="look_velho")&&state.looks.find(l=>l._id==="look_fav_velho").usadoEm===null,null,{timeout:5000}).catch(()=>{});
    const hs=await p.evaluate(()=>{const g=id=>state.looks.find(l=>l._id===id);return {velho:!!g("look_velho"),fav:g("look_fav").usos,favV:[g("look_fav_velho").usos,g("look_fav_velho").usadoEm],meio:g("look_meio").usos}});
    confere(!hs.velho&&JSON.stringify(hs.fav)===JSON.stringify([hojeIso(-5)])&&JSON.stringify(hs.favV)===JSON.stringify([[],null])&&JSON.stringify(hs.meio)===JSON.stringify([hojeIso(-50)]),"histórico: só os últimos 90 dias; look sem datas sai, favoritos ficam",JSON.stringify(hs));
    await limparHistorico(p);

    /* Ajustar e Montar outro */
    log.push("Ajustar, Montar outro, descanso e rodízio");
    r=await montar(p,{pedido:"trabalho"});const antes=cods(r.principal);const cam=antes.find(c=>c[0]==="C");
    let r2=await montar(p,{critica:"troca a "+cam});
    confere(!cods(r2.principal).includes(cam)&&!cods(r2.alternativa).includes(cam),"Ajustar: peça recusada sai",cam+" → "+cods(r2.principal));
    const r3=await montar(p,{outro:true});
    confere(!cods(r3.principal).includes(cam),"Montar outro: a recusada não volta",cods(r3.principal).join());
    const cimaP=c=>cods(c.principal).filter(x=>/^[CPB]/.test(x)).join();
    /* Sem o histórico dos looks acima: as peças deles descansam e, conforme o dia da semana em que o teste roda,
       o sábado cai dentro do descanso, sobra uma peça de cada grupo e não há o que trocar */
    await limparHistorico(p);
    const rp=await montar(p,{pedido:"passeio no sábado"}),rp2=await montar(p,{outro:true});
    confere(cimaP(rp2)!==cimaP(rp),"Montar outro: troca a parte de cima ou a calça",cimaP(rp)+" vs "+cimaP(rp2));
    r2=await montar(p,{critica:"a C1 está na lavanderia"});
    confere(!cods(r2.principal).includes("C1"),"Ajustar: indisponível não entra");
    /* Peça citada pelo código, sem IA (desde 18/12/2026): só é recusada quando o texto pede para tirar ou trocar */
    const lc=await p.evaluate(()=>[["a C2 é azul-marinho"],["troca a C2"],["troca a C2 pela C3"],["inclui a P2"],["a C1 está na lavanderia"],["sem a C4"]].map(([t])=>{const r=Regras.lerCritica(t,null);return [t,r.recusadas.join(),r.indisponiveis.join()]}));
    const espLc=[["","" ],["C2",""],["C2",""],["",""],["","C1"],["C4",""]];
    confere(lc.every(([,rc,ind],i)=>rc===espLc[i][0]&&ind===espLc[i][1]),"sem IA: citar a peça pelo código só a recusa quando o texto pede para tirar ou trocar",JSON.stringify(lc));
    /* Gravação que falha (aparelho sem espaço, por exemplo): o app avisa em vez de calar */
    const falhaAo=ids=>p.evaluate(ids=>{const o=state.col.doc;window.__docOrig=o;state.col.doc=id=>{const d=o.call(state.col,id);return ids.includes(id)?{...d,set:async()=>{throw new Error("sem espaço")}}:d}},ids);
    const voltaDoc=()=>p.evaluate(()=>{state.col.doc=window.__docOrig});
    await falhaAo(["fora_hoje"]);r2=await montar(p,{critica:"a C2 está na lavanderia"});await voltaDoc();
    confere(/Não foi possível salvar que C2 está fora/.test(await p.textContent("#lookOut")),"falha ao gravar: indisponível de hoje avisa",await p.textContent("#lookOut"));
    await p.evaluate(()=>openPeca(byCode("K1")));await p.selectOption("#pd-par","P1");
    await falhaAo([await p.evaluate(()=>byCode("P1")._id)]);await p.click("#pd-save");
    await p.waitForFunction(()=>!document.querySelector("#pecaDlg").open);await voltaDoc();
    confere(/não foi possível atualizar a outra peça do terno/.test(await p.textContent("#addStatus")),"falha ao gravar: par do terno avisa",await p.textContent("#addStatus"));
    await p.evaluate(async()=>{await savePeca(byCode("K1"),{terno:""})});
    /* Tocar fora (desde 18/12/2026): a ficha da peça não fecha nem perde o que foi digitado; a Ajuda fecha */
    await p.evaluate(()=>openPeca(byCode("C3")));await p.fill("#pd-nome","Nome em edição");
    await p.mouse.click(5,5);await p.waitForTimeout(200);
    confere(await p.evaluate(()=>document.querySelector("#pecaDlg").open&&document.querySelector("#pd-nome").value==="Nome em edição"),"tocar fora: a ficha da peça continua aberta, com o que foi digitado");
    await p.keyboard.press("Escape");await p.waitForFunction(()=>!document.querySelector("#pecaDlg").open);
    await p.click("#helpBtn");await p.mouse.click(5,5);
    confere(await p.waitForFunction(()=>!document.querySelector("#helpDlg").open,null,{timeout:3000}).then(()=>true,()=>false),"tocar fora: a Ajuda fecha");
    /* Usei hoje: as peças usadas descansam no mesmo dia */
    r=await montar(p,{pedido:"trabalho"});const usado=cods(r.principal);
    await p.click(".lk-bar .btn:not(.ghost)");await p.waitForFunction(()=>state.looks.some(l=>l.usadoEm===today()&&l.kind==="look"));
    r2=await montar(p,{pedido:"trabalho"});
    const camUsada=usado.find(c=>c[0]==="C");
    confere(!cods(r2.principal).includes(camUsada),"descanso: camisa usada hoje não volta",camUsada+" / "+cods(r2.principal));
    await limparHistorico(p);
    /* Rodízio: com camisas de trabalho descansando, a que está há mais tempo parada é preferida */
    await p.evaluate(async()=>{for(const [i,c] of ["C1","C2"].entries()){await state.col.doc("look_rod"+i).set({kind:"look",pecas:[c,"P3","S2","A4","K1","A1"],ocasiao:"trabalho",porque:"",criadoEm:new Date().toISOString(),usadoEm:today(-1-i),favorito:false})}});
    await p.waitForFunction(()=>["look_rod0","look_rod1"].every(id=>state.looks.some(l=>l._id===id)));r2=await montar(p,{pedido:"trabalho",quando:"1"});
    confere(cods(r2.principal).includes("C3"),"rodízio: camisa parada há mais tempo (C3)",cods(r2.principal).join());
    await p.click('.qchip[data-q="0"]');
    /* Todas as calças descansando: a parada há mais tempo volta, mas o aviso só aparece se ela entrar no look */
    await limparHistorico(p);
    await p.evaluate(async()=>{await state.col.doc("peca_teste_B9").set({kind:"peca",code:"B9",cat:"B",nome:"Bermuda de sarja",cor:"cinza",tecido:"sarja",estampa:"lisa",detalhe:"",formalidade:2,estacao:"todas",tribunal:false,obs:"dia a dia",indisponivel:false,criadoEm:new Date().toISOString()});
      await state.col.doc("look_calcas").set({kind:"look",pecas:["P1","P2","P3","P4","P5"],ocasiao:"passeio",porque:"",criadoEm:new Date().toISOString(),usadoEm:today(-1),favorito:false})});
    await p.waitForFunction(()=>!!byCode("B9")&&state.looks.some(l=>l._id==="look_calcas"));
    /* Monta por regras e força a parte de baixo dos dois looks: "fora" usa a bermuda B9; "dentro" põe a P1 (a que volta) no principal */
    const avisosVolta=modo=>p.evaluate(async modo=>{$("#ocasiao").value="passeio no parque";$("#quando").value=today();
      const o=Regras.montarLook;let calcas=[];
      Regras.montarLook=c=>{const r=o(c);calcas=c.disp.filter(x=>x.cat==="P").map(x=>x.code);
        const baixo=(l,cod)=>({...l,pecas:[...l.pecas.filter(x=>!/^[PBK]/.test(x)),cod]});
        r.principal=baixo(r.principal,modo==="dentro"?"P1":"B9");r.alternativa=baixo(r.alternativa,"B9");return r};
      try{await montar(undefined,{regras:true})}finally{Regras.montarLook=o}
      return {calcas,avisos:state.current.avisos.filter(a=>/^Repeti a /.test(a)),todos:state.current.avisos,principal:state.current.principal.pecas}},modo);
    let av=await avisosVolta("fora");
    confere(av.calcas.join()==="P1"&&!av.principal.includes("P1")&&!av.todos.length,"descanso: calça que volta sem entrar no look não gera aviso (nem aviso informativo)",JSON.stringify(av));
    av=await avisosVolta("dentro");
    confere(av.principal.includes("P1")&&av.avisos.length===1&&/^Repeti a P1, usada ontem: todas as peças de calças para esta ocasião foram usadas nos últimos dias/.test(av.avisos[0]),"descanso: calça que repete entra no look com aviso do motivo",JSON.stringify(av));
    await p.evaluate(async()=>{await state.col.doc("peca_teste_B9").delete();state.current=null});await p.waitForFunction(()=>!byCode("B9"));await limparHistorico(p);

    /* Mala por regras */
    log.push("Mala por regras");
    await p.click('nav button[data-tab="viagem"]');
    /* Temperatura em faixa (desde 18/12/2026): "20 a 28" vale mínima 20 e máxima 28; um número só vale como máxima */
    for(const [tx,mx,mn] of [["20 a 28",28,20],["24",24,18]]){
      await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-ida","");await p.fill("#vg-dias","2");await p.fill("#vg-temp",tx);await p.selectOption("#vg-tipo","lazer");
      await p.click("#vg-montar");await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length,null,{timeout:20000});
      const cd=await p.evaluate(()=>state.viagem.climaDias);
      confere(cd.length===2&&cd.every(d=>d.max===mx&&d.min===mn),"mala: temperatura \""+tx+"\" vale máxima "+mx+" e mínima "+mn,JSON.stringify(cd));
      await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    }
    await p.fill("#vg-temp","");
    await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-ida",hojeIso(2));await p.fill("#vg-dias","3");
    await p.selectOption("#vg-tipo","trab_reun");await p.selectOption("#vg-bag","mao");await p.fill("#vg-prog","1 reunião");
    await p.click("#vg-montar");await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length,null,{timeout:20000});
    const vg=await p.evaluate(()=>state.viagem);
    confere(vg.plano.length===3,"mala: um look por dia",String(vg.plano.length));
    confere(vg.plano.filter(d=>d.tipo==="terno").length===1,"mala: 1 dia de terno (programação)");
    confere(vg.plano.filter(d=>d.tipo!=="lazer").every(d=>d.pecas.every(c=>TRAB.has(c))),"mala: looks de trabalho só com peças marcadas");
    confere(vg.pecas.filter(c=>c[0]==="S").length<=2,"mala de mão: até 2 pares de sapato",vg.pecas.join());
    confere((vg.previsao||[]).length===3,"mala: previsão por dia (Open-Meteo)",String((vg.previsao||[]).length));
    confere(!/AccuWeather/.test(await p.textContent("#vg-out")),"sem AccuWeather na tela");
    await p.evaluate(()=>replanMala("ajustar","sem a C2"));await p.waitForFunction(()=>!vgBusy);
    confere(!(await p.evaluate(()=>state.viagem.pecas)).includes("C2"),"Ajustar mala sem IA: peça citada sai");
    await p.evaluate(()=>replanMala("rever"));await p.waitForFunction(()=>!vgBusy);
    confere(await p.evaluate(()=>state.viagem.plano.every(d=>d.pecas.every(c=>state.viagem.pecas.includes(c)))),"Rever looks: só peças da mala");
    await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    /* Alcance da previsão: até 16 dias, contando hoje (no Montar look e na mala) */
    confere(await p.evaluate(()=>$("#quando").max===today(15)),"Quando: até 16 dias, contando hoje");
    const malaEm=async off=>{await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-ida",hojeIso(off));await p.fill("#vg-dias","1");await p.fill("#vg-prog","");await p.selectOption("#vg-tipo","lazer");
      await p.click("#vg-montar");await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length,null,{timeout:20000});
      const v=await p.evaluate(()=>state.viagem);await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);return v};
    let vp=await malaEm(15);
    confere((vp.previsao||[]).length===1&&!vp.prevNota,"mala no 16º dia: usa a previsão",JSON.stringify([vp.previsao,vp.prevNota]));
    vp=await malaEm(16);
    confere(!(vp.previsao||[]).length&&/previsão cobre só até 16 dias/.test(vp.prevNota||""),"mala depois do 16º dia: clima típico, com aviso",vp.prevNota);

    /* ---------- 4. Chave simulada ---------- */
    log.push("IA com chave simulada");
    await p.click("#cfgBtn");await p.fill("#cfg-key","sk-ant-errada-"+"y".repeat(30));await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>/Nada foi salvo|recusada/.test(document.querySelector("#cfg-key-status").textContent));
    confere(!(await p.evaluate(()=>IA.ativa())),"chave recusada não é salva");
    await p.fill("#cfg-key",CHAVE_TESTE);await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>/salva neste aparelho/.test(document.querySelector("#cfg-key-status").textContent));
    confere(await p.evaluate(()=>IA.ativa()),"chave válida salva");
    confere(await p.inputValue("#cfg-key")==="","campo da chave é limpo depois de salvar");
    confere(/Anthropic/.test(await p.textContent("#cfgDlg .notice")),"aviso fixo sobre o envio à Anthropic");
    await p.click("#cfgClose");
    await limparHistorico(p);
    const lookIA=(pr,al)=>({principal:{pecas:pr,porque:"Camisa para dentro."},alternativa:{pecas:al,porque:"Mangas dobradas."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]});
    /* resposta válida */
    filaIA=[lookIA(["K1","C2","P3","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(cods(r.principal).slice().sort().join()==="A1,A4,C2,K1,P3,S2","IA: look da resposta",cods(r.principal).join());
    const env=enviados[enviados.length-1];const txtEnv=JSON.stringify(env);
    confere(env&&env.model&&!/sk-ant/.test(txtEnv),"IA: a chave não vai no corpo",env&&env.model);
    confere(!/peca_|foto_|data:image|blob:/.test(txtEnv),"IA: sem fotos nem ids internos no pedido do look");
    confere(/Pessoa fictícia|PERFIL/.test(txtEnv)&&/C1/.test(txtEnv),"IA: vão perfil e peças");
    /* Lacunas (desde 18/12/2026): as peças fora deste look vão como tipo e cor, sem código, para a IA não sugerir o que ele já tem */
    const outrasSeg=(txtEnv.split("OUTRAS PEÇAS")[1]||"").split("\\n\\n")[0];
    confere(/camiseta lisa cinza/.test(outrasSeg)&&/tênis casual branca/.test(outrasSeg)&&!/\b[A-Z]\d{1,4}\b/.test(outrasSeg),"IA: as outras peças do guarda-roupa vão sem código, para as lacunas",outrasSeg.slice(0,200));
    /* Rodízio obrigatório (desde 17/12/2026): num tipo com 5 opções ou mais, só a metade parada há mais tempo vai ao pedido (no mínimo 4).
       Passeio: C1, C2, C3, C4, C5 e C8 (6 camisas) → ficam 4. Sai primeiro a usada (C1, há 12 dias, fora do descanso de 10),
       depois a sugerida mais recente (C4, há 5 dias; C5 foi sugerida há 6 e fica); nunca usadas nem sugeridas ficam */
    log.push("Rodízio obrigatório");
    await limparHistorico(p);
    await p.evaluate(async([du,ds,ds2,ds3])=>{await state.col.doc("look_rod").set({kind:"look",pecas:["C1","P4","S3"],ocasiao:"passeio",porque:"",criadoEm:du+"T10:00:00.000Z",usadoEm:du});
      await state.col.doc("sugestoes").set({kind:"sugestoes",lista:[{data:ds3,quando:ds3,pecas:["C8"],principal:["C8","P3"]},{data:ds2,quando:ds2,pecas:["C5"],principal:["C5","P4"]},{data:ds,quando:ds,pecas:["C4"],principal:["C4","P4"]}]})},[hojeIso(-12),hojeIso(-5),hojeIso(-6),hojeIso(-20)]);
    await p.waitForFunction(()=>state.looks.some(l=>(l.pecas||[]).includes("C1"))&&state.sugestoes&&state.sugestoes.lista.length);
    const noPedido=(env,c)=>new RegExp("\\\\n"+c+" \\|").test(JSON.stringify(env));
    filaIA=[lookIA(["C2","P3","S3"],["C3","P3","S3"])];
    r=await montar(p,{pedido:"passeio"});let envR=enviados[enviados.length-1];
    confere(["C2","C3","C5","C8"].every(c=>noPedido(envR,c))&&!["C1","C4"].some(c=>noPedido(envR,c)),"rodízio: vão ao pedido só as 4 camisas paradas há mais tempo",["C1","C2","C3","C4","C5","C8"].map(c=>c+(noPedido(envR,c)?"+":"-")).join(" "));
    confere(await p.waitForFunction(()=>{const l=(state.diagnostico&&state.diagnostico.lista)||[];const u=l[l.length-1];return u&&u.rodizio_fora>=2},null,{timeout:5000}).then(()=>true,()=>false),"rodízio: o diagnóstico conta as peças que ficaram de fora");
    confere(await p.evaluate(d=>state.sugestoes.lista.some(s=>s.data===d),hojeIso(-20)),"rodízio: a sugestão de 20 dias atrás continua guardada (30 dias)");
    filaIA=[lookIA(["C4","P3","S3"],["C2","P3","S3"])];
    r=await montar(p,{pedido:"passeio com a C4"});envR=enviados[enviados.length-1];
    confere(noPedido(envR,"C4"),"rodízio: peça citada pelo código no pedido vai sempre");
    await limparHistorico(p);
    /* Look incompleto depois das duas tentativas (desde 17/12/2026): o app completa e avisa; sem peça para completar, avisa o que falta */
    log.push("Look incompleto");
    let nEnv=enviados.length;
    filaIA=[lookIA(["K1","C2","P3","A1"],["K3","C3","P1","S1","A2"]),lookIA(["K1","C2","P3","A1"],["K3","C3","P1","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(enviados.length-nEnv===2,"incompleto: o app pede de novo uma vez");
    confere(cods(r.principal).some(c=>["S1","S2"].includes(c))&&r.avisos.some(a=>/incompleto/.test(a)&&/sapato/.test(a)),"incompleto: sem sapato, o app inclui um sapato de trabalho e avisa",cods(r.principal).join()+" — "+r.avisos.join(" | "));
    filaIA=[lookIA(["P4","S3"],["C8","P4","S3"]),lookIA(["P4","S3"],["C8","P4","S3"])];
    r=await montar(p,{pedido:"passeio"});
    confere(cods(r.principal).some(c=>/^[CKO]/.test(c))&&!cods(r.principal).includes("C8")&&r.avisos.some(a=>/incompleto/.test(a)&&/parte de cima/.test(a)),"incompleto: sem parte de cima, o app inclui uma (fora da alternativa) e avisa",cods(r.principal).join()+" — "+r.avisos.join(" | "));
    await p.evaluate(async()=>{for(const c of ["S1","S2"]){const d=state.pieces.find(x=>x.code===c);await state.col.doc(d._id).set({...Object.fromEntries(Object.entries(d).filter(([k])=>k!=="_id")),indisponivel:true})}});
    await p.waitForFunction(()=>state.pieces.filter(x=>["S1","S2"].includes(x.code)).every(x=>x.indisponivel));
    filaIA=[lookIA(["K1","C2","P3","A1"],["K3","C3","P1","A2"]),lookIA(["K1","C2","P3","A1"],["K3","C3","P1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(!cods(r.principal).some(c=>c[0]==="S")&&r.avisos.some(a=>/ficou sem sapato/.test(a)),"incompleto: sem sapato disponível, o app avisa o que falta",cods(r.principal).join()+" — "+r.avisos.join(" | "));
    await p.evaluate(async()=>{for(const c of ["S1","S2"]){const d=state.pieces.find(x=>x.code===c);await state.col.doc(d._id).set({...Object.fromEntries(Object.entries(d).filter(([k])=>k!=="_id")),indisponivel:false})}});
    await p.waitForFunction(()=>state.pieces.filter(x=>["S1","S2"].includes(x.code)).every(x=>!x.indisponivel));
    await limparHistorico(p);
    /* Observação da crítica (desde 18/12/2026): só vai para Meu estilo com Guardar; repetida não pergunta de novo; Não descarta */
    log.push("Observação da crítica");
    const apAntes=await p.evaluate(()=>state.perfil.aprendizados||"");
    const lookAp=ap=>({...lookIA(["K1","C3","P3","S2","A1"],["K3","C2","P1","S1","A2"]),aprendizado:ap});
    filaIA=[lookIA(["K1","C2","P3","S2","A1"],["K3","C3","P1","S1","A2"])];r=await montar(p,{pedido:"trabalho"});
    filaIA=[lookAp("Prefere camisa lisa no trabalho.")];r=await montar(p,{critica:"prefiro camisa lisa"});
    confere(await p.evaluate(a=>(state.perfil.aprendizados||"")===a,apAntes)&&/Guardar esta observação/.test(await p.textContent("#lookOut")),"observação: não grava sozinha e pergunta abaixo do look");
    await p.click('#lookOut .lk-ap button:text-is("Guardar")');
    confere(await p.waitForFunction(()=>/Prefere camisa lisa no trabalho\./.test(state.perfil.aprendizados||""),null,{timeout:5000}).then(()=>true,()=>false)&&/Guardado em Meu estilo/.test(await p.textContent("#lookOut")),"observação: Guardar grava em Meu estilo e confirma");
    filaIA=[lookAp("prefere camisa lisa no trabalho")];r=await montar(p,{critica:"de novo, camisa lisa"});
    confere(!/Guardar esta observação/.test(await p.textContent("#lookOut")),"observação: repetida não pergunta de novo");
    filaIA=[lookAp("Evita gravata vermelha.")];r=await montar(p,{critica:"não gosto de gravata vermelha"});
    await p.click('#lookOut .lk-ap button:text-is("Não")');
    confere(await p.evaluate(()=>!/gravata vermelha/i.test(state.perfil.aprendizados||""))&&!/Guardar esta observação/.test(await p.textContent("#lookOut")),"observação: Não descarta sem gravar");
    await p.evaluate(async a=>{const pf=copiaPerfil();pf.aprendizados=a;await state.col.doc("perfil").set(pf);state.perfil=pf},apAntes);
    /* Correção da ficha (desde 18/12/2026): a IA sugere, o app pergunta; só Guardar grava; Não descarta */
    const corC3=await p.evaluate(()=>byCode("C3").cor);
    filaIA=[{...lookAp(""),correcoes:[{code:"C3",cor:"azul-petróleo",formalidade:0,estacao:"",obs:""}]}];r=await montar(p,{critica:"a C3 é azul-petróleo"});
    confere(await p.evaluate(c=>byCode("C3").cor===c,corC3)&&/Atualizar a ficha\? C3: cor azul-petróleo/.test(await p.textContent("#lookOut")),"correção da ficha: não grava sozinha e pergunta",await p.textContent("#lookOut"));
    await p.click('#lookOut .lk-ap button:text-is("Guardar")');
    confere(await p.waitForFunction(()=>byCode("C3").cor==="azul-petróleo",null,{timeout:5000}).then(()=>true,()=>false)&&/Fichas atualizadas: C3/.test(await p.textContent("#lookOut")),"correção da ficha: Guardar atualiza a peça e confirma");
    filaIA=[{...lookAp(""),correcoes:[{code:"C3",cor:"",formalidade:2,estacao:"",obs:""}]}];r=await montar(p,{critica:"a C3 é mais casual"});
    await p.click('#lookOut .lk-ap button:text-is("Não")');
    confere(await p.evaluate(()=>Number(byCode("C3").formalidade)!==2)&&!/Atualizar a ficha/.test(await p.textContent("#lookOut")),"correção da ficha: Não descarta sem gravar");
    await p.evaluate(async c=>{await savePeca(byCode("C3"),{cor:c})},corC3);await p.waitForFunction(c=>byCode("C3").cor===c,corC3);
    await limparHistorico(p);
    /* Ajuste que cita só um tipo de peça (desde 18/12/2026): o resto do look fica, a cor recusada sai e vale o look que ele está vendo */
    log.push("Ajuste só do que foi citado");
    const gc=await p.evaluate(()=>[gruposDaCritica("não gosto de calçado preto com bermuda clara"),gruposDaCritica("troca a camisa e o sapato"),gruposDaCritica("monta outro look"),gruposDaCritica("mais formal")].map(g=>g?[...g].sort().join():null));
    confere(JSON.stringify(gc)===JSON.stringify(["sapato","cima,sapato",null,null]),"ajuste: grupos citados (em “X com Y”, só X)",JSON.stringify(gc));
    const cc=await p.evaluate(()=>[coresDaCritica("não gosto de calçado preto com bermuda clara"),coresDaCritica("não gosto de sapato preto, prefiro camisa branca"),coresDaCritica("troca o sapato preto"),coresDaCritica("não gosto de sapato marrom com calça caqui")].map(x=>x.map(y=>y.g+" "+y.cor).join()));
    confere(JSON.stringify(cc)===JSON.stringify(["sapato preto","sapato preto","","sapato marrom"]),"ajuste: cor recusada só na parte que recusa",JSON.stringify(cc));
    const lr=await p.evaluate(()=>Regras.lerCritica("não gosto de calçado preto com bermuda clara",{principal:{pecas:["C5","B1","S1"]},alternativa:{pecas:[]}}).recusadas.join());
    confere(lr==="S1","sem IA: “calçado” é sapato, e a bermuda do contexto fica",lr);
    filaIA=[lookIA(["C5","P3","S2","A4"],["C2","P1","S1","A3"])];r=await montar(p,{pedido:"jantar"});
    const prAntes=cods(r.principal);
    /* A IA troca o look inteiro e repete a cor recusada: o app mantém a camisa e a calça e troca o sapato marrom */
    filaIA=[lookIA(["C2","P1","S2","A3"],["C2","P1","S1","A3"])];
    r=await montar(p,{critica:"não gosto de sapato marrom com calça caqui"});
    const prAj=cods(r.principal),pedAj=JSON.stringify(enviados[enviados.length-1]);
    const cimaAntes=prAntes.find(c=>c[0]==="C"),baixoAntes=prAntes.find(c=>c[0]==="P");
    confere(prAntes.includes("S2")&&prAj.includes(cimaAntes)&&prAj.includes(baixoAntes)&&!prAj.includes("S2")&&prAj.some(c=>c[0]==="S"),"ajuste: só o sapato muda, sem repetir a cor recusada",prAntes.join()+" → "+prAj.join());
    confere(/Cores que ele recusou neste pedido[^"]*sapato marrom/.test(pedAj)&&!/\\nS2 \|/.test(pedAj),"ajuste: cor recusada vai no pedido e as peças dessa cor saem do inventário");
    await p.evaluate(()=>{state.lookVer="alternativa"});
    filaIA=[lookIA(["C5","P3","S3"],["C2","P1","S1","A3"])];
    r=await montar(p,{critica:"troca o cinto"});
    confere(/Ele está vendo o look ALTERNATIVO/.test(JSON.stringify(enviados[enviados.length-1]))&&await p.evaluate(()=>state.lookVer==="alternativa"),"ajuste: vale para o look que ele está vendo, e a tela continua nele");
    await limparHistorico(p);
    /* formato errado → mensagem, ver resposta, e botão de regras */
    filaIA=["isto não é json","nem isto"];
    r=await montar(p,{pedido:"trabalho"});
    const st=await p.textContent("#lookStatus");
    confere(/formato|n[aã]o conseguiu ler/i.test(st),"IA: formato errado avisa",st.slice(0,120));
    confere(await p.evaluate(()=>[...document.querySelectorAll("#lookStatus button")].some(b=>/regras/.test(b.textContent))),"IA: oferece montar por regras");
    await p.evaluate(()=>{window.__fim=false;[...document.querySelectorAll("#lookStatus button")].find(b=>/regras/.test(b.textContent)).click()});
    await p.waitForFunction(()=>window.__fim===true);await p.waitForTimeout(200);
    confere(await p.evaluate(()=>state.current&&state.current.principal.pecas.length>0),"montar por regras depois da falha");
    /* peça proibida (C4 não é de trabalho; P2 sem paletó) → o app corrige */
    filaIA=[lookIA(["K1","C4","P2","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"]),lookIA(["K1","C4","P2","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(!cods(r.principal).includes("C4"),"IA: peça não marcada sai do look de trabalho",cods(r.principal).join());
    confere(!(cods(r.principal).includes("P2")&&!cods(r.principal).includes("K2")),"IA: calça do terno corrigida",cods(r.principal).join());
    confere(!/Troquei|Incluí/.test(await p.textContent("#lookOut")),"IA: correção que deixa o look completo não gera aviso",(r.avisos||[]).join(" | "));
    /* Calor com a IA: as jaquetas e malhas nem vão no pedido; se a IA inventar uma, ela sai do look */
    const tempIA=v=>p.evaluate(x=>{document.querySelector("#temp").value=x},v);
    const ultPedido=()=>JSON.stringify(enviados[enviados.length-1]);
    const linhasK=t=>t.split("\\n").filter(l=>/^K\d/.test(l)).map(l=>l.slice(0,2));
    await tempIA("28");
    filaIA=[lookIA(["C3","B1","S3","K3"],["C5","B1","S3"])];
    r=await montar(p,{pedido:"médico"});
    let pedTxt=ultPedido();
    confere(!linhasK(pedTxt).length,"IA, calor 28 °C, médico: nenhum casaco, jaqueta ou malha no pedido",linhasK(pedTxt).join());
    confere(/25 °C ou mais, não inclua casaco, jaqueta, malha nem agasalho/.test(pedTxt),"IA: regra do calor no pedido");
    confere(!cods(r.principal).includes("K3")&&!cods(r.alternativa).includes("K3"),"IA, calor: casaco que a IA puser por conta sai do look",cods(r.principal).join());
    filaIA=[lookIA(["K1","C2","P3","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});pedTxt=ultPedido();
    confere(linhasK(pedTxt).includes("K1")&&!linhasK(pedTxt).includes("K4")&&cods(r.principal).includes("K1"),"IA, calor 28 °C, trabalho: blazer continua, jaqueta e malha não",cods(r.principal).join());
    await tempIA("20");
    filaIA=[lookIA(["C3","P4","S3","K4"],["C1","P3","S3"])];
    r=await montar(p,{pedido:"passeio"});
    confere(linhasK(ultPedido()).includes("K4")&&cods(r.principal).includes("K4"),"IA, 20 °C: malha continua disponível",cods(r.principal).join());
    /* Sapato social com jeans ou bermuda: o app troca pelo tênis e avisa (desde 16/12/2026) */
    filaIA=[lookIA(["C5","P4","S2","A4"],["C8","B1","S1"])];
    r=await montar(p,{pedido:"passeio"});pedTxt=ultPedido();
    confere(/Sapato social \(derby, oxford, cap toe\) só vai com calça social/.test(pedTxt),"IA: regra do sapato social no pedido");
    confere(!cods(r.principal).includes("S2")&&cods(r.principal).includes("S3"),"IA: sapato social com jeans vira tênis",cods(r.principal).join());
    confere(!cods(r.alternativa).includes("S1")&&cods(r.alternativa).some(c=>c[0]==="S"),"IA: sapato social com bermuda é trocado",cods(r.alternativa).join());
    confere((r.avisos||[]).some(a=>/sapato social não combina/.test(a)),"IA: troca do sapato avisada",(r.avisos||[]).join(" | "));
    filaIA=[lookIA(["K1","C2","P3","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(cods(r.principal).includes("S2")&&cods(r.alternativa).includes("S1"),"IA: sapato social com chino e calça social continua",cods(r.principal).join()+" / "+cods(r.alternativa).join());
    /* Calor em ocasião casual: calças fora do pedido se houver bermuda; modelo padrão em todos os pedidos (desde 16/12/2026) */
    const linhasP=t=>t.split("\\n").filter(l=>/^P\d/.test(l)).map(l=>l.slice(0,2));
    await tempIA("30");
    filaIA=[lookIA(["C8","B1","S3"],["C4","B1","S3"])];
    r=await montar(p,{pedido:"supermercado"});pedTxt=ultPedido();
    confere(!linhasP(pedTxt).length&&/B1/.test(pedTxt),"IA, 30 °C, supermercado: nenhuma calça no pedido, bermuda sim",linhasP(pedTxt).join());
    confere(enviados[enviados.length-1].model==="claude-opus-5-5","IA: supermercado vai ao modelo padrão",enviados[enviados.length-1].model);
    filaIA=[lookIA(["C5","P4","S3"],["C8","P3","S3"])];
    r=await montar(p,{pedido:"supermercado de calça"});
    confere(linhasP(ultPedido()).length>0,"IA, 30 °C: pedido \"de calça\" mantém as calças");
    filaIA=[lookIA(["C5","P3","S2","A4"],["C2","P1","S1","A3"])];
    r=await montar(p,{pedido:"jantar"});
    confere(linhasP(ultPedido()).length>0,"IA, 30 °C, jantar: calças continuam");
    filaIA=[lookIA(["K1","C2","P3","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];
    r=await montar(p,{pedido:"trabalho"});
    confere(linhasP(ultPedido()).length>0,"IA, 30 °C, trabalho: calças continuam");
    await tempIA("22");
    filaIA=[lookIA(["C5","P4","S3"],["C8","P3","S3"])];
    r=await montar(p,{pedido:"supermercado"});
    confere(linhasP(ultPedido()).length>0,"IA, 22 °C, supermercado: calças continuam");
    await tempIA("");
    /* Endireitar as fotos com a IA (Claude: 5 fotos por consulta, modelo rápido) */
    const nFotos=await p.evaluate(()=>state.pieces.filter(x=>x.assetId).length);
    filaIA=Array(Math.ceil(nFotos/5)).fill(0).map((_,i)=>Array(5).fill(0).map((_,j)=>({girar:i===0&&j===0?180:0})));
    const alvoG=await p.evaluate(()=>state.pieces.filter(x=>x.assetId)[0].assetId);const nE=enviados.length;
    await p.click('nav button[data-tab="pecas"]');await p.click("#selMenu summary");await p.click("#selGirar");
    await p.waitForFunction(()=>/endireitada|precisou girar/.test(document.querySelector("#addStatus").textContent),null,{timeout:20000});
    confere(/1 foto\(s\) endireitada/.test(await p.textContent("#addStatus"))&&enviados.length-nE===Math.ceil(nFotos/5)&&enviados[nE].model==="claude-haiku-5-5","Endireitar as fotos: 1 foto girada, consultas no modelo rápido",await p.textContent("#addStatus"));
    confere(await p.evaluate(async id=>{const b=await createImageBitmap(await Dados.fotos.blob(id));return b.width===48&&b.height===64},alvoG),"Endireitar: foto girada 180° mantém as medidas");
    /* Sem crédito: Endireitar para no primeiro lote, em vez de tentar lote por lote */
    filaIA=[{status:400,json:{type:"error",error:{type:"invalid_request_error",message:"Your credit balance is too low"}}}];const nS=enviados.length;
    await p.evaluate(()=>{document.querySelector("#addStatus").textContent=""});await p.click("#selMenu summary");await p.click("#selGirar");
    await p.waitForFunction(()=>/não foram conferidas|precisou girar|endireitada/.test(document.querySelector("#addStatus").textContent),null,{timeout:20000});
    confere(nFotos>5&&enviados.length-nS===1&&/não foram conferidas/.test(await p.textContent("#addStatus")),"Endireitar sem crédito: para no primeiro lote",String(enviados.length-nS));
    /* Girar na ficha da peça: a foto nova (deitada) substitui a antiga, que é apagada */
    const codG=await p.evaluate(()=>state.pieces.find(x=>x.assetId).code),antesG=await p.evaluate(c=>state.pieces.find(x=>x.code===c).assetId,codG);
    await p.evaluate(c=>openPeca(state.pieces.find(x=>x.code===c)),codG);await p.click("#pd-rot90");
    await p.waitForFunction(([c,a])=>state.pieces.find(x=>x.code===c).assetId!==a&&document.querySelector("#pd-title").textContent===c,[codG,antesG],{timeout:10000}).catch(()=>{});
    confere(await p.evaluate(async([c,a])=>{const x=state.pieces.find(q=>q.code===c);const b=await createImageBitmap(await Dados.fotos.blob(x.assetId));
      for(let i=0;i<20&&await Dados.fotos.blob(a);i++)await new Promise(r=>setTimeout(r,100));
      return x.assetId!==a&&b.width===64&&b.height===48&&!(await Dados.fotos.blob(a))},[codG,antesG]),"Girar na ficha: a foto fica deitada e a antiga é apagada");
    await p.click("#pd-close");
    /* IA sobrecarregada (529): tenta de novo duas vezes; na terceira falha monta pelas regras e avisa; o registro guarda a IA */
    await p.evaluate(()=>{ESPERA_SOBRECARGA.splice(0,2,50,80)});
    const sob={status:529,json:{type:"error",error:{type:"overloaded_error",message:"Overloaded"}}};
    filaIA=[sob,lookIA(["K1","C1","P1","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];let nSob=enviados.length;
    r=await montar(p,{pedido:"trabalho"});
    let dgS=await p.evaluate(()=>state.diagnostico.lista[state.diagnostico.lista.length-1]);
    confere(enviados.length-nSob===2&&cods(r.principal).includes("C1")&&dgS.motivos.includes("sobrecarga")&&dgS.modo==="ia"&&!/sobrecarregada/.test((r.avisos||[]).join()),"IA sobrecarregada uma vez: tenta de novo e monta com a IA",JSON.stringify(dgS.tentativas));
    /* Erro 500 ou 503 do Claude também é sobrecarga: tenta de novo (desde 18/12/2026; antes desistia na hora) */
    filaIA=[{status:503,json:{type:"error",error:{type:"api_error",message:"Service Unavailable"}}},lookIA(["K1","C1","P1","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];nSob=enviados.length;
    r=await montar(p,{pedido:"trabalho"});
    dgS=await p.evaluate(()=>state.diagnostico.lista[state.diagnostico.lista.length-1]);
    confere(enviados.length-nSob===2&&cods(r.principal).includes("C1")&&dgS.modo==="ia","IA com erro 503: tenta de novo e monta com a IA",JSON.stringify(dgS.tentativas));
    filaIA=[{status:500,json:{type:"error",error:{type:"api_error",message:"Internal server error"}}},lookIA(["K1","C1","P1","A4","S2","A1"],["K3","C3","P1","A3","S1","A2"])];nSob=enviados.length;
    r=await montar(p,{pedido:"trabalho"});
    confere(enviados.length-nSob===2&&cods(r.principal).includes("C1"),"IA com erro 500: tenta de novo e monta com a IA");
    filaIA=[sob,sob,sob];nSob=enviados.length;
    r=await montar(p,{pedido:"trabalho"});
    dgS=await p.evaluate(()=>state.diagnostico.lista[state.diagnostico.lista.length-1]);
    confere(enviados.length-nSob===3&&r&&r.principal.pecas.length>0&&/sobrecarregada agora \(tentei 3 vezes\)/.test((r.avisos||[]).join())&&dgS.modo==="ia>regras"&&!dgS.erro,"IA sobrecarregada 3 vezes: monta pelas regras e avisa",JSON.stringify(dgS));
    confere(dgS.tentativas.length===4&&dgS.tentativas.slice(0,3).every(t=>!t.ok&&t.erro==="overloaded"&&t.ia==="anthropic")&&dgS.tentativas[3].modelo==="regras"&&dgS.tentativas[3].ok,"registro: tentativas com a IA que falhou e a montagem por regras",JSON.stringify(dgS.tentativas));
    /* Parar durante a espera: não tenta de novo */
    await p.evaluate(()=>{ESPERA_SOBRECARGA.splice(0,2,3000,8000)});filaIA=[sob];nSob=enviados.length;
    await p.click('nav button[data-tab="look"]');await p.evaluate(()=>{window.__fim=false;const e=document.querySelector("#askEdit");if(e&&!document.querySelector("#askRes").classList.contains("hidden"))e.click()});
    await p.fill("#ocasiao","trabalho");await p.click("#montarBtn");
    await p.waitForFunction(()=>/Tentando de novo em 3 s/.test(document.querySelector("#lookStatus").textContent),null,{timeout:10000});
    await p.click("#pararBtn");await p.waitForFunction(()=>window.__fim===true,null,{timeout:10000});
    confere(enviados.length-nSob===1&&/Parado/.test(await p.textContent("#lookStatus")),"IA sobrecarregada: Parar durante a espera cancela",await p.textContent("#lookStatus"));
    await p.evaluate(()=>{ESPERA_SOBRECARGA.splice(0,2,50,80)});
    /* sem crédito → mensagem e regras */
    filaIA=[{status:400,json:{type:"error",error:{type:"invalid_request_error",message:"Your credit balance is too low"}}}];
    r=await montar(p,{pedido:"passeio"});
    confere(/sem cr[eé]dito/i.test(await p.textContent("#lookStatus")),"IA: sem crédito avisa");
    /* Resposta que não é JSON: aviso de formato com o texto que veio; resposta cortada pelo tamanho: aviso próprio */
    const malaIA=async resp=>{filaIA=[resp];await p.evaluate(()=>{$("#vg-dest").value="Cidade Exemplo";$("#vg-dias").value="2";$("#vg-temp").value="24";$("#vg-ida").value="";$("#vg-status").textContent="";$("#vg-montar").click()});
      await p.waitForFunction(()=>/formato|cortada|Não foi possível|Espere|demorou/.test(document.querySelector("#vg-status").textContent),null,{timeout:15000}).catch(()=>{});
      return {txt:await p.textContent("#vg-status"),ver:await p.evaluate(()=>!!document.querySelector("#vg-status details")&&document.querySelector("#vg-status details").textContent)}};
    let rj=await malaIA("Desculpe, não consigo montar a mala agora.");
    confere(/formato/.test(rj.txt)&&/Ver o que o assessor respondeu/.test(rj.ver||"")&&/Desculpe/.test(rj.ver||""),"IA: resposta fora do formato avisa e mostra o que veio",rj.txt);
    rj=await malaIA({cortada:'{"pecas":["C1","P1"],"dias":[{"titulo":"Dia 1","pecas":["C1"'});
    confere(/longa demais e foi cortada/.test(rj.txt),"IA: resposta cortada pelo tamanho tem aviso próprio",rj.txt);
    /* Mensagens de erro: o mesmo texto em todas as telas */
    rj=await malaIA({status:429,json:{type:"error",error:{type:"rate_limit_error",message:"rate"}}});
    confere(/^Muitas consultas seguidas\. Espere um minuto e tente de novo\./.test(rj.txt),"IA: limite de consultas",rj.txt);
    rj=await malaIA({rede:true});
    confere(/^Não foi possível falar com o serviço de IA\. Confira a internet\./.test(rj.txt),"IA: sem conexão com o serviço",rj.txt);
    /* Parar a mala (desde 18/12/2026): com a IA demorando, Parar interrompe Montar mala e Rever looks, e nada é gravado */
    log.push("Parar a mala");
    await p.click('nav button[data-tab="viagem"]');
    filaIA=[{atraso:6000}];const vgAntes=await p.evaluate(()=>JSON.stringify(state.viagem||null));
    await p.evaluate(()=>{$("#vg-dest").value="Cidade Exemplo";$("#vg-dias").value="2";$("#vg-temp").value="24";$("#vg-ida").value="";$("#vg-tipo").value="lazer";$("#vg-status").textContent="";$("#vg-montar").click()});
    await p.waitForSelector("#vg-parar-row:not(.hidden)",{timeout:5000});
    let tPar=Date.now();await p.click("#vg-parar");
    await p.waitForFunction(()=>/Parado/.test(document.querySelector("#vg-status").textContent),null,{timeout:5000});
    confere(Date.now()-tPar<3000&&await p.isHidden("#vg-parar-row")&&!(await p.isDisabled("#vg-montar"))&&await p.evaluate(a=>JSON.stringify(state.viagem||null)===a,vgAntes),"mala: Parar interrompe a montagem, sem gravar nada");
    filaIA=[{pecas:["C4","P3","S3"],dias:[{titulo:"Dia 1",tipo:"lazer",pecas:["C4","P3","S3"],porque:"x"},{titulo:"Dia 2",tipo:"lazer",pecas:["C5","P3","S3"],porque:"y"}],dicas:""}];
    await p.evaluate(()=>{$("#vg-status").textContent="";$("#vg-montar").click()});
    await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length===2,null,{timeout:15000});
    const planoAntes=await p.evaluate(()=>JSON.stringify(state.viagem.plano));
    filaIA=[{atraso:6000}];await p.evaluate(()=>{$("#vg-status").textContent="";replanMala("rever","")});
    await p.waitForSelector("#vg-parar-row:not(.hidden)",{timeout:5000});
    tPar=Date.now();await p.click("#vg-parar");
    await p.waitForFunction(()=>!vgBusy&&/Parado/.test(document.querySelector("#vg-status").textContent),null,{timeout:5000});
    confere(Date.now()-tPar<3000&&await p.isHidden("#vg-parar-row")&&await p.evaluate(a=>JSON.stringify(state.viagem.plano)===a,planoAntes),"mala: Parar interrompe Rever looks, e a mala fica como estava");
    await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    await p.evaluate(()=>{const o=IA.json;window.__jsonOrigC=o;IA.json=(pr,op)=>o(pr,{...op,limiteMs:1500})});
    rj=await malaIA({atraso:4000});await p.evaluate(()=>{IA.json=window.__jsonOrigC});
    confere(/^A IA demorou demais para responder\. Tente de novo ou monte por regras\./.test(rj.txt),"IA: demora demais",rj.txt);
    /* XSS: texto da IA aparece como texto */
    filaIA=[{...lookIA(["C5","B1","S3"],["C8","P4","S3"]),principal:{pecas:["C5","B1","S3"],porque:'<img src=x onerror="window.__xss=1">Use solto.'}}];
    r=await montar(p,{pedido:"passeio"});
    confere(await p.evaluate(()=>!window.__xss&&!document.querySelector('#lookOut img[src="x"]')),"IA: resposta exibida como texto (sem HTML)");
    /* tendências: prévia, nada grava sem Salvar */
    /* cada lote só aceita peças dele: a resposta com P4 vale só no lote em que P4 está */
    filaIA=[{tendencias:"Alfaiataria leve e tons terrosos.",datadas:"lavagem muito clara"},...Array(4).fill(0).map(()=>({pecas:[{code:"P4",motivo:"lavagem datada"}]}))];
    const n0=enviados.length;
    await abreRevisao(p);await p.click("#pf-tend-btn");
    await p.waitForFunction(()=>!document.querySelector("#pf-tend-prev").classList.contains("hidden"),null,{timeout:20000});
    const envT=enviados.slice(n0);
    confere(envT.length===5&&!!envT[0].tools&&envT[0].tools[0].type.startsWith("web_search"),"tendências: 1 pesquisa na web e 4 lotes de peças",String(envT.length));
    confere(envT.slice(1).every(c=>c.messages[0].content.some(b=>b.type==="image"))&&envT[1].messages[0].content.filter(b=>b.type==="image").length===8,"tendências: peças revistas pelas fotos (8 por lote)");
    const prevTxt=await p.textContent("#pf-tend-prev");
    confere(/revista\.exemplo/.test(prevTxt)&&!/javascript:/.test(prevTxt),"tendências: fontes mostradas (só https, como texto)");
    confere(await p.evaluate(()=>!state.tendRev&&!(state.perfil.tendencias)),"tendências: prévia não grava sozinha");
    await p.click("#pf-tend-prev .btn:not(.ghost)");await p.waitForFunction(()=>state.tendRev&&state.tendRev.pecas.length===1);
    confere(await p.evaluate(()=>state.tendRev.tendencias==="Alfaiataria leve e tons terrosos."&&!("tendencias" in state.perfil)&&!/Alfaiataria leve/.test(perfilTxt())),"tendências: a revisão é salva com o toque, e o texto não vai para os looks");
    /* O selo é só alerta (desde 18/12/2026): a peça marcada continua no pedido sem a marca, e o pedido não manda evitar as marcadas */
    confere(await p.evaluate(()=>!!foraTend(byCode("P4"))),"revisão: P4 ficou com o selo fora da tendência");
    filaIA=[lookIA(["C5","P4","S3"],["C8","P4","S3"])];const nTd=enviados.length;
    r=await montar(p,{pedido:"passeio com a P4"});
    const txtTd=JSON.stringify(enviados.slice(nTd));
    confere(/\\nP4 \|/.test(txtTd)&&!/fora da tend/i.test(txtTd)&&!/prefira as outras/i.test(txtTd)&&cods(r.principal).includes("P4"),"revisão: a peça fora da moda vai ao pedido como as outras, sem selo nem preferência");
    await abreRevisao(p);
    confere(/Última revisão: /.test(await p.textContent("#pf-tend-nota")),"revisão: o Resumo mostra a data da última revisão",await p.textContent("#pf-tend-nota"));
    await p.evaluate(async d=>{await state.col.doc("tendencia_rev").set({...state.tendRev,data:d});},hojeIso(-200));await p.waitForFunction(d=>state.tendRev.data===d,hojeIso(-200));
    confere(/vale revisar de novo/.test(await p.textContent("#pf-tend-nota")),"revisão: depois de 6 meses, lembra de revisar de novo",await p.textContent("#pf-tend-nota"));
    /* apagar chave */
    await p.click("#cfgBtn");await p.click("#cfg-key-apagar");await p.waitForTimeout(200);
    confere(!(await p.evaluate(()=>IA.ativa())),"Apagar chave desliga a IA");
    confere(await p.isDisabled("#pf-tend-btn")&&/só com a chave/.test(await p.textContent("#pf-tend-nota")),"sem chave, Revisar peças fica desligado e avisa");
    await p.click("#cfgClose");
    /* Backup exportado não leva a chave nem o diagnóstico */
    await p.evaluate(()=>IA.salvar("sk-ant-api03-"+"x".repeat(40)));
    await p.click('nav button[data-tab="perfil"]');
    const dl=p.waitForEvent("download");await p.click("#bk-exp");const d=await dl;const conteudo=fs.readFileSync(await d.path(),"utf8");
    confere(/^personal-stylist-backup-\d{4}-\d{2}-\d{2}\.json$/.test(d.suggestedFilename()),"backup: nome do arquivo",d.suggestedFilename());
    confere(!/sk-ant/.test(conteudo)&&!/"diagnostico"/.test(conteudo),"backup: sem chave e sem diagnóstico");
    /* Backup grande sai em partes (desde 18/12/2026): com o limite baixo, o app baixa várias partes, e a restauração junta tudo */
    await p.evaluate(()=>{BK_PARTE=6000});const partesBk=[];const ouvBk=d=>partesBk.push(d);p.on("download",ouvBk);
    await p.click("#bk-exp");await p.waitForFunction(()=>/Ficou em \d+ arquivos/.test(document.querySelector("#bk-status").textContent),null,{timeout:60000});
    await p.waitForTimeout(800);p.off("download",ouvBk);await p.evaluate(()=>{BK_PARTE=90*1024*1024});
    const arqsP=[];for(const d of partesBk){const f=path.join(tmp,d.suggestedFilename());await d.saveAs(f);arqsP.push(f)}
    confere(arqsP.length>1&&arqsP.every(f=>/parte-\d+-de-\d+\.json$/.test(f)),"backup grande: sai em partes",arqsP.length+" arquivos");
    {const ctxP=await nav.newContext({serviceWorkers:"block"});await prepararRotas(ctxP,externos);const pP=await novaPagina(ctxP);
      await pP.goto(URL_APP);await esperaPronto(pP);const nPc=await p.evaluate(()=>state.pieces.length);
      await restaurarArquivos(pP,arqsP);await pP.waitForFunction(n=>state.pieces.length===n,nPc,{timeout:30000}).catch(()=>{});
      confere(await pP.evaluate(n=>state.pieces.length===n&&state.pieces.every(x=>x.assetId),nPc),"backup grande: as partes restauram todas as peças",await pP.evaluate(()=>state.pieces.length)+" de "+nPc);
      await ctxP.close()}
    const bk=JSON.parse(conteudo);confere(bk.app==="guarda-roupas"&&bk.versao===1&&Object.keys(bk.fotos).length===28,"backup: mesmo formato, com fotos");
    await p.evaluate(()=>IA.apagar());
    /* CSP: endereço fora da lista é bloqueado pelo navegador */
    const csp=await p.evaluate(async()=>{let v="";document.addEventListener("securitypolicyviolation",e=>{v=e.blockedURI},{once:true});try{await fetch("https://example.com/x")}catch{}await new Promise(r=>setTimeout(r,100));return v});
    confere(/example\.com/.test(csp),"CSP bloqueia endereço fora da lista",csp);
    await ctx.close();

    /* ---------- 4b. Modo feminino ---------- */
    log.push("Modo feminino");const nFem=enviados.length;
    ctx=await nav.newContext({serviceWorkers:"block"});await prepararRotas(ctx,externos);p=await novaPagina(ctx);
    await p.goto(URL_APP);await esperaPronto(p,"feminino");
    confere(await p.evaluate(()=>state.perfil.modo==="feminino"&&fem()),"primeira abertura: escolha do guarda-roupa feminino");
    await restaurarArquivos(p,[arquivo("guarda-roupas-backup-fem.json",backup({feminino:true}))]);await p.waitForFunction(n=>state.pieces.length===n,PECAS_F.length);
    const opts=await p.evaluate(()=>[...document.querySelectorAll("#pd-cat option")].map(o=>o.value).join(""));
    confere(/V/.test(opts)&&/J/.test(opts)&&/L/.test(opts),"categorias femininas na ficha (vestido, saia, bolsa)",opts);
    await p.click('nav button[data-tab="pecas"]');
    confere(/Vestidos/.test(await p.textContent("#catChips"))&&/Bolsas/.test(await p.textContent("#catChips")),"filtros com vestidos e bolsas");
    const F=Object.fromEntries(PECAS_F.map(x=>[x[0],x]));
    const TRABF=new Set(PECAS_F.filter(x=>x[6]).map(x=>x[0]));
    const completoF=l=>{const c=new Set(cods(l).map(x=>x[0]));return c.has("S")&&(c.has("V")||(c.has("C")&&["P","J","B"].some(k=>c.has(k))))};
    for(const ped of ["trabalho","passeio no parque","jantar com amigas"]){
      r=await montar(p,{pedido:ped});
      confere(completoF(r.principal)&&completoF(r.alternativa),ped+": look completo (vestido ou cima e baixo, e sapato)",cods(r.principal)+" / "+cods(r.alternativa));
      confere(cods(r.principal).some(c=>c[0]==="L"),ped+": com bolsa",cods(r.principal).join());
      confere(cods(r.alternativa).slice().sort().join()!==cods(r.principal).slice().sort().join()&&!(r.avisos||[]).some(x=>/alternativa veio/.test(x)),ped+": alternativa diferente do principal",cods(r.alternativa).join());
      confere(cods(r.principal).filter(c=>c[0]==="A").length>=1,ped+": com acessórios",cods(r.principal).join());
      confere(!(cods(r.principal).includes("A2")&&cods(r.principal).includes("A4")),ped+": maxibrinco e colar grande não vão juntos");
      const mt=cods(r.principal).filter(c=>["A1","A2","A3","A5","A7"].includes(c)).length>0&&cods(r.principal).includes("A4");
      confere(!mt,ped+": metais coerentes (dourado não vai com prateado)",cods(r.principal).join());
      if(ped==="trabalho")confere(cods(r.principal).filter(c=>!/^[AL]/.test(c)).every(c=>TRABF.has(c)),"trabalho: só roupas e sapatos marcados (bolsa e acessórios livres)",cods(r.principal).join());
    }
    /* Filtro de clima sem calça nem bermuda (desde 18/12/2026): saias e vestidos bastam para o filtro valer; a 30 °C os casacos ficam fora */
    const indispF=async v=>{await p.evaluate(async([v,cs])=>{for(const c of cs){const d=state.pieces.find(x=>x.code===c);await state.col.doc(d._id).set({...Object.fromEntries(Object.entries(d).filter(([k])=>k!=="_id")),indisponivel:v})}},[v,["P1","P2","P3","B1"]]);
      await p.waitForFunction(v=>state.pieces.filter(x=>["P1","P2","P3","B1"].includes(x.code)).every(x=>!!x.indisponivel===v),v)};
    await indispF(true);await limparHistorico(p);
    const pecasComTemp=async t=>{await p.evaluate(t=>{document.querySelector("#temp").value=t},t);r=await montar(p,{pedido:"passeio no parque"});return p.evaluate(()=>{const l=state.diagnostico.lista;return l[l.length-1].pecas})};
    const n20=await pecasComTemp("20"),n30=await pecasComTemp("30");
    confere(n30<=n20-2&&!cods(r.principal).some(c=>c[0]==="K"),"sem calça nem bermuda, o filtro de clima continua valendo (casacos fora a 30 °C)",n20+" peças a 20 °C, "+n30+" a 30 °C; look "+cods(r.principal).join());
    await p.evaluate(()=>{document.querySelector("#temp").value=""});await indispF(false);await limparHistorico(p);
    r=await montar(p,{pedido:"trabalho",evento:true});
    const formMedia=l=>{const ps=cods(l).filter(c=>/^[CPJVKS]/.test(c)).map(c=>F[c][4]);return ps.reduce((a,b)=>a+b,0)/ps.length};
    confere(formMedia(r.principal)>=3.5,"evento: look mais formal",cods(r.principal)+" média "+formMedia(r.principal).toFixed(1));
    confere(/Dia de terno|reunião/i.test(await p.textContent("#lookOut"))||r.agenda.evento,"evento marcado vai para o contexto");
    r=await montar(p,{pedido:"academia"});
    confere(cods(r.principal).filter(c=>/^[CPBJVS]/.test(c)).every(c=>["C5","P3","S4"].includes(c))&&!cods(r.principal).some(c=>c[0]==="L"),"academia: peças de treino e sem bolsa",cods(r.principal).join());
    /* Descanso no feminino: vestidos e saias descansam 4 dias depois de usados, entram no rodízio da semana e no Montar outro */
    await limparHistorico(p);
    await p.evaluate(async()=>{const nova=(code,nome)=>state.col.doc("peca_teste_"+code).set({kind:"peca",code,cat:code[0],nome,cor:"azul",tecido:"linho",estampa:"lisa",detalhe:"",formalidade:3,estacao:"todas",tribunal:false,obs:"",indisponivel:false,criadoEm:new Date().toISOString()});
      await nova("V9","Vestido chemise");await nova("J9","Saia evasê")});
    await p.waitForFunction(()=>!!byCode("V9")&&!!byCode("J9"));
    /* Peças que chegam às regras (depois do descanso e do rodízio), com a ocasião, o dia e o look anterior dados */
    const dispF=(ped,anterior)=>p.evaluate(async([ped,anterior])=>{$("#ocasiao").value=ped;$("#quando").value=today();if(anterior)state.current={...anterior,quando:today(),ocasiao:ped};
      const o=Regras.montarLook;let d=null;Regras.montarLook=c=>{d=c.disp.map(x=>x.code);return o(c)};
      try{await montar(undefined,anterior?{novo:true,regras:true}:{regras:true})}finally{Regras.montarLook=o}return d},[ped,anterior]);
    await p.evaluate(async()=>{const l=(id,pecas,d)=>state.col.doc(id).set({kind:"look",pecas,ocasiao:"passeio",porque:"",criadoEm:new Date().toISOString(),usadoEm:d,favorito:false});
      await l("look_dv1",["V1","S3"],today(-4));await l("look_dj1",["J1","C4","S3"],today(-3))});
    await p.waitForFunction(()=>["look_dv1","look_dj1"].every(id=>state.looks.some(l=>l._id===id)));let dF=await dispF("passeio no parque");
    confere(dF&&dF.includes("V1")&&!dF.includes("J1"),"descanso: vestido usado há 4 dias volta; saia usada há 3 dias descansa",String(dF));
    await limparHistorico(p);
    await p.evaluate(async()=>{for(const [i,d] of [-4,-5,-6].entries())await state.col.doc("look_rv"+i).set({kind:"look",pecas:["J9","C4","S3"],ocasiao:"passeio",porque:"",criadoEm:new Date().toISOString(),usadoEm:today(d),favorito:false})});
    await p.waitForFunction(()=>[0,1,2].every(i=>state.looks.some(l=>l._id==="look_rv"+i)));dF=await dispF("passeio no parque");
    confere(dF&&!dF.includes("J9")&&dF.includes("J1")&&dF.includes("J2"),"rodízio: saia usada em 3 dias da semana anterior fica de fora",String(dF));
    await limparHistorico(p);
    dF=await dispF("passeio no parque",{principal:{pecas:["V9","S3"],porque:""},alternativa:{pecas:["C4","J1","S3"],porque:""}});
    confere(dF&&!dF.includes("V9")&&!dF.includes("J1")&&dF.includes("V1"),"Montar outro: o vestido e a saia do look anterior ficam de fora",String(dF));
    await p.evaluate(async()=>{await state.col.doc("peca_teste_V9").delete();await state.col.doc("peca_teste_J9").delete();state.current=null});await p.waitForFunction(()=>!byCode("V9")&&!byCode("J9"));await limparHistorico(p);
    /* Mala feminina por regras */
    await p.click('nav button[data-tab="viagem"]');await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","4");
    await p.selectOption("#vg-tipo","lazer");await p.selectOption("#vg-bag","mao");await p.click("#vg-montar");
    await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length,null,{timeout:20000});
    const vf=await p.evaluate(()=>state.viagem);
    confere(vf.plano.length===4&&vf.plano.every(d=>completoF({pecas:d.pecas})),"mala feminina: um look completo por dia");
    confere(vf.pecas.filter(c=>c[0]==="L").length>=1&&vf.pecas.filter(c=>c[0]==="L").length<=2,"mala feminina: 1 ou 2 bolsas",vf.pecas.join());
    await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    /* Com chave simulada: cadastro com categorias femininas, look e tendências sem pesquisa na web */
    await p.evaluate(async k=>{await IA.salvar(k);renderIaInfo()},CHAVE_TESTE);await limparHistorico(p);
    filaIA=[[{categoria:"V",nome:"Vestido chemise",cor:"azul",tecido:"viscose",estampa:"lisa",detalhe:"botões frontais",formalidade:3,estacao:"todas"},{categoria:"L",nome:"Bolsa de palha",cor:"bege",tecido:"palha",estampa:"lisa",detalhe:"alça curta",formalidade:2,estacao:"verão"}]];
    let n1=enviados.length;
    await p.click('nav button[data-tab="pecas"]');
    await p.setInputFiles("#fileIn",[{name:"f1.png",mimeType:"image/png",buffer:png([40,80,200])},{name:"f2.png",mimeType:"image/png",buffer:png([220,200,150])}]);
    await p.waitForFunction(n=>state.pieces.length===n,PECAS_F.length+2,{timeout:15000});
    const novasF=await p.evaluate(()=>state.pieces.filter(x=>x.nome==="Vestido chemise"||x.nome==="Bolsa de palha").map(x=>x.code).sort().join());
    confere(novasF==="L04,V03","cadastro com IA: vestido e bolsa com códigos femininos",novasF);
    const txtCad=JSON.stringify(enviados[n1]);
    confere(/J \(saia\)/.test(txtCad)&&/L \(bolsa/.test(txtCad)&&/guarda-roupa feminino/.test(txtCad),"cadastro: pedido com categorias femininas");
    filaIA=[{...{principal:{pecas:["V1","S2","L1","A1","A3"],porque:"Vestido com cintura marcada; destaque no brinco."},alternativa:{pecas:["C1","J1","S2","L1","A1","A5"],porque:"Blusa para dentro da saia."}},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]}];
    n1=enviados.length;r=await montar(p,{pedido:"trabalho"});
    confere(enviados.length-n1===1&&cods(r.principal).slice().sort().join()==="A1,A3,L1,S2,V1","IA: vestido aceito como look completo (sem pedir de novo)",cods(r.principal).join());
    const txtLook=JSON.stringify(enviados[n1]);
    confere(/de uma mulher/.test(txtLook)&&/ACESSÓRIOS/.test(txtLook)&&!/gravata/i.test(txtLook)&&!/\bele\b/.test(JSON.parse(txtLook).messages[0].content.find(b=>b.type==="text").text),"IA: pedido no feminino, com regras de acessórios e sem gravata");
    confere(!/Sapato social \(derby/.test(txtLook),"IA: regra do sapato social só no masculino (perfil feminino não recebe)");
    filaIA=[{principal:{pecas:["C4","P2","S1","L1"],porque:"."},alternativa:{pecas:["C1","J1","S2","L1"],porque:"."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]}];
    r=await montar(p,{pedido:"passeio"});
    confere(cods(r.principal).includes("S1")&&!(r.avisos||[]).some(a=>/sapato social/.test(a)),"IA, feminino: sapato não é trocado pela regra masculina",cods(r.principal).join());
    await p.evaluate(()=>{document.querySelector("#temp").value="30"});
    filaIA=[{principal:{pecas:["C4","B1","S3","L1"],porque:"."},alternativa:{pecas:["C4","J1","S3","L1"],porque:"."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]}];
    n1=enviados.length;r=await montar(p,{pedido:"supermercado"});
    const txtSup=JSON.stringify(enviados[enviados.length-1]).split("\\n");
    confere(!txtSup.some(l=>/^P\d/.test(l))&&txtSup.some(l=>/^(B|J|V)\d/.test(l)),"IA, feminino, 30 °C, supermercado: sem calças, com short, saia ou vestido");
    await p.evaluate(()=>{document.querySelector("#temp").value=""});
    pesquisaWeb=false;filaIA=[{tendencias:"Tons terrosos e alfaiataria fluida.",datadas:"skinny jeans"},...Array(Math.ceil((PECAS_F.length+2)/8)).fill(0).map(()=>({pecas:[{code:"P2",motivo:"modelagem datada"}]}))];
    await abreRevisao(p);await p.click("#pf-tend-btn");
    await p.waitForFunction(()=>!document.querySelector("#pf-tend-prev").classList.contains("hidden"),null,{timeout:20000});
    confere(/pesquisa na web não está disponível/.test(await p.textContent("#pf-tend-prev")),"tendências sem pesquisa na web: avisa e segue");
    pesquisaWeb=true;
    /* Mala com a IA no feminino (montar e ajustar), para conferir o gênero dos pedidos abaixo */
    const planoF=(a,b)=>({pecas:[...a,...b],dias:[{titulo:"Dia 1",tipo:"lazer",pecas:a,porque:"Vestido com sandália."},{titulo:"Dia 2",tipo:"lazer",pecas:b,porque:"Blusa para dentro da saia."}],dicas:"",faltas:"",excluir:[],incluir:[]});
    filaIA=[planoF(["V1","S2","L1"],["C1","J1","S2","L1"]),planoF(["V1","S2","L2"],["C1","J1","S2","L2"])];
    await p.evaluate(()=>{$("#vg-dest").value="Cidade Exemplo";$("#vg-dias").value="2";$("#vg-temp").value="24";$("#vg-ida").value="";$("#vg-tipo").value="lazer";$("#vg-montar").click()});
    await p.waitForFunction(()=>state.viagem&&state.viagem.plano&&state.viagem.plano.length===2,null,{timeout:15000});
    await p.evaluate(()=>replanMala("ajustar","troca a bolsa L1 pela L2"));await p.waitForFunction(()=>state.viagem&&state.viagem.pecas.includes("L2"),null,{timeout:15000}).catch(()=>{});
    await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    /* Gênero: no feminino, nenhum pedido à IA fala em homem, masculino, ele ou dele */
    const pedidosF=enviados.slice(nFem).map(c=>(c.messages||[]).flatMap(m=>Array.isArray(m.content)?m.content.filter(b=>b.type==="text").map(b=>b.text):[String(m.content)]).join("\n"));
    const masc=pedidosF.map(t=>(t.match(/\b(homem|homens|masculin[oa]s?|ele|dele|Ele|Dele|DELE)\b/g)||[])).flat();
    confere(pedidosF.length>=5&&!masc.length,"gênero: pedidos do feminino sem homem, masculino, ele ou dele ("+pedidosF.length+" pedidos)",masc.join(", "));
    /* Gemini gratuito */
    log.push("Gemini gratuito");
    await p.click("#cfgBtn");await p.check('input[name="cfg-prov"][value="gemini"]');await p.waitForTimeout(200);
    confere(!(await p.evaluate(()=>IA.ativa()))&&!(await p.isHidden("#cfg-aviso-gemini"))&&/melhorar os produtos/.test(await p.textContent("#cfg-aviso-gemini")),"Gemini escolhido: sem chave ainda e aviso do uso dos dados pelo Google");
    await p.fill("#cfg-key","AQ.Ab8Tes");await p.click("#cfg-key-salvar");await p.waitForTimeout(100);
    confere(/AQ\. ou AIza/.test(await p.textContent("#cfg-key-status")),"Gemini: chave cortada (só o pedaço da lista) é recusada antes do teste");
    await p.fill("#cfg-key","AQ.Ab8"+"Errada_x".repeat(6));await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>/Nada foi salvo/.test(document.querySelector("#cfg-key-status").textContent));
    confere(/Copy key/.test(await p.textContent("#cfg-key-status")),"Gemini: chave AQ. recusada (401) explica como copiar a chave inteira");
    await p.fill("#cfg-key","AIza"+"Errada".repeat(6));await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>/Nada foi salvo/.test(document.querySelector("#cfg-key-status").textContent));
    confere(!(await p.evaluate(()=>IA.ativa())),"Gemini: chave recusada não é salva");
    await p.fill("#cfg-key",CHAVE_GEMINI);await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>/salva neste aparelho/.test(document.querySelector("#cfg-key-status").textContent));
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="gemini")&&/gemini-3\.5-flash-lite respondeu/.test(await p.textContent("#cfg-key-status")),"Gemini: chave válida salva depois de um teste real, no Flash-Lite (rápido)",await p.textContent("#cfg-key-status"));
    confere(enviadosTesteGem[enviadosTesteGem.length-1]==="gemini-3.5-flash-lite"&&await p.evaluate(async()=>await Dados.config.get("gemini_modelo"))!=="gemini-3.5-flash-lite","Gemini: o teste da chave não troca o modelo das fotos");
    /* Limite do dia do modelo preferido: o teste não fica preso esperando, outro modelo gratuito responde e o preferido não muda */
    gemLimite=new Set(["gemini-3.5-flash-lite"]);const tL=Date.now();await p.click("#cfg-key-testar");
    await p.waitForFunction(()=>!document.querySelector("#cfg-key-testar").disabled,null,{timeout:15000});
    confere(/gemini-3\.8-flash respondeu/.test(await p.textContent("#cfg-key-status"))&&Date.now()-tL<8000&&await p.evaluate(async()=>await Dados.config.get("gemini_modelo"))!=="gemini-3.5-flash-lite","Gemini: no limite do dia do Flash-Lite, o teste usa o seguinte na hora, sem trocar o preferido",await p.textContent("#cfg-key-status"));
    gemLimite=new Set(GEM_TODOS);await p.click("#cfg-key-testar");
    await p.waitForFunction(()=>!document.querySelector("#cfg-key-testar").disabled,null,{timeout:15000});
    confere(/Limite gratuito do Gemini/.test(await p.textContent("#cfg-key-status")),"Gemini: todos no limite do dia → avisa do limite, sem travar",await p.textContent("#cfg-key-status"));
    gemLimite=new Set();gemVerif=true;await p.click("#cfg-key-testar");
    await p.waitForFunction(()=>!document.querySelector("#cfg-key-testar").disabled,null,{timeout:15000});
    confere(/verificação do projeto/.test(await p.textContent("#cfg-key-status")),"Gemini: projeto sem verificação explica o que fazer",await p.textContent("#cfg-key-status"));
    gemVerif=false;
    /* Modelo lento no teste (passa do limite de 30 s): a chave já aceita pelo Google é salva, com aviso de lentidão */
    log.push("Gemini lento no teste da chave (espera 31 s)");
    await p.evaluate(async()=>{await IA.apagar()});
    gemTesteAtraso=33000;await p.fill("#cfg-key",CHAVE_GEMINI);await p.click("#cfg-key-salvar");
    await p.waitForFunction(()=>!document.querySelector("#cfg-key-salvar").disabled,null,{timeout:45000});
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="gemini")&&/salva neste aparelho/.test(await p.textContent("#cfg-key-status"))&&/demorou a responder ao teste/.test(await p.textContent("#cfg-key-status"))&&!/demorou demais|Nada foi salvo/.test(await p.textContent("#cfg-key-status")),"Gemini: modelo lento no teste → chave aceita pelo Google é salva, com aviso de lentidão",await p.textContent("#cfg-key-status"));
    gemTesteAtraso=0;
    await p.click("#cfgClose");await limparHistorico(p);
    /* Modelo fora da conta e raciocínio recusado: o app troca de modelo, tira o ajuste e lembra o modelo que funcionou */
    gemRecusa=new Set(["gemini-3.8-flash"]);gemSemPensar=true;
    filaGem=[[{categoria:"L",nome:"Bolsa saco",cor:"preto",tecido:"couro",estampa:"lisa",detalhe:"alça de ombro",formalidade:3,estacao:"todas",girar:90}]];
    await p.click('nav button[data-tab="pecas"]');let nA=await p.evaluate(()=>state.pieces.length);
    await p.setInputFiles("#fileIn",[{name:"m1.png",mimeType:"image/png",buffer:png([0,0,0])}]);
    await p.waitForFunction(n=>state.pieces.length===n+1&&/adicionada/.test(document.querySelector("#addStatus").textContent),nA,{timeout:15000});
    confere(await p.evaluate(()=>state.pieces.some(x=>x.nome==="Bolsa saco"&&x.cat==="L")),"Gemini: modelo recusado (404) → usa o seguinte e identifica a peça");
    confere(await p.evaluate(async()=>{const x=state.pieces.find(q=>q.nome==="Bolsa saco");const b=await createImageBitmap(await Dados.fotos.blob(x.assetId));return b.width===64&&b.height===48}),"cadastro: foto de lado é endireitada pela IA (girar 90)");
    confere(enviadosGem[enviadosGem.length-1].modelo==="gemini-3.6-flash"&&await p.evaluate(async()=>await Dados.config.get("gemini_modelo"))==="gemini-3.6-flash","Gemini: lembra o modelo que funcionou");
    gemRecusa=new Set();gemSemPensar=false;
    /* Erro desconhecido do Google aparece com o detalhe, para a pessoa informar */
    filaGem=[{status:400,json:{error:{code:400,status:"FAILED_PRECONDITION",message:"User location is not supported for the API use."}}}];
    nA=await p.evaluate(()=>state.pieces.length);
    await p.setInputFiles("#fileIn",[{name:"m2.png",mimeType:"image/png",buffer:png([9,9,9])}]);
    await p.waitForFunction(n=>state.pieces.length===n+1&&/adicionada/.test(document.querySelector("#addStatus").textContent),nA,{timeout:15000});
    confere(/FAILED_PRECONDITION: User location is not supported/.test(await p.textContent("#addStatus")),"Gemini: o motivo exato do Google aparece na tela",await p.textContent("#addStatus"));
    /* Cadastro com o Gemini: IA que não responde não trava a tela (limite de tempo), e depois "Identificar com a IA" completa */
    await p.evaluate(()=>{const o=IA.json;window.__jsonOrig=o;IA.json=(pr,op)=>o(pr,{...op,limiteMs:1500})});
    filaGem=[{atraso:4000,resp:[]}];
    await p.click('nav button[data-tab="pecas"]');const nAntes=await p.evaluate(()=>state.pieces.length);
    await p.setInputFiles("#fileIn",[{name:"g1.png",mimeType:"image/png",buffer:png([10,120,60])}]);
    await p.waitForFunction(n=>state.pieces.length===n+1&&/adicionada/.test(document.querySelector("#addStatus").textContent),nAntes,{timeout:15000});
    confere(/demorou demais/.test(await p.textContent("#addStatus"))&&/Identificar com a IA/.test(await p.textContent("#addStatus")),"Gemini: IA sem resposta não trava o cadastro (peça salva em Outros, com aviso)",await p.textContent("#addStatus"));
    await p.evaluate(()=>{IA.json=window.__jsonOrig});
    const gC=enviadosGem.length;
    filaGem=[[{categoria:"J",nome:"Saia jeans",cor:"azul",tecido:"jeans",estampa:"lisa",detalhe:"botões frontais",formalidade:2,estacao:"todas"}]];
    await p.click("#selMenu summary");await p.click("#selIdent");
    await p.waitForFunction(()=>/identificada/.test(document.querySelector("#addStatus").textContent),null,{timeout:15000});
    /* A mensagem sai logo depois de gravar; a lista da tela chega em seguida (leitura do banco) */
    const saia=()=>state.pieces.some(x=>x.nome==="Saia jeans"&&x.cat==="J"&&/^J\d+/.test(x.code));
    await p.waitForFunction(saia,null,{timeout:5000}).catch(()=>{});
    confere(await p.evaluate(saia),"Identificar com a IA: a peça sem dados vira saia, com código J");
    confere(enviadosGem[gC]&&enviadosGem[gC].corpo.generationConfig.thinkingConfig&&enviadosGem[gC].corpo.generationConfig.thinkingConfig.thinkingLevel==="low","Gemini: identificação com raciocínio leve (mais rápida)");
    const lookF={principal:{pecas:["V1","S2","L1","A1","A3"],porque:"Destaque no brinco."},alternativa:{pecas:["C1","J1","S2","L1","A1","A5"],porque:"Blusa para dentro."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]};
    filaGem=[{status:429,json:{error:{code:429,status:"RESOURCE_EXHAUSTED",message:"quota",details:[{"@type":"type.googleapis.com/google.rpc.RetryInfo",retryDelay:"1s"}]}}},lookF];
    let g0=enviadosGem.length;r=await montar(p,{pedido:"trabalho"});
    confere(cods(r.principal).slice().sort().join()==="A1,A3,L1,S2,V1","Gemini: look da resposta (texto do raciocínio ignorado)",cods(r.principal).join());
    confere(enviadosGem.length-g0===2,"Gemini: limite de um modelo → tenta o modelo seguinte");
    const eg=enviadosGem[enviadosGem.length-1];
    confere(eg.corpo.generationConfig.responseMimeType==="application/json"&&!/key=/.test(eg.url)&&/gemini-[\w.\-]+-flash(-lite)?:generateContent/.test(eg.url),"Gemini: pedido em JSON, chave só no cabeçalho");
    confere(enviadosGem[g0].modelo==="gemini-3.5-flash-lite"&&await p.evaluate(async()=>await Dados.config.get("gemini_modelo"))!=="gemini-3.5-flash-lite","Gemini: look (só texto) vai primeiro ao Flash-Lite, mais rápido, sem trocar o modelo das fotos",enviadosGem[g0].modelo);
    confere(/de uma mulher/.test(JSON.stringify(eg.corpo))&&!/AIza/.test(JSON.stringify(eg.corpo)),"Gemini: mesmo pedido no feminino, sem a chave no corpo");
    confere(((eg.corpo.generationConfig||{}).thinkingConfig||{}).thinkingLevel==="medium","Gemini: look de trabalho com raciocínio médio (mais rápido que o máximo)");
    const dg=await p.evaluate(()=>state.diagnostico.lista[state.diagnostico.lista.length-1]);
    confere(dg.tentativas.some(t=>/^gemini gemini-[\w.\-]+$/.test(t.ia||"")),"diagnóstico: registra a IA e o modelo que responderam",JSON.stringify(dg.tentativas));
    await p.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:"http://127.0.0.1:8766"});
    await p.click("#cfgBtn");await p.click("#cfg-diag-copiar");await p.waitForTimeout(200);
    const cop=await p.evaluate(()=>navigator.clipboard.readText()).catch(()=>"");
    confere(/copiado/.test(await p.textContent("#cfg-diag-n"))&&cop.split("\n").length>=1&&JSON.parse(cop.split("\n")[0]).em===dg.em,"diagnóstico: Copiar põe o texto na área de transferência, a montagem mais recente primeiro",await p.textContent("#cfg-diag-n"));
    await p.click("#cfgClose");
    filaGem=[{status:429,json:{error:{code:429,status:"RESOURCE_EXHAUSTED",message:"daily quota"}}}];
    r=await montar(p,{pedido:"passeio"});
    confere(/Limite gratuito do Gemini/.test(await p.textContent("#lookStatus"))&&await p.evaluate(()=>[...document.querySelectorAll("#lookStatus button")].some(b=>/regras/.test(b.textContent))),"Gemini: limite do dia avisa e oferece regras");
    await p.evaluate(()=>{GEMINI_PAUSA=0});
    const nLotes=Math.ceil((await p.evaluate(()=>state.pieces.filter(x=>!x.indisponivel).length))/8);
    filaGem=[{tendencias:"Alfaiataria fluida.",datadas:"skinny"},...Array(nLotes).fill(0).map(()=>({pecas:[{code:"P2",motivo:"modelagem datada"}]}))];
    g0=enviadosGem.length;
    await abreRevisao(p);await p.click("#pf-tend-btn");
    await p.waitForFunction(()=>!document.querySelector("#pf-tend-prev").classList.contains("hidden"),null,{timeout:20000});
    confere(/Gemini gratuito não pesquisa/.test(await p.textContent("#pf-tend-prev"))&&enviadosGem.length-g0===1+nLotes&&enviadosGem.slice(g0+1).every(x=>x.corpo.contents[0].parts.some(q=>q.inline_data)),"Gemini: tendências sem pesquisa, peças revistas pelas fotos");
    /* Outras IAs no formato da OpenAI */
    log.push("Outras IAs (ChatGPT, Mistral)");
    const statusCfg=()=>p.textContent("#cfg-key-status");
    const esperaCfg=re=>p.waitForFunction(r=>new RegExp(r).test(document.querySelector("#cfg-key-status").textContent),re.source,{timeout:15000});
    await p.click("#cfgBtn");await p.check('input[name="cfg-prov"][value="openai"]');await p.waitForTimeout(200);
    confere(!(await p.evaluate(()=>IA.ativa()))&&!(await p.isHidden("#cfg-aviso-outra"))&&/OpenAI/.test(await p.textContent("#cfg-aviso-outra"))&&await p.isHidden("#cfg-aviso-gemini")&&!(await p.isHidden("#cfg-modelo-box")),"ChatGPT escolhido: sem chave, aviso do envio à OpenAI e campo Modelo");
    await p.fill("#cfg-key","sk-ant-api03-"+"x".repeat(40));await p.click("#cfg-key-salvar");await p.waitForTimeout(100);
    confere(/OpenAI \(começa com sk-\)/.test(await statusCfg()),"ChatGPT: chave da Anthropic é recusada antes do teste",await statusCfg());
    await p.fill("#cfg-key","sk-proj-"+"Errada_x".repeat(5));await p.click("#cfg-key-salvar");await esperaCfg(/Nada foi salvo/);
    confere(/chave do ChatGPT foi recusada/.test(await statusCfg())&&!/Errada_x/.test(await statusCfg())&&!(await p.evaluate(()=>IA.ativa())),"ChatGPT: chave recusada não é salva e a mensagem não mostra a chave",await statusCfg());
    await p.fill("#cfg-key",CHAVES_OAI["api.openai.com"]);await p.click("#cfg-key-salvar");await esperaCfg(/salva neste aparelho/);
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="openai"&&IA.modelo()==="gpt-6.2-terra")&&/gpt-6\.2-terra respondeu/.test(await statusCfg()),"ChatGPT: chave salva e modelo escolhido pela lista da conta (o mais novo da linha intermediária)",await statusCfg());
    const listaO=await p.evaluate(()=>[...document.querySelectorAll("#cfg-modelo-lista option")].map(o=>o.value));
    confere(listaO.includes("gpt-6.2-sol")&&!listaO.some(x=>/whisper|image|-pro/.test(x)),"ChatGPT: sugestões do campo Modelo sem modelos de áudio, imagem ou pro",listaO.join());
    await p.click("#cfgClose");await limparHistorico(p);
    let o0=enviadosOai.length;filaOai=[lookF];r=await montar(p,{pedido:"trabalho"});
    const eo=enviadosOai[o0]||{corpo:{}};
    confere(cods(r.principal).slice().sort().join()==="A1,A3,L1,S2,V1","ChatGPT: look da resposta",cods(r.principal).join());
    confere(eo.host==="api.openai.com"&&eo.corpo.model==="gpt-6.2-terra"&&eo.corpo.response_format&&eo.corpo.response_format.type==="json_object"&&eo.corpo.max_completion_tokens>0&&!JSON.stringify(eo.corpo).includes(CHAVES_OAI["api.openai.com"]),"ChatGPT: pedido em JSON, no modelo escolhido, sem a chave no corpo");
    confere(/de uma mulher/.test(JSON.stringify(eo.corpo)),"ChatGPT: mesmo pedido no feminino");
    /* Cadastro pelas fotos: fotos como data:image, pedido de array sem o modo JSON, e o array embrulhado num objeto é aceito */
    oaiSemJson=true;filaOai=[{pecas:[{categoria:"L",nome:"Bolsa tiracolo",cor:"caramelo",tecido:"couro",estampa:"lisa",detalhe:"fivela dourada",formalidade:3,estacao:"todas",girar:0}]}];
    await p.click('nav button[data-tab="pecas"]');let nO=await p.evaluate(()=>state.pieces.length);o0=enviadosOai.length;
    await p.setInputFiles("#fileIn",[{name:"o1.png",mimeType:"image/png",buffer:png([200,120,40])}]);
    await p.waitForFunction(n=>state.pieces.length===n+1&&/adicionada/.test(document.querySelector("#addStatus").textContent),nO,{timeout:15000});
    await p.waitForFunction(()=>state.pieces.some(x=>x.nome==="Bolsa tiracolo"),null,{timeout:5000}).catch(()=>{});
    const eo2=enviadosOai[o0]||{corpo:{messages:[]}};const partesO=(eo2.corpo.messages.find(m=>m.role==="user")||{content:[]}).content;
    confere(await p.evaluate(()=>state.pieces.some(x=>x.nome==="Bolsa tiracolo"&&x.cat==="L"))&&!eo2.corpo.response_format&&partesO.some(q=>q.type==="image_url"&&/^data:image\/(jpeg|png|webp);base64,/.test(q.image_url.url)),"ChatGPT: cadastro pelas fotos (foto como imagem, array aceito mesmo embrulhado)");
    /* Texto antes da lista (desde 18/12/2026): "Aqui está o JSON: [...]" também é lido, e a peça não vai para Outros */
    filaOai=["Claro! Aqui está o JSON pedido:\n[{\"categoria\":\"S\",\"nome\":\"Mocassim de couro\",\"cor\":\"marrom\",\"tecido\":\"couro\",\"estampa\":\"lisa\",\"detalhe\":\"\",\"formalidade\":3,\"estacao\":\"todas\",\"girar\":0}]\nSe precisar, ajusto."];
    nO=await p.evaluate(()=>state.pieces.length);
    await p.setInputFiles("#fileIn",[{name:"o2.png",mimeType:"image/png",buffer:png([120,70,40])}]);
    await p.waitForFunction(n=>state.pieces.length===n+1&&/adicionada/.test(document.querySelector("#addStatus").textContent),nO,{timeout:15000}).catch(()=>{});
    confere(await p.evaluate(()=>state.pieces.some(x=>x.nome==="Mocassim de couro"&&x.cat==="S")),"ChatGPT: cadastro lê a lista mesmo com texto antes e depois");
    /* Modelo que recusa o modo JSON: o app tira o ajuste e refaz */
    filaOai=[lookF];o0=enviadosOai.length;r=await montar(p,{pedido:"passeio"});
    confere(enviadosOai.length-o0===2&&!enviadosOai[o0+1].corpo.response_format&&cods(r.principal).length>0,"ChatGPT: modelo sem modo JSON → refaz sem ele");
    oaiSemJson=false;
    /* Sem crédito e modelo fora da conta: mensagens próprias */
    filaOai=[{status:429,json:{error:{message:"You exceeded your current quota, please check your plan and billing details.",type:"insufficient_quota",code:"insufficient_quota"}}}];
    await montar(p,{pedido:"jantar"});
    confere(/sem crédito/.test(await p.textContent("#lookStatus"))&&await p.evaluate(()=>[...document.querySelectorAll("#lookStatus button")].some(b=>/regras/.test(b.textContent))),"ChatGPT: sem crédito avisa e oferece regras",await p.textContent("#lookStatus"));
    oaiRecusa=new Set(["gpt-6.2-terra"]);await montar(p,{pedido:"jantar"});
    confere(/gpt-6\.2-terra não está disponível/.test(await p.textContent("#lookStatus")),"ChatGPT: modelo fora da conta explica como escolher outro",await p.textContent("#lookStatus"));
    oaiRecusa=new Set();
    /* Tendências: sem pesquisa na web, com aviso */
    filaOai=[{tendencias:"Alfaiataria fluida.",datadas:"skinny"},...Array(nLotes).fill(0).map(()=>({pecas:[]}))];
    await abreRevisao(p);await p.click("#pf-tend-btn");
    await p.waitForFunction(()=>!document.querySelector("#pf-tend-prev").classList.contains("hidden"),null,{timeout:20000});
    confere(/ChatGPT não pesquisa na web/.test(await p.textContent("#pf-tend-prev")),"ChatGPT: tendências sem pesquisa, com aviso");
    await p.click("#pf-tend-prev button.ghost");
    /* Mistral: só modelos que leem fotos; trocar só o modelo, com a chave já salva */
    await p.click("#cfgBtn");await p.check('input[name="cfg-prov"][value="mistral"]');await p.waitForTimeout(200);
    await p.fill("#cfg-key",CHAVES_OAI["api.mistral.ai"]);await p.click("#cfg-key-salvar");await esperaCfg(/salva neste aparelho/);
    confere(await p.evaluate(()=>IA.provedor()==="mistral"&&IA.modelo()==="mistral-medium-latest"),"Mistral: escolhe o modelo preferido entre os que leem fotos",await p.evaluate(()=>IA.modelo()));
    confere(!(await p.evaluate(()=>[...document.querySelectorAll("#cfg-modelo-lista option")].some(o=>o.value==="codestral-latest"))),"Mistral: modelo sem visão fora das sugestões");
    await p.fill("#cfg-modelo","mistral-small-latest");await p.click("#cfg-key-salvar");await esperaCfg(/Modelo mistral-small-latest salvo/);
    confere(await p.evaluate(()=>IA.modelo()==="mistral-small-latest"),"Mistral: com a chave salva, Salvar troca só o modelo");
    await p.check('input[name="cfg-prov"][value="openai"]');await p.waitForTimeout(200);
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="openai"&&IA.modelo()==="gpt-6.2-terra")&&await p.inputValue("#cfg-modelo")==="gpt-6.2-terra","voltar ao ChatGPT: chave e modelo de cada IA guardados à parte");
    await p.check('input[name="cfg-prov"][value="anthropic"]');await p.waitForTimeout(200);
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="anthropic"),"voltar ao Claude: a chave do Claude continua guardada");
    await p.check('input[name="cfg-prov"][value="gemini"]');await p.waitForTimeout(200);
    confere(await p.evaluate(()=>IA.ativa()&&IA.provedor()==="gemini"),"e a do Gemini também");
    /* IA reserva: Groq responde quando o Gemini está sobrecarregado */
    log.push("IA reserva (Gemini sobrecarregado → Groq)");
    await p.check('input[name="cfg-prov"][value="groq"]');await p.waitForTimeout(200);
    confere(await p.isHidden("#cfg-reserva-box")===false&&!(await p.evaluate(()=>[...document.querySelectorAll("#cfg-reserva option")].some(o=>o.value==="groq"))),"reserva: a IA principal não aparece como reserva dela mesma");
    await p.fill("#cfg-key",CHAVES_OAI["api.groq.com"]);await p.click("#cfg-key-salvar");await esperaCfg(/salva neste aparelho/);
    confere(await p.evaluate(()=>IA.provedor()==="groq"&&IA.modelo()==="qwen/qwen3.6-27b"),"Groq: escolhe o Qwen3.6, que lê fotos",await p.evaluate(()=>IA.modelo()));
    await p.check('input[name="cfg-prov"][value="gemini"]');await p.waitForTimeout(200);
    const opR=await p.evaluate(()=>[...document.querySelectorAll("#cfg-reserva option")].map(o=>o.value));
    confere(opR.includes("groq")&&opR.includes("mistral")&&!opR.includes("gemini")&&!opR.includes("anthropic"),"reserva: lista só as IAs no formato da OpenAI com chave salva",opR.join());
    await p.selectOption("#cfg-reserva","groq");await p.waitForTimeout(200);
    confere(await p.evaluate(async()=>IA.reservaAtual()==="groq"&&await Dados.config.get("ia_reserva")==="groq")&&/Groq/.test(await p.textContent("#cfg-reserva-nota")),"reserva: Groq escolhida e guardada, com o aviso do envio");
    await p.click("#cfgClose");await limparHistorico(p);
    const sob503={status:503,json:{error:{code:503,status:"UNAVAILABLE",message:"The model is overloaded. Please try again later."}}};
    filaGem=[sob503,sob503];filaOai=[lookF];g0=enviadosGem.length;o0=enviadosOai.length;
    r=await montar(p,{pedido:"trabalho"});
    confere(cods(r.principal).slice().sort().join()==="A1,A3,L1,S2,V1"&&enviadosGem.length-g0===2&&enviadosOai.length-o0===1&&enviadosOai[o0].host==="api.groq.com"&&enviadosOai[o0].corpo.model==="qwen/qwen3.6-27b","reserva: Gemini sobrecarregado (2 tentativas, a 2ª num Flash-Lite) → Groq responde",`gem ${enviadosGem.length-g0} oai ${enviadosOai.length-o0}`);
    confere(enviadosGem[g0+1]&&/flash-lite/.test(enviadosGem[g0+1].modelo)&&enviadosGem[g0+1].modelo!==enviadosGem[g0].modelo,"Gemini: a 2ª tentativa na sobrecarga vai a outro Flash-Lite",enviadosGem.slice(g0).map(x=>x.modelo).join());
    confere(/IA reserva \(Groq\)/.test(await p.textContent("#globalNotice"))&&!(await p.isHidden("#globalNotice")),"reserva: aviso de quem respondeu",await p.textContent("#globalNotice"));
    const dgR=await p.evaluate(()=>state.diagnostico.lista[state.diagnostico.lista.length-1]);
    confere(dgR.tentativas.some(t=>t.ok&&/reserva Groq/.test(t.ia||"")),"diagnóstico: registra que a reserva respondeu",JSON.stringify(dgR.tentativas));
    filaGem=[sob503,lookF];g0=enviadosGem.length;o0=enviadosOai.length;r=await montar(p,{pedido:"passeio"});
    confere(cods(r.principal).length>0&&enviadosGem.length-g0===2&&enviadosOai.length===o0&&await p.isHidden("#globalNotice"),"Gemini: sobrecarga que passa na 2ª tentativa não chama a reserva e o aviso some");
    filaGem=[sob503,sob503];filaOai=[{status:503,json:{error:{message:"over capacity"}}}];g0=enviadosGem.length;o0=enviadosOai.length;
    r=await montar(p,{pedido:"jantar"});
    confere(enviadosGem.length-g0===2&&enviadosOai.length-o0===1&&(r.avisos||[]).some(a=>/IA principal e a IA reserva não responderam/.test(a))&&cods(r.principal).length>0,"reserva também falha: look pelas regras, sem novas tentativas",`gem ${enviadosGem.length-g0} oai ${enviadosOai.length-o0} ${JSON.stringify(r.avisos)}`);
    await p.click("#cfgBtn");await p.selectOption("#cfg-reserva","");await p.waitForTimeout(200);
    confere(await p.evaluate(async()=>IA.reservaAtual()===""&&await Dados.config.get("ia_reserva")==null),"reserva: Nenhuma desliga");
    await p.click("#cfgClose");
    await ctx.close();

    /* ---------- 5. Backup em partes ---------- */
    log.push("Backup em partes");
    ctx=await nav.newContext({serviceWorkers:"block"});await prepararRotas(ctx,externos);p=await novaPagina(ctx);
    await p.goto(URL_APP);await esperaPronto(p);
    const partes=backupEmPartes(3).map((b,i)=>arquivo(`guarda-roupas-backup-parte${i+1}.json`,b));
    await restaurarArquivos(p,partes);await p.waitForFunction(()=>state.pieces.length===28);
    await p.click('nav button[data-tab="pecas"]');await p.waitForTimeout(500);
    confere(await p.evaluate(()=>[...document.querySelectorAll("#pecasGrid img")].filter(i=>i.complete&&i.naturalWidth>0).length)===28,"partes: 28 peças com fotos");
    /* Arquivo inválido é recusado com mensagem */
    await p.click('nav button[data-tab="perfil"]');await p.setInputFiles("#bk-file",[arquivo("outro-backup.json",{app:"outro",versao:1,docs:[]})]);await p.waitForTimeout(300);
    confere(/não é um backup válido/.test(await p.textContent("#bk-status")),"backup de outro app é recusado");
    await p.setInputFiles("#bk-file",[arquivo("proto-backup.json",'{"app":"guarda-roupas","versao":1,"exportadoEm":"x","docs":[{"id":"perfil","data":{"kind":"perfil","__proto__":{"x":1}}}]}')]);await p.waitForTimeout(300);
    confere(await p.evaluate(()=>({}).x===undefined),"__proto__ no backup não contamina objetos");
    /* Código repetido na restauração (desde 18/12/2026): a peça do backup ganha código novo, e o look do backup acompanha */
    await p.setInputFiles("#bk-file",[arquivo("colisao.json",{app:"guarda-roupas",versao:1,exportadoEm:"2026-12-10T10:00:00.000Z",docs:[
      {id:"peca_outra_c1",data:{kind:"peca",code:"C1",cat:"C",nome:"Camisa de outro aparelho",cor:"verde",tecido:"algodão",estampa:"lisa",detalhe:"",obs:"",formalidade:3,estacao:"todas",tribunal:false,indisponivel:false,terno:"",criadoEm:"2026-12-01T10:00:00.000Z"}},
      {id:"look_outro",data:{kind:"look",pecas:["C1","P1","S1"],ocasiao:"passeio",porque:"",criadoEm:"2026-12-01T10:00:00.000Z",usadoEm:"2026-12-01",favorito:false}}],fotos:{}})]);
    await p.waitForSelector("#bk-status button.btn:not(.ghost)");await p.click("#bk-status button.btn:not(.ghost)");
    await p.waitForFunction(()=>state.pieces.some(x=>x._id==="peca_outra_c1")&&state.looks.some(l=>l._id==="look_outro"),null,{timeout:10000});
    const col=await p.evaluate(()=>{const nova=state.pieces.find(x=>x._id==="peca_outra_c1");const lk=state.looks.find(l=>l._id==="look_outro");return {cod:nova.code,pecas:lk.pecas,c1:byCode("C1")._id}});
    confere(col.cod!=="C1"&&col.pecas.includes(col.cod)&&!col.pecas.includes("C1")&&col.c1!=="peca_outra_c1","restauração: código repetido muda, e o look do backup passa a citar o código novo",JSON.stringify(col));
    await ctx.close();

    /* ---------- 5b. Excluir peças repetidas ---------- */
    log.push("Peças repetidas");
    ctx=await nav.newContext({serviceWorkers:"block"});await prepararRotas(ctx,externos);p=await novaPagina(ctx);
    await p.goto(URL_APP);await esperaPronto(p);
    const sepa=await p.evaluate(async()=>{
      /* Fotos desenhadas (não lisas), num fundo de madeira: A; a mesma A gravada de novo em JPEG e girada 90°; B, outra camisa escura parecida */
      const camisa=(x,{dx=0,larg=150,manga=60,gola="#ddd"})=>{x.fillStyle="#a0724a";x.fillRect(0,0,300,400);x.fillStyle="#8a5f3a";for(let i=0;i<400;i+=23)x.fillRect(0,i,300,4);
        x.fillStyle="#1d2433";x.fillRect(75+dx,90,larg,270);x.beginPath();x.moveTo(75+dx,90);x.lineTo(75+dx-manga,200);x.lineTo(75+dx-manga+25,210);x.lineTo(75+dx,140);x.fill();
        x.beginPath();x.moveTo(75+dx+larg,90);x.lineTo(75+dx+larg+manga,200);x.lineTo(75+dx+larg+manga-25,210);x.lineTo(75+dx+larg,140);x.fill();
        x.fillStyle=gola;x.fillRect(130+dx,85,larg-110,22)};
      const foto=async(op,{girar=false,q=.9}={})=>{const c=document.createElement("canvas");c.width=300;c.height=400;camisa(c.getContext("2d"),op);let out=c;
        if(girar){out=document.createElement("canvas");out.width=400;out.height=300;const y=out.getContext("2d");y.translate(400,0);y.rotate(Math.PI/2);y.drawImage(c,0,0)}
        return await new Promise(r=>out.toBlob(r,"image/jpeg",q))};
      const fA=await foto({}),fA2=await foto({},{girar:true,q:.6}),fB=await foto({dx:-15,larg:180,manga:45,gola:"#1d2433"}),fC=await foto({dx:10,larg:140,manga:55});
      const up=async b=>(await Dados.fotos.upload(b)).id;const iA=await up(fA),iA2=await up(fA2),iB=await up(fB);
      const peca=(id,code,nome,assetId,cat="C",extra={})=>state.col.doc(id).set({kind:"peca",code,cat,assetId,nome,cor:"marinho",tecido:"algodão",estampa:"lisa",detalhe:"",formalidade:3,estacao:"todas",indisponivel:false,criadoEm:"2026-01-0"+code.slice(-1)+"T10:00:00Z",...extra});
      await peca("peca_"+iA,"C01","Camisa marinho",iA);await peca("peca_"+iA2,"C02","",iA2);await peca("peca_"+iB,"C03","Camisa escura",iB);
      await peca("peca_sem1","P01","Calça teste",null,"P");await peca("peca_sem2","P02","Calça teste",null,"P");
      await state.col.doc("look_C02-P02").set({kind:"look",pecas:["C02","P02"],porque:"",ocasiao:"",favorito:false,usadoEm:null,usos:[],criadoEm:"2026-01-05T10:00:00Z"});
      const mA=await miniFoto(fA),mA3=await miniFoto(await foto({},{q:.5}));
      return {igual:mesmaFoto(mA,await miniFoto(fA2))&&mesmaFoto(mA,mA3),difB:!mesmaFoto(mA,await miniFoto(fB)),difC:!mesmaFoto(mA,await miniFoto(fC))};
    });
    confere(sepa.igual&&sepa.difB&&sepa.difC,"repetidas: a mesma foto (regravada ou girada) é igual; camisas parecidas no mesmo fundo, não",JSON.stringify(sepa));
    await p.waitForFunction(()=>state.pieces.length===5&&state.looks.length===1);
    await p.click('nav button[data-tab="pecas"]');await p.click("#selMenu summary");await p.click("#selDup");
    await p.waitForSelector("#delBar:not(.hidden)",{timeout:15000});
    const sel=await p.evaluate(()=>state.pieces.filter(x=>state.selDel.has(x._id)).map(x=>x.code).sort().join());
    confere(sel==="C02,P01","repetidas: sai a cópia sem nome (foto regravada e girada) e, sem foto, a que não está em look",sel);
    confere(await p.locator("#pecasGrid .tile").count()===4,"repetidas: mostra só as peças repetidas (a camisa parecida não aparece)");
    confere(/C02 \(igual à C01\)/.test(await p.textContent("#delInfo")),"repetidas: diz qual fica",await p.textContent("#delInfo"));
    await p.click("#delGo");await p.click("#delGo");
    await p.waitForFunction(()=>state.pieces.length===3,null,{timeout:10000});
    await p.waitForFunction(()=>state.looks.length===1&&state.looks[0]._id==="look_C01-P02",null,{timeout:5000}).catch(()=>{});
    confere(await p.evaluate(()=>state.looks.map(l=>l._id).join())==="look_C01-P02","repetidas: o look passa a usar a peça que ficou",await p.evaluate(()=>state.looks.map(l=>l._id).join()));
    confere(/passam a usar a peça que ficou/.test(await p.textContent("#addStatus")),"repetidas: aviso da troca nos looks");
    await p.click("#selMenu summary");await p.click("#selDup");
    await p.waitForFunction(()=>/Nenhuma peça repetida/.test(document.querySelector("#addStatus").textContent),null,{timeout:10000});
    confere(true,"repetidas: depois de excluir, nenhuma repetida");
    await ctx.close();

    /* ---------- 6. Offline e service worker ---------- */
    log.push("Offline e service worker");
    ctx=await nav.newContext();await prepararRotas(ctx,externos);p=await novaPagina(ctx);
    await p.goto(URL_APP);await esperaPronto(p);
    await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload();await esperaPronto(p);
    confere(await p.evaluate(()=>!!navigator.serviceWorker.controller),"service worker ativo");
    const cache1=await p.evaluate(()=>caches.keys());
    confere(cache1.length===1&&/^personal-stylist-/.test(cache1[0]),"um cache, com a versão no nome",cache1.join());
    await restaurarArquivos(p,[arquivo("guarda-roupas-backup-off.json",backup())]);await p.waitForFunction(()=>state.pieces.length===28);
    await ctx.setOffline(true);await p.reload();await esperaPronto(p);await p.waitForFunction(()=>state.pieces.length===28);
    confere(true,"app abre sem internet");
    await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/prev/.test(k))localStorage.removeItem(k)});
    await p.evaluate(()=>state.col.doc("prev_cache").delete().catch(()=>{}));
    r=await montar(p,{pedido:"trabalho"});
    confere(!!r&&temCat(r.principal,"C"),"offline: look por regras");
    confere(/conex/i.test(String(r.prevErro)+" "+(await p.textContent("#lookOut"))),"offline: avisa que a previsão não veio por falta de conexão",String(r.prevErro));
    await ctx.setOffline(false);
    /* versão nova: o cache antigo é apagado e a página nova é servida */
    swAlterado=s=>s.replace(/const VERSAO="[^"]+"/,'const VERSAO="9999.01.01-1"');
    await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
    await p.waitForFunction(async()=>{const k=await caches.keys();return k.length===1&&k[0]==="personal-stylist-9999.01.01-1"},null,{timeout:15000,polling:300});
    confere(true,"versão nova: cache antigo apagado");
    confere(await p.waitForFunction(()=>/versão nova/i.test(document.querySelector("#globalNotice").textContent),null,{timeout:8000}).then(()=>true,()=>false),"aviso de versão nova com Recarregar");
    swAlterado=null;await ctx.close();

    confere(externos.length===0,"nenhum endereço externo fora da lista",externos.slice(0,5).join(" "));
    confere(erros.length===0,"sem erros de JavaScript",erros.slice(0,5).join(" | "));
  }catch(e){falhas++;log.push("  ERRO  "+(e&&e.stack||e))}
  finally{await nav.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true})}
  console.log(log.join("\n"));console.log(`\n${ok} ok, ${falhas} falha(s)`);process.exit(falhas?1:0);
})();
