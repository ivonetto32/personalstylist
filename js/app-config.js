/* Configurações: IA, usos, diagnóstico e dados deste aparelho */

/* ===== Configurações: IA (chave do próprio usuário), usos, diagnóstico e dados deste aparelho ===== */
/* Linha de estado da IA na aba Look e em Configurações */
function renderIaInfo(){
  const on=IA.ativa();
  const nomeIA=IA.provedor()==="gemini"?"Gemini":"Claude";
  const l=$("#iaModo");if(l){l.textContent=on?"Com IA ("+nomeIA+", chave configurada neste aparelho).":"Sem IA: os looks são montados por regras, no próprio aparelho. ";
    if(!on){const b=document.createElement("button");b.type="button";b.className="lnk";b.textContent="Configurar IA";b.onclick=abrirConfig;l.append(b)}}
  const s=$("#cfg-key-estado");if(s)s.textContent=on?"Chave do "+nomeIA+" salva neste aparelho. A IA está ligada.":"Nenhuma chave do "+nomeIA+" salva. A IA está desligada: o app funciona por regras.";
  const g=IA.provedor()==="gemini";
  document.querySelectorAll('input[name="cfg-prov"]').forEach(r=>{r.checked=r.value===IA.provedor()});
  const ag=$("#cfg-aviso-gemini"),aa=$("#cfg-aviso-anthropic");if(ag&&aa){ag.classList.toggle("hidden",!g);aa.classList.toggle("hidden",g)}
  const ki=$("#cfg-key");if(ki)ki.placeholder=g?"AQ.… (ou AIza…)":"sk-ant-…";
  const kl=$("#cfg-key-l");if(kl)kl.textContent=g?"Chave da API do Gemini (Google AI Studio)":"Chave da API do Claude (Claude Console)";
  const kc=$("#cfg-key-como");if(kc)kc.textContent=g?"Crie a chave grátis em aistudio.google.com (Get API key), com uma conta Google. A chave começa com AQ. e tem cerca de 53 caracteres: abra a chave e toque em “Copy key” para copiar inteira. Veja na Ajuda as ressalvas da faixa gratuita.":"Crie a chave em platform.claude.com (API Keys). É paga por uso; veja na Ajuda quanto custa e como outra pessoa pode pagar.";
  const ap=$("#cfg-key-apagar");if(ap)ap.disabled=!on;
  const tb=$("#pf-tend-btn");if(tb){tb.disabled=!on;tb.title=on?"":"Precisa da chave da IA (Configurações)"}
  const cb=$("#pf-corpo-btn");if(cb){cb.disabled=!on;cb.title=on?"":"Precisa da chave da IA (Configurações)"}
  const tn=$("#pf-tend-nota");if(tn)tn.textContent=on?"Consulta a IA (sem pesquisa na web) e mostra uma prévia antes de gravar.":"Disponível só com a chave da IA, em Configurações.";
}
function cfgMsg(t){const s=$("#cfg-key-status");s.textContent=t;s.classList.toggle("hidden",!t)}
function abrirConfig(){
  $("#cfg-key").value="";cfgMsg("");$("#cfg-usos").value=state.usosTxt||"";$("#cfg-usos-ok").classList.add("hidden");
  $("#cfg-diag").classList.add("hidden");renderIaInfo();
  const n=((state.diagnostico&&state.diagnostico.lista)||[]).length;$("#cfg-diag-n").textContent=n?n+" montagem(ns) registrada(s).":"Nenhuma montagem registrada.";
  $("#cfgDlg").showModal();
}
$("#cfgBtn").onclick=abrirConfig;
$("#cfgClose").onclick=()=>$("#cfgDlg").close();
$("#cfg-key-salvar").onclick=async()=>{
  const k=$("#cfg-key").value.trim();
  if(!IA.formatoOk(k)){cfgMsg(IA.provedor()==="gemini"?"A chave não parece uma chave do Gemini (começa com AQ. ou AIza). Confira se copiou a chave inteira e cole de novo.":"A chave não parece uma chave da API da Anthropic (começa com sk-ant-). Confira e cole de novo.");return}
  const b=$("#cfg-key-salvar");b.disabled=true;cfgMsg("Testando a chave…");
  try{const t=await IA.testar(k);await IA.salvar(k);$("#cfg-key").value="";cfgMsg("Chave válida e salva neste aparelho."+(t&&t.modelo?" O modelo "+t.modelo+" respondeu ao teste.":""))}
  catch(e){cfgMsg(((e&&e.msg)||"Não foi possível testar a chave.")+(e&&e.detalhe&&!(e.msg||"").includes(e.detalhe)?" ("+e.detalhe+")":"")+" Nada foi salvo.")}
  finally{b.disabled=false;renderIaInfo()}
};
$("#cfg-key-testar").onclick=async()=>{
  const k=$("#cfg-key").value.trim();if(!k&&!IA.ativa()){cfgMsg("Cole a chave antes de testar.");return}
  if(k&&!IA.formatoOk(k)){cfgMsg(IA.provedor()==="gemini"?"A chave não parece uma chave do Gemini (começa com AQ. ou AIza).":"A chave não parece uma chave da API da Anthropic (começa com sk-ant-).");return}
  const b=$("#cfg-key-testar");b.disabled=true;cfgMsg("Testando…");
  try{const t=await IA.testar(k);cfgMsg((k?"A chave funciona. Toque em Salvar chave para usá-la.":"A chave salva funciona.")+(t&&t.modelo?" O modelo "+t.modelo+" respondeu ao teste.":""))}
  catch(e){cfgMsg(((e&&e.msg)||"Não foi possível testar a chave.")+(e&&e.detalhe&&!(e.msg||"").includes(e.detalhe)?" ("+e.detalhe+")":""))}finally{b.disabled=false}
};
/* Troca de IA: cada uma guarda a sua chave; a escolhida passa a valer na hora */
document.querySelectorAll('input[name="cfg-prov"]').forEach(r=>r.onchange=async()=>{
  if(!r.checked)return;await IA.usar(r.value);$("#cfg-key").value="";cfgMsg("");renderIaInfo()});
