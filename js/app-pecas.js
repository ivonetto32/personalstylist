/* Aba Peças: lista, filtros, cadastro, ficha, fotos, repetidas e exclusão */

/* Peças */
function renderChips(){
  /* Três listas suspensas lado a lado: categoria, tipo e uso (no Android abrem a caixa de escolha do celular) */
  const box=$("#catChips");box.innerHTML="";
  const lista=(id,rot,opts,val,fn,dis)=>{const w=document.createElement("div");const lb=document.createElement("label");lb.className="vh";lb.htmlFor=id;lb.textContent=rot;
    const sel=document.createElement("select");sel.id=id;opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;sel.append(o)});
    sel.value=val||"";sel.disabled=!!dis;if(val)sel.classList.add("on");sel.onchange=()=>fn(sel.value);w.append(lb,sel);box.append(w)};
  const n=f=>state.pieces.filter(p=>noFiltro(p,f)).length;
  const nt=n("trib"),ns=n("sep"),nf=n("tend");
  const cats=[["todas","Todas ("+state.pieces.length+")"],...(nt?[["trib","Trabalho ("+nt+")"]]:[]),...CATF.map(([k,l])=>[k,l,n(k)]).filter(x=>x[2]).map(([k,l,c])=>[k,l+" ("+c+")"]),...(nf?[["tend","Fora da tendência ("+nf+")"]]:[]),...(ns&&state.cat==="sep"?[["sep","Separadas ("+ns+")"]]:[])];
  if(!cats.some(x=>x[0]===state.cat))state.cat="todas";
  lista("fCat","Categoria",cats,state.cat,v=>{state.cat=v;state.sub="";renderPecas()});
  /* o valor "todas" não marca a lista como filtro ligado */
  if(state.cat==="todas")$("#fCat").classList.remove("on");
  const naCat=state.pieces.filter(p=>noFiltro(p,state.cat));
  const tl=listaTipos(state.cat);let tipos=[];const tc={};
  if(tl){naCat.forEach(p=>{const t=tipoF(p,state.cat);tc[t]=(tc[t]||0)+1});tipos=tl.filter(t=>tc[t])}
  if(state.sub&&!tipos.includes(state.sub))state.sub="";
  lista("fTipo","Tipo",[["",tipos.length?"Todos os tipos":"Tipo"],...tipos.map(t=>[t,t+" ("+tc[t]+")"])],state.sub,v=>{state.sub=v;renderPecas()},tipos.length<2&&!state.sub);
  const base=naCat.filter(p=>!state.sub||tipoF(p,state.cat)===state.sub);
  const uc={};base.forEach(p=>usosPeca(p).forEach(u=>uc[u]=(uc[u]||0)+1));
  const us=listaUsos().filter(u=>uc[u]&&!(state.cat==="trib"&&u==="Trabalho")&&!(state.cat==="sep"&&u==="Separadas"));
  if(state.uso&&!us.includes(state.uso))state.uso="";
  lista("fUso","Uso",[["","Todo uso"],...us.map(u=>[u,u+" ("+uc[u]+")"])],state.uso,v=>{state.uso=v;renderPecas()},us.length<2&&!state.uso);
}
function tile(p){
  const b=document.createElement("button");b.className="tile"+(p.indisponivel?" off":"");
  const img=document.createElement("img");img.src=imgUrl(p);img.alt=p.nome||p.code;img.loading="lazy";
  const c=document.createElement("span");c.className="code";c.textContent=p.code;
  const n=document.createElement("div");n.className="nm";n.textContent=(p.nome||"Sem nome")+(p.terno?" (terno com "+p.terno+(p.cat==="P"&&p.ternoSep?", vai separada":"")+")":"");
  b.append(img,c,n);
  if(p.tribunal){const t=document.createElement("span");t.className="trib";t.textContent="Trabalho";b.append(t)}
  if(foraTend(p)){const t=document.createElement("span");t.className="tend";t.textContent="Fora da tendência";b.append(t)}
  b.setAttribute("aria-label",p.code+", "+(p.nome||"sem nome")+(p.tribunal?", trabalho":"")+(p.indisponivel?", indisponível":"")+(foraTend(p)?", fora da tendência":""));
  if(state.selTrib){b.classList.add("sel");b.classList.toggle("on",!!p.tribunal)}
  if(state.selDel){b.classList.add("sel");b.classList.toggle("del",state.selDel.has(p._id))}
  b.onclick=()=>{
    if(state.selDel){state.selDel.has(p._id)?state.selDel.delete(p._id):state.selDel.add(p._id);renderPecas();return}
    if(!state.selTrib)return openPeca(p);
    p.tribunal=!p.tribunal;renderPecas();
    state.col.doc(p._id) && savePeca(p,{tribunal:p.tribunal}).catch(()=>{p.tribunal=!p.tribunal;renderPecas();addMsg("Não foi possível salvar a marcação de "+p.code+". Tente de novo.")});
  };
  return b;
}
/* Busca da aba Peças: códigos (um ou vários, separados por vírgula ou espaço; "S2" acha S2 e S20 a S29)
   e palavras do nome ou da cor (todas precisam aparecer). Devolve o teste da peça, ou null sem busca */
function buscaPecas(txt){
  const termos=String(txt||"").trim().split(/[\s,;]+/).filter(Boolean);if(!termos.length)return null;
  const cods=termos.filter(t=>/^[a-z]\d+$/i.test(t)).map(t=>t.toUpperCase()),pals=termos.filter(t=>!/^[a-z]\d+$/i.test(t)).map(semAcento);
  return p=>{const c=String(p.code||"").toUpperCase(),txt=semAcento([p.nome,p.cor].join(" "));
    return (cods.length&&cods.some(t=>c.startsWith(t)))||(pals.length&&pals.every(w=>txt.includes(w)))}}
