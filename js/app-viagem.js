/* Aba Viagem: a mala na tela, com ou sem IA, e a montagem por regras (formulário).
   Com a IA ativa, quem pede a mala é a conversa (app-conversa.js), e ela vem por ocasião (modelo "ocasioes");
   por regras, vem um look por dia. */

/* Por regras: refaz os looks com a mala atual, ou ajusta a mala (entende só peças citadas pelo código: "sem a C03", "inclui a P02") */
let vgBusy=false;
async function replanMala(modo,critica){
  const v=malaAtual(),st=$("#vg-status");if(!v||vgBusy)return;vgBusy=true;
  try{
    const ajustar=modo==="ajustar",tipoVg=TIPOS_VG[v.tipo]?v.tipo:"lazer";
    const semBlz=RE_SEM_BLZ.test((v.prog||"")+" "+[...listaDe(v.feedbacks).map(f=>f.texto),critica||""].join(" "));
    const rEx=[],rInc=[];
    if(ajustar){const crit=Regras.lerCritica(critica,{}),tirar=new Set([...crit.indisponiveis,...crit.recusadas]);
      uniq(codigosNoTexto(critica).filter(c=>!!byCode(c))).forEach(c=>{if(tirar.has(c))rEx.push(c);else if(/inclu|coloc|lev|acrescent|bot/i.test(critica))rInc.push(c)})}
    const exF=uniq([...v.excluidas.filter(c=>!rInc.includes(c)),...rEx]),incF=uniq([...v.incluidas.filter(c=>!rEx.includes(c)),...rInc]);
    const pool=state.pieces.filter(p=>ajustar?!p.indisponivel&&!exF.includes(p.code):v.pecas.includes(p.code));
    const r=Regras.montarMala({tipoVg,dias:v.dias,prog:v.prog,bag:v.bagagem||"",incluidas:ajustar?incF.filter(c=>pool.some(p=>p.code===c)):[],pool,climaDias:v.climaDias||[],semBlz,destino:v.destino,hoje:today(),seed:Date.now()});
    const pecas=sortCodes(ajustar?uniq([...r.pecas.filter(c=>!exF.includes(c)),...incF]):v.pecas);
    const plano=corrigirPlanoVg(lerPlanoVg(r).map(d=>({...d,pecas:d.pecas.filter(c=>pecas.includes(c))})),tipoVg,pool.filter(p=>pecas.includes(p.code))).filter(d=>d.pecas.length);
    if(!plano.length)throw{code:"vazio"};
    const semUso=incF.filter(c=>!plano.some(d=>d.pecas.includes(c)));
    const faltas=[ajustar&&!rEx.length&&!rInc.length?"Sem a IA, o ajuste só entende peças citadas pelo código (por exemplo: sem a C03; inclui a P02). Os looks foram refeitos.":"",semUso.length?"Incluídas por você, mas sem uso nos looks: "+semUso.join(", ")+".":""].filter(Boolean).join(" ");
    const w={...v,modelo:"",porRegras:true,plano,excluidas:exF,incluidas:incF,faltas,feedbacks:ajustar?[...listaDe(v.feedbacks),{texto:critica,data:today()}].slice(-20):listaDe(v.feedbacks)};
    const nos=plano.flatMap(d=>d.pecas);w.avulsas=pecas.filter(c=>!nos.includes(c));
    if(ajustar){const t=$("#vg-ajuste");if(t)t.value=""}
    st.classList.add("hidden");await mudarMala(w,true);
  }catch(e){st.classList.remove("hidden");st.textContent="Não foi possível refazer os looks com as peças disponíveis.";if(!e||e.code!=="vazio")console.error(e)}
  finally{vgBusy=false}
}

/* Mala lida do banco: listas fora do formato viram listas vazias, para um registro estranho não derrubar a tela */
function normViagem(v){const L=a=>Array.isArray(a)?a:[];const o={...v};
  ["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","previsao","avulsas"].forEach(k=>{if(o[k]!=null)o[k]=L(o[k]).filter(x=>typeof x==="string")});
  o.plano=L(o.plano).filter(x=>x&&typeof x==="object").map(x=>({...x,id:textoDe(x.id,20),porque:textoDe(x.porque,600),ressalva:textoDe(x.ressalva,600),aviso:textoDe(x.aviso,400),titulo:textoDe(x.titulo,120)||"Look",tipo:TIPOS_LOOK.includes(x.tipo)?x.tipo:"lazer",pecas:L(x.pecas).filter(c=>typeof c==="string")}));
  o.feedbacks=L(o.feedbacks).filter(f=>f&&typeof f.texto==="string");return o}
