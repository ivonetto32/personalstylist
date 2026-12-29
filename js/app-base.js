/* Base do app: modos, categorias, usos, estado, abas, tema e primeira abertura */

/* Dois modos de guarda-roupa (Meu estilo → perfil.modo): masculino (padrão) e feminino.
   Códigos: C parte de cima, P calça, B bermuda ou short, K casaco/blazer/malha, S sapato, A acessório, O outro;
   só no feminino: V vestido ou macacão, J saia, L bolsa. A validação aceita todas as letras nos dois modos. */
const CAT_TODAS={C:"Parte de cima",P:"Calça",B:"Bermuda ou short",V:"Vestido ou macacão",J:"Saia",K:"Casaco / blazer / malha",S:"Sapato",L:"Bolsa",A:"Acessório",O:"Outro"};
const MODOS={
  masculino:{CATS:{C:"Camisas",P:"Calças",B:"Bermudas",K:"Casacos e malhas",S:"Sapatos",A:"Acessórios",O:"Outros"},
    CAT1:{C:"Camisa",P:"Calça",B:"Bermuda",K:"Casaco / malha",S:"Sapato",A:"Acessório",O:"Outro"},
    CATF:[["C","Camisas"],["CT","Camisetas"],["CR","Regatas"],["P","Calças"],["B","Bermudas"],["K","Casacos"],["S","Sapatos"],["A","Acessórios"],["O","Outros"]]},
  feminino:{CATS:{C:"Blusas e camisas",P:"Calças",B:"Shorts e bermudas",V:"Vestidos e macacões",J:"Saias",K:"Casacos e blazers",S:"Sapatos",L:"Bolsas",A:"Acessórios",O:"Outros"},
    CAT1:{C:"Blusa / camisa",P:"Calça",B:"Short / bermuda",V:"Vestido / macacão",J:"Saia",K:"Casaco / blazer / malha",S:"Sapato",L:"Bolsa",A:"Acessório",O:"Outro"},
    CATF:[["C","Blusas"],["CT","Camisetas"],["CR","Regatas"],["V","Vestidos"],["J","Saias"],["P","Calças"],["B","Shorts"],["K","Casacos"],["S","Sapatos"],["L","Bolsas"],["A","Acessórios"],["O","Outros"]]}};
let CATS=MODOS.masculino.CATS,CAT1=MODOS.masculino.CAT1,CATF=MODOS.masculino.CATF;
const ORDER=["K","C","V","J","P","B","L","A","S","O"];
/* Subtipos derivados do nome da peça, só para os filtros (os dos dois modos convivem) */
const SUBS={C:[["Regatas",/regata/],["Polos",/\bpolo\b/],["Camisetas",/camiseta|t-shirt/],["Tops e bodies",/\btop\b|cropped|\bbody\b/],["Camisas",/camisa/],["Blusas",/./]],
  P:[["Esportivas",/esportiv|moletom|jogger|abrigo|academia|treino|legging/],["Jeans",/jeans/],["Sociais",/social|alfaiataria|l[ãa] fria|pantalona/],["Chino e casual",/./]],
  B:[["Treino",/treino|academia/],["Banho",/banho|boardshort|surf|praia|\bmar\b/],["Jeans",/jeans/],["Linho",/linho/],["Sarja e chino",/chino|sarja/],["Outras",/./]],
  V:[["Macacões",/macac[aã]o|macaquinho|jumpsuit/],["Longos",/longo|maxi/],["Midi",/midi/],["Curtos",/./]],
  J:[["Longas",/longa|maxi/],["Midi",/midi/],["Lápis e alfaiataria",/l[aá]pis|alfaiataria|social/],["Curtas",/./]],
  K:[["Blazers",/blazer|palet/],["Malhas",/su[eé]ter|cardig|pul[oô]ver|tric[oô]|malha/],["Casacos",/sobretudo|casaco|trench|capa/],["Jaquetas",/jaqueta|corta-vento|bomber|parka|jeans/],["Coletes e kimonos",/colete|kimono|quimono/],["Outros",/./]],
  L:[["Clutches e carteiras",/clutch|carteira|envelope/],["Mochilas",/mochila/],["Transversais",/transversal|tiracolo|crossbody/],["Bolsas",/./]],
  A:[["Gravatas",/gravata/],["Cintos",/cinto/],["Relógios",/rel[oó]gio|smartwatch/],["Óculos",/[oó]culos/],["Brincos",/brinco|argola/],["Colares",/colar|corrente|gargantilha|pingente/],
    ["Pulseiras",/pulseira|bracelete/],["Anéis",/\ban[eé]l|an[eé]is/],["Lenços",/len[cç]o|echarpe|foulard|pashmina/],["Cabelo",/tiara|presilha|piranha|scrunchie|faixa|laço/],["Chapéus",/chap[eé]u|bon[eé]|boina/],["Outros",/./]],
  S:[["Tênis",/t[eê]nis/],["Saltos",/salto|scarpin|peep|anabela|stiletto/],["Botas",/bota/],["Sandálias e rasteiras",/sand[aá]lia|rasteir|mule|tamanco|chinelo/],["Sapatilhas",/sapatilha|mocassim|loafer|oxford|slipper/],["Sapatos",/sapato|derby/],["Outros",/./]]};
