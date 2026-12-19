/* Teste das melhorias levadas do Personal Stylist ao artifact Guarda-roupas em 19/12/2026 (calor, sapato social, sessão de outra coisa,
   ajuste por cor e no look da tela, Meu estilo com quatro campos, histórico de 90 dias, aviso sem backup, Parar na mala, leitura do JSON).
   Uso: node tests/artifact-melhorias.js arquivo.html (o HTML do artifact; nada dele fica no repositório). Banco, IA e conectores simulados; dados fictícios.
   Mesmo simulador do tests/artifact-comparativo.js; no artifact anterior a 19/12/2026 o teste para no primeiro recurso que falta. */
"use strict";
const {chromium}=require("playwright");const http=require("http"),fs=require("fs"),path=require("path");
const {png,PECAS}=require("./dados-ficticios");
const ARQ=path.resolve(process.argv[2]);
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
  const sample=cfg.semIA?null:{limits:async()=>({images:{maxCount:5}}),json:async(prompt,opts)=>{window.__log.push({ia:String(prompt),opts:copia(opts)});const x=window.__fila.shift();if(x===undefined)throw {code:"invalid_json",text:"",message:"fila vazia"};if(x&&x.__erro)throw x.__erro;if(x&&x.__espera)return new Promise((_,rej)=>{const s=opts&&opts.signal;if(s)s.addEventListener("abort",()=>rej({code:"cancelled"}))});return copia(x)}};
  const mcp={callTool:async(server,tool,input)=>{window.__log.push({mcp:server,tool});const f=window.__mcp[server];if(!f)throw {code:"timeout"};const x=f.shift();if(x&&x.__erro)throw x.__erro;return {payload:x}}};
  const svc={db:{collection:()=>col},assets:{upload:async()=>({id:"f_novo"+Math.random()}),delete:async()=>{}},sample,user:{id:async()=>"u1"},mcp,permissions:{state:async()=>"granted"},downloads:null};
  window.claude={use:async n=>svc[n]??null};
  /* Sorteio e relógio fixos, para os dois arquivos fazerem igual */
  let s=7;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};
}
const hoje=(o=0)=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const limpa=x=>JSON.parse(JSON.stringify(x).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g,"<hora>").replace(/"(\w*ms)":\d+/g,"\"$1\":0"));
(async()=>{
  await new Promise(r=>srv.listen(8791,"127.0.0.1",r));
  const browser=await chromium.launch();const res={};
  async function abrir(nome,cfg){const ctx=await browser.newContext();const p=await ctx.newPage();const erros=[];
    p.on("pageerror",e=>erros.push(String(e.message)));p.on("console",m=>{if(m.type()==="error")erros.push(m.text())});
    await p.addInitScript(simulador,{docs:[...pecas.map(x=>["peca_"+x.code,x]),["perfil",{kind:"perfil",cidade:"Cidade Exemplo"}]],...cfg});
    await p.goto("http://127.0.0.1:8791/index.html");await p.waitForFunction(()=>window.state&&state.pieces&&state.pieces.length>0,null,{timeout:10000}).catch(()=>{});
    res[nome]={erros};return {p,ctx,erros,r:res[nome]}}
  const fim=async(x)=>{x.r.log=limpa(await x.p.evaluate(()=>window.__log));x.r.docs=limpa(await x.p.evaluate(()=>window.__docs()));await x.ctx.close()};
  const espera=(p,sel,re)=>p.waitForFunction(([s,r])=>new RegExp(r).test(document.querySelector(s).textContent),[sel,re.source],{timeout:15000}).catch(()=>{});
  /* Espera a tela parar: nada novo no registro nem no texto por 1,5 s (até 25 s) */
  const ocioso=async p=>{let a="",n=0;for(let i=0;i<100&&n<6;i++){const b=await p.evaluate(()=>window.__log.length+"|"+document.body.innerText.length+"|"+[...document.querySelectorAll(".status")].map(e=>e.textContent).join("|"));if(b===a)n++;else{n=0;a=b}await p.waitForTimeout(250)}};
  const tela=async(p,sel)=>(await p.textContent(sel)).replace(/\s+/g," ").trim();
  const plano=(a,b)=>({pecas:[...a,...b],dias:[{titulo:"Dia 1 — reunião",tipo:"terno",pecas:a,porque:"Paletó fechado."},{titulo:"Dia 2 — trabalho",tipo:"trabalho",pecas:b,porque:"Camisa para dentro."}],dicas:"Vá de blazer."});

  const ok=[],falha=[];const conf=(nome,c,extra)=>(c?ok:falha).push(nome+(c?"":" :: "+JSON.stringify(extra||"").slice(0,600)));
  const lk=(a,b)=>({principal:{pecas:a,porque:"x"},alternativa:{pecas:b,porque:"y"},lacuna:{item:"",cor:"",tecido:"",motivo:""},correcoes:[],aprendizado:"",indisponiveis:[],recusadas:[],tipos_recusados:[]});
  const ultIA=p=>p.evaluate(()=>{const l=window.__log.filter(x=>x.ia);return l.length?l[l.length-1].ia:""});
  /* T1 calor casual e sapato social no pedido */
  {const x=await abrir("calor",{});const p=x.p;
    await p.evaluate(f=>{window.__fila=f},[lk(["C5","B1","S3"],["C4","B1","S3"])]);
    await p.evaluate(()=>{$("#temp").value="30"});await p.fill("#ocasiao","passeio no parque");await p.click("#montarBtn");await ocioso(p);
    const pr=await ultIA(p);const inv=pr.split("INVENTÁRIO")[1].split("OUTRAS PEÇAS")[0];
    conf("calor: calças fora do inventário",!/\nP\d/.test(inv)&&/\nB1/.test(inv),inv);
    conf("calor: outras peças sem código",/OUTRAS PEÇAS DELE[^\n]*\n[^\n]*calça chino caqui/.test(pr),pr.slice(pr.indexOf("OUTRAS"),pr.indexOf("OUTRAS")+300));
    conf("prompt: regra do sapato social",pr.includes("Sapato social (derby, oxford, cap toe) só vai"));
    conf("prompt: sem tendências",!/tendência/i.test(pr));
    await p.evaluate(f=>{window.__fila=f},[lk(["C5","P3","S3"],["C4","P4","S3"])]);
    await p.evaluate(()=>{$("#temp").value="30"});await p.fill("#ocasiao","jantar de calça");await p.click("#montarBtn");await ocioso(p);
    const pr2=await ultIA(p);conf("calor: pedido com calça mantém calças",/\nP3/.test(pr2.split("INVENTÁRIO")[1]));
    await fim(x)}
  /* T2 trabalho e agenda */
  {const x=await abrir("trab",{});const p=x.p;
    const r=await p.evaluate(()=>[ehTrabalho("sessão de cinema"),ehTrabalho("reunião de pais na escola"),ehTrabalho("sessão no tribunal"),ehTrabalho("reunião amanhã"),ehTrabalho("tribunal, reunião com a família do colega")]);
    conf("ehTrabalho",JSON.stringify(r)==="[false,false,true,true,true]",r);await fim(x)}
  {const x=await abrir("agenda",{mcp:{"Google Calendar":[{events:[{summary:"Sessão de terapia",start:{dateTime:"2026-12-21T10:00:00-03:00"}},{summary:"Reunião de pais na escola",start:{dateTime:"2026-12-21T18:00:00-03:00"}}]}]}});const p=x.p;
    const a=await p.evaluate(()=>agendaDoDia("2026-12-21"));conf("agenda: compromissos de outra coisa não são formais",a.formais.length===0&&a.eventos.length===2,a);await fim(x)}
  /* T3 ajuste por cor e manter o resto; T4 look na tela */
  {const x=await abrir("ajuste",{});const p=x.p;
    await p.evaluate(f=>{window.__fila=f},[lk(["C5","P3","S1","A3"],["C4","P4","S3"]),lk(["C2","P1","S2","A4"],["C8","P4","S3"])]);
    await p.fill("#ocasiao","jantar com amigos");await p.click("#montarBtn");await ocioso(p);
    await p.evaluate(()=>montar("não gosto de sapato preto com calça caqui"));await ocioso(p);
    const pr=await ultIA(p);const c=await p.evaluate(()=>({pr:state.current.principal.pecas,ped:state.pedido.cores,ver:state.lookVer}));
    conf("ajuste: mantém C5 e P3, troca o sapato",c.pr.includes("C5")&&c.pr.includes("P3")&&c.pr.includes("S2")&&!c.pr.includes("S1")&&!c.pr.includes("C2")&&!c.pr.includes("P1"),c);
    conf("ajuste: cor recusada guardada",JSON.stringify(c.ped)==='[{"g":"sapato","cor":"preto"}]',c);
    conf("ajuste: sapato preto fora do inventário",!/\nS1 /.test(pr.split("INVENTÁRIO")[1].split("OUTRAS")[0])&&pr.includes("Ele está vendo o look PRINCIPAL"),pr.slice(pr.indexOf("LOOK ANTERIOR"),pr.indexOf("LOOK ANTERIOR")+300));
    await p.evaluate(f=>{window.__fila=f},[lk(["C5","P3","S2"],["C8","P4","S3"])]);
    await p.evaluate(()=>{state.lookVer="alternativa";montar("muito casual")});await ocioso(p);
    const pr2=await ultIA(p);const v=await p.evaluate(()=>state.lookVer);
    conf("ajuste: vale para o look na tela",v==="alternativa"&&pr2.includes("Ele está vendo o look ALTERNATIVO"),v);
    await fim(x)}
  /* T5 Meu estilo: campos antigos juntados; tendências guardadas */
  {const x=await abrir("estilo",{docs:[...pecas.map(x=>["peca_"+x.code,x]),["perfil",{kind:"perfil",cidade:"Cidade Exemplo",sobre:"Trabalho no tribunal",dress:"terno em sessões",estilo:"clássico",biotipo:"retângulo",paleta:"azuis",tendencias:"alfaiataria solta",cores:"evito marrom com preto"}]]});const p=x.p;
    await p.click('nav button[data-tab="perfil"]').catch(()=>{});
    const f=await p.evaluate(()=>({s:$("#pf-sobre").value,c:$("#pf-cores").value,k:$("#pf-caimento").value,l:!$("#pf-legado").classList.contains("hidden")}));
    conf("estilo: legado juntado",f.s==="Trabalho no tribunal\nTrabalho: terno em sessões\nEstilo: clássico"&&f.c==="evito marrom com preto\nCartela: azuis"&&f.k==="Biotipo: retângulo"&&f.l,f);
    await p.click("#salvarPerfil");await ocioso(p);
    const d=await p.evaluate(()=>window.__docs().perfil);
    conf("estilo: salvo sem campos antigos, tendências guardadas",!("dress" in d)&&!("biotipo" in d)&&d.tendencias==="alfaiataria solta"&&d.sobre.includes("Estilo: clássico"),d);
    const pt=await p.evaluate(()=>perfilTxt());conf("estilo: perfil sem tendências",!/alfaiataria solta/.test(pt)&&/Cartela: azuis/.test(pt),pt);
    await fim(x)}
  /* T6 histórico de 90 dias; aviso de backup */
  {const x=await abrir("hist",{docs:[...pecas.map(x=>["peca_"+x.code,x]),["perfil",{kind:"perfil",cidade:"Cidade Exemplo"}],
      ["look_a",{kind:"look",pecas:["C1","P1","S1"],usos:["2026-01-10"],criadoEm:"2026-01-10T10:00:00Z"}],
      ["look_b",{kind:"look",pecas:["C2","P1","S1"],usos:["2026-01-10",hoje(-3)],criadoEm:"2026-01-10T10:00:00Z"}],
      ["look_c",{kind:"look",pecas:["C3","P1","S1"],usos:["2026-01-10"],favorito:true,criadoEm:"2026-01-10T10:00:00Z"}]]});const p=x.p;
    await p.waitForTimeout(1500);const d=await p.evaluate(()=>window.__docs());
    conf("histórico: antigo sai, misto fica só com o recente, favorito fica",!d.look_a&&JSON.stringify(d.look_b.usos)===JSON.stringify([hoje(-3)])&&d.look_c&&d.look_c.usos.length===0,[d.look_a,d.look_b,d.look_c]);
    const bk=await p.evaluate(()=>$("#bk-ultimo").textContent);conf("backup: aviso sem backup",/ainda não baixou nenhum backup/.test(bk),bk);
    await fim(x)}
  /* T7 Parar na mala */
  {const x=await abrir("parar",{});const p=x.p;
    await p.evaluate(()=>{window.__fila=[{__espera:true}]});
    await p.click('nav button[data-tab="viagem"]').catch(()=>{});
    await p.fill("#vg-dest","Cidade Exemplo");await p.fill("#vg-dias","2");await p.fill("#vg-temp","24");await p.click("#vg-montar");
    await p.waitForTimeout(800);const vis=await p.isVisible("#vg-parar");await p.click("#vg-parar");await p.waitForTimeout(500);
    const st=await tela(p,"#vg-status"),vis2=await p.isVisible("#vg-parar");const v=await p.evaluate(()=>state.viagem);
    conf("mala: Parar",vis&&!vis2&&st==="Parado."&&!v,{vis,vis2,st});await fim(x)}
  /* T8 JSON no meio do texto */
  {const x=await abrir("json",{});const p=x.p;
    const r=await p.evaluate(()=>[extrairJson('Aqui está: {"principal":{"pecas":["C1"]}} fim',"principal"),extrairJson('{"a":{"principal":1} x',"principal"),extrairJson('{bad {"principal":1}} {"principal":2}',"principal")]);
    conf("extrairJson",JSON.stringify(r)==='[{"principal":{"pecas":["C1"]}},null,{"principal":2}]',r);await fim(x)}
  for(const [k,v] of Object.entries(res))if(v.erros.length)falha.push(k+" erros: "+v.erros.join(" | ").slice(0,400));
  console.log("OK:",ok.length);ok.forEach(t=>console.log("  ok",t));console.log("FALHAS:",falha.length);falha.forEach(t=>console.log("  X",t));
  await browser.close();srv.close();
})();
