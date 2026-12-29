/* Configurações: IA, usos, diagnóstico e dados deste aparelho */

/* ===== Configurações: IA (chave do próprio usuário), usos, diagnóstico e dados deste aparelho ===== */
/* Linha de estado da IA na aba Look e em Configurações */
function renderIaInfo(){
  const on=IA.ativa(),inf=IA.info(),prov=IA.provedor();
  const nomeIA=inf.nome;
  /* O formulário só aparece sem a IA, ou quando a pessoa escolheu montar por regras: aí, o caminho de volta para a conversa */
  ["#iaModo","#iaModoVg"].forEach(q=>{const l=$(q),b=elem("button",on?"Voltar à conversa com a IA":"Configurar IA","lnk");b.type="button";b.onclick=on?voltarConversa:abrirConfig;
    l.textContent=on?"Montagem por regras, sem IA. ":"Sem IA: a montagem é por regras, no próprio aparelho. ";l.append(b)});
  aplicarConversa();
  const s=$("#cfg-key-estado");if(s)s.textContent=on?"Chave do "+nomeIA+" salva neste aparelho. A IA está ligada.":"Nenhuma chave do "+nomeIA+" salva. A IA está desligada: o app funciona por regras.";
  document.querySelectorAll('input[name="cfg-prov"]').forEach(r=>{r.checked=r.value===prov});
  /* Aviso do que sai do aparelho: Claude e Gemini têm o seu; as outras IAs, um texto montado com os dados de cada uma */
  const outra=prov!=="anthropic"&&prov!=="gemini";
  const ag=$("#cfg-aviso-gemini"),aa=$("#cfg-aviso-anthropic"),ao=$("#cfg-aviso-outra");
  if(ag&&aa&&ao){ag.classList.toggle("hidden",prov!=="gemini");aa.classList.toggle("hidden",prov!=="anthropic");ao.classList.toggle("hidden",!outra);
    if(outra){ao.textContent="";const b=document.createElement("strong");b.textContent=nomeIA+": ";
      ao.append(b,"com a chave ativa, a lista de peças, o seu perfil de Meu estilo, o pedido e as fotos das peças (nos looks, na mala, no cadastro e na revisão das peças) são enviados para "+inf.destino+". O custo, se houver, é de quem é dono da chave. "+inf.dados+" Não escreva dados pessoais nas observações nem em Meu estilo. Pelo app, essa IA não pesquisa tendências na web. A chave fica guardada só neste aparelho e não vai no backup.")}}
  const mb=$("#cfg-modelo-box");if(mb){mb.classList.toggle("hidden",!outra);const mi=$("#cfg-modelo");if(mi&&document.activeElement!==mi)mi.value=IA.modelo()}
  const ki=$("#cfg-key");if(ki)ki.placeholder=inf.ph;
  const kl=$("#cfg-key-l");if(kl)kl.textContent=inf.rotulo;
  const kc=$("#cfg-key-como");if(kc)kc.textContent=inf.como;
  const ap=$("#cfg-key-apagar");if(ap)ap.disabled=!on;
  const tb=$("#pf-tend-btn");if(tb){tb.disabled=!on;tb.title=on?"":"Precisa da chave da IA (Configurações)"}
  renderReserva();
  notaTend();
}
/* IA reserva: só aparecem as IAs com chave e modelo já testados neste aparelho (fora a principal); só texto no select */
function renderReserva(){
  const sel=$("#cfg-reserva"),nota=$("#cfg-reserva-nota");if(!sel||!nota)return;
  const lista=IA.reservasDisponiveis(),atual=IA.reservaAtual();
  sel.textContent="";const o0=document.createElement("option");o0.value="";o0.textContent="Nenhuma";sel.append(o0);
  lista.forEach(r=>{const o=document.createElement("option");o.value=r.id;o.textContent=r.nome;sel.append(o)});
  sel.value=lista.some(r=>r.id===atual)?atual:"";
  const esc=lista.find(r=>r.id===sel.value);
  if(esc)nota.textContent="Quando a IA principal ("+IA.info().nome+") estiver sobrecarregada ou no limite, o mesmo pedido (lista de peças, perfil, pedido e, se houver, fotos) vai uma vez para a reserva ("+esc.nome+"), e o app avisa quem respondeu. "+(IA.infoDe(esc.id).dados||"");
  else nota.textContent=lista.length?"Escolha uma IA para responder quando a principal falhar por sobrecarga ou limite.":"Para ter uma reserva: escolha outra IA acima (a Groq, por exemplo, gratuita), salve a chave dela, volte para a principal e escolha a reserva aqui."}