function subOf(p){const l=SUBS[p.cat];if(!l)return "";
  /* Calças e bermudas: o tipo vem também do tecido, das observações e (calças) do detalhe; o vínculo de terno não define o tipo (há terno de algodão com calça chino) */
  const n=[p.nome,...(p.cat==="B"||p.cat==="P"?[p.tecido,p.obs]:[]),...(p.cat==="P"?[p.detalhe]:[])].filter(Boolean).join(" ").toLowerCase();
  return (l.find(([,r])=>r.test(n))||[""])[0]}
/* Categorias da tela de Peças: camisas, camisetas e regatas separadas (todas continuam com código C) */
function grupoC(p){const n=(p.nome||"").toLowerCase();return /regata/.test(n)?"CR":/camiseta|t-shirt/.test(n)&&!/\bpolo\b/.test(n)?"CT":"C"}
function noFiltro(p,f){if(!f||f==="todas")return true;if(f==="trib")return !!p.tribunal;if(f==="sep")return !!p.indisponivel;if(f==="tend")return !!foraTend(p);if(p.cat==="C")return grupoC(p)===f;return p.cat===f}
const TIPOS={
  C:[["Polos",p=>/\bpolo\b/i.test(p.nome||"")],["Sociais",p=>/social/i.test(p.nome||"")||Number(p.formalidade)>=4],["Passeio",()=>true]],
  CT:[["Manga longa",p=>/manga longa|t[ée]rmica/i.test(p.nome||"")],["Lisas",p=>/^\s*(lisa|$)/i.test(p.estampa||"")],["Estampadas",()=>true]],
  S:[["Sociais",p=>/sapato|mocassim|loafer|derby|oxford/i.test(p.nome||"")],["Tênis",p=>/t[eê]nis/i.test(p.nome||"")],["Chinelos e alpargatas",p=>/chinelo|alpargata|sand[aá]lia/i.test(p.nome||"")],["Outros",()=>true]]};
/* No feminino, os tipos de blusas e sapatos vêm dos subtipos (SUBS) */
const TIPOS_MASC={C:TIPOS.C,S:TIPOS.S};
const fem=()=>!!(state.perfil&&state.perfil.modo==="feminino");
function aplicarModo(){const m=MODOS[fem()?"feminino":"masculino"];CATS=m.CATS;CAT1=m.CAT1;CATF=m.CATF;
  if(fem()){delete TIPOS.C;delete TIPOS.S}else{TIPOS.C=TIPOS_MASC.C;TIPOS.S=TIPOS_MASC.S}
  const sel=$("#pd-cat");if(sel){const v=sel.value;sel.innerHTML="";Object.entries(CAT1).forEach(([k,t])=>{const o=document.createElement("option");o.value=k;o.textContent=t;sel.append(o)});if(v)sel.value=v}
  const lp=$("#pd-par-l");if(lp)lp.textContent=fem()?"Forma conjunto com":"Forma terno com";
  const PH={masculino:{"pf-sobre":"Ex.: 50 anos, trabalho em escritório. No trabalho, social, com chino às sextas e terno em reuniões. No fim de semana, casual arrumado.","pf-cores":"Ex.: azuis, cinzas e vinho perto do rosto; bege e caqui só na calça; sapatos marrons e pretos.","pf-caimento":"Ex.: paletó cobrindo o quadril; calça reta de cintura média; nada justo na cintura."},
    feminino:{"pf-sobre":"Ex.: 40 anos, trabalho em escritório. Estilo clássico e minimalista; no trabalho, alfaiataria; acessórios dourados e delicados, bolsas estruturadas.","pf-cores":"Ex.: tons terrosos e verde-oliva me favorecem; evito amarelo-claro perto do rosto.","pf-caimento":"Ex.: cintura marcada, calça pantalona, decote V."}}[fem()?"feminino":"masculino"];
  Object.entries(PH).forEach(([id,t])=>{const e=$("#"+id);if(e)e.placeholder=t});
  const sep=$("#pd-sep-l");if(sep&&fem())sep.classList.add("hidden");
  document.documentElement.dataset.modo=fem()?"feminino":"masculino"}