/* Tipos de viagem e de look da viagem */
const TIPOS_LOOK=["lazer","trabalho","terno"];
const TIPOS_VG={lazer:"Lazer",trab:"Trabalho, expediente comum",trab_reun:"Trabalho, com reuniões ou eventos"};
/* Dias do plano da mala por regras, conferidos: tipo da lista e só peças que existem */
function lerPlanoVg(r){return (Array.isArray(r.dias)?r.dias:[]).map(d=>({titulo:String(d.titulo||""),tipo:["trabalho","terno","lazer"].includes(d.tipo)?d.tipo:"lazer",pecas:uniq((d.pecas||[]).filter(c=>!!byCode(c))),porque:String(d.porque||"")})).filter(d=>d.pecas.length)}
/* Corrige o que ainda vier fora da regra: tira peças não marcadas dos looks de trabalho;
   calça de terno sem paletó: troca o blazer pelo paletó dela, se ele puder entrar; senão tira a calça. Só o que tira peça do look vira aviso no dia. */
function corrigirPlanoVg(plano,tipoVg,pool){
  const trabVg=tipoVg==="trab"||tipoVg==="trab_reun",podeCod=new Set(pool.map(p=>p.code));
  return plano.map(d=>{let pecas=[...d.pecas];const av=[];const t=trabVg?d.tipo:"lazer";
    if(t==="trabalho"||t==="terno"){const nt=pecas.filter(c=>!okTribP(byCode(c)));if(nt.length){pecas=pecas.filter(c=>!nt.includes(c));av.push("Tirei "+nt.join(", ")+": não estão marcadas para o trabalho.")}}
    /* Look de trabalho sem gravata: inclui a gravata mais usada nos outros dias (senão, a primeira disponível) */
    if((t==="trabalho"||t==="terno")&&!pecas.some(c=>ehGravata(byCode(c)))){
      const gs=pool.filter(p=>ehGravata(p)&&okTribP(p));
      if(gs.length){const n=c=>plano.filter(x=>x.pecas.includes(c)).length;const g=gs.slice().sort((a,b)=>n(b.code)-n(a.code))[0].code;
        pecas=[...pecas,g]}}
    calcaSemPaleto(pecas).forEach(c=>{const pal=byCode(c).terno,pp=byCode(pal);
      if(podeCod.has(pal)&&(t==="lazer"||okTribP(pp))){pecas=[...pecas.filter(x=>!ehBlazer(byCode(x))),pal]}
      else{pecas=pecas.filter(x=>x!==c);av.push("Tirei "+c+": é calça de terno e o paletó "+pal+" não está disponível.")}});
    return {...d,pecas:uniq(pecas),aviso:av.join(" ")}})}
/* Linha do inventário nos pedidos à IA; COLUNAS_INV descreve as colunas */
function cortaTxt(t,n){t=String(t||"").replace(/\s+/g," ").trim();if(t.length<=n)return t;const c=t.slice(0,n);const i=c.lastIndexOf(" ");return (i>n*0.6?c.slice(0,i):c)+"…"}
function linhaInv(p){const est=String(p.estampa||"").trim(),esta=String(p.estacao||"").trim();
  return [p.code,p.nome,p.cor,p.tecido,/^lisa?$/i.test(est)?"":est,"formalidade "+p.formalidade,/^todas$/i.test(esta)?"":esta,cortaTxt(p.detalhe,p.cat==="A"?70:170),p.obs?"obs: "+cortaTxt(p.obs,120):"",p.terno?(fem()?"forma conjunto com ":"forma terno com ")+p.terno+(p.cat==="P"&&p.ternoSep?" (calça pode ir separada)":""):""].filter(Boolean).join(" | ")}