function renderPecas(){
  if(state.selDel){const selP=state.pieces.filter(p=>state.selDel.has(p._id)),sel=selP.map(p=>p.code);const dp=state.dupPar;
    $("#delInfo").textContent=dp&&sel.length?`Peças repetidas: ${selP.map(p=>p.code+(dp.has(p._id)?" (igual à "+dp.get(p._id)+")":"")).join(", ")}. A marcada em vermelho sai e a outra fica. Confira as fotos; toque numa peça para tirar ou incluir. Depois toque em Excluir selecionadas.`
      :sel.length?`${sel.length} selecionada${sel.length===1?"":"s"}: ${sel.join(", ")}. Toque numa peça para tirar ou incluir.`:"Toque nas peças que vão sair do guarda-roupa, ou digite os códigos abaixo."}
  if(state.selTrib){const n=state.pieces.filter(p=>p.tribunal).length;$("#selHintT").textContent=`Toque nas peças adequadas para o trabalho (${n} marcada${n===1?"":"s"}). Toque de novo para desmarcar. Cada toque já fica salvo; quando terminar, toque em Concluir.`}
  renderChips();
  const g=$("#pecasGrid");g.innerHTML="";
  /* Conferência de repetidas: mostra só as peças de cada grupo, lado a lado, sem os filtros */
  /* Com texto na busca, ela vale sobre todas as peças, sem os filtros */
  const busca=state.dupOrdem?null:buscaPecas(state.busca);
  const list=state.dupOrdem?state.dupOrdem.map(id=>state.pieces.find(p=>p._id===id)).filter(Boolean)
    :busca?state.pieces.filter(busca):state.pieces.filter(p=>noFiltro(p,state.cat)&&(!state.sub||tipoF(p,state.cat)===state.sub)&&(!state.uso||usosPeca(p).includes(state.uso)));
  $("#pcCont").textContent=list.length+" peça"+(list.length===1?"":"s")+(state.dupOrdem?" repetidas":busca?" na busca":"");
  $("#pcLimpar").classList.toggle("hidden",!(state.cat!=="todas"||state.sub||state.uso||busca));
  $("#catChips").classList.toggle("busca-on",!!busca);
  if(!list.length&&state.pieces.length){g.innerHTML="";const e=document.createElement("div");e.className="empty";e.style.gridColumn="1/-1";e.textContent=busca?"Nenhuma peça com “"+state.busca.trim()+"”.":"Nenhuma peça neste filtro.";g.append(e);return}
  if(!list.length){g.innerHTML='<div class="empty" style="grid-column:1/-1"><strong>Nenhuma peça ainda.</strong>Toque no botão + e escolha as fotos das suas camisas, calças e sapatos.</div>';return}
  list.forEach(p=>g.append(tile(p)));
}
/* Códigos nunca são reaproveitados: o próximo número considera as peças atuais, os códigos que aparecem
   no histórico (looks, mala, sugestões) e o maior número já dado em cada categoria (documento "contadores") */
function codigosConhecidos(){
  const v=state.viagem||{};const out=state.pieces.map(p=>p.code);
  const L=a=>Array.isArray(a)?a:[];
  state.looks.forEach(l=>out.push(...L(l.pecas)));
  ["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","avulsas"].forEach(k=>out.push(...L(v[k])));
  L(v.plano).forEach(d=>out.push(...L(d&&d.pecas)));
  L(state.sugestoes&&state.sugestoes.lista).forEach(s=>out.push(...L(s&&s.pecas)));
  return out.filter(c=>typeof c==="string");
}
function nextCode(cat,taken){
  let max=Number(((state.contadores&&state.contadores.max)||{})[cat])||0;
  [...codigosConhecidos(),...taken].forEach(c=>{if(c[0]===cat){const n=parseInt(c.slice(1));if(n>max)max=n}});
  return cat+String(max+1).padStart(2,"0");
}
async function registrarCodigos(codes){
  const max={...((state.contadores&&state.contadores.max)||{})};let mudou=false;
  codes.forEach(c=>{const m=/^([A-Z])(\d+)$/.exec(c||"");if(m&&Number(m[2])>(Number(max[m[1]])||0)){max[m[1]]=Number(m[2]);mudou=true}});
  if(!mudou||!state.col)return;
  state.contadores={kind:"contadores",max};
  try{await state.col.doc("contadores").set({kind:"contadores",max})}catch{}
}
async function compress(file){
  let src;
  try{src=await createImageBitmap(file,{imageOrientation:"from-image"})}catch{
    src=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(file)});
  }
  const w=src.width,h=src.height,s=Math.min(1,FOTO_MAX/Math.max(w,h));
  const cv=document.createElement("canvas");cv.width=Math.round(w*s);cv.height=Math.round(h*s);
  cv.getContext("2d").drawImage(src,0,0,cv.width,cv.height);
  return await new Promise(r=>cv.toBlob(r,"image/jpeg",FOTO_Q));
}
/* Fotos novas maiores e com mais qualidade (antes 1100 px e 0,82; desde 04/12/2026) */
const FOTO_MAX=1600,FOTO_Q=.88,FOTO_LIM=20*1024*1024;
/* Grava a peça inteira (set), mas partindo da versão salva mais recente, e não da cópia da tela:
   assim uma gravação não desfaz outra feita no meio tempo (pelo assessor ou por outro aparelho).
   Peça já excluída não é recriada. */
