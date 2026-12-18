/* Montagem por regras, no próprio aparelho, quando não há chave da API (ou a chamada falha).
   Recebe as peças já filtradas pelo app (trabalho, estação e clima, descanso, rodízio, recusas, usos)
   e escolhe por formalidade, peças paradas há mais tempo e combinação simples de cores.
   Devolve a mesma estrutura que a resposta da IA, para o app conferir e corrigir do mesmo jeito. */
"use strict";
const Regras=(()=>{
  let H=null;/* ajudantes do app: subOf, ehBlazer, ehGravata, byCode, foraTend, fem, livreTrib */
  const init=h=>{H=h};
  const form=p=>Math.min(5,Math.max(1,Number(p.formalidade)||3));

  /* Famílias de cor: neutras combinam com tudo; duas cores fortes na mesma roupa pesam contra */
  const FAM=[["marinho",/marinho|navy|azul[- ]escuro/],["jeans",/jeans|denim|indigo/],["preto",/pret|grafite|chumbo/],["branco",/branc|off.?white|gelo|creme|marfim/],
    ["cinza",/cinz|mescla/],["bege",/beg|caqui|kh?aki|areia|camel|nude|cru\b/],["marrom",/marrom|caramelo|conhaque|chocolate|cafe|havana|tabaco|whisky|terra|ferrugem|camurca/],
    ["azul",/azul|celeste|turquesa/],["verde",/verde|oliva|musgo|militar/],["vermelho",/vermelh|vinho|bordo|marsala|grena/],["rosa",/rosa|salmao|lilas/],["amarelo",/amarel|mostarda|ocre/],["roxo",/roxo|violeta|berinjela/],["laranja",/laranja|coral/]];
  const NEUTRAS=new Set(["marinho","jeans","preto","branco","cinza","bege"]);
  function familia(p){const c=semAcento([p.cor,p.nome].join(" "));const f=FAM.find(([,r])=>r.test(c));return f?f[0]:""}
  const neutra=f=>!f||NEUTRAS.has(f);
  function penCor(a,b){if(!a||!b)return 0;const fa=familia(a),fb=familia(b);
    if(!fa||!fb)return 0;if(fa===fb&&!["jeans"].includes(fa))return neutra(fa)?0.8:1.6;if(!neutra(fa)&&!neutra(fb))return 1.4;return 0}
  /* Cinto e sapato da mesma família (marrom com marrom, preto com preto); reversível serve para os dois */
  function combinaCouro(cinto,sapato){if(!cinto||!sapato)return true;if(/revers/i.test(semAcento([cinto.nome,cinto.detalhe].join(" "))))return true;
    const a=familia(cinto),b=familia(sapato);if(!a||!b)return true;
    const grp=f=>f==="preto"?"preto":["marrom","bege","vermelho"].includes(f)?"marrom":"outro";return grp(a)===grp(b)||grp(a)==="outro"||grp(b)==="outro"}

  /* Alvo de formalidade (1 a 5) pelo pedido */
  function alvoDe(oc,ctx){
    const s=semAcento(oc);
    if(ctx.terno)return H.fem()?4.5:5;
    if(ctx.trab)return 4;
    if(/casamento|formatura|cerimonia|gala|black tie|solenidade|posse|batizado|velorio/.test(s))return 4.5;
    if(/academia|treino|muscula|corrida|caminhada|esporte|ginastica|praia|piscina|litoral/.test(s))return 1;
    if(/mercado|feira|farmacia|padaria|casa|barbeiro|cabeleireiro|lotérica|loterica|correio/.test(s))return 1.5;
    if(/jantar|restaurante|teatro|encontro|aniversario|festa|igreja|missa|culto|evento|reuniao|entrevista|medico|consulta/.test(s))return 3;
    if(/passeio|shopping|cinema|bar\b|almoco|cafe|viagem|fim de semana|parque|show|churrasco|jogo/.test(s))return 2.5;
    return 2.5;
  }
  const diasDesde=(iso,hoje)=>iso?Math.max(0,Math.round((new Date(hoje+"T12:00:00")-new Date(iso+"T12:00:00"))/864e5)):999;

  /* Nota de cada peça (menor é melhor) */
  function nota(p,ctx,alvo){
    let n=1.2*Math.abs(form(p)-alvo);
    const d=diasDesde(ctx.visto[p.code],ctx.hoje);n-=Math.min(2,d/30);
    if(ctx.sugRecentes.has(p.code))n+=2;
    if(ctx.evitar.has(p.code))n+=6;
    if(ctx.manter.has(p.code))n-=12;
    if(ctx.bonus&&ctx.bonus[p.code])n+=ctx.bonus[p.code];
    if(ctx.usoAlvo&&ctx.usoAlvo(p))n-=2;
    n+=ctx.rnd()*0.6;
    return n;
  }
  const melhor=(lista,f)=>lista.length?lista.map(p=>[p,f(p)]).sort((a,b)=>a[1]-b[1])[0][0]:null;

  /* Um look: devolve os códigos e o "como usar" */
  function umLook(ctx,alvo){
    if(H.fem())return umLookF(ctx,alvo);
    const disp=ctx.disp,de=c=>disp.filter(p=>p.cat===c);
    const {quente,semCasaco,frio,muitoFrio}=faixaTemp(ctx);
    const eRegata=p=>/regata/i.test(p.nome||""),eCamiseta=p=>/camiseta|t-shirt/i.test(p.nome||"")&&!/\bpolo\b/i.test(p.nome||"");
    const ePolo=p=>/\bpolo\b/i.test(p.nome||"");
    const nt=p=>nota(p,ctx,alvo);
    let pecas=[],terno=null;

    /* Terno completo: em dia de evento, ou às vezes no trabalho em dia frio, para os ternos não ficarem parados */
    const pares=de("K").filter(k=>k.terno).map(k=>[k,disp.find(q=>q.code===k.terno&&q.cat==="P")]).filter(([,c])=>c);
    const querTerno=ctx.terno||(ctx.trab&&frio&&!ctx.semBlz&&ctx.rnd()<0.3)||alvo>=4.5;
    if(querTerno&&pares.length){terno=melhor(pares.map(([k,c])=>({k,c,code:k.code})),x=>nt(x.k)+nt(x.c));pecas.push(terno.k.code,terno.c.code)}

    /* Calça ou bermuda */
    let baixo=terno?terno.c:null;
    if(!baixo){
      const calcas=de("P").filter(p=>!p.terno||p.ternoSep),berms=de("B");
      const querBerm=berms.length&&!ctx.trab&&alvo<=3&&(quente||ctx.usoPraiaTreino);
      const lista=querBerm?berms:(calcas.length?calcas:berms.length?berms:de("P"));
      baixo=melhor(lista,nt);if(baixo)pecas.push(baixo.code);
    }
    /* Parte de cima: camisa (social quando formal), polo ou camiseta; regata só no calor ou no treino */
    const cimas=de("C").filter(p=>!eRegata(p)||quente||ctx.usoPraiaTreino);
    const cimaNota=p=>nt(p)+penCor(p,baixo)+((alvo>=4&&(ePolo(p)||eCamiseta(p)))?3:0)+((alvo<=1.5&&!eCamiseta(p)&&!eRegata(p))?1:0);
    let cima=melhor(cimas.length?cimas:de("C"),cimaNota);
    if(cima)pecas.push(cima.code);
    /* Blazer: obrigatório no trabalho (salvo "sem blazer"); comum em ocasião formal */
    let blazer=terno?terno.k:null;
    if(!blazer&&!ctx.semBlz&&(ctx.exigeBlz||(alvo>=4&&!semCasaco))){const bl=de("K").filter(H.ehBlazer);blazer=melhor(bl,p=>nt(p)+penCor(p,baixo)*0.5);if(blazer)pecas.push(blazer.code)}
    /* Agasalho no frio (malha, casaco ou jaqueta) */
    if(frio&&(!blazer||muitoFrio)){const ag=de("K").filter(p=>!H.ehBlazer(p)&&p!==blazer);const k=melhor(ag,p=>nt(p)+(muitoFrio&&/sobretudo|casaco|jaqueta|parka|trench/i.test(p.nome||"")?-1:0));if(k)pecas.push(k.code)}
    if(!cima&&!semCasaco&&!pecas.some(c=>c[0]==="K")){const k=melhor(de("K"),nt);if(k)pecas.push(k.code)}
    /* Sapato */
    const sap=melhor(de("S"),p=>nt(p)+(ehBaixoCasual(baixo)&&ehSapatoSocial(p)?8:0));if(sap)pecas.push(sap.code);
    /* Acessórios: cinto com calça (cor do sapato), relógio, óculos de sol, gravata */
    const acs=de("A"),sub=p=>H.subOf(p);
    let cinto=null;
    if(baixo&&baixo.cat==="P"){cinto=melhor(acs.filter(p=>sub(p)==="Cintos"),p=>nt(p)+(combinaCouro(p,sap)?0:5));if(cinto)pecas.push(cinto.code)}
    const rel=melhor(acs.filter(p=>sub(p)==="Relógios"),p=>nt(p)+(alvo<=2&&/smart|esport/i.test(semAcento(p.nome))?-1:0)+(alvo>=3.5&&/smart|esport/i.test(semAcento(p.nome))?2:0));if(rel)pecas.push(rel.code);
    if(ctx.sol&&!ctx.trab&&alvo<=3.5){const oc=melhor(acs.filter(p=>sub(p)==="Óculos"),nt);if(oc)pecas.push(oc.code)}
    let grav=null;
    if(ctx.exigeGrav||terno&&(ctx.terno||alvo>=4.5)){grav=melhor(acs.filter(H.ehGravata),p=>nt(p)+penCor(p,cima)*0.7);if(grav)pecas.push(grav.code)}
    return {pecas:[...new Set(pecas)],porque:comoUsar({cima,blazer,terno,grav,cinto,ctx,alvo})};
  }
  /* Faixas de temperatura pela máxima do dia (°C) */
  const faixaTemp=ctx=>({quente:ctx.maxT!=null&&ctx.maxT>=27,semCasaco:ctx.maxT!=null&&ctx.maxT>=CALOR_SEM_CASACO,frio:ctx.maxT!=null&&ctx.maxT<=18,muitoFrio:ctx.maxT!=null&&ctx.maxT<=12});
  /* Fecha o "como usar": a frase das peças (f1) e a do clima (chuva, manhã fria), cada uma com inicial maiúscula */
  function fraseComoUsar(f1,ctx){
    let s=f1.length?f1[0].charAt(0).toUpperCase()+f1.join(", ").slice(1)+".":"";
    const f2=[];
    if(ctx.chuva!=null&&ctx.chuva>=50)f2.push("leve guarda-chuva (chance de chuva de "+Math.round(ctx.chuva)+"%)");
    if(ctx.minT!=null&&ctx.maxT!=null&&ctx.maxT-ctx.minT>=8&&ctx.minT<=15)f2.push("manhã fria: use camadas que possam ser tiradas");
    if(f2.length)s+=(s?" ":"")+f2[0].charAt(0).toUpperCase()+f2.join("; ").slice(1)+".";
    return s||"Combinação escolhida pela formalidade da ocasião e pelas peças paradas há mais tempo.";
  }
  /* "Como usar" em até duas frases curtas */
  function comoUsar({cima,blazer,terno,grav,cinto,ctx,alvo}){
    const f1=[];
    if(cima){const casual=/camiseta|t-shirt|\bpolo\b|regata/i.test(cima.nome||"");
      if(!casual||blazer||ctx.trab||alvo>=4)f1.push((/\bpolo\b/i.test(cima.nome||"")?"Polo":"Camisa")+" para dentro");
      else f1.push((/\bpolo\b/i.test(cima.nome||"")?"Polo":/regata/i.test(cima.nome||"")?"Regata":"Camiseta")+" para fora");
      if(!casual&&!grav&&!terno)f1.push("um botão aberto no colarinho")}
    if(terno)f1.push("paletó fechado em pé e aberto sentado");else if(blazer)f1.push("blazer aberto");
    if(grav&&!terno&&ctx.trab)f1.push("gravata junto, para uma reunião de última hora");
    if(cinto)f1.push("cinto da cor do sapato");
    return fraseComoUsar(f1,ctx);
  }
  /* ---- Modo feminino: vestido ou parte de cima e de baixo, bolsa e acessórios com um ponto de destaque ---- */
  const metal=p=>{const t=semAcento([p.nome,p.cor,p.detalhe,p.tecido].join(" "));return /dourad|ouro|gold|bronze|cobre/.test(t)?"d":/prata|pratead|silver|aco\b|ródio|rodio/.test(t)?"p":""};
  const grande=p=>/maxi|grande|statement|volumos|marcante/.test(semAcento([p.nome,p.detalhe].join(" ")));
  function umLookF(ctx,alvo){
    const disp=ctx.disp,de=c=>disp.filter(p=>p.cat===c),sub=p=>H.subOf(p);
    const {quente,semCasaco,frio,muitoFrio}=faixaTemp(ctx);
    const treino=ctx.usoPraiaTreino&&alvo<=1.5,noite=/jantar|festa|noite|teatro|casamento|formatura|aniversario|bar\b|show/.test(semAcento(ctx.ocasiao));
    const nt=p=>nota(p,ctx,alvo);const pecas=[];
    /* Base: vestido (ou macacão) ou parte de cima com calça, saia, short ou bermuda */
    const curtos=p=>p.cat==="B"&&(ctx.trab||alvo>=3.5||frio);
    const baixos=[...de("P"),...de("J"),...de("B").filter(p=>!curtos(p))].filter(p=>!(p.cat==="B"&&!quente&&!ctx.usoPraiaTreino&&alvo>2));
    const vest=melhor(de("V").filter(p=>!(frio&&/alca|tomara|regata/.test(semAcento(p.nome)))),p=>nt(p)-(noite?0.5:0));
    let baixo=melhor(baixos.length?baixos:[...de("P"),...de("J"),...de("B")],nt);
    let cima=null,vestido=null;
    const cimas=de("C").filter(p=>!/regata|cropped/.test(semAcento(p.nome))||quente||treino||alvo<=2.5);
    const melhorCima=b=>melhor(cimas.length?cimas:de("C"),p=>nt(p)+penCor(p,b)+((alvo>=4&&/camiseta|regata|cropped/.test(semAcento(p.nome)))?3:0));
    if(vest&&!treino){const c=baixo?melhorCima(baixo):null;
      const notaCombo=baixo&&c?(nt(baixo)+nt(c))/2+penCor(c,baixo)*0.5:99;
      if(!baixo||!c||nt(vest)<=notaCombo+ctx.rnd()*0.8-0.2)vestido=vest}
    if(vestido)pecas.push(vestido.code);
    else{if(baixo)pecas.push(baixo.code);cima=melhorCima(baixo);if(cima)pecas.push(cima.code)}
    const base=vestido||cima;
    /* Terceira peça: blazer em ocasião formal (sem calor), agasalho no frio */
    let blazer=null;
    if(!ctx.semBlz&&alvo>=4&&!semCasaco){blazer=melhor(de("K").filter(H.ehBlazer),p=>nt(p)+penCor(p,base)*0.5);if(blazer)pecas.push(blazer.code)}
    if(frio&&(!blazer||muitoFrio)){const k=melhor(de("K").filter(p=>p!==blazer&&!H.ehBlazer(p)),p=>nt(p)+(muitoFrio&&/sobretudo|casaco|trench|parka/.test(semAcento(p.nome))?-1:0));if(k)pecas.push(k.code)}
    if(!base&&!semCasaco&&!pecas.some(c=>c[0]==="K")){const k=melhor(de("K"),nt);if(k)pecas.push(k.code)}
    /* Sapato: salto e sapatilha nas ocasiões formais, tênis e rasteira no casual, tênis no treino */
    const sap=melhor(de("S"),p=>{const t=semAcento(p.nome);return nt(p)+(treino&&!/tenis/.test(t)?4:0)+(alvo>=4&&/tenis|rasteir|chinelo/.test(t)?3:0)+(alvo<=2&&/salto|scarpin|stiletto/.test(t)?2:0)});
    if(sap)pecas.push(sap.code);
    /* Bolsa: estruturada no trabalho, menor à noite, transversal ou mochila no casual */
    let bolsa=null;
    if(!treino){bolsa=melhor(de("L"),p=>{const t=semAcento([p.nome,p.detalhe].join(" "));return nt(p)+(noite&&!/clutch|carteira|pequen|mini/.test(t)?1.5:0)+(ctx.trab&&/clutch|mochila|praia|palha/.test(t)?3:0)+(!ctx.trab&&!noite&&/clutch/.test(t)?1.5:0)});if(bolsa)pecas.push(bolsa.code)}
    /* Acessórios: um destaque (brinco ou colar) e o resto discreto, com o mesmo metal */
    const acs=de("A"),destaques=[];
    if(!treino){
      const brinco=melhor(acs.filter(p=>sub(p)==="Brincos"),p=>nt(p)+(ctx.trab&&grande(p)?1.5:0)+(noite&&!grande(p)?0.5:0));
      if(brinco){pecas.push(brinco.code);destaques.push(brinco)}
      const mt=brinco?metal(brinco):"";
      const mesmoMetal=p=>!mt||!metal(p)||metal(p)===mt?0:2.5;
      if(alvo>=2){
        const colar=melhor(acs.filter(p=>sub(p)==="Colares"),p=>nt(p)+mesmoMetal(p)+(brinco&&grande(brinco)?(grande(p)?6:1.5):0)+(grande(p)&&ctx.trab?1:0));
        if(colar&&!(brinco&&grande(brinco)&&grande(colar))){pecas.push(colar.code);destaques.push(colar)}
        else{const pul=melhor(acs.filter(p=>sub(p)==="Pulseiras"),p=>nt(p)+mesmoMetal(p));if(pul){pecas.push(pul.code);destaques.push(pul)}}
      }
      if(frio&&!destaques.some(p=>sub(p)==="Colares")){const l=melhor(acs.filter(p=>sub(p)==="Lenços"),nt);if(l)pecas.push(l.code)}
      if((baixo&&!vestido&&["P","J"].includes(baixo.cat)&&alvo>=3&&ctx.rnd()<0.5)||(vestido&&/cintur|cinto/.test(semAcento(vestido.obs+" "+vestido.detalhe)))){
        const ci=melhor(acs.filter(p=>sub(p)==="Cintos"),p=>nt(p)+penCor(p,sap)*0.5);if(ci)pecas.push(ci.code)}
      const rel=melhor(acs.filter(p=>sub(p)==="Relógios"),p=>nt(p)+mesmoMetal(p)+(noite?1.5:0));if(rel&&!noite)pecas.push(rel.code);
      if(ctx.sol&&!ctx.trab&&alvo<=3.5){const oc=melhor(acs.filter(p=>sub(p)==="Óculos"),nt);if(oc)pecas.push(oc.code)}
    }else{const rel=melhor(acs.filter(p=>sub(p)==="Relógios"&&/smart|esport/.test(semAcento(p.nome))),nt);if(rel)pecas.push(rel.code)}
    return {pecas:[...new Set(pecas)],porque:comoUsarF({cima,vestido,baixo,blazer,destaques,bolsa,ctx,alvo,treino})};
  }
  function comoUsarF({cima,vestido,baixo,blazer,destaques,bolsa,ctx,treino}){
    const f1=[];
    if(vestido)f1.push(/macac/.test(semAcento(vestido.nome))?"Macacão como peça única":"Vestido como peça principal");
    else if(cima){const t=semAcento(cima.nome);f1.push(/camisa/.test(t)?(baixo&&baixo.cat==="J"?"camisa para dentro da saia":"camisa para dentro ou meio para dentro"):/cropped|body/.test(t)?"blusa por fora":"blusa "+(baixo&&["J","P"].includes(baixo.cat)?"para dentro, marcando a cintura":"por fora"))}
    if(blazer)f1.push("blazer aberto");
    if(destaques.length&&!treino){const d=destaques[0];f1.push("destaque no "+(H.subOf(d)==="Brincos"?"brinco":H.subOf(d)==="Colares"?"colar":"acessório")+", o resto discreto")}
    return fraseComoUsar(f1,ctx);
  }
  function lacunaF(ctx,alvo){
    const tem=(c,f)=>ctx.todas.some(p=>p.cat===c&&!p.indisponivel&&(!f||f(p)));
    if(!tem("S"))return {item:"sapato versátil",cor:"nude ou preto",tecido:"couro",motivo:"para fechar qualquer look"};
    if(!tem("L"))return {item:"bolsa estruturada média",cor:"caramelo ou preto",tecido:"couro",motivo:"acompanha o trabalho e o dia a dia"};
    if(!tem("A",p=>H.subOf(p)==="Brincos"))return {item:"brinco de argola média",cor:"dourado ou prateado",tecido:"metal",motivo:"ilumina o rosto e combina com quase tudo"};
    if(alvo>=4&&!ctx.todas.some(H.ehBlazer))return {item:"blazer de alfaiataria",cor:"preto, off-white ou caramelo",tecido:"alfaiataria leve",motivo:"para o trabalho e ocasiões formais"};
    if(ctx.maxT!=null&&ctx.maxT<=12&&!tem("K",p=>!H.ehBlazer(p)))return {item:"casaco de frio",cor:"camel ou cinza",tecido:"lã",motivo:"para dias frios"};
    return {item:"",cor:"",tecido:"",motivo:""};
  }
  /* Lacuna simples: o que faltou para a ocasião */
  function lacuna(ctx,alvo,look){
    if(H.fem())return lacunaF(ctx,alvo);
    const tem=c=>ctx.todas.some(p=>p.cat===c&&!p.indisponivel);
    const cats=new Set(look.pecas.map(c=>c[0]));
    if(!tem("S"))return {item:"sapato versátil",cor:"marrom ou preto",tecido:"couro",motivo:"para fechar qualquer look"};
    if(!tem("P")&&!tem("B"))return {item:"calça chino",cor:"cáqui ou marinho",tecido:"sarja de algodão",motivo:"base do dia a dia"};
    if(alvo>=4&&!ctx.todas.some(p=>p.cat==="C"&&form(p)>=4))return {item:"camisa social",cor:"branca ou azul-clara",tecido:"algodão",motivo:"para o trabalho e ocasiões formais"};
    if(ctx.exigeBlz&&!ctx.todas.some(H.ehBlazer))return {item:"blazer",cor:"marinho",tecido:"lã fria",motivo:"o trabalho pede blazer"};
    if(ctx.maxT!=null&&ctx.maxT<=12&&!cats.has("K")&&!ctx.todas.some(p=>p.cat==="K"&&!H.ehBlazer(p)))return {item:"casaco de frio",cor:"cinza ou marinho",tecido:"lã",motivo:"para dias frios"};
    return {item:"",cor:"",tecido:"",motivo:""};
  }
  /* Lê o pedido de ajuste: códigos citados, peças indisponíveis, tipos recusados, formalidade e gosto */
  const PALAVRA_IND=/lavanderia|suj[ao]|sem passar|emprestad|molhad|indispon|lavando|costureira|conserto|amassad/;
  const TIPOS_CAT=[["C",/camisa|camiseta|polo|regata|blusa/],["PB",/\bcalcas?\b|bermuda|short|saia/],["S",/sapato|calcado|tenis|mocassim|bota|chinelo|sandalia|sapatilha/],["K",/blazer|paleto|casaco|malha|jaqueta|sueter|cardigan|sobretudo/],["G",/gravata/],["T",/cinto/],["R",/relogio/],["O",/oculos/]];
  const PARADAS=new Set("a o as os um uma de da do das dos que e com para pra no na nos nas mais muito menos esse essa este esta isso hoje".split(" "));
  function lerCritica(critica,anterior){
    const t=String(critica||""),s=semAcento(t),out={recusadas:[],indisponiveis:[],tipos:[],delta:0,aprendizado:"",trocar:new Set()};
    if(!t)return out;
    const ind=PALAVRA_IND.test(s);
    /* Peça citada pelo código: indisponível (lavanderia…), recusada só quando o texto pede para tirar ou trocar; descrever a peça
       ("a C07 é azul-marinho") ou pedir para incluí-la não a recusa, e a que vem depois de "pela"/"por" ("troca a C3 pela C5") é a desejada
       (desde 18/12/2026; antes, toda peça citada era recusada) */
    const RE_RECUSA=/\btir|\bsem\b|troc|nao quer|nao gost|nao curt|outr[ao]\b|\bmud|evit|nunca|odeio|detesto|\bfora\b|nao us/;
    const partes=s.split(/\b(?:pel[ao]|por)\b/),pedeTirar=RE_RECUSA.test(partes[0]);
    const desejadas=new Set(codigosNoTexto(partes.slice(1).join(" ")));
    codigosNoTexto(t).forEach(c=>{const p=H.byCode(c);if(!p)return;if(ind)out.indisponiveis.push(p.code);else if(pedeTirar&&!desejadas.has(c))out.recusadas.push(p.code)});
    if(/mais formal|muito casual|informal demais|casual demais|mais arrumad|mais elegante/.test(s))out.delta=1;
    if(/menos formal|mais casual|muito formal|formal demais|mais despojad|mais leve|mais simples/.test(s))out.delta=-1;
    /* "troca a camisa", "outra calça", "não gostei do sapato": troca a peça daquele tipo no look atual */
    /* Em "não gosto de X com Y", só X é trocado: Y é o contexto ("calçado" não é "calça", desde 18/12/2026) */
    const iCom=s.search(/\bcom\b/),antesCom=iCom>0?s.slice(0,iCom):"";
    const sTroca=antesCom&&/nao gost|nao curt|nao combina|odeio|detesto/.test(antesCom)&&TIPOS_CAT.some(([,r])=>r.test(antesCom))?antesCom:s;
    if(/troc|outr[ao]|mud|nao gost|nao curt|tira|tirar|sem /.test(s))TIPOS_CAT.forEach(([k,r])=>{if(r.test(sTroca))out.trocar.add(k)});
    /* "sem jeans", "nada de camiseta", "não quero moletom": tipo recusado */
    const re=/(?:\bsem|nada de|nao quero|evit[ae]r?|nunca)\s+([a-zà-ÿ-]{3,20})(?:\s+([a-zà-ÿ-]{3,20}))?/g;let m;
    while((m=re.exec(s))){let w=m[1];if(PARADAS.has(w)&&m[2])w=m[2];if(PARADAS.has(w)||/^(blazer|paleto|gravata)$/.test(w))continue;out.tipos.push(w)}
    out.tipos=[...new Set(out.tipos)].slice(0,5);
    if(/nao gosto|prefiro|nunca|sempre|odeio|detesto|nao combina/.test(s)&&!out.recusadas.length)out.aprendizado=t.replace(/\s+/g," ").trim().slice(0,200);
    if(anterior&&out.trocar.size&&!ind){
      const doLook=[...((anterior.principal||{}).pecas||[]),...((anterior.alternativa||{}).pecas||[])];
      doLook.forEach(c=>{const p=H.byCode(c);if(!p)return;const k=p.cat==="C"?"C":["P","B","J"].includes(p.cat)?"PB":p.cat==="S"?"S":p.cat==="K"?"K":
        H.ehGravata(p)?"G":H.subOf(p)==="Cintos"?"T":H.subOf(p)==="Relógios"?"R":H.subOf(p)==="Óculos"?"O":"";
        if(out.trocar.has(k)&&!(k==="G"&&/sem gravata/.test(s)))out.recusadas.push(c)});
    }
    out.recusadas=[...new Set(out.recusadas)];out.indisponiveis=[...new Set(out.indisponiveis)];
    return out;
  }
  function sorteio(seed){let x=(seed>>>0)||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)%10000)/10000}}

  /* Look principal e alternativa (a alternativa troca a parte de cima e a calça) */
  function montarLook(c){
    const ctx={...c,manter:c.manter||new Set(),evitar:new Set(c.evitar||[]),sugRecentes:new Set(c.sugRecentes||[]),rnd:sorteio(c.seed||Date.now())};
    const crit=c.critica?lerCritica(c.critica,c.anterior):null;
    if(crit){const fora=new Set([...crit.recusadas,...crit.indisponiveis]);ctx.disp=ctx.disp.filter(p=>!fora.has(p.code));
      fora.forEach(x=>ctx.manter.delete(x))}
    const alvo=Math.min(5,Math.max(1,alvoDe(c.ocasiao,c)+(crit?crit.delta:0)));
    const principal=umLook(ctx,alvo);
    const ctx2={...ctx,evitar:new Set([...ctx.evitar,...principal.pecas.filter(x=>/^[CPBJV]/.test(x))]),manter:new Set([...ctx.manter].filter(x=>!principal.pecas.includes(x)||/^[ASK]/.test(x)))};
    const alternativa=umLook(ctx2,alvo);
    return {principal,alternativa,lacuna:lacuna(ctx,alvo,principal),correcoes:[],aprendizado:crit?crit.aprendizado:"",
      indisponiveis:crit?crit.indisponiveis:[],recusadas:crit?crit.recusadas:[],tipos_recusados:crit?crit.tipos:[]};
  }

  /* Mala: um look por dia, com mala enxuta (repete calças, blazers e sapatos; varia as camisas) */
  function montarMala(c){
    const rnd=sorteio(c.seed||Date.now()),trabVg=c.tipoVg==="trab"||c.tipoVg==="trab_reun";
    const n=Math.max(1,Math.min(30,c.dias));
    const sProg=semAcento(c.prog);
    /* Quantos dias de terno: "2 reuniões", "3 eventos"; sem número, todos os dias de trabalho */
    let nTerno=0;if(c.tipoVg==="trab_reun"){const m=/(\d+)\s*(reuni|event|sess|solenid|audienc|palestr)/.exec(sProg);nTerno=m?Math.min(n,Number(m[1])):n}
    const limSap=c.bag==="mao"||c.bag==="mao_mochila"?2:3;
    const naMala=new Set(c.incluidas||[]),usoCam={};const dias=[];
    for(let i=0;i<n;i++){
      const tipo=!trabVg?"lazer":i<nTerno?"terno":"trabalho";
      const trab=tipo!=="lazer";
      const clima=(c.climaDias||[])[i]||{};
      const bonus={};
      c.pool.forEach(p=>{if(naMala.has(p.code)){if(["P","B","J","K","S","A","L"].includes(p.cat))bonus[p.code]=-3;if(p.cat==="C"||p.cat==="V")bonus[p.code]=3*(usoCam[p.code]||0)}});
      const sapMala=c.pool.filter(p=>p.cat==="S"&&naMala.has(p.code));
      const temMarca=c.pool.some(p=>p.tribunal);
      let disp=c.pool.filter(p=>!trab||!temMarca||p.tribunal||H.livreTrib(p));
      if(sapMala.length>=limSap)disp=disp.filter(p=>p.cat!=="S"||naMala.has(p.code));
      if(c.pool.filter(p=>p.cat==="L"&&naMala.has(p.code)).length>=2)disp=disp.filter(p=>p.cat!=="L"||naMala.has(p.code));
      const temBlz=disp.some(H.ehBlazer),temGrav=disp.some(H.ehGravata);
      const ctx={disp,todas:c.pool,ocasiao:trab?"trabalho":(c.destino?"passeio em "+c.destino:"passeio"),trab,terno:tipo==="terno",
        exigeBlz:trab&&!c.semBlz&&temBlz&&!(H.fem()),semBlz:c.semBlz,exigeGrav:trab&&temGrav&&!(H.fem()),maxT:clima.max??c.maxT??null,minT:clima.min??null,chuva:clima.chuva??null,sol:clima.sol??false,
        visto:{},hoje:c.hoje,sugRecentes:new Set(),evitar:new Set(),manter:new Set(),bonus,rnd};
      const alvo=alvoDe(ctx.ocasiao,ctx);
      const l=umLook(ctx,alvo);
      l.pecas.forEach(x=>{naMala.add(x);const p=H.byCode(x);if(p&&(p.cat==="C"||p.cat==="V"))usoCam[x]=(usoCam[x]||0)+1});
      dias.push({titulo:"Dia "+(i+1)+" — "+(tipo==="terno"?"reunião ou evento":tipo==="trabalho"?"trabalho":"lazer"),tipo,pecas:l.pecas,porque:l.porque});
    }
    const dicas=H.fem()?(c.bag==="mao"||c.bag==="mao_mochila"?"Viaje com o sapato mais pesado e o casaco no corpo; acessórios pequenos num nécessaire, para não embaraçar.":"Leve os acessórios num nécessaire com divisórias e os vestidos dobrados com papel de seda."):c.bag==="mao"||c.bag==="mao_mochila"?"Viaje com o blazer (ou casaco) e o sapato mais pesado no corpo para aliviar a mala.":c.bag==="mao_desp"?"Ternos e sapatos sociais na despachada, de preferência em porta-terno.":"Leve os ternos pendurados ou em porta-terno.";
    return {pecas:[...naMala],dias,dicas,faltas:""};
  }
  return {init,montarLook,montarMala,lerCritica};
})();