const COLUNAS_INV="(código | nome | cor | tecido | estampa | formalidade | estação | detalhe | obs; estampa lisa e estação “todas” não aparecem)";
/* Uma gravação da mala por vez; cada uma grava o estado mais recente da tela */
let filaVg=Promise.resolve(),vgPend=0;/* gravações da mala ainda na fila: até elas saírem, vale a mala da tela */
async function saveViagem(changes){
  const {_id,...cur}=state.viagem||{};const full={...cur,...changes,kind:"viagem",rev:state.vgRev=Math.max(Date.now(),(state.vgRev||0)+1)};vgPend++;
  state.viagem={...full,_id:"viagem"};renderViagem();
  const vez=filaVg.then(async()=>{const v=state.viagem;if(!v)return;const {_id:_v,...atual}=v;await state.col.doc("viagem").set(atual)});
  filaVg=vez.catch(()=>{});
  try{await vez}catch(e){const s=$("#vg-status");s.classList.remove("hidden");s.textContent="Não foi possível salvar a mala. Tente de novo."}
  finally{vgPend--}
}
function sortCodes(a){return [...a].sort((x,y)=>ORDER.indexOf(x[0])-ORDER.indexOf(y[0])||x.localeCompare(y,undefined,{numeric:true}))}
/* Refaz a lista de peças a partir dos looks e separa o que já foi guardado e saiu da mala */
function fecharMala(v){
  const usados=new Set();let n=1;
  v.plano.forEach(l=>{if(!l.id||usados.has(l.id)){while(usados.has("l"+n)||v.plano.some(o=>o.id==="l"+n))n++;l.id="l"+n}usados.add(l.id)});
  v.pecas=sortCodes(uniq([...v.plano.flatMap(l=>l.pecas),...v.avulsas]));v.pecasPlano=[...v.pecas];
  const guardadas=uniq([...v.feitas,...v.retirar]);
  v.feitas=guardadas.filter(c=>v.pecas.includes(c));v.retirar=guardadas.filter(c=>!v.pecas.includes(c));
  return v;
}
/* Mala do banco pronta para mexer. A que veio de outro lugar pode ter peça fora dos looks, ou look com peça já tirada */
function malaAtual(){
  const {_id,...v}=state.viagem||{};if(!v.pecas)return null;const w=copiaDe(v);
  for(const k of["feitas","retirar","excluidas","incluidas","previsao","feedbacks"])w[k]=listaDe(w[k]);
  w.plano=listaDe(w.plano).map(l=>({...l,pecas:l.pecas.filter(c=>v.pecas.includes(c))})).filter(l=>l.pecas.length);
  const nos=new Set(w.plano.flatMap(l=>l.pecas));w.avulsas=v.pecas.filter(c=>!nos.has(c));
  return fecharMala(w);
}
function mudarMala(w,nova){
  let ant=state.viagem?malaAtual():null;if(ant)delete ant.anterior;
  fecharMala(w);w.anterior=ant;w.mudou=!nova;w.desatualizada=false;delete w._id;state.viagem=null;return saveViagem(w);
}
function tirarDaMala(w,cs){w.plano.forEach(l=>{l.pecas=l.pecas.filter(c=>!cs.includes(c))});w.plano=w.plano.filter(l=>l.pecas.length);w.avulsas=w.avulsas.filter(c=>!cs.includes(c));w.incluidas=listaDe(w.incluidas).filter(c=>!cs.includes(c))}
function marcarNaMala(c){
  const v=malaAtual();if(!v)return;
  if(v.retirar.includes(c))v.retirar=v.retirar.filter(x=>x!==c);
  else v.feitas=v.feitas.includes(c)?v.feitas.filter(x=>x!==c):[...v.feitas,c];
  saveViagem({feitas:v.feitas,retirar:v.retirar});
}

/* Mala por ocasião (feita pela IA) ou com um look por dia (por regras, e as feitas antes de 29/12/2026) */
const porOcasiao=v=>!!v&&v.modelo==="ocasioes";
const diaBR=d=>d.split("-").reverse().slice(0,2).join("/");
/* Desfazer volta os looks da mala, mas não esquece o que está fisicamente guardado */
function desfazerMala(){const v=malaAtual(),a=state.viagem&&state.viagem.anterior;if(!a||ocupado)return;
  const w=normViagem(copiaDe(a));w.avulsas=listaDe(w.avulsas);w.feitas=uniq([...v.feitas,...v.retirar]);w.retirar=[];fecharMala(w);w.anterior=null;state.viagem=null;saveViagem(w);dizer("viagem","Última mudança desfeita.")}
