/* Guarda-roupa fictício para os testes: peças inventadas e fotos geradas (quadrados de uma cor só).
   Nenhum dado real. Gera backups no formato do app (app "guarda-roupas", versão 1), em arquivo único ou em partes. */
"use strict";
const zlib=require("zlib");
function crc32(buf){let c,crc=0xffffffff;for(let n=0;n<buf.length;n++){c=(crc^buf[n])&0xff;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c}return (crc^0xffffffff)>>>0}
function chunk(tipo,dados){const t=Buffer.from(tipo,"ascii"),l=Buffer.alloc(4),c=Buffer.alloc(4);l.writeUInt32BE(dados.length);c.writeUInt32BE(crc32(Buffer.concat([t,dados])));return Buffer.concat([l,t,dados,c])}
/* PNG de uma cor, 48x64 */
function png([r,g,b],w=48,h=64){
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
  const linhas=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){const o=y*(w*3+1);linhas[o]=0;for(let x=0;x<w;x++){linhas[o+1+x*3]=r;linhas[o+2+x*3]=g;linhas[o+3+x*3]=b}}
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",zlib.deflateSync(linhas)),chunk("IEND",Buffer.alloc(0))]);
}
const COR={branca:[245,245,245],azul:[120,160,210],marinho:[30,40,80],cinza:[128,128,128],preto:[20,20,20],marrom:[110,70,40],caqui:[190,170,120],verde:[60,120,70],vermelha:[180,40,40],jeans:[70,90,130]};
/* [code, nome, cor, tecido, formalidade, estação, trabalho, obs, terno, ternoSep] */
const PECAS=[
  ["C1","Camisa social","branca","algodão",4,"todas",true,"",""],
  ["C2","Camisa social","azul","algodão",4,"todas",true,"",""],
  ["C3","Camisa social listrada","azul","tricoline",4,"todas",true,"",""],
  ["C4","Camisa polo","marinho","piquet",2,"verão",false,"dia a dia",""],
  ["C5","Camisa de linho","branca","linho",3,"verão",false,"passeio",""],
  ["C6","Camiseta lisa","cinza","algodão",1,"todas",false,"academia",""],
  ["C7","Camiseta dry","preto","poliéster",1,"todas",false,"academia",""],
  ["C8","Camiseta lisa","verde","algodão",1,"todas",false,"dia a dia",""],
  ["P1","Calça social","cinza","lã fria",4,"todas",true,"",""],
  ["P2","Calça do terno","marinho","lã fria",5,"todas",true,"","K2"],
  ["P3","Calça chino","caqui","sarja",3,"todas",true,"",""],
  ["P4","Calça jeans","jeans","denim",2,"todas",false,"dia a dia",""],
  ["P5","Calça esportiva","preto","poliéster",1,"todas",false,"academia",""],
  ["B1","Bermuda chino","caqui","sarja",2,"verão",false,"passeio",""],
  ["B2","Bermuda de treino","preto","poliéster",1,"verão",false,"academia",""],
  ["K1","Blazer","marinho","lã",4,"todas",true,"",""],
  ["K2","Paletó do terno","marinho","lã fria",5,"todas",true,"","P2"],
  ["K3","Blazer","cinza","lã",4,"meia-estação",true,"",""],
  ["K4","Suéter","cinza","lã",3,"inverno",false,"dia a dia",""],
  ["S1","Sapato social","preto","couro",5,"todas",true,"",""],
  ["S2","Sapato derby","marrom","couro",4,"todas",true,"",""],
  ["S3","Tênis casual","branca","couro",2,"todas",false,"dia a dia",""],
  ["S4","Tênis de corrida","cinza","tecido",1,"todas",false,"academia",""],
  ["A1","Gravata lisa","marinho","seda",5,"todas",true,"",""],
  ["A2","Gravata","vermelha","seda",5,"todas",true,"",""],
  ["A3","Cinto","preto","couro",4,"todas",false,"",""],
  ["A4","Cinto","marrom","couro",4,"todas",false,"",""],
  ["A5","Relógio","preto","aço",3,"todas",false,"",""],
];
/* Guarda-roupa feminino fictício */
const PECAS_F=[
  ["C1","Blusa de seda","branca","seda",4,"todas",true,"",""],
  ["C2","Camisa social","azul","algodão",4,"todas",true,"",""],
  ["C3","Blusa canelada","preto","malha",3,"todas",true,"",""],
  ["C4","Camiseta lisa","branca","algodão",1,"todas",false,"dia a dia",""],
  ["C5","Top de treino","preto","poliamida",1,"todas",false,"academia",""],
  ["P1","Calça de alfaiataria","preto","alfaiataria",4,"todas",true,"","K1"],
  ["P2","Calça jeans reta","jeans","denim",2,"todas",false,"dia a dia",""],
  ["P3","Legging de treino","preto","poliamida",1,"todas",false,"academia",""],
  ["J1","Saia midi plissada","bege","crepe",3,"todas",true,"",""],
  ["J2","Saia lápis","preto","alfaiataria",4,"todas",true,"",""],
  ["V1","Vestido midi","verde","crepe",3,"todas",true,"",""],
  ["V2","Vestido longo de festa","vermelha","seda",5,"todas",false,"festa",""],
  ["B1","Short de linho","bege","linho",2,"verão",false,"passeio",""],
  ["K1","Blazer de alfaiataria","preto","alfaiataria",4,"todas",true,"","P1"],
  ["K2","Cardigã","cinza","tricô",2,"meia-estação",false,"dia a dia",""],
  ["S1","Scarpin","preto","couro",5,"todas",true,"",""],
  ["S2","Sapatilha","bege","couro",3,"todas",true,"",""],
  ["S3","Tênis branco","branca","couro",2,"todas",false,"dia a dia",""],
  ["S4","Tênis de corrida","cinza","tecido",1,"todas",false,"academia",""],
  ["S5","Sandália de salto","marrom","couro",4,"verão",false,"",""],
  ["L1","Bolsa estruturada","preto","couro",4,"todas",false,"",""],
  ["L2","Bolsa transversal pequena","marrom","couro",2,"todas",false,"",""],
  ["L3","Clutch","marrom","metalizado",5,"todas",false,"",""],
  ["A1","Brinco de argola média dourado","marrom","metal dourado",3,"todas",false,"",""],
  ["A2","Maxibrinco dourado","marrom","metal dourado",4,"todas",false,"",""],
  ["A3","Colar delicado dourado","marrom","metal dourado",3,"todas",false,"",""],
  ["A4","Colar grande prateado","cinza","metal prateado",4,"todas",false,"",""],
  ["A5","Pulseira dourada","marrom","metal dourado",3,"todas",false,"",""],
  ["A6","Cinto fino","preto","couro",3,"todas",false,"",""],
  ["A7","Relógio dourado","marrom","aço dourado",3,"todas",false,"",""],
];
function backup({comFotos=true,feminino=false}={}){
  const docs=[],fotos={};
  (feminino?PECAS_F:PECAS).forEach(([code,nome,cor,tecido,form,est,trab,obs,terno],i)=>{
    const id="peca_"+code.toLowerCase(),assetId="foto_"+code.toLowerCase();
    docs.push({id,data:{kind:"peca",code,cat:code[0],nome,cor,tecido,estampa:"lisa",detalhe:"peça fictícia de teste "+code,obs,formalidade:form,estacao:est,
      tribunal:trab,indisponivel:false,terno,ternoSep:false,assetId,criadoEm:"2026-01-0"+(1+i%9)+"T10:00:00.000Z"}});
    if(comFotos)fotos[assetId]="data:image/png;base64,"+png(COR[cor]||[100,100,100]).toString("base64");
  });
  docs.push({id:"perfil",data:{kind:"perfil",modo:feminino?"feminino":undefined,sobre:"Pessoa fictícia de teste",cidade:"Cidade Exemplo",dress:"social no trabalho",estilo:"clássico",cores:"",caimento:"",acessorios:feminino?"dourado, peças delicadas":"",tendencias:"",aprendizados:""}});
  if(feminino)return {app:"guarda-roupas",versao:1,exportadoEm:"2026-12-02T12:00:00.000Z",docs,fotos};
  docs.push({id:"look_antigo",data:{kind:"look",pecas:["K1","C1","P1","S1","A3","A1"],ocasiao:"trabalho",porque:"",criadoEm:"2026-11-20T10:00:00.000Z",usadoEm:"2026-11-20",favorito:true}});
  return {app:"guarda-roupas",versao:1,exportadoEm:"2026-12-01T12:00:00.000Z",docs,fotos};
}
/* Backup em partes (como o app do Claude fazia com arquivos grandes): parte 1 com os registros, as outras só com fotos */
function backupEmPartes(n=3){
  const b=backup();const ks=Object.keys(b.fotos);const tam=Math.ceil(ks.length/(n-1));const partes=[];
  partes.push({app:b.app,versao:1,exportadoEm:b.exportadoEm,parte:1,partes:n,docs:b.docs,fotos:{}});
  for(let i=1;i<n;i++){const f={};ks.slice((i-1)*tam,i*tam).forEach(k=>f[k]=b.fotos[k]);partes.push({app:b.app,versao:1,exportadoEm:b.exportadoEm,parte:i+1,partes:n,docs:[],fotos:f})}
  return partes;
}
module.exports={backup,backupEmPartes,png,PECAS,PECAS_F};
