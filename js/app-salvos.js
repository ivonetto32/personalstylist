/* Aba Salvos: lacunas, resumo e looks salvos */

/* Lacunas: item curto com cor, tecido e motivo; a chave junta nomes iguais (sem acento, sem pontuação) */
function chaveLac(t){return semAcento(String(t||"")).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim()}
function normLacuna(x){const t=(v,n)=>String((x&&typeof x==="object"&&v)||"").replace(/\s+/g," ").trim().slice(0,n);
  if(!x||typeof x!=="object")return null;const l={item:t(x.item,60),cor:t(x.cor,80),tecido:t(x.tecido,80),motivo:t(x.motivo,160)};
  if(!l.item||/guarda.?chuva|capa de chuva|^nada\b/i.test(l.item))return null;return l}
function textoLacuna(l){if(!l)return "";const det=[l.cor,l.tecido].filter(Boolean).join(", ");return l.item+(det?" ("+det+")":"")+(l.motivo?" — "+l.motivo:"")}
function lacTxt(){const L=state.lacunas||{};const vist=new Map();(Array.isArray(L.lista)?L.lista:[]).forEach(x=>{const it=x.item||"";if(it)vist.set(chaveLac(it),it)});
  const ign=new Set(Array.isArray(L.ignoradas)?L.ignoradas:[]);const ja=[...vist].filter(([k])=>!ign.has(k)).map(([,v])=>v);
  return (ja.length?"\nLacunas já registradas (se for a mesma peça, use exatamente o mesmo item): "+ja.join("; ")+".":"")+(ign.size?"\nEle já tem estas peças, não aponte como lacuna: "+[...ign].join("; ")+".":"")}
/* Lacunas da lista que ainda valem (uma por item, sem as marcadas "Já tenho") */
function lacunasAtivas(){const L=state.lacunas||{},ign=new Set(Array.isArray(L.ignoradas)?L.ignoradas:[]),m=new Map();
  (Array.isArray(L.lista)?L.lista:[]).forEach(x=>{const it=String((x&&x.item)||"").trim();if(!it)return;const ch=chaveLac(it);if(!ch||ign.has(ch))return;
    const o=m.get(ch);if(!o||String(x.data||"")>=o.data)m.set(ch,{ch,item:it.slice(0,60),cor:String(x.cor||"").slice(0,80),tecido:String(x.tecido||"").slice(0,80),data:String(x.data||"")})});
  return [...m.values()]}
/* "Já tenho": tira a lacuna da lista e não deixa voltar */
async function lacunaJaTenho(ch){const L=state.lacunas||{kind:"lacunas",lista:[]};
  const novo={kind:"lacunas",lista:(Array.isArray(L.lista)?L.lista:[]).filter(x=>chaveLac(x.item||x.texto)!==ch),ignoradas:[...new Set([...(Array.isArray(L.ignoradas)?L.ignoradas:[]),ch])]};
  await state.col.doc("lacunas").set(novo);state.lacunas=novo}
/* Depois do cadastro: lacunas que as peças novas parecem preencher, cada uma com botão para tirar da lista */
function blocoLacunasPreenchidas(lista){
  const n=document.createElement("div");n.className="notice";n.style.marginBottom="0";
  const t=document.createElement("strong");t.textContent=lista.length===1?"Esta peça nova parece preencher uma lacuna:":"As peças novas parecem preencher estas lacunas:";n.append(t);
  lista.forEach(a=>{const r=document.createElement("div");r.style.marginTop="8px";
    const tx=document.createElement("div");tx.textContent=a.codes.join(", ")+" → "+a.item.charAt(0).toUpperCase()+a.item.slice(1)+([a.cor,a.tecido].filter(Boolean).length?" ("+[a.cor,a.tecido].filter(Boolean).join(", ")+")":"");
    const row=document.createElement("div");row.className="row";row.style.marginTop="4px";
    const ok=document.createElement("button");ok.type="button";ok.className="btn sm";ok.textContent="Tirar da lista";ok.setAttribute("aria-label","Tirar da lista de lacunas: "+a.item);
    const no=document.createElement("button");no.type="button";no.className="btn ghost sm";no.textContent="Não é essa";
    ok.onclick=async()=>{ok.disabled=no.disabled=true;try{await lacunaJaTenho(a.ch);row.replaceChildren(Object.assign(document.createElement("span"),{textContent:"Tirada da lista de lacunas."}));renderResumo()}catch{ok.disabled=no.disabled=false;ok.textContent="Não foi possível salvar. Tentar de novo"}};
    no.onclick=()=>row.replaceChildren(Object.assign(document.createElement("span"),{textContent:"Mantida na lista."}));
    row.append(ok,no);r.append(tx,row);n.append(r)});
  return n}