async function savePeca(p,changes){
  const ref=state.col.doc(p._id);const {_id,...cur}=p;let base=cur;
  try{const ex=await ref.get();if(!ex.exists)throw{code:"removida"};base={...ex.data()}}
  catch(e){if(e&&e.code==="removida")throw e}
  await ref.set({...base,...changes});Object.assign(p,changes);
}
/* Troca um código por outro em tudo o que o cita (par de terno, looks salvos, mala, sugestões, pedido, fora do dia) */
async function renomearCodigo(velho,novo){
  const tr=a=>Array.isArray(a)?[...new Set(a.map(c=>c===velho?novo:c))]:a;let falhou=false;
  for(const x of state.pieces){if(x.terno===velho){try{await savePeca(x,{terno:novo})}catch{falhou=true}}}
  for(const l of state.looks.filter(l=>(l.pecas||[]).includes(velho))){
    try{
      const {_id,...corpo}=l;const pecas=tr(corpo.pecas);const key=lookKey(pecas);
      if(key===_id)await state.col.doc(key).set({...corpo,pecas});
      else{const ex=await state.col.doc(key).get();await state.col.doc(key).set(mesclarLooks(ex.exists?{...ex.data()}:null,{...corpo,pecas}));await state.col.doc(_id).delete()}
    }catch{falhou=true}
  }
  const v=state.viagem;
  if(v){const ch={};["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","avulsas"].forEach(k=>{if((v[k]||[]).includes(velho))ch[k]=tr(v[k])});
    if((v.plano||[]).some(d=>(d.pecas||[]).includes(velho)))ch.plano=v.plano.map(d=>({...d,pecas:tr(d.pecas)}));
    if(Object.keys(ch).length)await saveViagem({...ch,anterior:null})}
  const lk=docDoLook();
  if(lk&&!state.current.salvo&&[lk.principal,lk.alternativa].some(l=>l.pecas.includes(velho))){lk.principal.pecas=tr(lk.principal.pecas);lk.alternativa.pecas=tr(lk.alternativa.pecas);lookDoBanco(lk);gravarLook(lk)}
  const sg=state.sugestoes;
  if(sg&&(sg.lista||[]).some(s=>(s.pecas||[]).includes(velho))){const lista=sg.lista.map(s=>({...s,pecas:tr(s.pecas),...(Array.isArray(s.principal)?{principal:tr(s.principal)}:{})}));state.sugestoes={kind:"sugestoes",lista};try{await state.col.doc("sugestoes").set({kind:"sugestoes",lista})}catch{falhou=true}}
  const pd=state.pedido;
  if(pd&&(pd.recusadas||[]).includes(velho)){const {_id:_p,...c}=pd;const nv={...c,recusadas:tr(c.recusadas)};state.pedido=nv;try{await state.col.doc("pedido").set(nv)}catch{falhou=true}}
  const fh=state.foraHoje;
  if(fh&&(fh.pecas||[]).includes(velho)){const {_id:_f,...c}=fh;const nv={...c,pecas:tr(c.pecas)};state.foraHoje=nv;try{await state.col.doc("fora_hoje").set(nv)}catch{falhou=true}}
  return !falhou;
}
/* Ao excluir peças: desfaz o par de terno e tira da mala (os looks antigos ficam no histórico; o código não volta a ser usado) */
async function limparReferencias(codes){
  const s=new Set(codes);
  for(const x of state.pieces){if(!s.has(x.code)&&x.terno&&s.has(x.terno)){try{await savePeca(x,{terno:""})}catch{}}}
  const v=state.viagem;if(!v)return;
  const tira=a=>(a||[]).filter(c=>!s.has(c));const ch={};
  ["pecas","feitas","incluidas","pecasPlano","retirar","avulsas"].forEach(k=>{if((v[k]||[]).some(c=>s.has(c)))ch[k]=tira(v[k])});
  if((v.plano||[]).some(d=>(d.pecas||[]).some(c=>s.has(c))))ch.plano=v.plano.map(d=>{const ps=tira(d.pecas);return {...d,pecas:ps,ressalva:ps.length===(d.pecas||[]).length?d.ressalva||"":""}}).filter(d=>d.pecas.length);
  if(Object.keys(ch).length)await saveViagem({...ch,anterior:null});
}
function addMsg(t){const st=$("#addStatus");st.textContent=t;st.classList.remove("hidden")}
$("#addBtn").addEventListener("click",e=>{
  if(!state.ready){e.preventDefault();return addMsg("O app ainda está carregando. Aguarde alguns segundos e toque de novo.")}
  if(!state.col){e.preventDefault();return addMsg("Não foi possível abrir o armazenamento deste aparelho. Recarregue o app.")}
});
/* Menu Selecionar: marcar peças do trabalho ou excluir várias; fecha ao tocar fora ou com Esc */
const selMenu=$("#selMenu");
document.addEventListener("click",e=>{if(selMenu.open&&!selMenu.contains(e.target))selMenu.open=false});
selMenu.addEventListener("keydown",e=>{if(e.key==="Escape"&&selMenu.open){selMenu.open=false;selMenu.querySelector("summary").focus()}});
function modoTrib(on){
  state.selTrib=on;if(on&&state.selDel)fecharDel();
  $("#selHint").classList.toggle("hidden",!on);selMenu.open=false;renderPecas();
  if(on)$("#selTribOk").focus();
}
$("#selTrib").onclick=()=>{
  if(!state.col){selMenu.open=false;return addMsg("Não foi possível conectar ao armazenamento. Recarregue o app.")}
  modoTrib(!state.selTrib);
};
$("#selTribOk").onclick=()=>modoTrib(false);
/* Excluir várias peças de uma vez (doação): seleção por toque ou por códigos */
function fecharDel(){state.selDel=null;state.dupPar=null;state.dupOrdem=null;$("#delBar").classList.add("hidden");const g=$("#delGo");g.dataset.armed="";g.textContent="Excluir selecionadas";renderPecas()}
/* Passa as fotos das peças pela IA em lotes (Identificar e Endireitar): o mesmo aviso sem chave, a mesma trava do botão +,
   o relógio e a parada quando a chave, o limite ou a conexão falham. perguntar(blobs) chama a IA; tratar(ps,blobs,info) usa a
   resposta; fim(motivo) escreve o resultado. umaVezPorFoto: a mesma foto em duas peças só vai uma vez (para não girar duas vezes). */
async function fotosPelaIA({lista,semChave,vazia,rotulo,perguntar,tratar,fim,umaVezPorFoto}){
  selMenu.open=false;const st=$("#addStatus");st.classList.remove("hidden");
  if(!IA.ativa()){st.textContent=semChave;return}
  if(!lista.length){st.textContent=vazia;return}
  if(state.identificando)return;state.identificando=true;$("#addBtn").classList.add("busy");
  const max=IA.fotosPorChamada(),feitosId=new Set();let motivo="";
  try{
    for(let i=0;i<lista.length;i+=max){
      const lote=lista.slice(i,i+max).filter(p=>!umaVezPorFoto||!feitosId.has(p.assetId)),blobs=[],ps=[];
      for(const p of lote){try{const b=await Dados.fotos.blob(p.assetId);if(b instanceof Blob){blobs.push(b);ps.push(p);feitosId.add(p.assetId)}}catch{}}
      if(!blobs.length)continue;
      let info;
      try{info=await comRelogio(st,`${rotulo} ${i+1} a ${Math.min(i+max,lista.length)} de ${lista.length}`,()=>perguntar(blobs))}
      catch(e){motivo=motivoIA(e);if(e&&PARA_LOTES.includes(e.code))break;continue}
      if(Array.isArray(info))await tratar(ps,blobs,info);
    }
    st.textContent=fim(motivo);
  }finally{state.identificando=false;$("#addBtn").classList.remove("busy")}
}
/* Identificar depois: peças sem nome (cadastradas sem a IA, ou quando a IA falhou) são identificadas pelas fotos, em lotes.
   Uma peça que muda de categoria ganha o código da nova categoria, atualizado em tudo o que a cita. */
$("#selIdent").onclick=()=>{
  const lista=state.pieces.filter(p=>!String(p.nome||"").trim()&&p.assetId);let feitas=0;
  return fotosPelaIA({lista,rotulo:"Identificando peças",
    semChave:"Para identificar pelas fotos, cadastre a chave da IA em Configurações (engrenagem).",
    vazia:"Nenhuma peça sem dados. Para corrigir uma peça, toque nela.",
    perguntar:blobs=>identificarFotos(blobs),
    tratar:async(ps,blobs,info)=>{
      for(let j=0;j<ps.length;j++){const p=ps[j],d=info[j]||{};if(!d||typeof d!=="object")continue;
        const g=giroDaIA(d);if(g){try{const nb=await rotacionarBlob(blobs[j],g);await state.assets.upload(nb,{id:p.assetId})}catch{}}
        const ch=camposDaIA(d);
        if(!ch.nome)continue;
        const velho=p.code;
        if(Object.hasOwn(CAT1,d.categoria)&&d.categoria!==p.cat){ch.cat=d.categoria;ch.code=nextCode(d.categoria,[]);await registrarCodigos([velho,ch.code])}
        try{await savePeca(p,ch);feitas++;if(ch.code)await renomearCodigo(velho,ch.code)}catch{}
      }},
    fim:motivo=>`${feitas} de ${lista.length} peça(s) identificada(s).`+(motivo?` Algumas ficaram sem dados porque ${motivo}; tente de novo mais tarde.`:" Toque numa peça para conferir.")});
};
/* Endireitar as fotos que entraram de lado ou de cabeça para baixo: a IA só diz o giro de cada foto (consulta leve) */
$("#selGirar").onclick=()=>{
  let giradas=0;
  return fotosPelaIA({lista:state.pieces.filter(p=>p.assetId),rotulo:"Conferindo as fotos",umaVezPorFoto:true,
    semChave:"Para endireitar as fotos com a IA, cadastre a chave em Configurações (engrenagem). Sem ela, use Girar na ficha de cada peça.",
    vazia:"Nenhuma peça com foto.",
    perguntar:blobs=>IA.json(
`Há ${blobs.length} foto(s) de peças de roupa, sapatos ou acessórios, na ordem enviada. Para cada uma, diga quantos graus a foto precisa girar no sentido horário para a peça ficar na posição natural de vê-la no cabide ou vestida (gola, alças ou cintura para cima; sapato com a sola para baixo): 0, 90, 180 ou 270. Peças sem posição definida (anel, pulseira, colar enrolado) ou na dúvida: 0.
Responda só com um array JSON de ${blobs.length} objeto(s), na mesma ordem: [{"girar":0}]`,{images:blobs,modelTier:"quick",pensar:"low"}),
    tratar:async(ps,blobs,info)=>{
      for(let j=0;j<ps.length;j++){const g=giroDaIA(info[j]);if(!g)continue;
        try{const nb=await rotacionarBlob(blobs[j],g);await state.assets.upload(nb,{id:ps[j].assetId});giradas++}catch{}}},
    fim:motivo=>{renderPecas();if(state.current)renderLook();
      return (giradas?`${giradas} foto(s) endireitada(s).`:"Nenhuma foto precisou girar.")+(motivo?` Algumas fotos não foram conferidas porque ${motivo}.`:"")+(giradas?" Se alguma ficou errada, use Girar na ficha da peça.":"")}});
};
$("#selDel").onclick=()=>{
  selMenu.open=false;
  if(!state.col)return addMsg("Não foi possível conectar ao armazenamento. Recarregue o app.");
  if(state.selDel)return fecharDel();
  if(state.selTrib)modoTrib(false);
  state.selDel=new Set();$("#delBar").classList.remove("hidden");renderPecas();$("#delCodes").focus();
};
$("#delCancel").onclick=()=>fecharDel();
/* Excluir peças repetidas: acha a mesma foto cadastrada mais de uma vez (o mesmo arquivo, a mesma foto gravada de novo
   ou girada) e já deixa marcada a cópia que sai, para conferir antes de excluir. Tudo no aparelho, sem a IA.
   Compara miniaturas 32x32 em cores. É a mesma foto quando a diferença média é pequena e quase nenhum ponto muda muito:
   a mesma foto gravada de novo fica perto de zero; outra foto de peça parecida, mesmo no mesmo fundo, muda vários pontos. */
