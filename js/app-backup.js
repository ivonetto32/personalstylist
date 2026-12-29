/* Backup e restauração (Meu estilo) */

/* Backup: exporta todos os documentos do usuário (e, se marcado, as fotos em base64); a restauração valida o arquivo,
   reenvia as fotos que não existem mais aqui e regrava cada documento. Nada é apagado na restauração. */
const BK_APP="guarda-roupas",BK_VER=1,BK_MAX=150*1024*1024;
let BK_PARTE=90*1024*1024;/* acima disso, o backup sai em partes (abaixo do limite da restauração) */
const BK_ID=/^[A-Za-z0-9_\-.~:@+]{1,200}$/,BK_IMG=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
function bkMsg(t){const s=$("#bk-status");s.textContent=t;s.classList.toggle("hidden",!t)}
function blobParaDataUrl(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b)})}
function dataUrlParaBlob(u){const [cab,b64]=u.split(",");const tipo=/data:([^;]+)/.exec(cab)[1];const bin=atob(b64);const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:tipo})}
/* Lê a foto guardada no aparelho, como data URL (o formato do backup) */
async function fotoDataUrl(id){
  const b=await Dados.fotos.blob(id);if(!(b instanceof Blob))throw new Error("sem foto");
  return await blobParaDataUrl(b.type&&/^image\//.test(b.type)?b:new Blob([b],{type:"image/jpeg"}));
}
function imagemExiste(id){return Dados.fotos.existe(id).catch(()=>false)}
/* Copia só JSON simples, recusando chaves perigosas e profundidade excessiva */
function jsonLimpo(v,nivel=0){
  if(nivel>20)throw new Error("profundo");
  if(v===null||typeof v==="string"||typeof v==="boolean")return v;
  if(typeof v==="number")return Number.isFinite(v)?v:0;
  if(Array.isArray(v))return v.map(x=>jsonLimpo(x,nivel+1));
  if(typeof v==="object"){const o={};for(const k of Object.keys(v)){if(k==="__proto__"||k==="constructor"||k==="prototype")throw new Error("chave");o[k]=jsonLimpo(v[k],nivel+1)}return o}
  throw new Error("tipo");
}
/* Lê todos os documentos (menos os que não fazem parte do backup) e, se marcado, copia as fotos */
const BK_FORA=["prev_cache","backup_info","diagnostico"];
async function montarBackup(){
  bkMsg("Lendo os dados…");
  const snap=await state.col.get();
  const docs=snap.docs.filter(d=>!BK_FORA.includes(d.id)).map(d=>({id:d.id,data:d.data()}));
  const fotos={};let falhas=0;
  if($("#bk-fotos").checked){
    const ids=[...new Set(docs.map(d=>d.data&&d.data.kind==="peca"&&d.data.assetId).filter(Boolean))];
    for(let i=0;i<ids.length;i++){bkMsg(`Copiando foto ${i+1} de ${ids.length}…`);
      try{fotos[ids[i]]=await fotoDataUrl(ids[i])}catch{falhas++}}
  }
  return {docs,fotos,falhas};
}
function resumoBackup(docs,fotos,falhas){
  return `${docs.filter(d=>d.data.kind==="peca").length} peças, ${docs.filter(d=>d.data.kind==="look").length} looks${Object.keys(fotos).length?", "+Object.keys(fotos).length+" fotos":""}`+
    (falhas?`. ${falhas} foto(s) não puderam ser copiadas`:"");
}
$("#bk-exp").onclick=async()=>{
  const b=$("#bk-exp");if(!state.col)return bkMsg("Não foi possível abrir o armazenamento deste aparelho. Recarregue o app.");
  b.disabled=true;
  try{
    const {docs,fotos,falhas}=await montarBackup();
    const em=new Date().toISOString(),cab={app:BK_APP,versao:BK_VER,exportadoEm:em};
    const arq=JSON.stringify({...cab,docs,fotos});
    let nPartes=1;
    if(arq.length<=BK_PARTE)baixarArquivo(`personal-stylist-backup-${today()}.json`,new Blob([arq],{type:"application/json"}));
    else{
      /* Backup grande (desde 18/12/2026): em partes que a restauração aceita; a parte 1 leva os registros, as outras as fotos */
      const grupos=[[]];let tam=JSON.stringify(docs).length;
      Object.keys(fotos).forEach(k=>{const t=fotos[k].length+k.length+8;if(tam+t>BK_PARTE&&grupos[grupos.length-1].length){grupos.push([]);tam=0}grupos[grupos.length-1].push(k);tam+=t});
      nPartes=grupos.length;if(nPartes>BK_MAX_PARTES)throw new Error("partes");
      for(let i=0;i<nPartes;i++){const f={};grupos[i].forEach(k=>f[k]=fotos[k]);
        baixarArquivo(`personal-stylist-backup-${today()}-parte-${i+1}-de-${nPartes}.json`,new Blob([JSON.stringify({...cab,parte:i+1,partes:nPartes,docs:i?[]:docs,fotos:f})],{type:"application/json"}));
        await new Promise(r=>setTimeout(r,400))}
    }
    const info={kind:"backup_info",em};state.backupInfo=info;renderBackupInfo();
    try{await state.col.doc("backup_info").set(info)}catch{}
    bkMsg(`Backup salvo no aparelho: ${resumoBackup(docs,fotos,falhas)}.`+(nPartes>1?` Ficou em ${nPartes} arquivos, por causa do tamanho: guarde todos juntos e, para restaurar, escolha todos de uma vez.`:" Guarde o arquivo num lugar seguro."));
  }catch(e){bkMsg("Não foi possível gerar o backup. Tente de novo (se o aparelho estiver sem espaço, desmarque Incluir as fotos).")}
  finally{b.disabled=false}
};
/* Download comum do navegador */
function baixarArquivo(nome,blob){const u=URL.createObjectURL(blob);const a=document.createElement("a");a.href=u;a.download=nome;a.rel="noopener";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}

/* Data do último backup baixado (documento backup_info), com aviso depois de 30 dias */
const BK_MAX_PARTES=120;
function renderBackupInfo(){
  const el=$("#bk-ultimo"),bi=state.backupInfo;el.textContent="";
  if(!bi||typeof bi.em!=="string"||isNaN(new Date(bi.em))){
    /* Sem nenhum backup (desde 18/12/2026; antes o aviso só vinha depois do primeiro) */
    if(state.pieces&&state.pieces.length){el.textContent="Você ainda não baixou nenhum backup. Seus dados ficam só neste aparelho: baixe um backup e guarde num lugar seguro.";el.classList.remove("hidden")}
    else el.classList.add("hidden");return}
  const dias=Math.floor((Date.now()-new Date(bi.em))/864e5);
  el.textContent=`Último backup baixado: ${fmtHora(bi.em)}`+(dias>=30?` (há ${dias} dias; convém fazer outro)`:"")+".";
  el.classList.remove("hidden");
}
$("#bk-impBtn").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("#bk-file").click()}});
$("#bk-impBtn").addEventListener("click",e=>{if(!state.col){e.preventDefault();bkMsg("Não foi possível abrir o armazenamento deste aparelho. Recarregue o app.")}});
/* Restaurar: aceita o arquivo do backup (e, se houver, todas as partes de um backup em partes, escolhidas de uma vez) */
$("#bk-file").onchange=async e=>{
  const fs=[...e.target.files];e.target.value="";if(!fs.length)return;
  if(fs.length>BK_MAX_PARTES)return bkMsg(`Escolha no máximo ${BK_MAX_PARTES} arquivos.`);
  const lidos=[];
  for(const f of fs){
    if(f.size>BK_MAX)return bkMsg("Arquivo grande demais para um backup deste app (limite de 150 MB).");
    if(!/\.json$/i.test(f.name)||(f.type&&!/json|text\/plain|octet-stream/.test(f.type)))return bkMsg("Escolha o arquivo .json gerado pelo backup (e as partes, se houver).");
    let bk;
    try{bk=jsonLimpo(JSON.parse(await f.text()))}catch{return bkMsg("Um dos arquivos não é um backup válido deste app.")}
    if(!bk||typeof bk!=="object"||bk.app!==BK_APP||bk.versao!==BK_VER)return bkMsg("Um dos arquivos não é um backup válido deste app.");
    lidos.push(bk);
  }
  /* A parte 1 (ou o arquivo único) identifica o backup; os registros e as fotos podem estar em qualquer parte */
  const princ=lidos.find(b=>Array.isArray(b.docs)&&(b.parte===1||b.parte==null));
  if(!princ)return bkMsg("Falta a parte 1 do backup. Escolha todos os arquivos do backup de uma vez.");
  const mesmos=lidos.filter(b=>b.exportadoEm===princ.exportadoEm);
  const outros=lidos.length-mesmos.length;
  const KINDS=["peca","look","perfil","viagem","fora_hoje","sugestoes","pedido","contadores","lacunas","tendencia_rev","look_atual","conversa"];
  const docs=mesmos.flatMap(b=>Array.isArray(b.docs)?b.docs:[]).filter(d=>d&&typeof d.id==="string"&&BK_ID.test(d.id)&&!BK_FORA.includes(d.id)&&d.data&&typeof d.data==="object"&&!Array.isArray(d.data)&&KINDS.includes(d.data.kind));
  const fotos={};mesmos.forEach(b=>{if(b.fotos&&typeof b.fotos==="object"&&!Array.isArray(b.fotos))Object.keys(b.fotos).forEach(k=>{if(BK_ID.test(k))fotos[k]=b.fotos[k]})});
  const n=Number.isInteger(princ.partes)&&princ.partes>1&&princ.partes<=BK_MAX_PARTES?princ.partes:1;
  const tem=new Set(mesmos.map(b=>Number.isInteger(b.parte)?b.parte:1));
  const faltam=[];for(let i=1;i<=n;i++)if(!tem.has(i))faltam.push(i);
  const np=docs.filter(d=>d.data.kind==="peca").length;
  if(!docs.length)return bkMsg("O backup não tem nenhum registro.");
  const quando=isNaN(new Date(princ.exportadoEm))?"data desconhecida":new Date(princ.exportadoEm).toLocaleDateString("pt-BR");
  const s=$("#bk-status");s.classList.remove("hidden");
  s.textContent=`Backup de ${quando} com ${docs.length} registros (${np} peças)`+(n>1?`, em ${n} partes`:"")+". Registros com o mesmo nome aqui serão substituídos."+
    (faltam.length?` Faltam a${faltam.length>1?"s":""} parte${faltam.length>1?"s":""} ${faltam.join(", ")}: o que está nela${faltam.length>1?"s":""} não será restaurado.`:"")+
    (outros?` ${outros} arquivo${outros>1?"s":""} de outro backup ficou${outros>1?"ram":""} de fora.`:"")+" ";
  const go=document.createElement("button");go.className="btn";go.style.cssText="margin:8px 8px 0 0";go.textContent="Restaurar agora";
  const no=document.createElement("button");no.className="btn ghost";no.style.marginTop="8px";no.textContent="Cancelar";
  no.onclick=()=>bkMsg("");go.onclick=()=>{go.disabled=no.disabled=true;restaurar(docs,fotos)};s.append(document.createElement("br"),go,no);
};
/* Confere o formato de cada registro antes de gravar: um arquivo alterado não pode travar o app */
const COD_RE=/^[A-Z]\d{1,4}$/,TXT_PECA=["nome","cor","tecido","estampa","detalhe","obs","estacao","terno","criadoEm"];
const listaCods=a=>Array.isArray(a)&&a.every(c=>typeof c==="string"&&COD_RE.test(c));
function docRestauravel(d){
  const v={...d.data};
  if(v.kind==="peca"){
    if(typeof v.code!=="string"||!COD_RE.test(v.code)||!CAT_TODAS[v.cat]||v.code[0]!==v.cat)return null;
    if(v.assetId!=null&&(typeof v.assetId!=="string"||!BK_ID.test(v.assetId)))return null;
    TXT_PECA.forEach(k=>{if(v[k]!=null)v[k]=String(v[k]).slice(0,500)});
    if(v.terno&&!COD_RE.test(v.terno))v.terno="";
    if(!ESTACOES.includes(v.estacao))v.estacao="todas";
    v.formalidade=Math.min(5,Math.max(1,Number(v.formalidade)||3));v.indisponivel=!!v.indisponivel;v.tribunal=!!v.tribunal;v.ternoSep=v.cat==="P"&&!!v.terno&&v.ternoSep===true;
    return v;
  }
  const strs=a=>Array.isArray(a)&&a.every(x=>typeof x==="string");
  const textos=(o,ks,n)=>ks.forEach(k=>{if(o[k]!=null)o[k]=String(o[k]).slice(0,n||500)});
  if(v.kind==="look"){if(!listaCods(v.pecas)||!v.pecas.length)return null;if(v.usos!=null&&!strs(v.usos))return null;
    textos(v,["ocasiao","porque","criadoEm","atualizadoEm"]);if(v.usadoEm!=null&&typeof v.usadoEm!=="string")v.usadoEm=null;v.favorito=!!v.favorito;return v}
  if(v.kind==="viagem"){if(!listaCods(v.pecas))return null;if(["feitas","excluidas","incluidas","pecasPlano","retirar","avulsas"].some(k=>v[k]!=null&&!listaCods(v[k])))return null;
    if(v.plano!=null&&!(Array.isArray(v.plano)&&v.plano.every(x=>x&&typeof x==="object"&&listaCods(x.pecas))))return null;
    if(v.feedbacks!=null&&!(Array.isArray(v.feedbacks)&&v.feedbacks.every(f=>f&&typeof f.texto==="string")))return null;
    if(v.previsao!=null&&!strs(v.previsao))return null;
    textos(v,["destino","prog","temp","ida","bagagem","dicas","faltas","prevNota","recado","modelo","criadoEm"],2000);delete v.anterior;delete v.rev;v.ativa=v.ativa===true;v.dias=Math.min(60,Math.max(1,Math.round(Number(v.dias))||1));
    if(Array.isArray(v.plano))v.plano.forEach(x=>textos(x,["id","titulo","tipo","porque","ressalva","aviso"]));return v}
  /* Look na tela e conversas: só com o nome certo, sem a versão anterior (o Desfazer não atravessa o backup) */
  if(v.kind==="look_atual"){if(d.id!=="look_atual"||![v.principal,v.alternativa].every((l,i)=>l==null?i===1:typeof l==="object"&&listaCods(l.pecas)))return null;
    [v.principal,v.alternativa].forEach(l=>{if(l)textos(l,["porque","ressalva"],600)});textos(v,["criadoEm","ocasiao","quando","local","localOrigem","temp","previsao","prevErro","falta","traje"],1500);
    v.correcoes=[];v.recusas=listaDe(v.recusas).filter(x=>x&&typeof x.texto==="string"&&listaCods(x.codigos)).slice(0,12);v.avisos=listaDe(v.avisos).filter(x=>typeof x==="string");delete v.anterior;delete v.anteriores;delete v.rev;return v}
  if(v.kind==="conversa"){if(!["conversa_look","conversa_viagem"].includes(d.id)||!Array.isArray(v.msgs))return null;
    return {kind:"conversa",msgs:v.msgs.filter(m=>m&&typeof m.texto==="string").slice(-40).map(m=>({de:m.de==="eu"?"eu":"ele",texto:m.texto.slice(0,3000),...(m.pergunta===true?{pergunta:true}:{}),...(m.marco===true?{marco:true}:{})}))}}
  if(v.kind==="sugestoes")return Array.isArray(v.lista)&&v.lista.every(x=>x&&typeof x.data==="string"&&listaCods(x.pecas)&&(x.principal==null||listaCods(x.principal)))?v:null;
  if(v.kind==="lacunas"){const okS=x=>x==null||typeof x==="string";
    if(!(Array.isArray(v.lista)&&v.lista.every(x=>x&&typeof x.data==="string"&&typeof x.texto==="string"&&okS(x.item)&&okS(x.cor)&&okS(x.tecido)&&okS(x.motivo))))return null;
    if(v.ignoradas!=null&&!(Array.isArray(v.ignoradas)&&v.ignoradas.every(x=>typeof x==="string")))return null;return v}
  if(v.kind==="fora_hoje")return typeof v.data==="string"&&listaCods(v.pecas)?v:null;
  if(v.kind==="pedido")return typeof v.chave==="string"&&strs(v.criticas||[])&&listaCods(v.recusadas||[])&&strs(v.tipos||[])?v:null;
  if(v.kind==="tendencia_rev"){if(!(Array.isArray(v.pecas)&&v.pecas.every(x=>x&&typeof x.code==="string"&&COD_RE.test(x.code)&&typeof x.motivo==="string")))return null;
    if(v.dispensadas!=null&&!listaCods(v.dispensadas))return null;v.pecas.forEach(x=>{x.motivo=x.motivo.slice(0,300)});textos(v,["data","estacao"],40);return v}
  if(v.kind==="contadores"){if(!v.max||typeof v.max!=="object"||Array.isArray(v.max))return null;return v}
  if(v.kind==="perfil"){PF.forEach(k=>{if(v[k]!=null)v[k]=String(v[k]).slice(0,4000)});return v}
  return v;
}
async function restaurar(docs,fotos){
  const lb=$("#bk-impBtn");lb.classList.add("busy");let ok=0,semFoto=0,recusados=0;const falhas=[],renomeadas=[];
  try{
    const taken=[];
    /* 1ª passada: os códigos das peças. Código já usado aqui por outra peça: a restaurada ganha um código novo (nunca dois iguais),
       e os looks, a mala, o terno, as sugestões e a revisão que vieram no backup passam a citar o código novo (desde 18/12/2026) */
    const mapa={},corpos=new Map();
    docs.forEach(d=>{const c=docRestauravel(d);corpos.set(d,c);if(!c||c.kind!=="peca")return;
      const outra=state.pieces.find(p=>p.code===c.code&&p._id!==d.id);
      if(outra||taken.includes(c.code)){const novo=nextCode(c.cat,taken);renomeadas.push(c.code+" → "+novo);mapa[c.code]=novo;c.code=novo}
      taken.push(c.code)});
    const m=c=>typeof c==="string"&&mapa[c]?mapa[c]:c,ml=a=>Array.isArray(a)?a.map(m):a;
    function remapear(v){
      if(v.kind==="peca"){if(v.terno)v.terno=m(v.terno)}
      else if(v.kind==="look"||v.kind==="fora_hoje")v.pecas=ml(v.pecas);
      else if(v.kind==="viagem"){["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","avulsas"].forEach(k=>{if(v[k])v[k]=ml(v[k])});if(Array.isArray(v.plano))v.plano.forEach(x=>{x.pecas=ml(x.pecas)})}
      else if(v.kind==="look_atual"){[v.principal,v.alternativa].forEach(l=>{if(l)l.pecas=ml(l.pecas)});v.recusas.forEach(x=>{x.codigos=ml(x.codigos)})}
      else if(v.kind==="sugestoes")v.lista.forEach(x=>{["pecas","principal","alternativa"].forEach(k=>{if(x[k])x[k]=ml(x[k])})});
      else if(v.kind==="pedido"){if(v.recusadas)v.recusadas=ml(v.recusadas)}
      else if(v.kind==="tendencia_rev"){v.pecas.forEach(x=>{x.code=m(x.code)});if(v.dispensadas)v.dispensadas=ml(v.dispensadas)}
      return v}
    for(let i=0;i<docs.length;i++){
      const d=docs[i];bkMsg(`Restaurando ${i+1} de ${docs.length}…`);
      let corpo=corpos.get(d);if(!corpo){recusados++;continue}
      corpo=remapear(corpo);
      try{
        if(corpo.kind==="peca"){
          if(typeof corpo.assetId==="string"&&!(await imagemExiste(corpo.assetId))){
            const u=fotos[corpo.assetId];
            if(typeof u==="string"&&BK_IMG.test(u)&&state.assets){const bl=dataUrlParaBlob(u);const up=await state.assets.upload(bl,{id:corpo.assetId});corpo.assetId=up.id}else semFoto++;
          }
        }
        /* Contadores: vale o maior número de cada categoria, entre o daqui e o do backup */
        if(corpo.kind==="contadores"){const max={};const at=(state.contadores&&state.contadores.max)||{};
          new Set([...Object.keys(at),...Object.keys(corpo.max)]).forEach(k=>{if(/^[A-Z]$/.test(k))max[k]=Math.max(Number(at[k])||0,Number(corpo.max[k])||0)});
          corpo={kind:"contadores",max};state.contadores=corpo}
        await state.col.doc(d.id).set(corpo);ok++;
      }catch{falhas.push(d.id)}
    }
    await registrarCodigos([...codigosConhecidos(),...taken]);
    bkMsg(`${ok} registro(s) restaurado(s).`+(semFoto?` ${semFoto} peça(s) ficaram sem foto (não estavam no backup).`:"")+
      (renomeadas.length?` Peças com código já usado aqui ganharam código novo: ${renomeadas.join(", ")}.`:"")+
      (recusados?` ${recusados} registro(s) com formato inválido ficaram de fora.`:"")+
      (falhas.length?` ${falhas.length} não puderam ser gravados; tente restaurar de novo.`:""));
  }finally{lb.classList.remove("busy")}
}