const COM_SUB=["P","B","K","A","V","J","L","C","S"];
function tipoF(p,f){const t=TIPOS[f];if(t)return (t.find(([,fn])=>fn(p))||[""])[0];if(COM_SUB.includes(f))return subOf(p);return ""}
function listaTipos(f){return TIPOS[f]?TIPOS[f].map(x=>x[0]):SUBS[f]&&COM_SUB.includes(f)?SUBS[f].map(x=>x[0]).filter(t=>fem()||!["Tops e bodies","Blusas","Saltos","Botas","Sapatilhas","Brincos","Colares","Pulseiras","Anéis","Lenços","Cabelo","Chapéus","Coletes e kimonos"].includes(t)):null}
/* Usos especiais, configuráveis em Configurações: cada linha "nome: palavras". A peça entra no uso quando as
   observações citam o nome ou uma das palavras; o pedido de look, quando cita o nome ou uma das palavras. */
const USOS_PADRAO="academia: treino, corrida, caminhada, musculação\npraia: piscina, mar, litoral\njogo: estádio, futebol, torcida";
function lerUsos(txt){
  return String(txt||"").split(/\n+/).map(l=>{const [n,...r]=l.split(":");const nome=String(n||"").trim().slice(0,30);
    const termos=[nome,...r.join(":").split(",")].map(x=>semAcento(x).trim()).filter(x=>x.length>=2).slice(0,12);
    return nome&&termos.length?{nome:nome.charAt(0).toUpperCase()+nome.slice(1),termos}:null}).filter(Boolean).slice(0,8)}
const reTermo=t=>new RegExp("(^|[^a-z0-9])"+t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)");
const citaUso=(txt,u)=>{const s=semAcento(txt);return u.termos.some(t=>reTermo(t).test(s))};
/* Usos especiais da peça (pelas observações) */
function usosEsp(p){const o=p.obs||"";return (state.usos||[]).filter(u=>citaUso(o,u))}
const ehDiaADia=p=>/dia a dia|passeio|fim de semana|casa|show|churrasco/.test(semAcento(p.obs||""));
/* Uso da peça, tirado das observações e das marcações (uma peça pode ter mais de um uso) */
function listaUsos(){return ["Dia a dia","Trabalho",...(state.usos||[]).map(u=>u.nome),"Separadas"]}
function usosPeca(p){
  if(p.indisponivel)return ["Separadas"];
  const esp=usosEsp(p),u=[];
  if(ehDiaADia(p)||!esp.length)u.push("Dia a dia");
  if(p.tribunal)u.push("Trabalho");esp.forEach(x=>u.push(x.nome));
  return u}
const $=s=>document.querySelector(s);
const state={assets:null,col:null,pieces:[],looks:[],perfil:{},cat:"todas",current:null,editing:null,usos:[]};

/* Ajudantes de tela e de leitura de dados que vieram de fora (banco, backup, IA) */
const elem=(t,txt,cls)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const listaDe=v=>Array.isArray(v)?v:[];
const textoDe=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const copiaDe=o=>JSON.parse(JSON.stringify(o));
/* Modo viagem: liga sozinho nos dias da viagem, ou antes, pelo botão. Os looks passam a usar só as peças da mala, no clima do destino */
const fimDaViagem=v=>v.ida?somarDias(v.ida,Math.max(1,Number(v.dias)||1)-1):"";
function viagemNoDia(dia){const v=state.viagem;if(!v||!listaDe(v.pecas).length)return null;return v.ativa===true||(!!v.ida&&dia>=v.ida&&dia<=fimDaViagem(v))?v:null}

function notice(t){const n=$("#globalNotice");n.textContent=t;n.classList.toggle("hidden",!t)}
function imgUrl(p){return p&&p.assetId?Dados.fotos.url(p.assetId):""}
function byCode(c){return state.pieces.find(p=>p.code===c)}
/* Revisão de tendências (gravada pelo botão Atualizar tendências, no doc tendencia_rev): motivo da peça fora da tendência, ou "". Peça separada (indisponível) não conta */
const tendItem=p=>{const r=state.tendRev;return r&&p?r.pecas.find(x=>x.id?x.id===p._id:x.code===p.code):null};
function foraTend(p){if(!p||p.indisponivel)return "";const x=tendItem(p);return x?String(x.motivo||"fora da tendência").slice(0,300):""}
function today(off=0){const d=new Date();d.setDate(d.getDate()+off);return dataIso(d)}