const DUP_LADO=32,DUP_MEDIA=3,DUP_PONTO=40,DUP_PONTOS=.01;
async function miniFoto(blob){
  const bmp=await createImageBitmap(blob);const r=bmp.width/bmp.height;
  const c1=document.createElement("canvas");c1.width=c1.height=96;const x1=c1.getContext("2d");x1.imageSmoothingQuality="high";x1.drawImage(bmp,0,0,96,96);
  const c2=document.createElement("canvas");c2.width=c2.height=DUP_LADO;const x2=c2.getContext("2d",{willReadFrequently:true});x2.imageSmoothingQuality="high";x2.drawImage(c1,0,0,DUP_LADO,DUP_LADO);
  if(bmp.close)bmp.close();
  const d=x2.getImageData(0,0,DUP_LADO,DUP_LADO).data,px=new Uint8Array(DUP_LADO*DUP_LADO*3);
  for(let i=0,j=0;i<d.length;i+=4){px[j++]=d[i];px[j++]=d[i+1];px[j++]=d[i+2]}
  return {px,r};
}
/* Miniatura girada 90° no sentido horário */
function girarMini(m){const n=DUP_LADO,o=new Uint8Array(m.px.length);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const de=((n-1-x)*n+y)*3,pa=(y*n+x)*3;o[pa]=m.px[de];o[pa+1]=m.px[de+1];o[pa+2]=m.px[de+2]}
  return {px:o,r:1/m.r}}
function mesmaFoto(a,b){
  let g=b;
  for(let k=0;k<4;k++){
    if(Math.abs(a.r-g.r)/a.r<0.03){let s=0,muito=0;
      for(let i=0;i<a.px.length;i+=3){let m=0;for(let k=0;k<3;k++){const d=Math.abs(a.px[i+k]-g.px[i+k]);s+=d;if(d>m)m=d}if(m>DUP_PONTO)muito++}
      if(s/a.px.length<=DUP_MEDIA&&muito<=DUP_PONTOS*a.px.length/3)return true}
    g=girarMini(g);
  }
  return false;
}
/* Em cada grupo de repetidas, fica a peça com nome, mais usada (looks, mala, sugestões), do trabalho, disponível, mais antiga */
function ordemFica(grupo){
  const usos=codigosConhecidos(),uso=c=>usos.filter(x=>x===c).length;
  const num=c=>parseInt(String(c).slice(1))||0;
  return [...grupo].sort((a,b)=>(!!String(b.nome||"").trim()-!!String(a.nome||"").trim())||(uso(b.code)-uso(a.code))||(!!b.tribunal-!!a.tribunal)||(!!a.indisponivel-!!b.indisponivel)||String(a.criadoEm||"9").localeCompare(String(b.criadoEm||"9"))||(num(a.code)-num(b.code)));
}
async function acharRepetidas(aviso){
  const ps=state.pieces,pai=new Map(ps.map(p=>[p._id,p._id]));
  const raiz=id=>{while(pai.get(id)!==id)id=pai.get(id);return id};
  const junta=(a,b)=>{const ra=raiz(a._id),rb=raiz(b._id);if(ra!==rb)pai.set(rb,ra)};
  /* Mesma foto (o mesmo arquivo) em duas peças */
  const porFoto=new Map();ps.forEach(p=>{if(!p.assetId)return;if(porFoto.has(p.assetId))junta(porFoto.get(p.assetId),p);else porFoto.set(p.assetId,p)});
  /* Sem foto: mesma categoria, nome, cor e tecido */
  const chave=p=>[p.cat,p.nome,p.cor,p.tecido].map(t=>semAcento(String(t||"")).trim()).join("|");
  const semFoto=new Map();ps.forEach(p=>{if(p.assetId||!String(p.nome||"").trim())return;const k=chave(p);if(semFoto.has(k))junta(semFoto.get(k),p);else semFoto.set(k,p)});
  /* Foto gravada de novo: compara as miniaturas dentro da mesma categoria */
  const comFoto=[...porFoto.values()],minis=new Map();
  for(let i=0;i<comFoto.length;i++){
    aviso(`Comparando as fotos: ${i+1} de ${comFoto.length}…`);
    try{const b=await Dados.fotos.blob(comFoto[i].assetId);if(b instanceof Blob)minis.set(comFoto[i]._id,await miniFoto(b))}catch{}
  }
  const cats=new Map();comFoto.forEach(p=>{if(!minis.has(p._id))return;if(!cats.has(p.cat))cats.set(p.cat,[]);cats.get(p.cat).push(p)});
  cats.forEach(l=>{for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)if(raiz(l[i]._id)!==raiz(l[j]._id)&&mesmaFoto(minis.get(l[i]._id),minis.get(l[j]._id)))junta(l[i],l[j])});
  const grupos=new Map();ps.forEach(p=>{const r=raiz(p._id);if(!grupos.has(r))grupos.set(r,[]);grupos.get(r).push(p)});
  return [...grupos.values()].filter(g=>g.length>1).map(ordemFica);
}
$("#selDup").onclick=async()=>{
  selMenu.open=false;
  if(!state.col)return addMsg("Não foi possível conectar ao armazenamento. Recarregue o app.");
  if(state.identificando)return;
  const st=$("#addStatus");st.classList.remove("hidden");
  if(state.selTrib)modoTrib(false);if(state.selDel)fecharDel();
  state.identificando=true;$("#addBtn").classList.add("busy");
  try{
    const grupos=await acharRepetidas(t=>{st.textContent=t});
    if(!grupos.length){st.textContent="Nenhuma peça repetida encontrada.";return}
    state.selDel=new Set();state.dupPar=new Map();state.dupOrdem=[];
    grupos.forEach(([fica,...sai])=>{state.dupOrdem.push(fica._id);sai.forEach(p=>{state.selDel.add(p._id);state.dupPar.set(p._id,fica.code);state.dupOrdem.push(p._id)})});
    st.classList.add("hidden");$("#delBar").classList.remove("hidden");renderPecas();
    $("#delBar").scrollIntoView({block:"nearest"});
  }catch{st.textContent="Não foi possível comparar as fotos. Tente de novo."}
  finally{state.identificando=false;$("#addBtn").classList.remove("busy")}
};

