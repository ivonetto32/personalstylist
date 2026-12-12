/* Teste comparativo do artifact Guarda-roupas: roda o mesmo roteiro em dois arquivos e grava o que aconteceu.
   Uso: node tests/artifact-comparativo.js arquivo.html saida.json (o HTML do artifact baixado do Claude; nada dele fica no repositório).
   Rode no original e no alterado e compare as duas saídas (por exemplo com cmp): têm de ser iguais. Banco, fotos, IA e conectores do Claude são simulados; dados fictícios. */
"use strict";
const {chromium}=require("playwright");const http=require("http"),fs=require("fs"),path=require("path");
const {png,PECAS}=require("./dados-ficticios");
const ARQ=path.resolve(process.argv[2]),SAIDA=process.argv[3];
const srv=http.createServer((q,r)=>{if(q.url.startsWith("/_blob/")){r.writeHead(200,{"content-type":"image/png"});return r.end(png([120,160,210]))}
  r.writeHead(200,{"content-type":"text/html"});r.end(fs.readFileSync(ARQ))});
const pecas=PECAS.map(([code,nome,cor,tecido,formalidade,estacao,tribunal,obs,terno,ternoSep])=>({kind:"peca",code,cat:code[0],nome,cor,tecido,estampa:"lisa",detalhe:"",formalidade,estacao,tribunal,obs,terno,ternoSep:!!ternoSep,indisponivel:false,assetId:"f_"+code,criadoEm:"2026-01-01T00:00:00.000Z"}));
/* Simula window.claude.use: db, assets, sample, user, mcp, permissions, downloads */
function simulador(cfg){
  const docs=new Map(cfg.docs);const ouv=new Set();window.__log=[];window.__fila=[];window.__mcp=cfg.mcp||{};
  const copia=v=>v==null?v:JSON.parse(JSON.stringify(v));
  const snap=()=>({metadata:{fromCache:false},docs:[...docs].map(([id,v])=>({id,exists:true,data:()=>copia(v)}))});
  const avisar=()=>setTimeout(()=>ouv.forEach(o=>o.ok(snap())),0);
  window.__falhaSet=new Set();/* ids cuja gravação falha (aparelho sem espaço, por exemplo) */
  const col={doc:id=>({get:async()=>({id,exists:docs.has(id),data:()=>copia(docs.get(id))}),set:async v=>{if(window.__falhaSet.has(id))throw new Error("sem espaço");docs.set(id,copia(v));avisar()},delete:async()=>{docs.delete(id);avisar()}}),
    get:async()=>snap(),onSnapshot:(ok,erro)=>{const o={ok,erro};ouv.add(o);avisar();return ()=>ouv.delete(o)}};
  window.__docs=()=>Object.fromEntries([...docs].map(([k,v])=>[k,copia(v)]));
  const sample=cfg.semIA?null:{limits:async()=>({images:{maxCount:5}}),json:async(prompt,opts)=>{window.__log.push({ia:String(prompt),opts:copia(opts)});const x=window.__fila.shift();if(x===undefined)throw {code:"invalid_json",text:"",message:"fila vazia"};if(x&&x.__erro)throw x.__erro;return copia(x)}};
  const mcp={callTool:async(server,tool,input)=>{window.__log.push({mcp:server,tool});const f=window.__mcp[server];if(!f)throw {code:"timeout"};const x=f.shift();if(x&&x.__erro)throw x.__erro;return {payload:x}}};
  const svc={db:{collection:()=>col},assets:{upload:async()=>({id:"f_novo"+Math.random()}),delete:async()=>{}},sample,user:{id:async()=>"u1"},mcp,permissions:{state:async()=>"granted"},downloads:null};
  window.claude={use:async n=>svc[n]??null};
  /* Sorteio e relógio fixos, para os dois arquivos fazerem igual */
  let s=7;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};
}
const hoje=(o=0)=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const limpa=x=>JSON.parse(JSON.stringify(x).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g,"<hora>").replace(/"(\w*ms)":\d+/g,"\"$1\":0"));
(async()=>{
  await new Promise(r=>srv.listen(8790,"127.0.0.1",r));
  const browser=await chromium.launch();const res={};
  async function abrir(nome,cfg){const ctx=await browser.newContext();const p=await ctx.newPage();const erros=[];
    p.on("pageerror",e=>erros.push(String(e.message)));p.on("console",m=>{if(m.type()==="error")erros.push(m.text())});
    await p.addInitScript(simulador,{docs:[...pecas.map(x=>["peca_"+x.code,x]),["perfil",{kind:"perfil",cidade:"Cidade Exemplo"}]],...cfg});
    await p.goto("http://127.0.0.1:8790/index.html");await p.waitForFunction(()=>window.state&&state.pieces&&state.pieces.length>0,null,{timeout:10000}).catch(()=>{});
    res[nome]={erros};return {p,ctx,erros,r:res[nome]}}
  const fim=async(x)=>{x.r.log=limpa(await x.p.evaluate(()=>window.__log));x.r.docs=limpa(await x.p.evaluate(()=>window.__docs()));await x.ctx.close()};
  const espera=(p,sel,re)=>p.waitForFunction(([s,r])=>new RegExp(r).test(document.querySelector(s).textContent),[sel,re.source],{timeout:15000}).catch(()=>{});
  /* Espera a tela parar: nada novo no registro nem no texto por 1,5 s (até 25 s) */
  const ocioso=async p=>{let a="",n=0;for(let i=0;i<100&&n<6;i++){const b=await p.evaluate(()=>window.__log.length+"|"+document.body.innerText.length+"|"+[...document.querySelectorAll(".status")].map(e=>e.textContent).join("|"));if(b===a)n++;else{n=0;a=b}await p.waitForTimeout(250)}};
  const tela=async(p,sel)=>(await p.textContent(sel)).replace(/\s+/g," ").trim();
  const plano=(a,b)=>({pecas:[...a,...b],dias:[{titulo:"Dia 1 — reunião",tipo:"terno",pecas:a,porque:"Paletó fechado."},{titulo:"Dia 2 — trabalho",tipo:"trabalho",pecas:b,porque:"Camisa para dentro."}],dicas:"Vá de blazer."});

  /* 1. Abre e mostra as peças */
  {const x=await abrir("abre",{});x.r.tiles=await x.p.locator("#pecasGrid .tile").count();x.r.aviso=await tela(x.p,"#globalNotice").catch(()=>"");await fim(x)}
  /* 2. Mala com temperatura informada: a 1ª resposta quebra a regra do terno (sem gravata/blazer), a 2ª vem certa; depois ajustar e rever */
  {const x=await abrir("mala",{});const p=x.p;
    await p.evaluate(f=>{window.__fila=f},[plano(["C1","P3","S1"],["C2","P1","S1"]),plano(["K2","P2","C1","S1","A1"],["K1","C2","P1","S1","A1"]),
      {pecas:["K2","P2","C1","S1","A1","K1","C2","P1"],dias:[{titulo:"Dia 1",tipo:"terno",pecas:["K2","P2","C1","S1","A1"],porque:"x"},{titulo:"Dia 2",tipo:"trabalho",pecas:["K1","C2","P1","S1"],porque:"y"}],dicas:"",faltas:"",excluir:["C3"],incluir:["C2"]},
      {pecas:[],dias:[{titulo:"Dia 1",tipo:"terno",pecas:["K2","P2","C1","S1","A1"],porque:"x"},{titulo:"Dia 2",tipo:"trabalho",pecas:["K1","C2","P1","S1"],porque:"y"}],dicas:"",faltas:""}]);
    await p.click('nav button[data-tab="viagem"]').catch(()=>{});
    await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","2");await p.fill("#vg-temp","24 graus");await p.selectOption("#vg-tipo","trab_reun");await p.fill("#vg-prog","1 reunião");
    await p.click("#vg-montar");await ocioso(p);
    x.r.status1=await tela(p,"#vg-status");x.r.saida1=await tela(p,"#vg-out");
    await p.evaluate(()=>replanMala("ajustar","tira a C3 e coloca a C2"));await ocioso(p);x.r.status2=await tela(p,"#vg-out");
    await p.evaluate(()=>replanMala("rever",""));await ocioso(p);
    x.r.saida2=await tela(p,"#vg-out");await fim(x)}
  /* 3. Mala sem temperatura: previsão pelo conector, que falha (sem autorização); e erro de limite da IA */
  {const x=await abrir("previsao",{mcp:{"AccuWeather®":[{__erro:{code:"not_in_manifest"}}]}});const p=x.p;
    await p.evaluate(()=>{window.__fila=[{__erro:{code:"rate_limited"}}]});
    await p.click('nav button[data-tab="viagem"]').catch(()=>{});
    await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","2");await p.fill("#vg-ida",hoje(2));
    await p.click("#vg-montar");await ocioso(p);
    x.r.status=await tela(p,"#vg-status");await fim(x)}
  /* 4. Conector que pede nova tentativa e depois falha de vez */
  {const x=await abrir("repete",{mcp:{"AccuWeather®":[{__erro:{retryable:true,retryAfterMs:0}},{__erro:{code:"needs_reauth"}}]}});const p=x.p;
    await p.evaluate(()=>{window.__fila=[{__erro:{code:"not_granted"}}]});
    await p.click('nav button[data-tab="viagem"]').catch(()=>{});
    await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","2");await p.fill("#vg-ida",hoje(1));
    await p.click("#vg-montar");await ocioso(p);
    x.r.status=await tela(p,"#vg-status");await fim(x)}
  /* 5. Look de trabalho: agenda pelo conector (precisa reconectar) e previsão sem autorização */
  {const x=await abrir("look",{mcp:{"Google Calendar":[{__erro:{code:"needs_reauth"}}],"AccuWeather®":[{__erro:{code:"blocked_by_policy"}},{__erro:{code:"blocked_by_policy"}},{__erro:{code:"blocked_by_policy"}}]}});const p=x.p;
    await p.evaluate(()=>{window.__fila=[{principal:{pecas:["K1","C1","P1","S1","A1"],porque:"Camisa para dentro."},alternativa:{pecas:["K1","C2","P3","S1","A1"],porque:"Blazer aberto."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]}]});
    await p.fill("#ocasiao","trabalho amanhã");await p.click("#montarBtn");
    await ocioso(p);x.r.status=await tela(p,"#lookStatus");x.r.saida=await tela(p,"#lookOut");await fim(x)}
  /* 7. Gravações que falham: indisponível de hoje, correção, aprendizado e par do terno */
  {const x=await abrir("falhas",{});const p=x.p;const lk=(a,b)=>({principal:{pecas:a,porque:"Camisa para dentro."},alternativa:{pecas:b,porque:"Blazer aberto."},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]});
    await p.evaluate(f=>{window.__fila=f},[lk(["C2","P3","S1"],["C1","P4","S2"]),{...lk(["C1","P3","S1"],["C3","P4","S2"]),indisponiveis:["C2"],correcoes:[{code:"P3",cor:"cáqui-claro"}],aprendizado:"prefere calça chino no passeio"}]);
    await p.fill("#ocasiao","passeio no parque");await p.click("#montarBtn");await ocioso(p);
    await p.evaluate(()=>{window.__falhaSet=new Set(["fora_hoje","perfil","peca_P3"]);montar("a C2 está na lavanderia")});await ocioso(p);
    x.r.look=await tela(p,"#lookOut");
    await p.evaluate(()=>{window.__falhaSet=new Set(["peca_P1"]);openPeca(byCode("K1"))});await p.selectOption("#pd-par","P1");await p.click("#pd-save");await ocioso(p);
    x.r.par=await tela(p,"#addStatus").catch(()=>"");await fim(x)}
  /* 6. Sem o assessor: avisos */
  {const x=await abrir("semIA",{semIA:true});const p=x.p;x.r.aviso=await tela(p,"#globalNotice").catch(()=>"");
    await p.click('nav button[data-tab="viagem"]').catch(()=>{});await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","2");await p.click("#vg-montar");x.r.vg=await tela(p,"#vg-status");
    await p.click('nav button[data-tab="look"]').catch(()=>{});await p.fill("#ocasiao","jantar");await p.click("#montarBtn");await ocioso(p);x.r.look=await tela(p,"#lookStatus");await fim(x)}
  fs.writeFileSync(SAIDA,JSON.stringify(res,null,1));await browser.close();srv.close();
  for(const [k,v] of Object.entries(res))console.log(k,"erros:",v.erros.length,v.erros.slice(0,2).join(" | ").slice(0,300));
})();
