/* Service worker: guarda o app para abrir sem internet. A versão nova é baixada em segundo plano
   e vale na próxima abertura; o aviso aparece quando ela já está pronta. */
"use strict";
const VERSAO_APP="2026.12.06-2";
(()=>{
  const v=document.getElementById("cfg-versao");if(v)v.textContent="Versão "+VERSAO_APP+".";
  if(!("serviceWorker" in navigator))return;
  window.addEventListener("load",()=>{
    const tinha=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js",{scope:"./"}).then(reg=>{
      reg.update().catch(()=>{});
      navigator.serviceWorker.addEventListener("controllerchange",()=>{
        if(!tinha)return;
        const n=document.getElementById("globalNotice");if(!n)return;
        n.textContent="Há uma versão nova do app. ";const b=document.createElement("button");b.type="button";b.className="lnk";b.textContent="Recarregar agora";
        b.onclick=()=>location.reload();n.append(b);n.classList.remove("hidden");
      });
    }).catch(()=>{});
  });
})();