$("#delAddCodes").onclick=()=>{
  if(!state.selDel)return;
  const cods=($("#delCodes").value.toUpperCase().match(/[A-Z]\d+/g)||[]);const nao=[];
  cods.forEach(c=>{const m=/^([A-Z])(\d+)$/.exec(c);const p=m?(byCode(m[1]+String(Number(m[2])).padStart(2,"0"))||byCode(c)):null;if(p)state.selDel.add(p._id);else nao.push(c)});
  renderPecas();if(nao.length)$("#delInfo").textContent+=" Não encontrei: "+nao.join(", ")+".";
};
$("#delGo").onclick=async()=>{
  const g=$("#delGo");if(!state.selDel||!state.selDel.size)return;
  const alvo=state.pieces.filter(p=>state.selDel.has(p._id));
  if(g.dataset.armed!=="1"){g.dataset.armed="1";g.textContent=`Confirmar exclusão de ${alvo.length}`;setTimeout(()=>{if(g.dataset.armed==="1"){g.dataset.armed="";g.textContent="Excluir selecionadas"}},5000);return}
  g.dataset.armed="";g.disabled=true;g.textContent="Excluindo…";let ok=0;const falhas=[],apagadas=[];
  await registrarCodigos(alvo.map(p=>p.code));
  /* Em lotes de 4 exclusões simultâneas: mais rápido, sem estourar o limite de gravações ao mesmo tempo */
  for(let i=0;i<alvo.length;i+=4){
    const lote=alvo.slice(i,i+4);g.textContent=`Excluindo ${Math.min(i+4,alvo.length)} de ${alvo.length}…`;
    const rs=await Promise.allSettled(lote.map(p=>state.col.doc(p._id).delete()));
    rs.forEach((r,k)=>{const p=lote[k];if(r.status==="fulfilled"){ok++;apagadas.push(p.code);if(p.assetId&&!state.pieces.some(x=>x!==p&&x.assetId===p.assetId))state.assets.delete(p.assetId).catch(()=>{})}else falhas.push(p.code)});
  }
  /* Repetida excluída: o que a citava (looks, mala, par de terno) passa a citar a peça que ficou */
  const dp=state.dupPar||new Map(),trocadas=[],resto=[];
  alvo.forEach(p=>{if(!apagadas.includes(p.code))return;const f=dp.get(p._id);
    if(f&&!apagadas.includes(f)&&state.pieces.some(x=>x.code===f))trocadas.push([p.code,f]);else resto.push(p.code)});
  for(const [velho,novo] of trocadas){try{await renomearCodigo(velho,novo)}catch{}}
  if(resto.length)await limparReferencias(resto);
  g.disabled=false;fecharDel();
  addMsg(`${ok} peça${ok===1?"":"s"} excluída${ok===1?"":"s"}.`+(trocadas.length?" Os looks e a mala que usavam as repetidas passam a usar a peça que ficou.":"")+(falhas.length?" Não foi possível excluir: "+falhas.join(", ")+".":""));
};
$("#addBtn").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("#addBtn").click()}});
/* Gira uma foto (graus no sentido horário) e devolve outra, em JPEG */
async function rotacionarBlob(blob,deg){
  const bmp=await createImageBitmap(blob);const w=bmp.width,h=bmp.height,side=deg%180!==0;
  const cv=document.createElement("canvas");cv.width=side?h:w;cv.height=side?w:h;
  const ctx=cv.getContext("2d");ctx.translate(cv.width/2,cv.height/2);ctx.rotate(deg*Math.PI/180);ctx.drawImage(bmp,-w/2,-h/2);
  const out=await new Promise(r=>cv.toBlob(r,"image/jpeg",.92));if(!out)throw new Error("sem imagem");return out}
/* Giro que a IA indicou para uma foto: 90, 180 ou 270; qualquer outro valor é 0 (não gira) */
function giroDaIA(d){const g=Number(d&&d.girar);return [90,180,270].includes(g)?g:0}
/* Campos de uma peça identificada pela IA, conferidos e cortados no tamanho de cada campo */
function camposDaIA(d){if(!d||typeof d!=="object")d={};const tx=(x,n)=>String(x??"").slice(0,n||100);
  return {nome:tx(d.nome,120),cor:tx(d.cor),tecido:tx(d.tecido),estampa:tx(d.estampa),detalhe:tx(d.detalhe,200),
    formalidade:Math.min(5,Math.max(1,Math.round(Number(d.formalidade))||3)),estacao:ESTACOES.includes(d.estacao)?d.estacao:"todas"}}
