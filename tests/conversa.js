/* Testes da conversa com a IA (abas Look e Viagem), da mala por ocasião e do que vale com e sem IA: trocar com um toque,
   Desfazer, Usei hoje, modo viagem, busca de peças e backup do look e das conversas. Dados fictícios; IA e previsão simuladas.
   Uso: `node tests/conversa.js` (porta 8767; pode rodar junto com o e2e.js). */
"use strict";
const {chromium}=require("playwright");
const http=require("http"),fs=require("fs"),path=require("path"),os=require("os");
const {backup}=require("./dados-ficticios");
const RAIZ=path.resolve(__dirname,".."),PORTA=8767,URL_APP=`http://127.0.0.1:${PORTA}/index.html`,CHAVE="sk-ant-api03-"+"x".repeat(40);
const TIPOS={".html":"text/html",".js":"text/javascript",".css":"text/css",".webmanifest":"application/manifest+json",".png":"image/png",".jpg":"image/jpeg",".woff2":"font/woff2"};
const srv=http.createServer((q,r)=>{const f=path.join(RAIZ,decodeURIComponent(q.url.split("?")[0]));if(!f.startsWith(RAIZ+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{"content-type":TIPOS[path.extname(f)]||"application/octet-stream"});r.end(fs.readFileSync(f))});
let ok=0,falhas=0;const log=[];
const confere=(c,m,x)=>{if(c){ok++;log.push("  ok  "+m)}else{falhas++;log.push("  FALHOU  "+m+(x!==undefined?" — "+x:""))}};
const dia=(n=0)=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"ps-conversa-"));

/* IA simulada: fila de respostas (objeto, texto, {status}, {rede}, {atraso} ou {cortada}); guarda os pedidos */
let fila=[];const pedidos=[],externos=[];
const textoDe=c=>c.messages[0].content.filter(b=>b.type==="text").map(b=>b.text).join("\n"),fotosDe=c=>c.messages[0].content.filter(b=>b.type==="image").length;
async function rotas(ctx){await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,async rt=>{const u=new URL(rt.request().url());
  if(u.hostname==="geocoding-api.open-meteo.com")return rt.fulfill({json:{results:[{name:u.searchParams.get("name")||"Cidade Exemplo",latitude:-25,longitude:-49,admin1:"Estado Exemplo",country:"Brasil",country_code:"BR"}]}});
  if(u.hostname==="api.open-meteo.com"){const ds=[...Array(16)].map((_,i)=>dia(i)),hs=ds.flatMap(d=>[...Array(24)].map((_,h)=>d+"T"+String(h).padStart(2,"0")+":00"));
    return rt.fulfill({json:{daily:{time:ds,temperature_2m_max:ds.map(()=>24),temperature_2m_min:ds.map(()=>15),weather_code:ds.map(()=>1),precipitation_probability_max:ds.map(()=>10),wind_speed_10m_max:ds.map(()=>12)},
      hourly:{time:hs,temperature_2m:hs.map(()=>22),precipitation_probability:hs.map(()=>10),weather_code:hs.map(()=>1)},current:{time:dia()+"T09:00",temperature_2m:21,apparent_temperature:21,relative_humidity_2m:60,wind_speed_10m:10,weather_code:1}}})}
  if(u.hostname!=="api.anthropic.com"){externos.push(u.href);return rt.abort()}
  const c=JSON.parse(rt.request().postData()||"{}");pedidos.push(c);
  const x=fila.shift();if(x===undefined)return rt.fulfill({status:400,json:{error:{message:"fila vazia"}}});
  if(x.status)return rt.fulfill({status:x.status,json:x.json||{}});if(x.rede)return rt.abort("connectionfailed");
  if(x.atraso){await new Promise(r=>setTimeout(r,x.atraso));try{await rt.fulfill({json:{}})}catch{}return}
  const t=typeof x==="string"?x:x.cortada||JSON.stringify(x);
  return rt.fulfill({json:{type:"message",role:"assistant",model:c.model,stop_reason:x.cortada?"max_tokens":"end_turn",content:[{type:"text",text:t}],usage:{}}})})}