/* Montar mala por regras, pelo formulário */
$("#vg-montar").onclick=async()=>{
  const st=$("#vg-status");st.classList.remove("hidden");
  if(!state.col){st.textContent="Não foi possível conectar ao armazenamento. Recarregue o app.";return}
  const dest=$("#vg-dest").value.trim(),dias=Math.round(Number($("#vg-dias").value))||0,temp=$("#vg-temp").value.trim(),prog=$("#vg-prog").value.trim();
  if(!dest||!dias){st.textContent="Informe ao menos o destino e o número de dias.";return}
  if(state.viagem&&state.viagem.ativa===true){st.textContent="Encerre a viagem atual antes de montar uma nova mala.";return}
  const ida=$("#vg-ida").value;const bag=$("#vg-bag").value;let prevLinhas=[],prevNota="",climaDias=[];
  const tipoVg=TIPOS_VG[$("#vg-tipo").value]?$("#vg-tipo").value:"lazer",semBlzVg=RE_SEM_BLZ.test(prog);
  const poolVg=state.pieces.filter(p=>!p.indisponivel);
  if(!temp&&ida){
    const diff=Math.round((new Date(ida+"T12:00:00")-new Date(today()+"T12:00:00"))/864e5);
    if(diff<0)prevNota="A data de ida já passou; usei o clima típico do destino.";
    else if(diff>15)prevNota=`A viagem começa daqui a ${diff} dias, e a previsão cobre só até 16 dias. Usei o clima típico do destino; remonte a mala na semana da viagem.`;
    else{
      st.textContent="Consultando a previsão do tempo do destino…";
      try{const pv=await previsaoViagem(dest,ida,dias);prevLinhas=pv.linhas;climaDias=pv.climaDias;if(pv.cobertos<dias)prevNota=`A previsão cobre ${pv.cobertos} dos ${dias} dias; nos demais, usei o clima típico.`}
      catch(e){prevNota=((e&&e.msg)||"Não consegui a previsão.")+" Usei o clima típico do destino."}
    }
  }
  $("#vg-montar").disabled=true;st.textContent="Montando a mala pelas regras do app…";
  try{
    const ok=c=>!!byCode(c);
    /* Temperatura informada: "20 a 28" vale como mínima 20 e máxima 28; um número só vale como máxima, com mínima 6 graus abaixo
       (desde 18/12/2026; antes, a faixa virava 20 de máxima) */
    const nums=(temp.match(/-?\d+/g)||[]).map(Number);
    const tMax=nums.length?Math.max(...nums):null,tMinI=nums.length>1?Math.min(...nums):(tMax!=null?tMax-6:null);
    const climaR=temp&&tMax!=null?Array.from({length:dias},()=>({max:tMax,min:tMinI,chuva:/chuv/i.test(temp)?70:0,sol:/sol/i.test(temp)})):climaDias;
    const r=Regras.montarMala({tipoVg,dias,prog,bag,incluidas:[],pool:poolVg,climaDias:climaR,semBlz:semBlzVg,destino:dest,hoje:today(),seed:Date.now()});
    const plano=corrigirPlanoVg(lerPlanoVg(r),tipoVg,poolVg).filter(d=>d.pecas.length);
    const set=new Set((r.pecas||[]).filter(ok));plano.forEach(d=>d.pecas.forEach(c=>set.add(c)));
    if(!set.size)throw{code:"vazio"};
    state.vgAberto=false;state.vgModo="dias";
    const ant=malaAtual(),nos=plano.flatMap(d=>d.pecas);
    await mudarMala({kind:"viagem",modelo:"",destino:dest,dias,temp,prog,ida,previsao:prevLinhas,climaDias:climaR,porRegras:true,prevNota,bagagem:bag,tipo:tipoVg,plano,avulsas:[...set].filter(c=>!nos.includes(c)),dicas:String(r.dicas||""),faltas:"",
      feitas:ant?ant.feitas:[],retirar:ant?ant.retirar:[],excluidas:[],incluidas:[],feedbacks:[],ativa:false,criadoEm:new Date().toISOString()},true);
    st.classList.add("hidden");
  }catch(e){
    st.classList.remove("hidden");st.textContent="Não foi possível montar a mala com as peças disponíveis. Confira o cadastro.";if(!e||e.code!=="vazio")console.error(e);
  }finally{$("#vg-montar").disabled=false}
};
$("#vgNova").onclick=()=>{state.vgAberto=true;renderViagem();$("#vg-dest").focus()};
/* Encerrar a viagem apaga a mala: a próxima começa do zero, com o guarda-roupa e a previsão do novo destino.
   Os looks usados na viagem continuam no histórico; os códigos da mala ficam registrados para não serem reaproveitados. */
