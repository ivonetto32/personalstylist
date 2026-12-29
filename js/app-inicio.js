/* Início: carregado por último, depois de todas as funções do app */

renderPecas=manterFoco(renderPecas);renderViagem=manterFoco(renderViagem);
/* Inicialização */
(async()=>{
  try{
    await Dados.abrir();Dados.pedirPersistencia();
    await IA.carregar();
    try{const u=await Dados.config.get("usos");state.usosTxt=typeof u==="string"?u:USOS_PADRAO}catch{state.usosTxt=USOS_PADRAO}
    state.usos=lerUsos(state.usosTxt);
    state.assets=Dados.fotos;state.col=Dados.col;state.ready=true;
    Regras.init({subOf,ehBlazer,ehGravata,byCode,foraTend,fem,livreTrib});
    renderIaInfo();
    state.col.onSnapshot(async snap=>{
      try{await Dados.fotos.preparar(snap.docs.map(d=>{const v=d.data();return v&&v.kind==="peca"?v.assetId:null}).filter(Boolean))}catch{}
      const pieces=[],looks=[];let perfil={},look=null,vg=null;const conversas={};state.backupInfo=null;state.foraHoje=null;state.sugestoes=null;state.lacunas=null;state.contadores=null;state.tendRev=null;if(!state.montando)state.pedido=null;
      snap.docs.forEach(d=>{const v={...(d.data()||{}),_id:d.id};
        if(v.kind==="peca")pieces.push(v);else if(v.kind==="look")looks.push(v);else if(d.id==="perfil")perfil=v;else if(d.id==="viagem")vg=normViagem(v);else if(d.id==="look_atual")look=v;else if(v.kind==="conversa")conversas[d.id]=v;else if(d.id==="fora_hoje")state.foraHoje=Array.isArray(v.pecas)?v:null;else if(d.id==="sugestoes")state.sugestoes=Array.isArray(v.lista)?v:null;else if(d.id==="tendencia_rev")state.tendRev=Array.isArray(v.pecas)?{...v,data:typeof v.data==="string"?v.data:"",estacao:typeof v.estacao==="string"?v.estacao:"",pecas:v.pecas.filter(x=>x&&typeof x==="object"&&typeof x.code==="string")}:null;else if(d.id==="contadores")state.contadores=v;else if(d.id==="lacunas")state.lacunas=Array.isArray(v.lista)?v:null;else if(d.id==="backup_info")state.backupInfo=v;else if(d.id==="diagnostico")state.diagnostico=Array.isArray(v.lista)?v:null;else if(d.id==="pedido"&&!state.montando)state.pedido=v;});
      pieces.sort((a,b)=>ORDER.indexOf(a.cat)-ORDER.indexOf(b.cat)||String(a.code||"").localeCompare(String(b.code||""),undefined,{numeric:true}));
      looks.sort((a,b)=>String(b.atualizadoEm||b.criadoEm||"").localeCompare(String(a.atualizadoEm||a.criadoEm||"")));
      state.pieces=pieces;state.looks=looks;
      /* Leitura atrasada não desfaz o que a tela já gravou: com gravação na fila, ou versão mais nova na tela, vale a da tela */
      if(!vgPend&&!(vg&&Number(vg.rev)<(state.vgRev||0)))state.viagem=vg;
      if(!state.codSeed){state.codSeed=true;try{registrarCodigos(codigosConhecidos())}catch{}}
      state.perfil=perfil;aplicarModo();if(!state.perfilDirty)fillPerfil();state.perfilLoaded=true;
      renderPecas();renderSalvos();renderViagem();renderBackupInfo();notaTend();
      if(!state.podado){state.podado=true;podarHistorico()}lookDoBanco(look);renderLook();lerConversas(conversas);desenharBarra();
      if(!state.boasVindas){state.boasVindas=true;if(!pieces.length&&!String(perfil.cidade||"").trim()){notice(BOAS_VINDAS);state.avisoBV=true}
        if(!pieces.length&&!perfil.modo){const d=$("#modoDlg");if(d&&!d.open)d.showModal()}}
      else if(state.avisoBV&&pieces.length){state.avisoBV=false;if($("#globalNotice").textContent===BOAS_VINDAS)notice("")}
    },e=>notice("Não foi possível ler os dados deste aparelho. Recarregue a página."));
  }catch(e){state.ready=true;notice("Não foi possível abrir o armazenamento deste aparelho. Confira se o navegador não está em modo anônimo e recarregue a página.")}
})();