(async()=>{
  await new Promise(r=>srv.listen(PORTA,"127.0.0.1",r));
  const nav=await chromium.launch(),erros=[];
  const abrir=async(ctx)=>{const p=await ctx.newPage();p.on("pageerror",e=>erros.push(e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load|net::ERR/.test(m.text()))erros.push(m.text())});
    await p.goto(URL_APP);await p.waitForFunction(()=>typeof state!=="undefined"&&state.ready&&state.perfilLoaded!==undefined);return p};
  const restaura=async(p,b)=>{const f=path.join(tmp,"b"+Math.random().toString(36).slice(2)+".json");fs.writeFileSync(f,typeof b==="string"?b:JSON.stringify(b));
    if(await p.evaluate(()=>document.querySelector("#modoDlg").open)){await p.click('#modoDlg [data-modo="masculino"]');await p.waitForFunction(()=>!document.querySelector("#modoDlg").open)}
    await p.click('nav button[data-tab="perfil"]');await p.setInputFiles("#bk-file",[f]);await p.click("#bk-status button.btn:not(.ghost)");await p.waitForFunction(()=>/restaurado/.test(document.querySelector("#bk-status").textContent),null,{timeout:15000})};
  const aba=(p,t)=>p.click(`nav button[data-tab="${t}"]`);
  const pede=async(p,t,resp)=>{if(resp)fila=resp;const n=pedidos.length;await p.fill("#cvPedido",t);await p.click("#cvEnviar");await p.waitForFunction(()=>!ocupado,null,{timeout:20000});await p.waitForTimeout(60);
    return {ped:pedidos.slice(n),fala:await p.textContent("#cvFala"),ops:await p.evaluate(()=>[...document.querySelectorAll("#cvOps button")].map(b=>b.textContent)),campo:await p.inputValue("#cvPedido"),
      ...(await p.evaluate(()=>({look:state.current?state.current.principal.pecas:null,alt:state.current?state.current.alternativa.pecas:null,cur:state.current&&copiaDe(state.current),vg:state.viagem&&copiaDe(state.viagem)})))}};
  const ler=(ped,cand=["C2","C3","P1","P3","S1","S2","K1","K3"])=>({acao:"montar",pedido:{ocasiao:"Passeio",quando:dia(),local:"Cidade Exemplo",traje:"livre",...ped},candidatas:cand});
  const look=(pecas,mais={})=>({principal:{pecas,porque:"Camisa para dentro.",ressalva:""},alternativa:null,lacuna:null,...mais});
  const ajuste=(pecas,mais={})=>({acao:"ajustar",texto:"Troquei.",look:{pecas,porque:"Como usar.",ressalva:""},...mais});
  const TRAB={ocasiao:"Trabalho, expediente comum",traje:"expediente"},junto=a=>[...(a||[])].sort().join();
  try{
    let ctx=await nav.newContext({serviceWorkers:"block",viewport:{width:390,height:800}});await rotas(ctx);let p=await abrir(ctx);await restaura(p,backup());await p.waitForFunction(()=>state.pieces.length===28);
    log.push("Com e sem chave");
    await aba(p,"look");
    confere(await p.isVisible("#askBox")&&await p.isHidden("#convBarra"),"sem chave: formulário, sem conversa");
    await p.evaluate(async k=>{await IA.salvar(k);renderIaInfo();ESPERA_SOBRECARGA.splice(0,2,40,60)},CHAVE);
    confere(await p.isHidden("#askBox")&&await p.isVisible("#cvPedido"),"com chave: conversa no lugar do formulário");
    await aba(p,"pecas");confere(await p.isHidden("#convBarra"),"a conversa só aparece em Look e Viagem");await aba(p,"look");

    log.push("Look");
    confere(await p.evaluate(async()=>{for(const t of["look","mala"]){const r=await fetch("img/foto-"+t+".jpg");if(!r.ok||(await createImageBitmap(await r.blob())).width<600)return false}return /foto-look/.test(getComputedStyle(document.querySelector("#lookOut .capa")).backgroundImage)}),"fotos do alto abrem e aparecem na aba Look");
    await p.click('.exemplos button:text-is("Passeio hoje à tarde")');confere(await p.inputValue("#cvPedido")==="Passeio hoje à tarde"&&!pedidos.length,"pedido pronto só preenche o campo, sem enviar");
    let r=await pede(p,"look para o trabalho hoje",[ler(TRAB),look(["K1","C2","P3","S2","A4","A1"])]);
    confere(r.ped.length===2&&junto(r.look)==="A1,A4,C2,K1,P3,S2","pedido novo: lê, vê as fotos e monta",r.fala+JSON.stringify(r.look));
    confere(fotosDe(r.ped[0])===0&&fotosDe(r.ped[1])===2&&/PEÇAS VISTAS: K1, K3, C2/.test(textoDe(r.ped[1])),"as fotos das candidatas vão em pranchas",fotosDe(r.ped[1])+" "+(/PEÇAS VISTAS:[^\n]*/.exec(textoDe(r.ped[1]))||[""])[0]);
    const inv=textoDe(r.ped[0]);confere(["C4","C5","C6","P4","S3"].every(c=>new RegExp("\\n"+c+" \\|").test(inv))&&!/trabalho: sim/.test(inv),"vai o guarda-roupa inteiro, sem o filtro das peças do trabalho");
    confere(!/peca_|foto_|sk-ant/.test(JSON.stringify(r.ped[0])),"sem chave nem ids internos no pedido");
    confere(/máxima 24 °C/.test(textoDe(r.ped[1]))&&/Agora: 21/.test(textoDe(r.ped[1])),"a previsão, com as próximas horas, vai na montagem");
    confere(/levar junto/.test(await p.textContent("#lookOut"))&&/Trabalho, expediente comum/.test(await p.textContent("#lookOut")),"tela: ocasião e gravata para levar junto");
    r=await pede(p,"com uma camisa diferente",[ajuste(["K1","C3","P3","S2","A4","A1"],{recusas:[{texto:"camisa C2",codigos:["C2"]}]})]);
    confere(r.ped.length===1&&r.look.includes("C3")&&!r.look.includes("C2")&&/Troquei/.test(r.fala)&&/camisa C2/.test(await p.textContent("#lookOut")),"ajuste: uma consulta, muda o look e mostra a recusa");
    r=await pede(p,"outro look",[ler({...TRAB,mesmo_pedido:true}),look(["K3","C2","P1","S1","A3","A2"]),look(["K3","C1","P1","S1","A3","A2"])]);
    confere(/PEDIDO/.test(textoDe(r.ped[1]))&&/ELE RECUSOU NESTE PEDIDO[^\n]*C2/.test(textoDe(r.ped[1]))&&/LOOKS JÁ MOSTRADOS/.test(textoDe(r.ped[1]))&&r.look.includes("C1")&&!r.look.includes("C2"),"outro look: a recusada não volta e os mostrados vão no pedido",JSON.stringify(r.look));
    r=await pede(p,"jantar no sábado",[{...ler({ocasiao:"Jantar"}),recusas:[]},look(["C2","P3","S2","A4"])]);
    confere(r.look.includes("C2")&&!(r.cur.recusas||[]).length,"outra ocasião: as recusas zeram");
    await p.click('.lk-bar button:text-is("Desfazer")');await p.waitForTimeout(100);
    confere(await p.evaluate(()=>state.current.principal.pecas.includes("K3")&&!state.current.anterior),"Desfazer volta ao look anterior");
    r=await pede(p,"trabalho, com reunião",[ler({ocasiao:"Reunião no trabalho",traje:"terno"}),look(["K1","C2","P3","S2","A4"]),look(["K2","C2","P2","S1","A3","A1"])]);
    confere(r.ped.length===3&&/faltou a gravata/.test(textoDe(r.ped[2]))&&/faltou o terno completo/.test(textoDe(r.ped[2]))&&r.look.includes("K2")&&!r.cur.avisos.length,"reunião: sem terno, pede de novo uma vez");
    r=await pede(p,"trabalho",[ler(TRAB),look(["K1","C2","P2","S3","A1"]),look(["K1","C2","P2","S3","A1"])]);
    confere(r.ped.length===3&&/Confira:/.test(r.cur.avisos.join())&&/P2 não vai sem o paletó K2/.test(r.cur.avisos.join())&&/S3 não é calçado/.test(r.cur.avisos.join()),"se persistir, avisa abaixo do look",r.cur.avisos.join(" | "));
    r=await pede(p,"trabalho, 32 graus e chuva",[ler({...TRAB,clima:"32 graus, com chuva"}),look(["K1","C2","P3","S2","A1"])]);
    confere(r.cur.previsao==="Informado por você: 32 graus, com chuva"&&/32 graus, com chuva/.test(await p.textContent(".ctx-c summary")),"temperatura dita vale no lugar da previsão",r.cur.previsao);
    r=await pede(p,"a C2 está na lavanderia",[ajuste(["K1","C3","P3","S2","A1"],{fora:["C2"]})]);
    confere(/C2 fica fora hoje/.test(r.fala)&&await p.evaluate(()=>foraNoDia(today()).includes("C2")&&!codigosOk(["C2"],today()).length),"lavanderia: sai do look e não volta no dia");
    r=await pede(p,"o S2 aperta",[ajuste(["K1","C3","P3","S1","A1"],{correcoes:[{code:"S2",obs:"aperta"},{code:"C4",obs:"dia a dia; mancha"}]})]);
    confere(await p.evaluate(()=>byCode("S2").obs!=="aperta")&&/Atualizar as fichas\? S2: observação “aperta”; C4: observação “mancha”/.test(await p.textContent("#lookOut")),"fato sobre a peça: pergunta antes de gravar");
    await p.click('#lookOut .lk-ap button:text-is("Guardar")');await p.waitForFunction(()=>/aperta/.test(byCode("S2").obs||""));confere(await p.waitForFunction(()=>byCode("C4").obs==="dia a dia; mancha",null,{timeout:3000}).then(()=>true,()=>false),"fato sobre a peça: Guardar grava na ficha, sem repetir a observação que já havia");
    r=await pede(p,"o S1 combina com essa calça?",[{acao:"responder",texto:"Combina."}]);
    confere(r.fala==="Combina."&&r.look.includes("S1")&&r.look.includes("P3"),"pergunta: responde sem mudar o look");
    r=await pede(p,"quero sair",[{acao:"perguntar",texto:"Sair para onde?",opcoes:["Jantar","Parque"]}]);
    confere(r.ops.join()==="Jantar,Parque","pergunta da IA com respostas prontas");
    fila=[ler({ocasiao:"Parque"}),look(["C5","P4","S3"],{lacuna:{item:"boné",cor:"azul",tecido:"sarja",motivo:"sol"}})];const nP=pedidos.length;await p.click('#cvOps button:text-is("Parque")');await p.waitForFunction(()=>!ocupado&&state.current.ocasiao==="Parque");
    confere(/PROIBIDO agora/.test(textoDe(pedidos[nP]))&&/PESSOA: quero sair\nVOCÊ: Sair para onde\?\nPESSOA: Parque/.test(textoDe(pedidos[nP])),"só uma pergunta por pedido, com a conversa junto");
    confere(/Lacuna no guarda-roupa: boné/.test(await p.textContent("#lookOut"))&&await p.evaluate(()=>state.lacunas.lista.some(x=>x.item==="boné")),"lacuna: aparece e vai para a lista");
    r=await pede(p,"cinema",[ler({ocasiao:"Cinema"}),{...look(["C5","P4","S3"]),principal:{pecas:["C5","P4","S3"],porque:'<img src=x onerror="window.__xss=1">Solta.',ressalva:"<b>Frio</b> na sala"},alternativa:{pecas:["C8","P3","S3"],porque:"",ressalva:""}}]);
    confere(await p.evaluate(()=>!window.__xss&&!document.querySelector("#lookOut .why img, #lookOut .why b:not(strong)"))&&/<b>Frio<\/b> na sala/.test(await p.textContent(".ressalva")),"texto da IA nunca vira código; ressalva aparece");
    confere(r.alt.length===3&&await p.isVisible('#lookOut .seg button:text-is("Alternativa")'),"alternativa em guia própria, quando houver");

    log.push("Trocar com um toque, Usei hoje e reabrir");
    await p.click('#lookOut .pc:has(.c:text-is("P4"))');await p.click('#trocaDlg button:text-is("Trocar")');await p.click('#trocaDlg .pc:has(.c:text-is("P3"))');
    confere(junto(await p.evaluate(()=>state.current.principal.pecas))==="C5,P3,S3","Trocar: outra calça entra no lugar");
    await p.click('#lookOut .pc:has(.c:text-is("S3"))');await p.click('#trocaDlg button:text-is("Tirar do look")');
    confere(/faltou o calçado/.test(await p.textContent("#lookOut")),"Tirar: avisa o que ficou faltando");
    await p.click('.lk-bar button:text-is("Desfazer")');await p.waitForTimeout(150);
    await p.reload();await p.waitForFunction(()=>typeof state!=="undefined"&&state.current&&state.pieces.length===28);
    confere(junto(await p.evaluate(()=>state.current.principal.pecas))==="C5,P3,S3"&&await p.isVisible("#cvPedido")&&/cinema/.test(await p.textContent("#cvHist-look")),"reabrir: o look e a conversa continuam");
    await p.evaluate(()=>ESPERA_SOBRECARGA.splice(0,2,40,60));
    await p.click('.lk-bar button:text-is("Usei hoje")');await p.waitForFunction(()=>!state.current&&state.looks.some(l=>usosDe(l).includes(today())));
    confere(/Registrado/.test(await p.textContent("#cvFala")),"Usei hoje: registra e tira da tela");
    await p.click('#cvOps button:text-is("Desfazer")');await p.waitForFunction(()=>state.current&&!state.looks.some(l=>usosDe(l).includes(today())));confere(true,"Usei hoje: Desfazer volta o look e tira o uso");
    await p.evaluate(async d=>{await filaLook;await state.col.doc("look_atual").set({...docDoLook(),quando:d,criadoEm:"2020-01-01T00:00:00.000Z",rev:Date.now()+5})},dia(-1));await p.waitForFunction(()=>!state.current,null,{timeout:3000}).catch(()=>{});
    confere(await p.evaluate(()=>!state.current),"look de dia que passou sai sozinho");

    log.push("Erros");
    const sob={status:529,json:{error:{type:"overloaded_error"}}};
    r=await pede(p,"passeio",[sob,{status:503},ler(),look(["C5","P4","S3"])]);confere(r.ped.length===4&&junto(r.look)==="C5,P4,S3","sobrecarga (529 e 503): tenta de novo e monta");
    const era=junto(r.look);
    r=await pede(p,"outro passeio",[sob,sob,sob]);
    confere(r.ped.length===3&&/sobrecarregado/.test(r.fala)&&r.ops.some(o=>/por regras/.test(o))&&r.campo==="outro passeio"&&junto(r.look)===era,"três sobrecargas: avisa, oferece as regras, devolve o texto e não muda nada",r.fala+r.ops);
    r=await pede(p,"x1",[{status:400,json:{error:{message:"Your credit balance is too low"}}}]);confere(/sem crédito/.test(r.fala),"sem crédito",r.fala);
    r=await pede(p,"x2",[{status:429,json:{}}]);confere(/^Muitas consultas seguidas/.test(r.fala),"limite de consultas",r.fala);
    r=await pede(p,"x3",[{rede:true}]);confere(/^Não foi possível falar com o serviço de IA/.test(r.fala),"sem conexão com o serviço",r.fala);
    r=await pede(p,"x4",["isto não é json","nem <i>isto</i>"]);confere(r.ped.length===2&&/formato/.test(r.fala)&&r.ops.includes("Ver a resposta"),"fora do formato: repete uma vez e avisa",r.fala);
    await p.click('#cvOps button:text-is("Ver a resposta")');confere(await p.textContent("#cvFala")==="nem <i>isto</i>","Ver a resposta mostra o texto que veio, como texto");
    r=await pede(p,"x5",[{cortada:'{"acao":"montar","pedido":{"ocasiao":"x"},"candidatas":["C1"'}]);confere(/longa demais/.test(r.fala),"resposta cortada: aviso próprio",r.fala);
    r=await pede(p,"x6",[ler(),look(["C99"]),look(["Z1"])]);confere(/não achou um look/.test(r.fala)&&junto(r.look)===era,"códigos que não existem são ignorados",r.fala);
    fila=[{atraso:4000}];await p.fill("#cvPedido","demorado");await p.click("#cvEnviar");await p.waitForSelector("#cvParar",{state:"visible"});const t0=Date.now();await p.click("#cvParar");await p.waitForFunction(()=>!ocupado);
    confere(Date.now()-t0<2000&&/Parado/.test(await p.textContent("#cvFala"))&&await p.inputValue("#cvPedido")==="demorado","Parar interrompe e devolve o texto");
    r=await pede(p,"foto",[ler(),{status:400,json:{error:{message:"x"}}}]);confere(junto(r.look)===era,"falha na montagem não mexe no look");
    await pede(p,"passeio por regras",[{rede:true}]);await p.evaluate(()=>{state.current=null});await p.click('#cvOps button:has-text("por regras")');
    confere(await p.isVisible("#askBox")&&await p.inputValue("#ocasiao")!==""&&await p.isHidden("#convBarra"),"Montar por regras abre o formulário");
    await p.fill("#ocasiao","passeio no parque");const n0=pedidos.length;await p.click("#montarBtn");await p.waitForFunction(()=>state.current&&state.current.ocasiao==="passeio no parque"&&!state.emMontagem);
    confere(pedidos.length===n0,"por regras: nenhuma consulta à IA");await p.click("#askEdit");await p.click('#iaModo button');confere(await p.isVisible("#cvPedido"),"volta à conversa");

    log.push("Mala por ocasião");
    await aba(p,"viagem");
    const gr=(id,titulo,pecas,tipo="lazer")=>({id,titulo,tipo,pecas,porque:"Combinam.",ressalva:""});
    r=await pede(p,"praia",[{acao:"perguntar",texto:"Que dias, e o que vai fazer?",opcoes:[]}]);confere(/Que dias/.test(r.fala),"sem a programação, a IA pergunta");
    const vgP={destino:"Praia Exemplo",ida:dia(2),dias:4,tipo:"lazer",prog:"mar e jantar",bagagem:"",clima:""},cand=["C4","C5","C8","P3","P4","B1","B2","S3","S4","K4"];
    r=await pede(p,"dia tal, 4 dias, mar e jantar",[{acao:"montar",viagem:vgP,candidatas:cand},{texto:"Mala leve.",grupos:[gr("","Mar",["C4","B1","S3"]),gr("","Jantar",["C5","P3","S3"])],avulsas:["K4"],faltas:"protetor solar"}]);
    confere(r.vg&&r.vg.modelo==="ocasioes"&&r.vg.plano.length===2&&junto(r.vg.pecas)==="B1,C4,C5,K4,P3,S3"&&r.vg.previsao.length===4,"mala por ocasião, com a previsão do período",JSON.stringify(r.vg&&r.vg.pecas)+r.fala);
    confere(fotosDe(r.ped[1])>=1&&/Por ocasião/.test(await p.textContent("#vg-out"))&&/Mala leve/.test(await p.textContent("#vg-out"))&&/protetor solar/.test(await p.textContent("#vg-out")),"tela da mala: ocasiões, recado e o que falta");
    await p.click('.vg-seg button:text-is("Para guardar")');for(const c of ["C4","B1"])await p.click(`#vg-out .guardar .pc:has(.c:text-is("${c}"))`);
    confere(/2 de 6/.test(await p.textContent("#vg-out"))&&await p.evaluate(()=>state.viagem.feitas.length===2),"Para guardar: toque marca, com a contagem");
    r=await pede(p,"tira a C4",[{acao:"ajustar",texto:"Tirei.",looks:[gr("l1","Mar",["C8","B1","S3"])],tirar:["C4"],tirar_looks:[],avulsas:[]}]);
    confere(!r.vg.pecas.includes("C4")&&r.vg.pecas.includes("C8")&&r.vg.excluidas.includes("C4")&&junto(r.vg.retirar)==="C4"&&/Tire da mala/.test(await p.textContent("#vg-out")),"ajuste: muda só o pedido e avisa para tirar a já guardada",JSON.stringify(r.vg.pecas));
    await p.click('#vg-out button:text-is("Desfazer")');await p.waitForTimeout(80);
    confere(await p.evaluate(()=>state.viagem.pecas.includes("C4")&&state.viagem.feitas.includes("C4")),"Desfazer a mala não esquece o que está guardado");
    await p.click('.vg-seg button:text-is("Por ocasião")');await p.click('.vg-look:has(h3:text-is("Jantar")) .pc:has(.c:text-is("P3"))');await p.click('#trocaDlg button:text-is("Tirar da mala")');await p.waitForTimeout(50);
    confere(await p.evaluate(()=>!state.viagem.pecas.includes("P3")&&state.viagem.excluidas.includes("P3")),"toque: Tirar da mala");
    await p.click("#vgTiradas summary");await p.click('#vgTiradas .pc:has(.c:text-is("P3"))');await p.click('#trocaDlg button:text-is("Trazer de volta")');confere(await p.evaluate(()=>state.viagem.pecas.includes("P3")),"Trazer de volta");
    await p.click('button:text-is("Adicionar peças pelas fotos")');await p.fill("#mlBusca","P4");await p.click('#mlGrid .tile');await p.click("#mlOk");confere(await p.evaluate(()=>state.viagem.pecas.includes("P4")&&state.viagem.incluidas.includes("P4")),"Adicionar peças pelas fotos, com busca");
    fila=[{acao:"montar",viagem:vgP,candidatas:cand}];await p.fill("#cvPedido","refaz a mala");await p.click("#cvEnviar");await p.waitForSelector('#cvOps button:text-is("Deixar como está")');await p.click('#cvOps button:text-is("Deixar como está")');await p.waitForFunction(()=>!ocupado);
    confere(await p.evaluate(()=>state.viagem.pecas.includes("P4")),"refazer com peças guardadas pede confirmação");

    log.push("Modo viagem automático");
    await p.evaluate(d=>saveViagem({ida:d}),dia(-1));await p.waitForTimeout(80);await aba(p,"look");
    confere(/Em viagem: Praia Exemplo/.test(await p.textContent("#viagemBanner")),"liga sozinho nos dias da viagem");
    r=await pede(p,"jantar fora",[ler({ocasiao:"Jantar",local:""}),look(["C5","P1","S3"]),look(["C5","P3","S3"])]);
    confere(r.look.join()==="C5,P3,S3"&&r.cur.local==="Praia Exemplo"&&!/\nP1 \|/.test(textoDe(r.ped[1]))&&/PARA QUE CADA PEÇA FOI LEVADA/.test(textoDe(r.ped[1])),"em viagem: só peças da mala e o clima do destino",JSON.stringify(r.look)+r.cur.local);
    r=await pede(p,"já voltei para casa, passeio",[ler({ocasiao:"Passeio em casa",so_mala:false}),look(["C3","P1","S3"])]);confere(r.look.includes("P1"),"se a pessoa disser que está em casa, vale tudo");
    await aba(p,"viagem");r=await pede(p,"quero uma camisa social",[{acao:"ajustar",texto:"Pus.",looks:[gr("l2","Jantar",["C1","P3","S3"])],tirar:[],avulsas:[]}]);
    confere(!r.vg.pecas.includes("C1")&&/C1 não está na mala/.test(r.fala),"com a viagem em curso, peça de casa não entra",r.fala);
    const larg=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);confere(larg[0]<=larg[1],"celular: nada rola para o lado",larg.join());

    log.push("Mala de trabalho");
    await p.evaluate(()=>apagarMala());await p.waitForFunction(()=>!state.viagem);
    r=await pede(p,"2 dias de trabalho com reunião",[{acao:"montar",viagem:{...vgP,tipo:"trab_reun",prog:"reunião"},candidatas:["K1","K2","C2","P2","P3","S1","A1"]},{texto:"Ok.",grupos:[gr("","Reunião",["K1","C2","P3","S1"],"terno")],avulsas:[]},{looks:[gr("l1","Reunião",["K2","C2","P2","S1","A1"],"terno")]}]);
    confere(r.ped.length===3&&/faltou o terno completo/.test(textoDe(r.ped[2]))&&r.vg.pecas.includes("K2")&&/Terno \(reunião/.test(await p.textContent("#vg-out")),"conferida e corrigida: terno na reunião",JSON.stringify(r.vg&&r.vg.pecas));

    log.push("Busca de peças");
    await aba(p,"pecas");await p.fill("#pcBusca","C2, S1");confere(await p.locator("#pecasGrid .tile").count()===2&&/na busca/.test(await p.textContent("#pcCont")),"busca por códigos");
    await p.fill("#pcBusca","camiseta");confere(await p.locator("#pecasGrid .tile").count()>=1,"busca por nome");await p.click("#pcLimpar");confere(await p.locator("#pecasGrid .tile").count()===28,"Limpar filtros limpa a busca");

    log.push("Backup do look, da mala e das conversas");
    await aba(p,"perfil");const dl=p.waitForEvent("download");await p.click("#bk-exp");const txt=fs.readFileSync(await(await dl).path(),"utf8");
    const antes=await p.evaluate(()=>({l:state.current.principal.pecas,v:state.viagem.pecas,c:CONV.look.msgs.length}));await ctx.close();
    ctx=await nav.newContext({serviceWorkers:"block"});await rotas(ctx);p=await abrir(ctx);await restaura(p,txt);await p.waitForFunction(()=>state.viagem&&state.current,null,{timeout:5000}).catch(()=>{});
    const dep=await p.evaluate(()=>({l:state.current&&state.current.principal.pecas,v:state.viagem&&state.viagem.pecas,c:CONV.look.msgs.length}));confere(JSON.stringify(dep)===JSON.stringify(antes),"vai e volta igual",JSON.stringify([antes,dep]));
    /* Backup do Guarda-roupas (mala por ocasião com tipo "passeio", look com campos a mais) e registro estranho */
    const g=backup();g.docs.push({id:"viagem",data:{kind:"viagem",modelo:"ocasioes",destino:"Serra",ida:dia(5),dias:2,pecas:["C1","P1","S1"],plano:[{id:"l1",titulo:"Sair",tipo:"passeio",pecas:["C1","P1","S1"],porque:"x"}],anterior:{pecas:"x"}}},
      {id:"look_atual",data:{kind:"look_atual",ocasiao:"Tribunal",quando:dia(1),principal:{pecas:["K1","C1","P1","S1"],porque:"x"},alternativa:null,avisos:[],traje:"expediente"}},{id:"conversa_look",data:{kind:"conversa",msgs:[{de:"eu",texto:"<b>oi</b>"},{de:"x"}]}},{id:"conversa_outra",data:{kind:"conversa",msgs:[]}});
    await restaura(p,g);await p.waitForFunction(()=>state.current&&state.current.ocasiao==="Tribunal"&&state.viagem.destino==="Serra",null,{timeout:5000}).catch(()=>{});
    confere(await p.evaluate(()=>state.current.ocasiao==="Tribunal"&&state.viagem.plano[0].tipo==="lazer"&&!state.viagem.anterior&&CONV.look.msgs.length===1),"aceita o backup atual do Guarda-roupas");
    confere(/1 registro\(s\) com formato inválido/.test(await p.textContent("#bk-status")),"registro com nome estranho fica de fora",await p.textContent("#bk-status"));

    log.push("Sem IA: Desfazer, trocar e Usei hoje");
    await aba(p,"look");confere(await p.isVisible('.lk-bar button:text-is("Ajustar")'),"sem chave: Ajustar e Outro na barra");
    await p.click('#lookOut .pc:has(.c:text-is("C1"))');await p.click('#trocaDlg button:text-is("Trocar")');await p.click('#trocaDlg .pc:has(.c:text-is("C2"))');confere(await p.evaluate(()=>state.current.principal.pecas.includes("C2")),"trocar com um toque");
    await p.click('.lk-bar .desfaz');confere(await p.evaluate(()=>state.current.principal.pecas.includes("C1")),"Desfazer");
    await aba(p,"viagem");confere(await p.isVisible('button:text-is("Montar um look por dia")')&&/Serra/.test(await p.textContent("#vg-out")),"mala por ocasião aparece sem a IA, com a opção de um look por dia");
    confere(!externos.length,"nenhum endereço externo fora da lista",externos.join());confere(!erros.length,"sem erros de JavaScript",erros.slice(0,4).join(" | "));
  }catch(e){falhas++;log.push("  ERRO  "+(e&&e.stack||e))}
  finally{await nav.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true})}
  console.log(log.join("\n"));console.log(`\n${ok} ok, ${falhas} falha(s)`);process.exit(falhas?1:0);
})();