async function apagarMala(){
  const v=state.viagem;if(!v||!state.col)return;const st=$("#vg-status");
  const cods=[...["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","avulsas"].flatMap(k=>v[k]||[]),...(v.plano||[]).flatMap(d=>d.pecas||[])];
  try{
    await registrarCodigos(cods.filter(c=>typeof c==="string"));
    await filaVg;/* espera as gravações da mala na fila, para nenhuma recriá-la depois de apagada */
    await state.col.doc("viagem").delete();
    state.viagem=null;state.vgAberto=false;
    ["vg-dest","vg-dias","vg-temp","vg-ida","vg-bag","vg-prog"].forEach(id=>{$("#"+id).value=""});
    const a=$("#vg-ajuste");if(a)a.value="";
    if(CONV.viagem.msgs.length){CONV.viagem.msgs=[];gravarConversa("viagem")}
    renderViagem();if(state.current)renderLook();dizer("viagem","Mala apagada.");
  }catch(e){renderViagem();st.classList.remove("hidden");st.textContent="Não foi possível apagar a mala. Tente de novo."}
}
/* Botão de confirmação em dois toques (o segundo toque precisa vir em até 5 segundos) */
function botaoConfirma(b,texto,textoConfirma,fn){
  b.textContent=texto;
  b.onclick=()=>{if(b.dataset.armed!=="1"){b.dataset.armed="1";b.textContent=textoConfirma;setTimeout(()=>{if(b.isConnected&&b.dataset.armed==="1"){b.dataset.armed="";b.textContent=texto}},5000);return}
    b.dataset.armed="";b.disabled=true;fn()};
}
/* Adicionar peças à mala pelas fotos (desde 24/12/2026): toque marca, a lupa amplia; só grava no botão Adicionar */
function escolherParaMala(){
  const v0=state.viagem;if(!v0||!v0.pecas)return;
  let d=$("#malaDlg");
  if(!d){d=document.createElement("dialog");d.id="malaDlg";d.setAttribute("aria-labelledby","mlT");
    d.innerHTML='<div class="dlg"><div class="topo"><h2 id="mlT" tabindex="-1" autofocus>Adicionar à mala</h2><label class="vh" for="mlBusca">Buscar peça</label><input id="mlBusca" type="search" placeholder="Buscar pelo código ou nome" autocomplete="off" spellcheck="false" enterkeyhint="search"><div class="chips" id="mlCats" role="group" aria-label="Categoria"></div></div><div class="grid" id="mlGrid"></div><div class="acts fixo"><button class="btn" id="mlOk" type="button" style="flex:1"></button><button class="btn ghost" id="mlFechar" type="button">Cancelar</button></div></div>';
    document.body.append(d);d.querySelector("#mlFechar").onclick=()=>d.close()}
  const marc=new Set(),busca=$("#mlBusca"),ok=$("#mlOk"),g=$("#mlGrid"),chips=$("#mlCats");let cat="todas";busca.value="";
  const fora=()=>{const m=(state.viagem&&state.viagem.pecas)||[];return state.pieces.filter(p=>!m.includes(p.code))};
  const botao=()=>{const n=marc.size;ok.disabled=!n;ok.textContent=n?`Adicionar ${n} peça${n===1?"":"s"}`:"Toque nas peças"};
  const desenha=()=>{
    const todas=fora(),fb=buscaPecas(busca.value);
    chips.textContent="";
    [["todas","Todas"],...CATF.filter(([k])=>todas.some(p=>noFiltro(p,k)))].forEach(([k,l])=>{const b=document.createElement("button");b.type="button";b.className="chip";b.textContent=l;b.setAttribute("aria-pressed",String(!fb&&cat===k));
      b.onclick=()=>{cat=k;busca.value="";const x=chips.scrollLeft;desenha();chips.scrollLeft=x;d.querySelector(".dlg").scrollTop=0;const f=chips.querySelector('[aria-pressed="true"]');if(f)f.focus({preventScroll:true})};chips.append(b)});
    const lista=todas.filter(fb||(p=>noFiltro(p,cat))),cods=lista.map(p=>p.code);g.textContent="";
    if(!lista.length){const e=document.createElement("div");e.className="empty";e.style.gridColumn="1/-1";e.textContent=todas.length?"Nenhuma peça encontrada.":"Todas as peças já estão na mala.";g.append(e)}
    lista.forEach(p=>{
      const cel=document.createElement("div");cel.className="cel";
      const b=tile(p);b.type="button";b.classList.remove("sel","on","del");
      const pinta=()=>{const on=marc.has(p.code);b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on))};
      b.onclick=()=>{marc.has(p.code)?marc.delete(p.code):marc.add(p.code);pinta();botao()};pinta();
      const z=document.createElement("div");z.className="zoom";const l=document.createElement("button");l.type="button";l.setAttribute("aria-label","Ampliar a foto de "+p.code);
      l.innerHTML='<span>'+SVG_I+'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5M11 8.5v5M8.5 11h5"/></svg></span>';l.onclick=()=>verFoto(cods,p.code);z.append(l);
      cel.append(b,z);g.append(cel)});
    botao()};
  busca.oninput=()=>{desenha();d.querySelector(".dlg").scrollTop=0};
  ok.onclick=()=>{
    const v=state.viagem;d.close();
    if(ocupado||!v||!Array.isArray(v.pecas)||(v.criadoEm||"")!==(v0.criadoEm||"")||v.destino!==v0.destino)return dizer("viagem","A mala mudou enquanto você escolhia. Nada foi adicionado.");
    const novas=[...marc].filter(c=>byCode(c)&&!v.pecas.includes(c));if(!novas.length)return;
    const w=malaAtual();w.avulsas=[...w.avulsas,...novas];w.incluidas=uniq([...w.incluidas,...novas]);w.excluidas=w.excluidas.filter(x=>!novas.includes(x));mudarMala(w)};
  desenha();d.showModal();d.querySelector(".dlg").scrollTop=0;chips.scrollLeft=0;
}
/* Fotos da mala em grade; as guardadas ficam marcadas */
function gradeMala(cods,feitas,toque,rotulo,levar){const g=document.createElement("div");g.className="lk-grid";
  cods.forEach(c=>{const b=pecaCard(c,levar&&levar.has(c)&&byCode(c)?(byCode(c).nome||"Gravata")+" · levar junto (reunião de última hora)":undefined),on=feitas.includes(c);if(!byCode(c)){g.append(b);return}b.classList.toggle("ok",on);b.title=rotulo;b.setAttribute("aria-label",c+", "+(byCode(c).nome||"")+(on?", na mala":"")+". "+rotulo);b.onclick=()=>toque(c);g.append(b)});return g}