$("#cfg-reserva").onchange=async()=>{try{await IA.definirReserva($("#cfg-reserva").value)}catch{cfgMsg("Não foi possível salvar a IA reserva.")}renderReserva()};
/* Modelos que o serviço listou no teste da chave, como sugestões do campo Modelo (só texto) */
function cfgModelos(t){const dl=$("#cfg-modelo-lista");if(!dl||!t||!Array.isArray(t.modelos))return;dl.textContent="";
  t.modelos.forEach(id=>{const o=document.createElement("option");o.value=id;dl.append(o)})}
const cfgModeloCampo=()=>{const b=$("#cfg-modelo-box");return b&&!b.classList.contains("hidden")?$("#cfg-modelo").value.trim():undefined};
const cfgTestado=t=>t&&t.lento?" O Google aceitou a chave, mas o modelo demorou a responder ao teste: agora os pedidos podem levar mais tempo.":t&&t.modelo?" O modelo "+t.modelo+" respondeu ao teste.":"";
/* O teste mostra os segundos passando (nunca parece travado); o limite de tempo de cada chamada fica em js/ia.js */
function testeComRelogio(txt,fn){cfgMsg(txt+"…");return comRelogio($("#cfg-key-status"),txt,fn)}
function cfgMsg(t){const s=$("#cfg-key-status");s.textContent=t;s.classList.toggle("hidden",!t)}
function abrirConfig(){
  $("#cfg-key").value="";cfgMsg("");$("#cfg-modelo-lista").textContent="";$("#cfg-usos").value=state.usosTxt||"";$("#cfg-usos-ok").classList.add("hidden");
  $("#cfg-diag").classList.add("hidden");renderIaInfo();
  const n=((state.diagnostico&&state.diagnostico.lista)||[]).length;$("#cfg-diag-n").textContent=n?n+" pedido(s) registrado(s).":"Nenhum pedido registrado.";
  $("#cfgDlg").showModal();
}
$("#cfgBtn").onclick=abrirConfig;
$("#cfgClose").onclick=()=>$("#cfgDlg").close();
$("#cfg-key-salvar").onclick=async()=>{
  const k=$("#cfg-key").value.trim(),mod=cfgModeloCampo();
  /* Outras IAs: com a chave já salva e o campo da chave vazio, Salvar troca só o modelo (depois de testá-lo) */
  if(!k&&mod!==undefined&&IA.ativa()){const b=$("#cfg-key-salvar");b.disabled=true;cfgMsg("Testando o modelo…");
    try{const t=await testeComRelogio("Testando o modelo",()=>IA.testar("",mod));cfgModelos(t);await IA.definirModelo(t.modelo);cfgMsg("Modelo "+t.modelo+" salvo. Ele respondeu ao teste.")}
    catch(e){cfgMsg(((e&&e.msg)||"Não foi possível testar o modelo.")+(e&&e.detalhe&&!(e.msg||"").includes(e.detalhe)?" ("+e.detalhe+")":"")+" Nada foi salvo.")}
    finally{b.disabled=false;renderIaInfo()}return}
  if(!IA.formatoOk(k)){cfgMsg(IA.provedor()==="gemini"?"A chave não parece uma chave do Gemini (começa com AQ. ou AIza). Confira se copiou a chave inteira e cole de novo.":IA.info().formato+" Confira e cole de novo.");return}
  const b=$("#cfg-key-salvar");b.disabled=true;state.porRegras=false;cfgMsg("Testando a chave…");
  try{const t=await testeComRelogio("Testando a chave",()=>IA.testar(k,mod));cfgModelos(t);await IA.salvar(k,t&&t.modelo&&mod!==undefined?t.modelo:undefined);$("#cfg-key").value="";cfgMsg("Chave válida e salva neste aparelho."+cfgTestado(t))}
  catch(e){cfgMsg(((e&&e.msg)||"Não foi possível testar a chave.")+(e&&e.detalhe&&!(e.msg||"").includes(e.detalhe)?" ("+e.detalhe+")":"")+" Nada foi salvo.")}
  finally{b.disabled=false;renderIaInfo()}
};
$("#cfg-key-testar").onclick=async()=>{
  const k=$("#cfg-key").value.trim();if(!k&&!IA.ativa()){cfgMsg("Cole a chave antes de testar.");return}
  if(k&&!IA.formatoOk(k)){cfgMsg(IA.info().formato);return}
  const b=$("#cfg-key-testar");b.disabled=true;cfgMsg("Testando…");
  try{const t=await testeComRelogio("Testando",()=>IA.testar(k,cfgModeloCampo()));cfgModelos(t);
    if(t&&t.modelo&&$("#cfg-modelo")&&cfgModeloCampo()==="")$("#cfg-modelo").value=t.modelo;
    cfgMsg((k?"A chave funciona. Toque em Salvar chave para usá-la.":"A chave salva funciona.")+cfgTestado(t)+(t&&t.modelos&&t.modelos.length?" Toque no campo Modelo para ver os outros modelos da conta.":""))}
  catch(e){cfgMsg(((e&&e.msg)||"Não foi possível testar a chave.")+(e&&e.detalhe&&!(e.msg||"").includes(e.detalhe)?" ("+e.detalhe+")":""))}finally{b.disabled=false}
};
/* Troca de IA: cada uma guarda a sua chave; a escolhida passa a valer na hora */
document.querySelectorAll('input[name="cfg-prov"]').forEach(r=>r.onchange=async()=>{
  if(!r.checked)return;await IA.usar(r.value);state.porRegras=false;$("#cfg-key").value="";$("#cfg-modelo").value="";$("#cfg-modelo-lista").textContent="";cfgMsg("");renderIaInfo()});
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
/* Copiar: o mesmo texto de Ver, a montagem mais recente primeiro; se o aparelho não deixar copiar, mostra o texto selecionado */
$("#cfg-diag-copiar").onclick=async()=>{const lista=((state.diagnostico&&state.diagnostico.lista)||[]).slice().reverse();const n=$("#cfg-diag-n");
  if(!lista.length){n.textContent="Nada registrado para copiar.";return}
  const txt=lista.map(d=>JSON.stringify(d)).join("\n");
  try{await navigator.clipboard.writeText(txt);n.textContent="Diagnóstico copiado ("+lista.length+" pedido(s)). Cole na mensagem."}
  catch{const pre=$("#cfg-diag");pre.textContent=txt;pre.classList.remove("hidden");const sel=getSelection(),rg=document.createRange();rg.selectNodeContents(pre);sel.removeAllRanges();sel.addRange(rg);
    n.textContent="O aparelho não deixou copiar direto: o texto está selecionado abaixo; toque em Copiar no menu do aparelho."}};
$("#cfg-diag-apagar").onclick=async()=>{try{await state.col.doc("diagnostico").delete();state.diagnostico=null;$("#cfg-diag-n").textContent="Diagnóstico apagado.";$("#cfg-diag").classList.add("hidden")}catch{$("#cfg-diag-n").textContent="Não foi possível apagar."}};
botaoConfirma($("#cfg-apagar-tudo"),"Apagar todos os dados deste aparelho","Toque de novo: apaga peças, fotos, looks, estilo e a chave",async()=>{
  const b=$("#cfg-apagar-tudo");
  try{await Dados.apagarTudo();await IA.carregar();state.usosTxt=USOS_PADRAO;state.usos=lerUsos(USOS_PADRAO);state.current=null;state.lookConv="";state.lookDoc=null;$("#ocasiao").value="";
    ["look","viagem"].forEach(a=>{Object.assign(CONV[a],{msgs:[],rasc:""});falar(a,"");desenharHistorico(a)});$("#cvPedido").value="";$("#cfgDlg").close();notice("Todos os dados deste aparelho foram apagados.");renderIaInfo()}
  catch{notice("Não foi possível apagar tudo. Tente de novo.")}finally{b.disabled=false}});