/* Abas */
/* Abas: cada botão aponta para o seu painel; setas, Home e End trocam de aba pelo teclado */
const TABS=[...document.querySelectorAll("nav button")];
function abrirAba(b){
  const mudou=b.getAttribute("aria-selected")!=="true";
  TABS.forEach(x=>{const on=x===b;x.setAttribute("aria-selected",on);x.tabIndex=on?0:-1;$("#tab-"+x.dataset.tab).classList.toggle("hidden",!on)});
  if(b.dataset.tab==="salvos")renderResumo();
  trocarAbaConv(b.dataset.tab);
  if(mudou)window.scrollTo(0,0);
}
TABS.forEach(b=>{
  const t=b.dataset.tab,s=$("#tab-"+t);b.id="tabbtn-"+t;b.setAttribute("aria-controls","tab-"+t);
  s.setAttribute("role","tabpanel");s.setAttribute("aria-labelledby",b.id);b.tabIndex=b.getAttribute("aria-selected")==="true"?0:-1;
  b.onclick=()=>abrirAba(b);
  b.onkeydown=e=>{const i=TABS.indexOf(b),n=TABS.length;
    const j=e.key==="ArrowRight"?(i+1)%n:e.key==="ArrowLeft"?(i-1+n)%n:e.key==="Home"?0:e.key==="End"?n-1:-1;
    if(j>=0){e.preventDefault();abrirAba(TABS[j]);TABS[j].focus()}};
});
$("#helpBtn").onclick=()=>$("#helpDlg").showModal();
$("#helpClose").onclick=()=>$("#helpDlg").close();
/* Só a Ajuda, que é só leitura, fecha tocando fora dela (desde 18/12/2026: a ficha da peça e as Configurações perdiam o que
   estava sendo digitado). A escolha do guarda-roupa na primeira abertura também não fecha com Esc ou com o voltar do celular. */
$("#helpDlg").addEventListener("click",e=>{if(e.target===$("#helpDlg"))$("#helpDlg").close()});
$("#modoDlg").addEventListener("cancel",e=>e.preventDefault());
/* Altura do cabeçalho, para a busca e os filtros de Peças ficarem logo abaixo dele ao rolar */
try{const hd=document.querySelector("header");new ResizeObserver(()=>document.documentElement.style.setProperty("--hdr",hd.offsetHeight+"px")).observe(hd)}catch{}
/* Tema: automático (segue o aparelho), claro ou escuro; só a preferência fica neste aparelho */
const SVG_I='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const TEMAS=["auto","light","dark"],NOME_TEMA={auto:"automático",light:"claro",dark:"escuro"};
const ICONE_TEMA={auto:SVG_I+'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>',
  light:SVG_I+'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark:SVG_I+'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>'};
function temaAtual(){const t=document.documentElement.dataset.theme;return t==="light"||t==="dark"?t:"auto"}
function aplicarTema(t){
  if(t==="auto")delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=t;
  try{if(t==="auto")localStorage.removeItem("guarda-tema");else localStorage.setItem("guarda-tema",t)}catch{}
  const b=$("#bTema");b.innerHTML=ICONE_TEMA[t];b.title="Tema: "+NOME_TEMA[t];b.setAttribute("aria-label","Tema: "+NOME_TEMA[t]+". Tocar para mudar");
}
$("#bTema").onclick=()=>aplicarTema(TEMAS[(TEMAS.indexOf(temaAtual())+1)%TEMAS.length]);
aplicarTema(temaAtual());

const BOAS_VINDAS="Bem-vindo! Comece pela aba Peças (botão +) e preencha a cidade em Meu estilo. Os dados ficam só neste aparelho.";
/* Primeira abertura: escolha do tipo de guarda-roupa (grava em perfil.modo) */
document.querySelectorAll("#modoDlg [data-modo]").forEach(b=>b.onclick=async()=>{
  const v={...copiaPerfil(),modo:b.dataset.modo};
  try{await state.col.doc("perfil").set(v);state.perfil=v;aplicarModo();fillPerfil();renderPecas()}
  catch{notice("Não foi possível salvar a escolha do guarda-roupa. Escolha de novo em Meu estilo, em Tipo de guarda-roupa.")}
  $("#modoDlg").close()});