/* Resumo: peças por categoria, mais usadas, paradas (candidatas a doação) e lacunas que o assessor apontou.
   Usa só os looks marcados como usados. */
function renderResumo(){
  const box=$("#resumo");if(!box)return;box.innerHTML="";box.className="rs";
  const nota=t=>{const p=document.createElement("p");p.className="nota";p.textContent=t;return p};
  const tit=t=>{const h=document.createElement("h4");h.textContent=t;return h};
  const grade=lista=>{const g=document.createElement("div");g.className="rs-grid";lista.forEach(([p,txt])=>g.append(pecaCard(p.code,txt)));return g};
  if(!state.pieces.length){box.append(nota("Cadastre peças para ver o resumo."));return}
  /* Números em cartões: total e cada categoria */
  /* Cartões clicáveis: abrem a aba Peças com o filtro da categoria; Separadas abre a lista das indisponíveis abaixo */
  const k=document.createElement("div");k.className="rs-cards";
  const irPecas=cat=>{state.cat=cat;state.sub="";state.uso="";document.querySelector('nav button[data-tab="pecas"]').click();renderPecas();window.scrollTo({top:0})};
  const nSep=state.pieces.filter(p=>p.indisponivel).length,nTend=state.pieces.filter(p=>foraTend(p)).length;
  [["Peças",state.pieces.length,"todas",true],...CATF.map(([c,l])=>[l,state.pieces.filter(p=>noFiltro(p,c)).length,c]).filter(x=>x[1]),...(nSep?[["Separadas",nSep,"sep"]]:[]),...(nTend?[["Fora da tendência",nTend,"tend"]]:[])]
    .forEach(([l,n,cat,tot])=>{const d=document.createElement("button");d.type="button";if(tot)d.className="tot";const b=document.createElement("b");b.textContent=n;const s=document.createElement("span");s.textContent=l;d.append(b,s);
      d.setAttribute("aria-label",n+" "+l+". "+(cat==="sep"?"Mostrar as separadas":"Ver na aba Peças"));
      d.onclick=()=>irPecas(cat);k.append(d)});
  box.append(k);
  const vezes={},ultimo={};let totalUsos=0;
  state.looks.forEach(l=>{const us=usosDe(l).filter(dt=>dt<=today());totalUsos+=us.length;if(!us.length)return;const u=us[us.length-1];
    (l.pecas||[]).forEach(c=>{vezes[c]=(vezes[c]||0)+us.length;if(!ultimo[c]||u>ultimo[c])ultimo[c]=u})});
  const br=d=>d.split("-").reverse().join("/");
  if(!totalUsos)box.append(nota("Marque looks como usados (“Usei hoje”) para ver aqui as peças mais usadas e as paradas."));
  else{
    box.append(tit("Mais usadas nos últimos 3 meses"));
    {const fx=grade(state.pieces.filter(p=>vezes[p.code]).sort((a,b)=>vezes[b.code]-vezes[a.code]||a.code.localeCompare(b.code)).slice(0,10)
      .map(p=>[p,vezes[p.code]+" vez"+(vezes[p.code]===1?"":"es")]));fx.classList.add("faixa");box.append(fx)}
    /* Paradas: sem uso há 90 dias ou nunca usadas; peças cadastradas há menos de 30 dias e indisponíveis ficam de fora */
    const lim=today(-90),novo=today(-30);
    const paradas=state.pieces.filter(p=>!p.indisponivel&&(ultimo[p.code]?ultimo[p.code]<lim:(p.criadoEm||"").slice(0,10)<novo))
      .sort((a,b)=>(ultimo[a.code]||"").localeCompare(ultimo[b.code]||"")||a.code.localeCompare(b.code,undefined,{numeric:true}));
    if(!paradas.length){box.append(tit("Paradas há mais de 3 meses"),nota("Nenhuma. Todas as peças foram usadas nos últimos 3 meses."))}
    else{
      const det=document.createElement("details");det.className="rs-det";det.open=!!state.paradasAberto;det.ontoggle=()=>{state.paradasAberto=det.open};
      const sm=document.createElement("summary");sm.textContent="Paradas há mais de 3 meses ("+paradas.length+")";det.append(sm);
      det.append(nota("Candidatas a doação, ou a lembrar de usar. Para doar várias, use ⋮ (Mais opções), Excluir várias na aba Peças com estes códigos: "+paradas.slice(0,30).map(p=>p.code).join(", ")+"."));
      det.append(grade(paradas.slice(0,12).map(p=>[p,ultimo[p.code]?"usada em "+br(ultimo[p.code]):"sem uso nos últimos 3 meses"])));
      if(paradas.length>12)det.append(nota("E mais "+(paradas.length-12)+"."));
      box.append(det);
    }
  }
  /* Separadas: peças marcadas como indisponíveis (para doar, consertar ou revisar); toque abre a ficha para desfazer ou excluir */
  const sep=state.pieces.filter(p=>p.indisponivel).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}));
  if(sep.length){
    const det=document.createElement("details");det.className="rs-det";det.id="rs-sep";det.open=!!state.sepAberto;det.ontoggle=()=>{state.sepAberto=det.open};
    const sm=document.createElement("summary");sm.textContent="Separadas, fora dos looks ("+sep.length+")";det.append(sm);
    det.append(nota("Peças marcadas como indisponíveis: não entram nos looks. Toque numa peça para rever; para voltar a usar, desmarque Indisponível na ficha; para doar, exclua na aba Peças (⋮ Mais opções, Excluir várias: "+sep.map(p=>p.code).join(", ")+")."));
    det.append(grade(sep.map(p=>[p,p.obs&&/doa/i.test(p.obs)?"para doar":"indisponível"])));
    box.append(det);
  }
  /* Fora da tendência: peças marcadas pela revisão de tendências; toque abre a ficha (motivo e Discordo) */
  const ftd=state.pieces.filter(p=>foraTend(p)).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}));
  if(ftd.length){
    const det=document.createElement("details");det.className="rs-det";det.open=!!state.tendAberto;det.ontoggle=()=>{state.tendAberto=det.open};
    const sm=document.createElement("summary");sm.textContent="Fora da tendência ("+ftd.length+")";det.append(sm);
    const r=state.tendRev,dt=/^\d{4}-\d{2}-\d{2}$/.test(r.data)?br(r.data):"";
    det.append(nota((dt?"Revisão de "+dt+(r.estacao?", "+r.estacao:"")+". ":"")+"Continuam nos looks normalmente: é um alerta para renovar, não indicação de doação. Decida peça a peça; toque numa peça para ver o motivo ou tirar a marcação."));
    det.append(grade(ftd.map(p=>[p,foraTend(p)])));box.append(det);
  }
  const lac=((state.lacunas&&state.lacunas.lista)||[]);
  box.append(tit("Lacunas apontadas pelo assessor"));
  const ign=new Set(Array.isArray(state.lacunas&&state.lacunas.ignoradas)?state.lacunas.ignoradas:[]);
  const grupos={};let ord=0;lac.filter(x=>x.item).forEach(x=>{const ch=chaveLac(x.item);if(ign.has(ch))return;const g=(grupos[ch]=grupos[ch]||{ch,item:x.item,n:0,data:"",ord:ord++});g.n+=Number(x.n)||1;
    if(x.data>=g.data){g.data=x.data;g.item=x.item;if(x.cor)g.cor=x.cor;if(x.tecido)g.tecido=x.tecido;if(x.motivo)g.motivo=x.motivo}
    else{g.cor=g.cor||x.cor;g.tecido=g.tecido||x.tecido;g.motivo=g.motivo||x.motivo}});
  /* Ordem da lista (a revisão grava por prioridade; o assessor acrescenta no fim), sem limite de quantidade */
  const gs=Object.values(grupos).sort((a,b)=>a.ord-b.ord);
  if(!gs.length)box.append(nota("Nenhuma no momento. Quando o assessor disser que falta uma peça num look, ela aparece aqui num card, com cor e tecido sugeridos."));
  else{const g0=document.createElement("div");g0.className="lac-grid";
    gs.forEach(g=>{const c=document.createElement("div");c.className="lac-card";
      const h=document.createElement("h5");h.textContent=g.item.charAt(0).toUpperCase()+g.item.slice(1);c.append(h);
      const dl=document.createElement("dl");[["Cor",g.cor],["Tecido",g.tecido],["Para",g.motivo]].forEach(([t,v])=>{if(!v)return;const dt=document.createElement("dt");dt.textContent=t;const dd=document.createElement("dd");dd.textContent=v;dl.append(dt,dd)});
      if(dl.childNodes.length)c.append(dl);
      const m=document.createElement("div");m.className="meta";m.textContent=(g.n>1?"Apontada "+g.n+" vezes, a última em ":"Apontada em ")+br(g.data);c.append(m);
      const b=document.createElement("button");b.type="button";b.className="btn ghost sm";b.textContent="Já tenho";b.setAttribute("aria-label","Já tenho: "+g.item+". Não mostrar mais");
      b.onclick=async()=>{b.disabled=true;try{await lacunaJaTenho(g.ch);renderResumo()}catch{b.disabled=false;b.textContent="Não foi possível salvar"}};
      c.append(b);g0.append(c)});
    box.append(g0)}
}
/* Salvos: uma lista só (Recentes: usados e favoritos, do uso mais recente para o mais antigo) ou só os favoritos */
document.querySelectorAll("#svFiltro button").forEach(b=>b.onclick=()=>{state.svFiltro=b.dataset.f;renderSalvos()});
/* Guias Looks e Resumo na aba Salvos (no celular, uma de cada vez) */
document.querySelectorAll("#svAba button").forEach(b=>b.onclick=()=>{$("#tab-salvos").dataset.aba=b.dataset.a;document.querySelectorAll("#svAba button").forEach(x=>x.setAttribute("aria-pressed",x===b));if(b.dataset.a==="resumo")renderResumo();window.scrollTo({top:0})});
function renderSalvos(){
  const box=$("#svList");box.innerHTML="";const f=state.svFiltro||"todos";
  const ult=l=>{const u=usosDe(l);return u[u.length-1]||""};
  const favs=state.looks.filter(l=>l.favorito);
  document.querySelectorAll("#svFiltro button").forEach(b=>{b.setAttribute("aria-pressed",b.dataset.f===f);if(b.dataset.f==="fav")b.textContent="Favoritos"+(favs.length?" ("+favs.length+")":"")});
  const lista=(f==="fav"?favs:state.looks.filter(l=>l.favorito||ult(l)))
    .sort((a,b)=>ult(b).localeCompare(ult(a))||(b.atualizadoEm||b.criadoEm||"").localeCompare(a.atualizadoEm||a.criadoEm||"")).slice(0,f==="fav"?60:30);
  if(!lista.length){const p=document.createElement("p");p.className="empty";p.style.padding="4px";p.textContent=f==="fav"?"Nenhum favorito. Toque em Favoritar num look que você gostou.":"Nada registrado. Toque em Usei hoje ou Favoritar num look.";box.append(p)}
  else lista.forEach(l=>box.append(savedCard(l)));
  if(!$("#tab-salvos").classList.contains("hidden"))renderResumo();
}