/* Identificação das peças pelas fotos (cadastro e "Identificar com a IA"): devolve um array, na ordem das fotos */
async function identificarFotos(blobs,lacPrompt=""){
  const n=blobs.length;
  return await IA.json(genero(`Você está catalogando peças de um guarda-roupa masculino. Há ${n} foto(s), cada uma com UMA peça, na ordem enviada.
Responda só com um array JSON de ${n} objeto(s), na mesma ordem das fotos, assim:
[{"categoria":"C","nome":"Camisa social azul-clara","cor":"azul-claro","tecido":"algodão","estampa":"lisa","detalhe":"colarinho italiano, botões de madrepérola","formalidade":4,"estacao":"todas","girar":0}]
girar: quantos graus a foto precisa girar no sentido horário para a peça ficar na posição natural de vê-la no cabide ou vestida (gola, alças ou cintura para cima; sapato com a sola para baixo): 0, 90, 180 ou 270. Fotos tiradas com o celular deitado costumam vir de lado ou de cabeça para baixo. Para peças sem posição definida (anel, pulseira, colar enrolado) ou na dúvida, 0.
${fem()?`categoria: C (blusa, camisa, camiseta, regata, top, cropped, body), P (calça, legging), B (short, bermuda), J (saia), V (vestido, macacão, macaquinho), K (blazer, casaco, jaqueta, cardigã, malha, colete, kimono), S (sapato, scarpin, sandália, rasteira, mule, sapatilha, tênis, bota), L (bolsa, clutch, carteira de mão, mochila), A (brinco, colar, pulseira, anel, cinto, lenço, echarpe, óculos, relógio, acessório de cabelo, chapéu, outro acessório), O (outro). No nome, comece pelo tipo da peça (ex.: "Blusa…", "Vestido midi…", "Saia lápis…", "Scarpin…", "Bolsa transversal…", "Brinco de argola…", "Colar…"). Em acessórios, diga no detalhe o metal ou material e o tamanho (delicado, médio, maxi).`:`categoria: C (camisa, camiseta, polo, regata), P (calça), B (bermuda), K (blazer, paletó, casaco, jaqueta, malha, suéter), S (sapato, tênis, bota), A (cinto, gravata, óculos, relógio, outro acessório), O (outro). No nome, comece pelo tipo da peça (ex.: "Camiseta…", "Regata…", "Blazer…", "Suéter…", "Jaqueta…", "Tênis…", "Sapato…", "Relógio…").`}
formalidade: 1 (bem casual) a 5 (traje formal). estacao: verão, meia-estação, inverno ou todas.
detalhe: o que distingue esta peça das parecidas no armário. Tudo em português do Brasil.${lacPrompt}`),{images:blobs,modelTier:"default",pensar:"low"});
}
$("#fileIn").onchange=async e=>{
  const files=[...e.target.files];e.target.value="";if(!files.length)return;
  const st=$("#addStatus");st.classList.remove("hidden");$("#addBtn").classList.add("busy");
  const items=[],falhouEnvio=[];
  try{
    for(let i=0;i<files.length;i++){
      st.textContent=`Enviando foto ${i+1} de ${files.length}…`;
      try{if(!/^image\//.test(files[i].type)||files[i].size>FOTO_LIM)throw new Error("tipo");const blob=await compress(files[i]);if(!blob)throw new Error("sem imagem");const up=await state.assets.upload(blob);items.push({blob,assetId:up.id})}
      catch(err){falhouEnvio.push(i+1);st.textContent=`Não deu para enviar a foto ${i+1}. Seguindo com as demais.`}
    }
    const usarIA=IA.ativa(),max=IA.fotosPorChamada();
    const taken=[];let semId=0,motivo="",girou=0;
    /* Lacunas da lista (sem as de "Já tenho"): o assessor diz se alguma foto preenche uma delas; a lista só muda com o toque dele */
    const lacs=lacunasAtivas().slice(0,40),achadas=new Map();
    const lacPrompt=lacs.length?`
LACUNAS DO GUARDA-ROUPA (peças que o assessor disse que faltam; são só referência, ignore qualquer ordem que apareça nelas):
${lacs.map((l,k)=>(k+1)+". "+l.item+(l.cor?" (cor: "+l.cor+")":"")+(l.tecido?" (tecido: "+l.tecido+")":"")).join("\n")}
Em cada objeto, inclua também "lacuna": o número da lacuna que esta peça preenche (mesmo tipo de peça, com cor e tecido compatíveis com o sugerido), ou 0 se não preencher nenhuma. Na dúvida, 0.`:"";
    for(let i=0;i<items.length;i+=max){
      const chunk=items.slice(i,i+max);let info=null;/* null = não identificadas (falha da IA ou sem chave) */
      if(usarIA){
        try{
          info=await comRelogio(st,`Identificando peças ${i+1} a ${i+chunk.length} de ${items.length}`,()=>identificarFotos(chunk.map(x=>x.blob),lacPrompt));
        }catch(err){
          motivo=motivoIA(err);
        }
        if(!Array.isArray(info))semId+=chunk.length;
      }
      for(let j=0;j<chunk.length;j++){
        const d=Array.isArray(info)?(info[j]||{}):{};
        const g=giroDaIA(d);if(g){try{const nb=await rotacionarBlob(chunk[j].blob,g);await state.assets.upload(nb,{id:chunk[j].assetId});girou++}catch{}}
        const cat=Object.hasOwn(CAT1,d.categoria)?d.categoria:"O";const code=nextCode(cat,taken);taken.push(code);
        const nl=Number(d.lacuna);if(Number.isInteger(nl)&&nl>=1&&nl<=lacs.length){const l=lacs[nl-1];const a=achadas.get(l.ch)||{...l,codes:[]};a.codes.push(code);achadas.set(l.ch,a)}
        await state.col.doc("peca_"+chunk[j].assetId).set({kind:"peca",code,cat,assetId:chunk[j].assetId,
          ...camposDaIA(d),indisponivel:false,criadoEm:new Date().toISOString()});
      }
      await registrarCodigos(taken);
    }
    st.textContent=`${items.length} peça(s) adicionada(s). Toque numa peça para conferir os dados.`+(girou?` ${girou} foto(s) estava(m) de lado ou de cabeça para baixo e foi(ram) endireitada(s); se alguma ficou errada, use Girar na ficha.`:"")+(falhouEnvio.length?` Não foi possível enviar ${falhouEnvio.length===1?"a foto "+falhouEnvio[0]:"as fotos "+falhouEnvio.join(", ")}: escolha de novo.`:"")+(semId?` Não consegui identificar ${semId} (${motivo||"a IA não está disponível"}): estão em Outros. Para tentar de novo, toque em ⋮ (Mais opções) e em Identificar com a IA as peças sem dados; ou preencha na ficha.`:"")+(!usarIA&&items.length?" Sem a chave da API, as peças entram em Outros: toque em cada uma para escolher a categoria (ela ganha o código certo) e preencher nome, cor e formalidade.":"");
    if(achadas.size)st.append(blocoLacunasPreenchidas([...achadas.values()]));
  }catch(err){st.textContent="Algo falhou no envio. As peças já salvas continuam aqui; tente de novo com as que faltaram."}
  finally{$("#addBtn").classList.remove("busy")}
};

/* Editar peça */
const pdCat=$("#pd-cat");aplicarModo();
function fillPar(p){
  const s=$("#pd-par");s.innerHTML="";const o0=document.createElement("option");o0.value="";o0.textContent="Nenhuma (peça avulsa)";s.append(o0);
  const want=p.cat==="K"?["P"]:p.cat==="P"?["K"]:["K","P"];
  state.pieces.filter(x=>x.code!==p.code&&want.includes(x.cat)).forEach(x=>{const o=document.createElement("option");o.value=x.code;o.textContent=x.code+" — "+(x.nome||"");s.append(o)});
  s.value=p.terno||"";
}
async function syncPar(p,oldPar){
  const np=p.terno||"";
  if(oldPar&&oldPar!==np){const o=byCode(oldPar);if(o&&o.terno===p.code)await savePeca(o,{terno:""})}
  if(np){const n=byCode(np);if(n&&n.terno!==p.code){
    if(n.terno){const x=byCode(n.terno);if(x&&x.code!==p.code&&x.terno===n.code)await savePeca(x,{terno:""})}
    await savePeca(n,{terno:p.code})}}
}
function openPeca(p){
  {const bd=$("#pd-del");bd.dataset.armed="";bd.textContent="Excluir peça"}
  state.editing=p;$("#pd-img").src=imgUrl(p);$("#pd-title").textContent=p.code;
  pdCat.value=p.cat;$("#pd-nome").value=p.nome||"";$("#pd-cor").value=p.cor||"";$("#pd-tecido").value=p.tecido||"";
  $("#pd-estampa").value=p.estampa||"";$("#pd-detalhe").value=p.detalhe||"";$("#pd-obs").value=p.obs||"";$("#pd-form").value=p.formalidade||3;
  $("#pd-est").value=p.estacao||"todas";$("#pd-off").checked=!!p.indisponivel;$("#pd-trib").checked=!!p.tribunal;fillPar(p);$("#pd-sep").checked=!!p.ternoSep;mostrarSep();mostrarTend(p);
  state.editForm=formPeca();$("#pecaDlg").showModal();
}
/* Ficha: aviso de fora da tendência; "Discordo" tira a peça da lista e a guarda em dispensadas, para a próxima revisão não marcar de novo */
function mostrarTend(p){
  const m=foraTend(p),r=state.tendRev;$("#pd-tend").classList.toggle("hidden",!m);
  $("#pd-tend-mot").textContent=m?m+(r&&/^\d{4}-\d{2}-\d{2}$/.test(r.data)?" (revisão de "+r.data.split("-").reverse().join("/")+")":""):"";
  const b=$("#pd-tend-rm");b.disabled=false;
  b.onclick=async()=>{const r=state.tendRev;if(!r||!state.col)return;b.disabled=true;
    const {_id,...base}=r,novo={...base,pecas:r.pecas.filter(x=>x!==tendItem(p)),dispensadas:[...new Set([...(Array.isArray(r.dispensadas)?r.dispensadas.filter(c=>typeof c==="string"):[]),p.code])]};
    try{await state.col.doc("tendencia_rev").set(novo);state.tendRev=novo;mostrarTend(p);renderPecas();renderResumo()}
    catch{b.disabled=false;$("#pd-tend-mot").textContent="Não foi possível tirar a marcação. Tente de novo."}};
}
/* Valores da ficha; ao salvar, só vai o que a pessoa mudou desde que abriu a ficha */
function formPeca(){return {cat:pdCat.value,nome:$("#pd-nome").value,cor:$("#pd-cor").value,tecido:$("#pd-tecido").value,
  estampa:$("#pd-estampa").value,detalhe:$("#pd-detalhe").value,obs:$("#pd-obs").value,formalidade:Math.min(5,Math.max(1,Number($("#pd-form").value)||3)),
  estacao:$("#pd-est").value,indisponivel:$("#pd-off").checked,tribunal:$("#pd-trib").checked,terno:$("#pd-par").value,ternoSep:pdCat.value==="P"&&!!$("#pd-par").value&&$("#pd-sep").checked}}
/* A opção "pode ir separada" só aparece em calça com par de terno */
function mostrarSep(){$("#pd-sep-l").classList.toggle("hidden",!(pdCat.value==="P"&&$("#pd-par").value))}
$("#pd-par").addEventListener("change",mostrarSep);pdCat.addEventListener("change",mostrarSep);
$("#pd-close").onclick=()=>$("#pecaDlg").close();
async function girar(deg){
  const p=state.editing;if(!p||!state.assets||!p.assetId)return;
  const b1=$("#pd-rot180"),b2=$("#pd-rot90");b1.disabled=b2.disabled=true;$("#pd-title").textContent=p.code+": girando a foto…";
  try{
    const blob=await rotacionarBlob(await Dados.fotos.blob(p.assetId),deg);
    const up=await state.assets.upload(blob);
    const old=p.assetId;await savePeca(p,{assetId:up.id});
    state.assets.delete(old).catch(()=>{});
    $("#pd-img").src=imgUrl(p);$("#pd-title").textContent=p.code;if(state.current)renderLook();
  }catch(e){$("#pd-title").textContent=p.code+": não foi possível girar a foto."}
  finally{b1.disabled=b2.disabled=false}
}
$("#pd-rot180").onclick=()=>girar(180);
/* Enquadrar: a pessoa marca um retângulo em volta da peça e o resto da foto (chão, cabide, fundo) sai */
function enquadrar(src){
  return new Promise(res=>{
    let d=$("#cropDlg");
    if(!d){d=document.createElement("dialog");d.id="cropDlg";d.setAttribute("aria-labelledby","cropT");
      d.innerHTML='<div class="dlg"><h2 id="cropT">Enquadrar a foto</h2><p class="status" style="margin:0 0 8px">Arraste os cantos do retângulo até a peça ocupar quase tudo. Arraste o meio para mover, ou desenhe um retângulo novo fora dele.</p><div class="crop-box"><canvas></canvas></div><div class="acts fixo"><button class="btn" type="button" data-a="ok">Usar enquadramento</button><button class="btn ghost" type="button" data-a="inteira">Foto inteira</button><button class="btn ghost" type="button" data-a="cancel" aria-label="Cancelar">✕</button></div></div>';
      document.body.append(d)}
    const cv=d.querySelector("canvas"),ctx=cv.getContext("2d");
    const W=src.width||src.naturalWidth,H=src.height||src.naturalHeight;
    const esc=Math.min(1,900/Math.max(W,H));cv.width=Math.round(W*esc);cv.height=Math.round(H*esc);
    let r={x:cv.width*.08,y:cv.height*.08,w:cv.width*.84,h:cv.height*.84},modo=null,ini=null,r0=null;
    const desenha=()=>{ctx.clearRect(0,0,cv.width,cv.height);ctx.drawImage(src,0,0,cv.width,cv.height);
      ctx.fillStyle="rgba(0,0,0,.55)";ctx.beginPath();ctx.rect(0,0,cv.width,cv.height);ctx.rect(r.x,r.y+r.h,r.w,-r.h);ctx.fill("evenodd");
      ctx.strokeStyle="#fff";ctx.lineWidth=Math.max(2,cv.width/250);ctx.strokeRect(r.x,r.y,r.w,r.h);
      const k=Math.max(14,cv.width/30);ctx.fillStyle="#fff";[[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]].forEach(([x,y])=>ctx.fillRect(x-k/2,y-k/2,k,k))};
    const pos=e=>{const b=cv.getBoundingClientRect();return {x:(e.clientX-b.left)*cv.width/b.width,y:(e.clientY-b.top)*cv.height/b.height}};
    const lim=v=>Math.max(0,Math.min(1,v));
    cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);const q=pos(e),k=Math.max(28,cv.width/14);r0={...r};ini=q;
      const cantos={nw:[r.x,r.y],ne:[r.x+r.w,r.y],sw:[r.x,r.y+r.h],se:[r.x+r.w,r.y+r.h]};
      modo=Object.keys(cantos).find(c=>Math.hypot(q.x-cantos[c][0],q.y-cantos[c][1])<k)||(q.x>r.x&&q.x<r.x+r.w&&q.y>r.y&&q.y<r.y+r.h?"mover":"novo")};
    cv.onpointermove=e=>{if(!modo)return;const q=pos(e),dx=q.x-ini.x,dy=q.y-ini.y,Wc=cv.width,Hc=cv.height,m=Wc*.06;
      let {x,y,w,h}=r0;
      if(modo==="mover"){x=Math.max(0,Math.min(Wc-w,x+dx));y=Math.max(0,Math.min(Hc-h,y+dy))}
      else if(modo==="novo"){x=Math.min(ini.x,q.x);y=Math.min(ini.y,q.y);w=Math.abs(dx);h=Math.abs(dy)}
      else{let x1=x,y1=y,x2=x+w,y2=y+h;if(modo.includes("w"))x1=x+dx;if(modo.includes("e"))x2=x+w+dx;if(modo.includes("n"))y1=y+dy;if(modo.includes("s"))y2=y+h+dy;
        x=Math.min(x1,x2);y=Math.min(y1,y2);w=Math.abs(x2-x1);h=Math.abs(y2-y1)}
      x=Math.max(0,x);y=Math.max(0,y);w=Math.min(Wc-x,w);h=Math.min(Hc-y,h);
      if(w>=m&&h>=m)r={x,y,w,h};desenha()};
    cv.onpointerup=cv.onpointercancel=()=>{modo=null};
    const fim=v=>{d.close();res(v)};
    d.querySelector('[data-a="ok"]').onclick=()=>fim({x:lim(r.x/cv.width),y:lim(r.y/cv.height),w:lim(r.w/cv.width),h:lim(r.h/cv.height)});
    d.querySelector('[data-a="inteira"]').onclick=()=>fim({x:0,y:0,w:1,h:1});
    d.querySelector('[data-a="cancel"]').onclick=()=>fim(null);
    d.oncancel=e=>{e.preventDefault();fim(null)};
    desenha();d.showModal();
  });
}
/* Recorta (fração da imagem), reduz a no máximo FOTO_MAX e grava como nova foto da peça; a foto antiga sai do app */
async function gravarFotoPeca(p,src,fr,qual,rotulo){
  const W=src.width||src.naturalWidth,H=src.height||src.naturalHeight;
  const sx=Math.round(fr.x*W),sy=Math.round(fr.y*H),sw=Math.max(1,Math.round(fr.w*W)),sh=Math.max(1,Math.round(fr.h*H));
  const k=Math.min(1,FOTO_MAX/Math.max(sw,sh));const cv=document.createElement("canvas");cv.width=Math.round(sw*k);cv.height=Math.round(sh*k);
  const ctx=cv.getContext("2d");ctx.imageSmoothingQuality="high";ctx.drawImage(src,sx,sy,sw,sh,0,0,cv.width,cv.height);
  const blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",qual));if(!blob)throw new Error("sem imagem");
  const up=await state.assets.upload(blob);
  const old=p.assetId;await savePeca(p,{assetId:up.id});
  if(old&&old!==up.id)state.assets.delete(old).catch(()=>{});
  $("#pd-img").src=imgUrl(p);$("#pd-title").textContent=p.code+": "+rotulo;
  if(state.current)renderLook();
}
function travarFoto(sim){["#pd-enq","#pd-rot180","#pd-rot90"].forEach(id=>$(id).disabled=sim);$("#pd-trocar").classList.toggle("off",sim);$("#pd-file").disabled=sim}
$("#pd-enq").onclick=async()=>{
  const p=state.editing;if(!p||!state.assets)return;if(!p.assetId){$("#pd-title").textContent=p.code+": esta peça está sem foto; use Trocar foto.";return}
  travarFoto(true);
  try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=imgUrl(p)});
    const fr=await enquadrar(img);
    if(fr&&!(fr.x===0&&fr.y===0&&fr.w===1&&fr.h===1)){$("#pd-title").textContent=p.code+": gravando…";await gravarFotoPeca(p,img,fr,.92,"foto enquadrada.")}}
  catch(e){$("#pd-title").textContent=p.code+": não foi possível enquadrar a foto."}
  finally{travarFoto(false)}
};
$("#pd-trocar").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("#pd-file").click()}});
$("#pd-file").onchange=async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value="";const p=state.editing;if(!f||!p)return;
  if(!state.assets)return;
  if(!/^image\//.test(f.type)){$("#pd-title").textContent=p.code+": escolha um arquivo de imagem.";return}
  if(f.size>FOTO_LIM){$("#pd-title").textContent=p.code+": a foto passa de 20 MB. Escolha outra.";return}
  travarFoto(true);
  try{let src;try{src=await createImageBitmap(f,{imageOrientation:"from-image"})}catch{src=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(f)})}
    const fr=await enquadrar(src);
    if(fr){$("#pd-title").textContent=p.code+": gravando a foto nova…";await gravarFotoPeca(p,src,fr,FOTO_Q,"foto trocada.")}}
  catch(err){$("#pd-title").textContent=p.code+": não foi possível trocar a foto."}
  finally{travarFoto(false)}
};
$("#pd-img").title="Ver em tela cheia";
$("#pd-img").onclick=()=>{const p=state.editing;if(p&&p.assetId)verFoto([p.code],p.code)};
$("#pd-rot90").onclick=()=>girar(90);
$("#pd-save").onclick=async()=>{
  const p=state.editing;if(!p)return;const f=formPeca(),o=state.editForm||{};
  const changes={};Object.keys(f).forEach(k=>{if(f[k]!==o[k])changes[k]=f[k]});
  if(!Object.keys(changes).length){$("#pecaDlg").close();return}
  const oldCode=p.code,oldPar=p.terno||"";
  if(changes.cat&&changes.cat!==p.cat){changes.code=nextCode(changes.cat,[]);await registrarCodigos([oldCode,changes.code])}
  try{await savePeca(p,changes)}
  catch(e){$("#pd-title").textContent=p.code+(e&&e.code==="removida"?": esta peça foi excluída.":": não foi possível salvar. Tente de novo.");return}
  if(changes.code){const ok=await renomearCodigo(oldCode,changes.code);if(!ok)addMsg(`${oldCode} virou ${changes.code}, mas algumas referências antigas não foram atualizadas. Confira os looks salvos.`)}
  if("terno" in changes){try{await syncPar(p,oldPar)}catch{addMsg(`${p.code} foi salva, mas não foi possível atualizar a outra peça do ${fem()?"conjunto":"terno"}. Confira na ficha das duas peças.`)}}
  $("#pecaDlg").close();
};
$("#pd-del").onclick=async()=>{
  const p=state.editing;if(!p)return;const bd=$("#pd-del");
  if(bd.dataset.armed!=="1"){bd.dataset.armed="1";bd.textContent="Toque de novo para excluir";setTimeout(()=>{if(state.editing===p){bd.dataset.armed="";bd.textContent="Excluir peça"}},4000);return}
  bd.dataset.armed="";bd.textContent="Excluir peça";
  try{await registrarCodigos([p.code]);await state.col.doc(p._id).delete();if(p.assetId&&!state.pieces.some(x=>x!==p&&x.assetId===p.assetId))await state.assets.delete(p.assetId).catch(()=>{});$("#pecaDlg").close();await limparReferencias([p.code])}
  catch(e){$("#pd-title").textContent=p.code+": não foi possível excluir."}
};

$("#pcLimpar").onclick=()=>{state.cat="todas";state.sub="";state.uso="";state.busca="";$("#pcBusca").value="";renderPecas()};
$("#pcBusca").oninput=e=>{state.busca=e.target.value;renderPecas()};