function renderViagem(){
  const out=$("#vg-out");conv=conversaLigada(),vgTxt=($("#vg-ajuste")||{}).value||"";out.innerHTML="";const v=malaAtual();desenharBannerVg();if(conv)desenharBarra();else formularioVg(v);
  if(!v){if(!conv)return;const e=elem("div",null,"empty");e.append(elem("strong","Para onde você vai?"),"Escreva ou dite no campo abaixo o destino, os dias e o que vai fazer: “Bombinhas de 28 de dezembro a 2 de janeiro, mar de manhã, em casa à tarde, talvez sair à noite”. A IA vê a previsão do período e escolhe peças que combinem entre si. Na viagem, você pede cada look na hora, na aba Look.");out.append(e);return}
  const ativa=!!viagemNoDia(today()),fim=fimDaViagem(v);
  const h=elem("h2",(ativa?"Em viagem: ":"Mala para ")+v.destino);h.style.cssText="font-size:22px;margin:12px 0 2px;letter-spacing:-.02em";
  const meta=elem("p",ativa?"Até "+diaBR(fim||today())+". Na aba Look, só entram as "+v.pecas.length+" peças desta mala.":v.feitas.length+" de "+v.pecas.length+" peças guardadas.","status");meta.style.margin="0 0 6px";
  const pr=elem("div",null,"prog");pr.setAttribute("role","progressbar");pr.setAttribute("aria-label","Peças na mala");pr.setAttribute("aria-valuemin","0");pr.setAttribute("aria-valuemax",v.pecas.length);pr.setAttribute("aria-valuenow",v.feitas.length);
  const pi=elem("i");pi.style.width=(v.pecas.length?Math.round(v.feitas.length*100/v.pecas.length):0)+"%";pr.append(pi);
  const acts=elem("div",null,"row"),df=elem("button","Desfazer","btn ghost sm"),ap=elem("button",null,"btn ghost sm");df.type=ap.type="button";df.title="Voltar à mala anterior";
  df.dataset.trava=v.anterior?"sim":"nao";df.disabled=!v.anterior||ocupado;df.onclick=desfazerMala;ap.dataset.trava="sim";ap.disabled=ocupado;botaoConfirma(ap,ativa?"Encerrar viagem":"Apagar mala",ativa?"Toque de novo: encerra e apaga a mala":"Toque de novo para apagar",apagarMala);
  if(!ativa&&(!fim||today()<=fim)){const at=elem("button","Ativar viagem","btn sm");at.type="button";at.title="Os looks passam a usar só as peças da mala";at.dataset.trava="sim";at.disabled=ocupado;at.onclick=()=>saveViagem({ativa:true}).then(()=>{renderLook();dizer("viagem","Viagem ativada. Na aba Look, só entram as peças da mala.")});acts.append(at)}
  acts.append(df,ap);
  const oc=porOcasiao(v),modo=state.vgModo||"dias",seg=elem("div",null,"seg vg-seg");seg.setAttribute("role","group");seg.setAttribute("aria-label","Modo de ver a mala");
  [["dias",oc?"Por ocasião":"Por dia"],["lista","Para guardar"]].forEach(([k,tx])=>{const b=elem("button",tx);b.type="button";b.setAttribute("aria-pressed",modo===k);b.onclick=()=>{state.vgModo=k;renderViagem()};seg.append(b)});
  out.append(h,meta,...(ativa?[]:[pr]),acts,seg);
  if(v.recado){const d=elem("details",null,"dobra recado");d.open=!v.mudou&&!ativa;d.append(elem("summary","Recado da IA ao montar"),elem("p",v.recado));out.append(d)}
  if(v.retirar.length){const n=elem("div",null,"notice");n.append(elem("strong","Tire da mala: "),"estas peças já estavam guardadas e saíram da lista. Toque depois de tirar.");const g=gradeMala(v.retirar,[],marcarNaMala,"Já tirei da mala");g.style.marginTop="8px";n.append(g);out.append(n)}
  if(ativa){const n=elem("div",null,"notice");n.id="vgPedir";n.append(oc?"Peça o look na hora em que precisar: o app usa a previsão do momento e as peças desta mala.":"Estes looks foram pensados com a previsão do dia em que a mala foi feita. Para a previsão de agora, peça o look na hora.");
    const b=elem("button","Pedir um look","btn sm");b.type="button";b.style.cssText="display:block;margin-top:8px";b.onclick=()=>{document.querySelector('nav button[data-tab="look"]').click();if(conv)$("#cvPedido").focus();else{state.askAberto=true;resumoPedido();$("#ocasiao").focus()}};n.append(b);out.append(n)}
  if(!conv&&!oc&&v.mudou){const n=elem("div",null,"notice");n.append("Você mudou a mala. Se quiser, refaça os looks com as peças dela. ");const b=elem("button","Rever looks","btn sm");b.type="button";b.style.cssText="display:block;margin-top:8px";b.onclick=()=>replanMala("rever","");n.append(b);out.append(n)}
  if(modo==="dias"){
    /* Durante a viagem: os looks de hoje primeiro, com Usei hoje; os dos dias que passaram ficam recolhidos no fim */
    const hj=today(),diaDe=l=>{const nd=/^Dia (\d+)\b/.exec(l.titulo);if(nd&&v.ida)return somarDias(v.ida,+nd[1]-1);const x=/^(\d\d)\/(\d\d)/.exec(l.titulo);if(!x||!v.ida)return "";const a=+v.ida.slice(0,4)+(+x[2]<+v.ida.slice(5,7)?1:0);return a+"-"+x[2]+"-"+x[1]};
    const bloco=l=>{const eh=ativa&&diaDe(l)===hj,s=elem("section",null,"vg-look"+(eh?" hoje":"")),trab=l.tipo==="trabalho"||l.tipo==="terno";s.append(elem("h3",(eh?"Hoje, ":"")+l.titulo));if(trab)s.append(elem("p",l.tipo==="terno"?"Terno (reunião ou evento)":"Trabalho","status etiqueta"));
      s.append(gradeMala(sortCodes(l.pecas),ativa?[]:v.feitas,c=>abrirPecaDaMala(c,l.id),"Ver ou trocar",gravLevar(l.pecas,trab)));
      if(l.porque)s.append(elem("p",l.porque));if(l.ressalva)s.append(linhaRessalva(l.ressalva));if(l.aviso)s.append(elem("p",l.aviso));
      if(eh){const ja=jaRegistrado(l.pecas,hj),b=elem("button",ja?"Uso registrado":"Usei hoje","btn sm");b.type="button";b.disabled=ja;b.onclick=()=>saveLook(l,{usadoEm:hj,ocasiao:v.destino+", "+l.titulo},b,"Uso registrado");s.append(b)}
      return s};
    const velhos=ativa?v.plano.filter(l=>diaDe(l)&&diaDe(l)<hj):[];
    v.plano.filter(l=>!velhos.includes(l)).forEach(l=>out.append(bloco(l)));
    if(velhos.length){const d=elem("details",null,"dobra");d.append(elem("summary","Dias que passaram ("+velhos.length+" looks)"),...velhos.map(bloco));out.append(d)}
    if(v.avulsas.length){const s=elem("section",null,"vg-look");s.append(elem("h3","Também na mala"),gradeMala(v.avulsas,ativa?[]:v.feitas,c=>abrirPecaDaMala(c,""),"Ver ou trocar"));out.append(s)}
  }else{
    out.append(elem("p",v.feitas.length+" de "+v.pecas.length+" guardadas. Toque na peça ao pôr na mala.","status"));
    ORDER.forEach(k=>{const cs=v.pecas.filter(c=>c[0]===k);if(!cs.length)return;const g=gradeMala(cs,v.feitas,marcarNaMala,"Marcar ou desmarcar");g.classList.add("guardar");out.append(elem("h2",CATS[k]+" ("+cs.length+")","sec"),g)});
  }
  const add=elem("button","Adicionar peças pelas fotos","btn ghost");add.type="button";add.style.cssText="width:100%;margin:10px 0";add.dataset.trava="sim";add.disabled=ocupado;add.setAttribute("aria-haspopup","dialog");add.onclick=escolherParaMala;out.append(add);
  if(v.faltas){const n=elem("p",null,"notice");n.append(elem("strong",v.porRegras?"Atenção: ":"Fora do app: "),v.faltas);out.append(n)}
  const tiradas=v.excluidas.filter(c=>byCode(c)&&!v.pecas.includes(c));
  if(tiradas.length){const d=elem("details",null,"dobra");d.id="vgTiradas";d.append(elem("summary","Peças que você tirou ("+tiradas.length+")"),elem("p","Elas não voltam nesta viagem, a não ser que você toque numa delas para trazê-la."),gradeMala(tiradas,[],c=>abrirPecaDe(c,tiradas,"Você tirou esta peça da mala.",[["Trazer de volta",()=>{const w=malaAtual();w.excluidas=w.excluidas.filter(x=>x!==c);w.avulsas.push(c);w.incluidas=uniq([...w.incluidas,c]);$("#trocaDlg").close();mudarMala(w)}]]),"Ver ou trazer de volta"));out.append(d)}
  if(v.dicas)out.append(elem("p","Dica: "+v.dicas,"notice"));
  if(v.previsao.length){const d=elem("details",null,"dobra");d.append(elem("summary","Previsão usada ("+FONTE_PREV+")"));v.previsao.forEach(x=>d.append(elem("p",x)));out.append(d)}
  if(v.prevNota)out.append(elem("p",v.prevNota,"status"));
  if(!conv){const box=elem("div",null,"ask"),lb=elem("label","Ajustar a mala","f"),ta=elem("textarea"),row=elem("div",null,"row"),b1=elem("button","Ajustar mala","btn"),b2=elem("button",oc?"Montar um look por dia":"Rever looks","btn ghost");
    box.style.marginTop="20px";lb.style.marginTop="0";lb.htmlFor=ta.id="vg-ajuste";ta.value=vgTxt;ta.placeholder="Ex.: sem a C03; inclui a P02";row.style.marginTop="12px";b1.type=b2.type="button";
    b1.onclick=()=>{const t=ta.value.trim();if(!t){ta.focus();return}replanMala("ajustar",t)};b2.onclick=()=>replanMala("rever","");row.append(b1,b2);box.append(lb,ta,row);out.append(box)}
}
/* Aviso da viagem na aba Look */
function desenharBannerVg(){
  const bn=$("#viagemBanner"),v=viagemNoDia(today());bn.classList.toggle("hidden",!v);bn.textContent="";if(!v)return;
  bn.append(elem("strong","Em viagem: "+v.destino+". "),"Os looks usam só as "+v.pecas.length+" peças da mala.");
  const r=elem("div",null,"row"),b=elem("button","Ver a mala","btn ghost sm"),f=elem("button",null,"btn ghost sm");b.type=f.type="button";r.style.marginTop="8px";
  b.onclick=()=>{state.vgModo="dias";renderViagem();document.querySelector('nav button[data-tab="viagem"]').click()};
  botaoConfirma(f,"Encerrar viagem","Toque de novo: encerra e apaga a mala",apagarMala);r.append(b,f);bn.append(r);
}
/* Formulário (sem IA): com a mala pronta, fica recolhido atrás de "Montar outra mala" (abaixo de 1100 px) */
function formularioVg(v){
  const fecha=!!v&&!state.vgAberto;$("#vgFormBox").classList.toggle("recolhido",fecha);$("#vgNova").classList.toggle("hidden",!fecha);
  if(!v||$("#vg-dest").value)return;
  $("#vg-dest").value=v.destino||"";$("#vg-dias").value=v.dias||"";$("#vg-temp").value=v.temp||"";$("#vg-ida").value=v.ida||"";$("#vg-bag").value=BAGS.includes(v.bagagem)?v.bagagem:"";$("#vg-prog").value=v.prog||"";$("#vg-tipo").value=TIPOS_VG[v.tipo]?v.tipo:"lazer";
}
const BAGS=["","mao","mao_mochila","mao_desp","carro"];
