/* Dados no próprio aparelho (IndexedDB). Imita o pouco que o app usava do banco do artifact:
   col.doc(id).get/set/delete, col.get() e col.onSnapshot(); e as fotos como blobs.
   Nada sai do aparelho por aqui. */
"use strict";
const Dados=(()=>{
  const NOME="personal-stylist",VERSAO=1;
  let dbP=null;
  function abrir(){
    if(dbP)return dbP;
    dbP=new Promise((res,rej)=>{
      const r=indexedDB.open(NOME,VERSAO);
      r.onupgradeneeded=()=>{const db=r.result;
        if(!db.objectStoreNames.contains("docs"))db.createObjectStore("docs");
        if(!db.objectStoreNames.contains("fotos"))db.createObjectStore("fotos");
        if(!db.objectStoreNames.contains("config"))db.createObjectStore("config")};
      r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();res(db)};
      r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error("bloqueado"));
    });
    return dbP;
  }
  async function tx(store,modo,fn){
    const db=await abrir();
    return new Promise((res,rej)=>{
      const t=db.transaction(store,modo),s=t.objectStore(store);let out;
      const r=fn(s);if(r)r.onsuccess=()=>{out=r.result};
      t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||new Error("abortado"));
    });
  }
  /* Cópia simples (structuredClone) para a tela nunca mexer no que está gravado */
  const copia=v=>v==null?v:structuredClone(v);

  /* Avisa as outras abas abertas do app que algo mudou */
  let canal=null;try{canal=new BroadcastChannel("personal-stylist")}catch{}
  const ouvintes=new Set();let agendado=false;
  async function emitir(){
    agendado=false;if(!ouvintes.size)return;
    try{const docs=await todos();const snap=fazerSnap(docs);ouvintes.forEach(o=>{try{o.ok(snap)}catch(e){console.error(e)}})}
    catch(e){ouvintes.forEach(o=>{try{o.erro&&o.erro({code:"leitura"})}catch{}})}
  }
  function mudou(local){if(local&&canal)try{canal.postMessage("mudou")}catch{}
    if(!agendado){agendado=true;queueMicrotask(emitir)}}
  if(canal)canal.onmessage=()=>mudou(false);
  async function todos(){
    const db=await abrir();
    return new Promise((res,rej)=>{const t=db.transaction("docs","readonly"),s=t.objectStore("docs"),out=[];
      const c=s.openCursor();c.onsuccess=()=>{const k=c.result;if(k){out.push({id:String(k.key),data:k.value});k.continue()}};
      t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error)});
  }
  function fazerSnap(docs){return {metadata:{fromCache:false},docs:docs.map(d=>({id:d.id,exists:true,data:()=>copia(d.data)}))}}

  const col={
    doc(id){id=String(id);return {
      async get(){const v=await tx("docs","readonly",s=>s.get(id));return {id,exists:v!==undefined,data:()=>copia(v)}},
      async set(v){if(!v||typeof v!=="object")throw new Error("registro inválido");await tx("docs","readwrite",s=>s.put(copia(v),id));mudou(true)},
      async delete(){await tx("docs","readwrite",s=>s.delete(id));mudou(true)}
    }},
    async get(){return fazerSnap(await todos())},
    onSnapshot(ok,erro){const o={ok,erro};ouvintes.add(o);mudou(false);return ()=>ouvintes.delete(o)}
  };

  /* Fotos: blob no IndexedDB; a tela usa URL.createObjectURL, guardada em memória */
  const urls=new Map();
  const novoId=()=>"f"+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  const fotos={
    async upload(blob,{id}={}){if(!(blob instanceof Blob))throw new Error("foto inválida");const k=id||novoId();
      await tx("fotos","readwrite",s=>s.put(blob,k));if(urls.has(k))URL.revokeObjectURL(urls.get(k));urls.set(k,URL.createObjectURL(blob));return {id:k}},
    async delete(id){if(!id)return;await tx("fotos","readwrite",s=>s.delete(id));if(urls.has(id)){URL.revokeObjectURL(urls.get(id));urls.delete(id)}},
    async blob(id){return id?await tx("fotos","readonly",s=>s.get(id)):undefined},
    async existe(id){return !!id&&(urls.has(id)||(await tx("fotos","readonly",s=>s.count(id)))>0)},
    /* Carrega de uma vez as fotos que ainda não têm URL (antes de desenhar a tela) */
    async preparar(ids){const faltam=[...new Set(ids.filter(id=>id&&!urls.has(id)))];if(!faltam.length)return;
      const db=await abrir();
      await new Promise((res,rej)=>{const t=db.transaction("fotos","readonly"),s=t.objectStore("fotos");
        faltam.forEach(id=>{const r=s.get(id);r.onsuccess=()=>{if(r.result instanceof Blob&&!urls.has(id))urls.set(id,URL.createObjectURL(r.result))}});
        t.oncomplete=res;t.onerror=()=>rej(t.error)})},
    url(id){return (id&&urls.get(id))||""},
    async ids(){return (await tx("fotos","readonly",s=>s.getAllKeys())).map(String)}
  };

  /* Configurações só deste aparelho (chave da API, usos): fora do backup */
  const config={
    async get(k){return await tx("config","readonly",s=>s.get(k))},
    async set(k,v){await tx("config","readwrite",s=>s.put(v,k))},
    async delete(k){await tx("config","readwrite",s=>s.delete(k))}
  };

  /* Apaga tudo deste app neste aparelho */
  async function apagarTudo(){
    await tx("docs","readwrite",s=>s.clear());await tx("fotos","readwrite",s=>s.clear());await tx("config","readwrite",s=>s.clear());
    urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();mudou(true);
  }
  async function pedirPersistencia(){try{if(navigator.storage&&navigator.storage.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch{}}
  return {abrir,col,fotos,config,apagarTudo,pedirPersistencia};
})();