$("#cfg-key-apagar").onclick=async()=>{
  try{await IA.apagar();cfgMsg("Chave apagada deste aparelho. Os looks voltam a ser montados por regras.")}
  catch{cfgMsg("Não foi possível apagar a chave. Tente de novo.")}renderIaInfo()};
$("#cfg-usos-salvar").onclick=async()=>{
  const t=$("#cfg-usos").value.slice(0,1500),ok=$("#cfg-usos-ok");
  try{await Dados.config.set("usos",t);state.usosTxt=t;state.usos=lerUsos(t);state.uso="";renderPecas();ok.textContent="Usos salvos ("+state.usos.length+").";}
  catch{ok.textContent="Não foi possível salvar os usos."}ok.classList.remove("hidden")};
$("#cfg-usos-padrao").onclick=()=>{$("#cfg-usos").value=USOS_PADRAO};
/* Diagnóstico: fica só neste aparelho (fora do backup); sem pedidos nem respostas, só tempos, modo e correções */
$("#cfg-diag-ver").onclick=()=>{const pre=$("#cfg-diag");const lista=((state.diagnostico&&state.diagnostico.lista)||[]).slice().reverse();
  pre.textContent=lista.length?lista.map(d=>JSON.stringify(d)).join("\n"):"Nada registrado.";pre.classList.toggle("hidden")};
$("#cfg-diag-apagar").onclick=async()=>{try{await state.col.doc("diagnostico").delete();state.diagnostico=null;$("#cfg-diag-n").textContent="Diagnóstico apagado.";$("#cfg-diag").classList.add("hidden")}catch{$("#cfg-diag-n").textContent="Não foi possível apagar."}};
botaoConfirma($("#cfg-apagar-tudo"),"Apagar todos os dados deste aparelho","Toque de novo: apaga peças, fotos, looks, estilo e a chave",async()=>{
  const b=$("#cfg-apagar-tudo");
  try{await Dados.apagarTudo();await IA.carregar();state.usosTxt=USOS_PADRAO;state.usos=lerUsos(USOS_PADRAO);state.current=null;
    $("#lookOut").innerHTML="";$("#cfgDlg").close();notice("Todos os dados deste aparelho foram apagados.");renderIaInfo()}
  catch{notice("Não foi possível apagar tudo. Tente de novo.")}finally{b.disabled=false}});
