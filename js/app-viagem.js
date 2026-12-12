/* Aba Viagem: regras do trabalho e do terno, mala, revisão e ajuste da mala */

/* Revisão da mala: rever looks com a mala atual, ou ajustar a mala a partir de um pedido */
let vgBusy=false;
async function replanMala(modo,critica){
  const v=state.viagem;const st=$("#vg-status");
  if(!v||!v.pecas)return;
  st.classList.remove("hidden");
  const usarIA=IA.ativa();
  if(vgBusy)return;vgBusy=true;
  const pf=state.perfil;
  const bagAtual=$("#vg-bag").value||v.bagagem||"";
  const ex=v.excluidas||[],inc=v.incluidas||[];
  const fbNovo=modo==="ajustar"?[...(v.feedbacks||[]),{texto:critica,data:today()}]:(v.feedbacks||[]);
  const base=v.pecasPlano||v.pecas;
  const tirou=base.filter(c=>!v.pecas.includes(c)),colocou=v.pecas.filter(c=>!base.includes(c));
  const escolhas=`ESCOLHAS DELE NESTA VIAGEM (obrigatórias)
Peças que ele incluiu (devem ficar na mala e aparecer em pelo menos um look): ${inc.join(", ")||"nenhuma"}
Peças que ele excluiu (nunca use): ${ex.join(", ")||"nenhuma"}
Mudanças feitas por ele desde os looks atuais: ${tirou.length?"tirou "+tirou.join(", "):""}${tirou.length&&colocou.length?"; ":""}${colocou.length?"colocou "+colocou.join(", "):""}${!tirou.length&&!colocou.length?"nenhuma":""}

HISTÓRICO DE PEDIDOS DESTA VIAGEM (em ordem; respeite todos; se dois conflitarem, vale o mais recente)
${fbNovo.map((f,i)=>(i+1)+". "+f.texto+(modo==="ajustar"&&i===fbNovo.length-1?" (pedido atual)":"")).join("\n")||"nenhum"}
`;
  const invMala=v.pecas.map(byCode).filter(Boolean).map(invLine).join("\n");
  const tipoVg=TIPOS_VG[v.tipo]?v.tipo:"lazer",semBlzVg=RE_SEM_BLZ.test((v.prog||"")+" "+fbNovo.map(f=>f.texto).join(" "));
  const invResto=state.pieces.filter(p=>!p.indisponivel&&!v.pecas.includes(p.code)&&!ex.includes(p.code)).map(invLine).join("\n");
  const clima=v.temp?v.temp+" (informado por ele)":((v.previsao||[]).length?"previsão por dia:\n"+v.previsao.join("\n"):"use o clima típico do destino");
  const planoTxt=(v.plano||[]).map(d=>d.titulo+": "+d.pecas.join(", ")).join("\n")||"-";
  const tarefa=modo==="rever"
    ?"Tarefa: REVER OS LOOKS. Use SOMENTE as peças da MALA ATUAL; não acrescente nem retire peças. Refaça um look por dia ou compromisso, com boas combinações. Se faltar algo para algum compromisso, explique em \"faltas\" (senão deixe vazio). Em \"pecas\", repita a lista da mala."
    :"Tarefa: AJUSTAR A MALA conforme o pedido dele: \""+critica+"\". Parta da mala atual: faça o que ele pediu, retire o que deixou de fazer sentido, acrescente do restante do guarda-roupa o que for preciso para manter as combinações e mantenha a mala enxuta. Se ele disser que uma peça está indisponível, não a use. Refaça os looks de cada dia. Em \"pecas\", liste a mala completa resultante. Se ainda faltar algo, explique em \"faltas\".";
  const prompt=`Você é o assessor de moda pessoal de um homem e está cuidando da mala de uma viagem. Cite peças só pelo código.

${perfilTxt()}

VIAGEM
Destino: ${v.destino}
Data de ida: ${v.ida||"não informada"}
Dias: ${v.dias}
Programação: ${v.prog||"não informada"}
Bagagem: ${BAG[bagAtual]||"não informada"} (as regras da bagagem prevalecem sobre as regras gerais)
${regrasViagemTxt(tipoVg,semBlzVg)}${regraTerno()}${regraTend()}
Clima: ${clima}

LOOKS ATUAIS
${planoTxt}

${escolhas}
MALA ATUAL ${COLUNAS_INV}
${invMala}
${modo==="ajustar"?"\nRESTANTE DO GUARDA-ROUPA (pode acrescentar daqui)\n"+invResto+"\n":""}
${fem()?REGRA_MALA_F:""}Regras gerais: todo look com calça de passantes leva cinto da cor do sapato; se houver relógio na mala, ele entra em todos os looks; óculos de sol nos dias de sol ao ar livre; no máximo 3 pares de sapatos; em calor ou praia, use bermudas (categoria B).
${tarefa}
${comoUsarTxt()}
Responda só com JSON:
{"pecas":["..."],"dias":[{"titulo":"Dia 1 — reunião","tipo":"terno","pecas":["..."],"porque":"como usar, em uma frase curta"}],"dicas":"","faltas":"","excluir":[],"incluir":[]}
Em "excluir" e "incluir", liste só os códigos que o pedido atual manda explicitamente tirar ou colocar (senão, listas vazias).`;
  st.textContent=modo==="rever"?"Revendo os looks com a mala atual…":"Ajustando a mala… pode levar até um minuto.";
  try{
    /* Peças que podiam entrar: só a mala (rever) ou a mala e o restante do guarda-roupa (ajustar) */
    const poolVg=state.pieces.filter(p=>modo==="ajustar"?!p.indisponivel&&!ex.includes(p.code):v.pecas.includes(p.code));
    /* Sem chave: as regras refazem os looks; no ajuste, entendem só peças citadas pelo código ("sem a C03", "inclui a P02") */
    const porRegrasVg=()=>{
      let pool=poolVg,incR=[...inc];const rEx=[],rInc=[];
      if(modo==="ajustar"){const crit=Regras.lerCritica(critica,{});
        const citados=uniq(codigosNoTexto(critica).filter(c=>!!byCode(c)));
        const tirar=new Set([...crit.indisponiveis,...crit.recusadas]);
        citados.forEach(c=>{if(tirar.has(c))rEx.push(c);else if(/inclu|coloc|lev|acrescent|bot/i.test(critica))rInc.push(c)});
        pool=pool.filter(p=>!rEx.includes(p.code));incR=uniq([...incR,...rInc])}
      const climaDias=(v.climaDias||[]);
      const m=Regras.montarMala({tipoVg,dias:v.dias,prog:v.prog,bag:bagAtual,incluidas:modo==="rever"?[]:incR.filter(c=>pool.some(p=>p.code===c)),pool,climaDias,semBlz:semBlzVg,destino:v.destino,hoje:today(),seed:Date.now()});
      return {...m,excluir:rEx,incluir:rInc,faltas:modo==="ajustar"&&!rEx.length&&!rInc.length?"Sem a IA, o ajuste só entende peças citadas pelo código (por exemplo: sem a C03; inclui a P02). Os looks foram refeitos.":""}};
    const r=await malaConferida(st,usarIA,prompt,porRegrasVg,tipoVg,poolVg,semBlzVg);
    /* Parte da mala como está agora: o que ele marcou ou tirou enquanto o assessor respondia vale; mala apagada ou trocada não volta */
    const v2=state.viagem;
    if(!v2||!Array.isArray(v2.pecas)||(v2.criadoEm||"")!==(v.criadoEm||"")||v2.destino!==v.destino){st.textContent="A mala mudou enquanto o assessor respondia. Nada foi alterado.";return}
    const ex2=v2.excluidas||[],inc2=v2.incluidas||[];
    const fb2=modo==="ajustar"?[...(v2.feedbacks||[]),{texto:critica,data:today()}]:(v2.feedbacks||[]);
    const ok=c=>!!byCode(c);
    const rEx=modo==="ajustar"?(r.excluir||[]).filter(ok):[],rInc=modo==="ajustar"?(r.incluir||[]).filter(ok):[];
    const exF=uniq([...ex2.filter(c=>!rInc.includes(c)),...rEx]),incF=uniq([...inc2.filter(c=>!rEx.includes(c)),...rInc]);
    let pecas;
    if(modo==="rever")pecas=[...v2.pecas];
    else{const s=new Set((r.pecas||[]).filter(ok));(r.dias||[]).forEach(d=>(d.pecas||[]).filter(ok).forEach(c=>s.add(c)));pecas=s.size?[...s]:[...v2.pecas]}
    pecas=sortCodes(uniq([...pecas.filter(c=>!exF.includes(c)),...incF]));
    const plano=corrigirPlanoVg(lerPlanoVg(r).map(d=>({...d,pecas:d.pecas.filter(c=>pecas.includes(c))})),tipoVg,poolVg.filter(p=>pecas.includes(p.code))).filter(d=>d.pecas.length);
    if(!plano.length)throw{code:"vazio"};
    const semUso=incF.filter(c=>!plano.some(d=>d.pecas.includes(c)));
    let faltas=String(r.faltas||"");if(semUso.length)faltas=(faltas?faltas+" ":"")+"Incluídas por ti, mas sem uso nos looks: "+semUso.join(", ")+".";
    const feitas=v2.feitas||[];
    const retirar=[...new Set([...(v2.retirar||[]),...feitas.filter(c=>!pecas.includes(c))])].filter(c=>!pecas.includes(c));
    await saveViagem({pecas,plano,bagagem:bagAtual,dicas:String(r.dicas||v2.dicas||""),faltas,feitas:feitas.filter(c=>pecas.includes(c)),retirar,desatualizada:false,excluidas:exF,incluidas:incF,feedbacks:fb2,pecasPlano:pecas});
    if(modo==="ajustar"){const t=$("#vg-ajuste");if(t)t.value=""}
    st.classList.add("hidden");
  }catch(e){
    if(e&&e.code==="invalid_json")erroJson(st,e,"A resposta do assessor veio num formato que o app não conseguiu ler. Tente de novo.");
    else{st.textContent=msgErroIA(e,"Não foi possível revisar a mala agora. Tente de novo.");
      if(usarIA&&e&&e.code!=="cancelled")botaoRegras(st,()=>replanMala(modo,critica),true)}
  }finally{vgBusy=false}
}

/* Mala lida do banco: listas fora do formato viram listas vazias, para um registro estranho não derrubar a tela */
function normViagem(v){const L=a=>Array.isArray(a)?a:[];const o={...v};
  ["pecas","feitas","excluidas","incluidas","pecasPlano","retirar","previsao"].forEach(k=>{if(o[k]!=null)o[k]=L(o[k]).filter(x=>typeof x==="string")});
  o.plano=L(o.plano).filter(x=>x&&typeof x==="object").map(x=>({...x,pecas:L(x.pecas).filter(c=>typeof c==="string")}));
  o.feedbacks=L(o.feedbacks).filter(f=>f&&typeof f.texto==="string");return o}
/* Regras do traje de trabalho e do terno, comuns ao Montar look e à viagem a trabalho */
const TIPOS_VG={lazer:"Lazer",trab:"Trabalho, expediente comum",trab_reun:"Trabalho, com reuniões ou eventos"};
const ehBlazer=p=>!!p&&p.cat==="K"&&subOf(p)==="Blazers";
const ehGravata=p=>!!p&&p.cat==="A"&&subOf(p)==="Gravatas";
const livreTrib=p=>!!p&&(fem()?(p.cat==="A"||p.cat==="L"):p.cat==="A"&&["Cintos","Relógios","Óculos"].includes(subOf(p)));
const okTribP=p=>!!p&&(!!p.tribunal||livreTrib(p));
const REGRA_TERNO_M=`Peças que "formam terno com" outra são paletó e calça do mesmo terno. O paletó pode ir sozinho, com outras calças, quando a ocasião pedir algo menos formal. A calça do terno só entra no look junto com o próprio paletó: nunca com outro blazer nem sem paletó. Exceção: a calça marcada no inventário com "calça pode ir separada" (terno de algodão ou malha) também pode ir com outro blazer ou sem paletó, como uma chino.`;
const regraTerno=()=>fem()?`Peças que "formam conjunto com" outra são partes do mesmo conjunto (por exemplo, blazer e calça ou saia): podem ir juntas, como conjunto, ou separadas, combinadas com outras peças.`:REGRA_TERNO_M;
/* Peças fora da tendência: continuam disponíveis, com preferência pelas outras (só pedido à IA) */
function regraTend(){return state.tendRev&&state.pieces.some(p=>foraTend(p))?" Peças com \"fora da tendência\" no inventário estão datadas: prefira as outras e use uma delas só se for claramente a melhor opção para a ocasião; nesse caso, diga no porque.":""}
/* Pedidos simples do dia a dia: vão ao modelo rápido */
const RE_SIMPLES=/academia|treino|muscula|corrida|caminhada|mercado|(?<!-)\bfeira\b|farm[aá]cia|padaria|barbeiro|cabeleireiro|m[eé]dico|dentista|consulta|exame|laborat[oó]rio|\bbanco\b|correio|lot[eé]rica/i;
/* Registro de cada montagem (tempos, modelo, tentativas, motivos e correções), para medir: guarda as 40 últimas */
function salvarDiag(d){if(!d||!state.col)return;try{d.total_ms=Date.now()-new Date(d.em).getTime();
  const lista=[...((state.diagnostico&&Array.isArray(state.diagnostico.lista))?state.diagnostico.lista:[]),d].slice(-40);
  state.diagnostico={kind:"diagnostico",lista};state.col.doc("diagnostico").set({kind:"diagnostico",lista}).catch(()=>{})}catch{}}
const RE_SEM_BLZ=/\bsem\s+(o\s+)?(blazer|palet[oó])|\btir(a|ar|e)\s+o\s+(blazer|palet[oó])/i;
/* Calças de terno que estão no look sem o próprio paletó */
function calcaSemPaleto(codes){if(fem())return [];const s=new Set(codes);return codes.filter(c=>{const p=byCode(c);return !!p&&p.cat==="P"&&!!p.terno&&!p.ternoSep&&!s.has(p.terno)&&!!byCode(p.terno)})}
/* Confere um look da viagem pelas regras; pool = peças que podiam entrar */
function problemasLookVg(codes,tipo,pool,semBlz){
  const ps=codes.map(byCode).filter(Boolean),msgs=[],trab=tipo==="trabalho"||tipo==="terno";
  calcaSemPaleto(codes).forEach(c=>msgs.push(c+" é calça de terno e só vai com o paletó "+byCode(c).terno));
  const nt=trab?ps.filter(p=>!okTribP(p)).map(p=>p.code):[];
  if(nt.length)msgs.push("peças não marcadas para o trabalho num look de trabalho: "+nt.join(", "));
  if(!fem()&&trab&&!semBlz&&pool.some(p=>ehBlazer(p)&&okTribP(p))&&!ps.some(ehBlazer))msgs.push("look de trabalho sem blazer");
  if(tipo==="terno"&&!fem()){
    const temPar=pool.some(p=>p.cat==="K"&&p.terno&&okTribP(p)&&pool.some(q=>q.code===p.terno));
    if(temPar&&!ps.some(p=>p.cat==="P"&&p.terno&&codes.includes(p.terno)))msgs.push("dia de terno sem terno completo");
  }
  if(trab&&pool.some(p=>ehGravata(p)&&okTribP(p))&&!ps.some(ehGravata))msgs.push(tipo==="terno"?"dia de terno sem gravata":"look de trabalho sem gravata (todo look de trabalho leva uma, ao menos para levar junto)");
  return {msgs,nt}}
/* Confere o plano inteiro da viagem; devolve as mensagens para a nova tentativa */
/* Dias do plano da mala (da IA ou das regras), conferidos: tipo da lista e só peças que existem */
function lerPlanoVg(r){return (Array.isArray(r.dias)?r.dias:[]).map(d=>({titulo:String(d.titulo||""),tipo:["trabalho","terno","lazer"].includes(d.tipo)?d.tipo:"lazer",pecas:uniq((d.pecas||[]).filter(c=>!!byCode(c))),porque:String(d.porque||"")})).filter(d=>d.pecas.length)}
/* Mala pela IA ou pelas regras. Confere as regras do trabalho e do terno; se a IA quebrar alguma, pede de novo uma vez,
   com os problemas; o que sobrar, corrigirPlanoVg corrige depois */
async function malaConferida(st,usarIA,prompt,porRegras,tipoVg,pool,semBlz){
  let r,extra="";
  for(let tent=0;tent<2;tent++){
    r=usarIA?await jsonDoAssessor(prompt+extra+FIM_JSON,{modelTier:"default"},"dias"):porRegras();
    if(!usarIA)break;
    const pr=problemasPlanoVg(lerPlanoVg(r),tipoVg,pool,semBlz);
    if(!pr.length)break;
    if(tent===0){st.textContent="Conferindo as regras do trabalho e do terno… refazendo os looks.";extra="\n\nATENÇÃO: a resposta anterior quebrou regras dele. Corrija:\n- "+pr.join("\n- ")}
  }
  return r;
}
function problemasPlanoVg(plano,tipoVg,pool,semBlz){
  const out=[];const trabVg=tipoVg==="trab"||tipoVg==="trab_reun";
  plano.forEach(d=>{const t=trabVg?d.tipo:"lazer";problemasLookVg(d.pecas,t,pool,semBlz).msgs.forEach(m=>out.push(d.titulo+": "+m))});
  if(trabVg&&plano.length&&!plano.some(d=>d.tipo==="trabalho"||d.tipo==="terno"))out.push("viagem a trabalho sem nenhum look marcado como trabalho ou terno");
  if(tipoVg==="trab_reun"&&plano.length&&!plano.some(d=>d.tipo==="terno"))out.push("viagem com reuniões sem nenhum look de terno");
  return out}
/* Corrige o que ainda vier fora da regra: tira peças não marcadas dos looks de trabalho;
   calça de terno sem paletó: troca o blazer pelo paletó dela, se ele puder entrar; senão tira a calça. Cada correção vira aviso no dia. */
function corrigirPlanoVg(plano,tipoVg,pool){
  const trabVg=tipoVg==="trab"||tipoVg==="trab_reun",podeCod=new Set(pool.map(p=>p.code));
  return plano.map(d=>{let pecas=[...d.pecas];const av=[];const t=trabVg?d.tipo:"lazer";
    if(t==="trabalho"||t==="terno"){const nt=pecas.filter(c=>!okTribP(byCode(c)));if(nt.length){pecas=pecas.filter(c=>!nt.includes(c));av.push("Tirei "+nt.join(", ")+": não estão marcadas para o trabalho.")}}
    /* Look de trabalho sem gravata: inclui a gravata mais usada nos outros dias (senão, a primeira disponível) */
    if((t==="trabalho"||t==="terno")&&!pecas.some(c=>ehGravata(byCode(c)))){
      const gs=pool.filter(p=>ehGravata(p)&&okTribP(p));
      if(gs.length){const n=c=>plano.filter(x=>x.pecas.includes(c)).length;const g=gs.slice().sort((a,b)=>n(b.code)-n(a.code))[0].code;
        pecas=[...pecas,g];av.push("Incluí a gravata "+g+(t==="terno"?".":" para levar junto."))}}
    calcaSemPaleto(pecas).forEach(c=>{const pal=byCode(c).terno,pp=byCode(pal);
      if(podeCod.has(pal)&&(t==="lazer"||okTribP(pp))){pecas=[...pecas.filter(x=>!ehBlazer(byCode(x))),pal];av.push("Troquei o blazer por "+pal+", o paletó do terno de "+c+".")}
      else{pecas=pecas.filter(x=>x!==c);av.push("Tirei "+c+": é calça de terno e o paletó "+pal+" não está disponível.")}});
    return {...d,pecas:uniq(pecas),aviso:av.join(" ")}})}
function regrasViagemTxt(tipoVg,semBlz){
  if(fem()&&(tipoVg==="trab"||tipoVg==="trab_reun"))return `TIPO DA VIAGEM: ${TIPOS_VG[tipoVg]}. Em cada dia, classifique o look em "tipo": "trabalho" (expediente), "terno" (reunião, sessão, evento ou solenidade: look mais formal e elegante, como alfaiataria, conjunto ou vestido) ou "lazer" (momento livre da programação). `
   +(tipoVg==="trab_reun"?`Use "terno" nos dias em que a programação indicar reunião ou evento; se ela não disser os dias, todos os looks de trabalho são "terno". `:"")
   +`Nos looks "trabalho" e "terno", use SOMENTE roupas e sapatos marcados "trabalho: sim" (bolsas e acessórios não precisam de marcação). Nos looks "lazer", qualquer peça adequada.\n`;
  if(tipoVg!=="trab"&&tipoVg!=="trab_reun")return `TIPO DA VIAGEM: lazer. Todos os looks são de lazer; em cada dia, "tipo":"lazer".\n`;
  return `TIPO DA VIAGEM: ${TIPOS_VG[tipoVg]}. Valem as regras de trabalho dele. Em cada dia, classifique o look em "tipo": "trabalho" (expediente), "terno" (reunião, sessão, evento ou solenidade) ou "lazer" (momento livre que a programação indicar, como jantar, passeio ou deslocamento). `
   +(tipoVg==="trab_reun"?`Use "terno" nos dias em que a programação indicar reunião, sessão, evento ou solenidade; se ela não disser os dias, todos os looks de trabalho são "terno". `:`É expediente comum: os looks de trabalho são "trabalho"; neles, de vez em quando (sobretudo em dias frios), o terno completo também pode entrar. `)
   +`Nos looks "trabalho" e "terno", use SOMENTE peças marcadas "trabalho: sim" (cintos, relógios e óculos não precisam de marcação)${semBlz?"":" e sempre um blazer ou paletó, inclusive em dia quente"}. Nos looks "terno": terno completo (paletó e calça que formam terno), camisa social e gravata. Nos looks "trabalho", inclua também uma gravata que combine, para levar junto (reunião de última hora); diga no porque. Nos looks "lazer", qualquer peça adequada.\n`}
/* Mala no feminino: as regras gerais (escritas para o masculino) valem só no que couber */
const REGRA_MALA_F=`MALA FEMININA (estas regras prevalecem sobre as gerais abaixo; gravata, terno e cinto obrigatório não se aplicam): priorize peças-curinga que formem vários looks entre si (calça e saia que combinem com várias blusas, um vestido que sirva de dia e de noite com outros acessórios, um blazer ou terceira peça). No máximo 3 pares de sapatos (um confortável para caminhar) e 2 bolsas (uma para o dia e uma menor para a noite). Leve acessórios que transformem os looks (brincos, colar, lenço, cinto), com metais coerentes entre si. Em cada look, inclua a bolsa e os acessórios do dia, com um ponto de destaque. `;
/* Viagem */
/* Linha do inventário do Montar look: mais curta que invLine (que segue na mala) */
function cortaTxt(t,n){t=String(t||"").replace(/\s+/g," ").trim();if(t.length<=n)return t;const c=t.slice(0,n);const i=c.lastIndexOf(" ");return (i>n*0.6?c.slice(0,i):c)+"…"}
function invLineCurta(p,marcaTrib){const est=String(p.estampa||"").trim(),esta=String(p.estacao||"").trim();
  return [p.code,p.nome,p.cor,p.tecido,/^lisa?$/i.test(est)?"":est,"formalidade "+p.formalidade,/^todas$/i.test(esta)?"":esta,cortaTxt(p.detalhe,p.cat==="A"?70:170),p.obs?"obs: "+cortaTxt(p.obs,120):"",marcaTrib&&p.tribunal?"trabalho: sim":"",p.terno?(fem()?"forma conjunto com ":"forma terno com ")+p.terno+(p.cat==="P"&&p.ternoSep?" (calça pode ir separada)":""):"",foraTend(p)?"fora da tendência: "+foraTend(p):""].filter(Boolean).join(" | ")}
/* Uma linha do inventário para a IA; COLUNAS_INV descreve as colunas no pedido */
const COLUNAS_INV="(código | nome | cor | tecido | estampa | formalidade | estação | detalhe | obs)";
function invLine(p){return [p.code,p.nome,p.cor,p.tecido,p.estampa,"formalidade "+p.formalidade,p.estacao,p.detalhe,p.obs?"obs: "+p.obs:"",p.tribunal?"trabalho: sim":"",p.terno?(fem()?"forma conjunto com ":"forma terno com ")+p.terno+(p.cat==="P"&&p.ternoSep?" (calça pode ir separada)":""):"",foraTend(p)?"fora da tendência: "+foraTend(p):""].filter(Boolean).join(" | ")}
/* Uma gravação da mala por vez; cada uma grava o estado mais recente da tela */
let filaVg=Promise.resolve();
async function saveViagem(changes){
  const {_id,...cur}=state.viagem||{};const full={...cur,...changes,kind:"viagem"};
  state.viagem={...full,_id:"viagem"};renderViagem();
  const vez=filaVg.then(async()=>{const v=state.viagem;if(!v)return;const {_id:_v,...atual}=v;await state.col.doc("viagem").set(atual)});
  filaVg=vez.catch(()=>{});
  try{await vez}catch(e){const s=$("#vg-status");s.classList.remove("hidden");s.textContent="Não foi possível salvar a mala. Tente de novo."}
}
function sortCodes(a){return [...a].sort((x,y)=>ORDER.indexOf(x[0])-ORDER.indexOf(y[0])||x.localeCompare(y,undefined,{numeric:true}))}
let forcarRegrasVg=false;
$("#vg-montar").onclick=async()=>{
  const st=$("#vg-status");st.classList.remove("hidden");
  if(!state.col){st.textContent="Não foi possível conectar ao armazenamento. Recarregue o app.";return}
  const usarIA=IA.ativa()&&!forcarRegrasVg;forcarRegrasVg=false;
  const dest=$("#vg-dest").value.trim(),dias=Math.round(Number($("#vg-dias").value))||0,temp=$("#vg-temp").value.trim(),prog=$("#vg-prog").value.trim();
  if(!dest||!dias){st.textContent="Informe ao menos o destino e o número de dias.";return}
  if(state.viagem&&state.viagem.ativa){st.textContent="Encerre a viagem atual antes de montar uma nova mala.";return}
  const pf=state.perfil;
  const inv=state.pieces.filter(p=>!p.indisponivel).map(invLine).join("\n");
  const ida=$("#vg-ida").value;const bag=$("#vg-bag").value;let prevLinhas=[],prevNota="",climaDias=[];
  const tipoVg=TIPOS_VG[$("#vg-tipo").value]?$("#vg-tipo").value:"lazer",semBlzVg=RE_SEM_BLZ.test(prog);
  const poolVg=state.pieces.filter(p=>!p.indisponivel);
  if(!temp&&ida){
    const diff=Math.round((new Date(ida+"T12:00:00")-new Date(today()+"T12:00:00"))/864e5);
    if(diff<0)prevNota="A data de ida já passou; usei o clima típico do destino.";
    else if(diff>14)prevNota=`A viagem começa daqui a ${diff} dias, e a previsão cobre só as próximas duas semanas. Usei o clima típico do destino; remonte a mala na semana da viagem.`;
    else{
      st.textContent="Consultando a previsão do tempo do destino…";
      try{const pv=await previsaoViagem(dest,ida,dias);prevLinhas=pv.linhas;climaDias=pv.climaDias;if(pv.cobertos<dias)prevNota=`A previsão cobre ${pv.cobertos} dos ${dias} dias; nos demais, usei o clima típico.`}
      catch(e){prevNota=((e&&e.msg)||"Não consegui a previsão.")+" Usei o clima típico do destino."}
    }
  }
  const climaTxt=temp?temp+" (informado por ele)":(prevLinhas.length?"previsão por dia ("+FONTE_PREV+"):\n"+prevLinhas.join("\n")+(prevNota?"\n"+prevNota:""):"use o clima típico do destino"+(ida?" na época da viagem (ida em "+ida+")":""));
  const prompt=`Você é o assessor de moda pessoal de um homem e vai montar a mala de uma viagem usando SOMENTE peças do inventário abaixo, citadas pelo código.

${perfilTxt()}

VIAGEM
Destino: ${dest}
Dias: ${dias}
Data de ida: ${ida||"não informada"}
Clima: ${climaTxt}
Programação: ${prog||"não informada"}
Bagagem: ${BAG[bag]||"não informada"} (as regras da bagagem prevalecem sobre as regras gerais)
${regrasViagemTxt(tipoVg,semBlzVg)}
INVENTÁRIO ${COLUNAS_INV}
${inv}

${fem()?REGRA_MALA_F:""}Regras: monte uma mala enxuta, com o menor conjunto de peças que cubra todos os dias e compromissos com bom gosto. Priorize peças versáteis que combinem entre si: repita calças, blazers e sapatos entre os dias e varie as camisas. Considere o clima do destino. Em viagens de calor ou de praia, inclua bermudas (categoria B): as de poliéster ou marcadas "de praia" nas observações são para a praia, e as de sarja, linho ou jeans para passeios. No máximo 3 pares de sapatos; leve cinto(s) combinando com os sapatos (cintos não precisam de marcação de trabalho), um relógio que combine com os looks (social se houver compromissos de trabalho), óculos de sol se houver previsão de sol, e gravatas: em viagem a trabalho, a gravata de cada look de trabalho; nas demais, se a programação pedir. ${regraTerno()}${regraTend()} Monte um look por dia ou por compromisso, usando só peças da mala.
${comoUsarTxt()}
Responda só com JSON neste formato:
{"pecas":["K09","C02","P14","S08"],"dias":[{"titulo":"Dia 1 — reunião","tipo":"terno","pecas":["K09","C02","P14","S08"],"porque":"como usar, em uma frase curta"}],"dicas":"uma ou duas frases, como o que vestir no deslocamento"}`;
  $("#vg-montar").disabled=true;st.textContent="Montando a mala… pode levar até um minuto.";
  try{
    const ok=c=>!!byCode(c);
    const tMin=(()=>{const m=/(-?\d+)/.exec(temp);return m?Number(m[1]):null})();
    const climaR=temp&&tMin!=null?Array.from({length:dias},()=>({max:tMin,min:tMin-6,chuva:/chuv/i.test(temp)?70:0,sol:/sol/i.test(temp)})):climaDias;
    const r=await malaConferida(st,usarIA,prompt,()=>Regras.montarMala({tipoVg,dias,prog,bag,incluidas:[],pool:poolVg,climaDias:climaR,semBlz:semBlzVg,destino:dest,hoje:today(),seed:Date.now()}),tipoVg,poolVg,semBlzVg);
    const plano=corrigirPlanoVg(lerPlanoVg(r),tipoVg,poolVg).filter(d=>d.pecas.length);
    const set=new Set((r.pecas||[]).filter(ok));plano.forEach(d=>d.pecas.forEach(c=>set.add(c)));
    if(!set.size)throw{code:"vazio"};
    state.viagem=null;state.vgAberto=false;
    await saveViagem({destino:dest,dias,temp,prog,ida,previsao:prevLinhas,climaDias:climaR,porRegras:!usarIA,prevNota,bagagem:bag,tipo:tipoVg,excluidas:[],incluidas:[],feedbacks:[],pecasPlano:sortCodes(set),pecas:sortCodes(set),plano,dicas:String(r.dicas||""),feitas:[],ativa:false,criadoEm:new Date().toISOString()});
    st.classList.add("hidden");
  }catch(e){
    if(e&&e.code==="invalid_json")erroJson(st,e,"A resposta do assessor veio num formato que o app não conseguiu ler. Tente de novo.");
    else{st.textContent=msgErroIA(e,"Não foi possível montar a mala agora. Tente de novo.");
      if(usarIA&&e&&e.code!=="cancelled")botaoRegras(st,()=>{forcarRegrasVg=true;$("#vg-montar").click()},true)}
  }finally{$("#vg-montar").disabled=false}
};
$("#vgNova").onclick=()=>{state.vgAberto=true;renderViagem();$("#vg-dest").focus()};
/* Encerrar a viagem apaga a mala: a próxima começa do zero, com o guarda-roupa e a previsão do novo destino.
   Os looks usados na viagem continuam no histórico; os códigos da mala ficam registrados para não serem reaproveitados. */
async function apagarMala(){
  const v=state.viagem;if(!v||!state.col)return;const st=$("#vg-status");
  const cods=[...["pecas","feitas","excluidas","incluidas","pecasPlano","retirar"].flatMap(k=>v[k]||[]),...(v.plano||[]).flatMap(d=>d.pecas||[])];
  try{
    await registrarCodigos(cods.filter(c=>typeof c==="string"));
    await filaVg;/* espera as gravações da mala na fila, para nenhuma recriá-la depois de apagada */
    await state.col.doc("viagem").delete();
    state.viagem=null;state.vgAberto=false;
    ["vg-dest","vg-dias","vg-temp","vg-ida","vg-bag","vg-prog"].forEach(id=>{$("#"+id).value=""});
    const a=$("#vg-ajuste");if(a)a.value="";
    st.classList.remove("hidden");st.textContent="Mala apagada. Para a próxima viagem, monte uma mala nova.";
    renderViagem();
  }catch(e){renderViagem();st.classList.remove("hidden");st.textContent="Não foi possível apagar a mala. Tente de novo."}
}
/* Botão de confirmação em dois toques (o segundo toque precisa vir em até 5 segundos) */
function botaoConfirma(b,texto,textoConfirma,fn){
  b.textContent=texto;
  b.onclick=()=>{if(b.dataset.armed!=="1"){b.dataset.armed="1";b.textContent=textoConfirma;setTimeout(()=>{if(b.isConnected&&b.dataset.armed==="1"){b.dataset.armed="";b.textContent=texto}},5000);return}
    b.dataset.armed="";b.disabled=true;fn()};
}
function renderViagem(){
  if(!state.current&&$("#onde"))mostrarOnde();
  const vgTxt=($("#vg-ajuste")||{}).value||"";
  const out=$("#vg-out"),bn=$("#viagemBanner");if(!out)return;out.innerHTML="";
  const v=state.viagem;
  /* Com a mala pronta, o formulário fica recolhido atrás de "Montar outra mala" (abaixo de 1100 px) */
  const fechaForm=!!(v&&v.pecas)&&!state.vgAberto;
  $("#vgFormBox").classList.toggle("recolhido",fechaForm);$("#vgNova").classList.toggle("hidden",!fechaForm);
  if(v&&v.ativa){
    bn.classList.remove("hidden");bn.innerHTML="";
    bn.append(`Modo viagem: ${v.destino}. Os looks usam só as ${(v.pecas||[]).length} peças da mala. `);
    const b=document.createElement("button");b.className="btn ghost sm";b.style.marginLeft="6px";
    botaoConfirma(b,"Encerrar viagem","Toque de novo: encerra e apaga a mala",apagarMala);bn.append(b);
  }else bn.classList.add("hidden");
  if(!v||!v.pecas)return;
  if(!$("#vg-dest").value){$("#vg-dest").value=v.destino||"";$("#vg-dias").value=v.dias||"";$("#vg-temp").value=v.temp||"";$("#vg-ida").value=v.ida||"";$("#vg-bag").value=v.bagagem||"";$("#vg-prog").value=v.prog||"";$("#vg-tipo").value=TIPOS_VG[v.tipo]?v.tipo:"lazer"}
  const feitas=v.feitas||[];
  const h=document.createElement("h2");h.style.cssText="font-size:22px;margin:16px 0 2px;letter-spacing:-.02em";h.textContent="Mala para "+v.destino;
  const nFeitas=feitas.filter(c=>v.pecas.includes(c)).length;
  const meta=document.createElement("p");meta.className="status";meta.style.margin="0 0 6px";
  meta.textContent=`${TIPOS_VG[v.tipo]||"Lazer"}. ${nFeitas} de ${v.pecas.length} peças na mala. Marque cada peça ao guardar.`;
  const pr=document.createElement("div");pr.className="prog";pr.setAttribute("role","progressbar");pr.setAttribute("aria-label","Peças na mala");
  pr.setAttribute("aria-valuemin","0");pr.setAttribute("aria-valuemax",String(v.pecas.length));pr.setAttribute("aria-valuenow",String(nFeitas));
  const pi=document.createElement("i");pi.style.width=(v.pecas.length?Math.round(nFeitas*100/v.pecas.length):0)+"%";pr.append(pi);
  const acts=document.createElement("div");acts.className="row";acts.style.marginBottom="12px";
  const at=document.createElement("button");
  if(v.ativa){at.className="btn ghost";botaoConfirma(at,"Encerrar viagem","Toque de novo: encerra e apaga a mala",apagarMala);acts.append(at)}
  else{at.className="btn leather";at.textContent="Ativar modo viagem";at.onclick=()=>saveViagem({ativa:true});
    const ap=document.createElement("button");ap.className="btn ghost";botaoConfirma(ap,"Apagar mala","Toque de novo para apagar",apagarMala);acts.append(at,ap)}
  out.append(h,meta,pr,acts);
  if((v.previsao||[]).length||v.prevNota){
    const n=document.createElement("div");n.className="notice";n.style.marginTop="0";
    const t=document.createElement("strong");t.textContent=(v.previsao||[]).length?"Previsão usada ("+FONTE_PREV+")":"Clima";n.append(t);
    (v.previsao||[]).forEach(l=>{const d=document.createElement("div");d.style.fontSize="14px";d.textContent=l;n.append(d)});
    if(v.prevNota){const d=document.createElement("div");d.style.cssText="font-size:14px;margin-top:4px";d.textContent=v.prevNota;n.append(d)}
    out.append(n);
  }
  if(v.desatualizada){
    const n=document.createElement("div");n.className="notice";n.style.marginTop="8px";
    n.append("A mala mudou e os looks podem estar desatualizados. ");
    const b=document.createElement("button");b.className="btn sm";b.style.marginTop="6px";b.textContent="Rever looks";b.onclick=()=>replanMala("rever","");
    n.append(b);out.append(n);
  }
  if((v.retirar||[]).length){
    const n=document.createElement("div");n.className="notice";n.style.marginTop="8px";
    const t=document.createElement("strong");t.textContent="Tirar da mala (já estavam guardadas):";n.append(t);
    v.retirar.forEach(c=>{
      const p=byCode(c);const r=document.createElement("div");r.style.cssText="font-size:14px;margin-top:4px";
      r.append(c+(p?" — "+p.nome:"")+" ");
      const b=document.createElement("button");b.className="lnk";b.textContent="Já tirei";
      b.onclick=()=>saveViagem({retirar:v.retirar.filter(x=>x!==c)});r.append(b);n.append(r);
    });
    out.append(n);
  }
  if(v.faltas){const n=document.createElement("p");n.className="notice";n.style.marginTop="8px";n.textContent="Atenção: "+v.faltas;out.append(n)}
  const vInc=v.incluidas||[],vEx=v.excluidas||[],vFb=v.feedbacks||[];
  if(vInc.length||vEx.length||vFb.length){
    const n=document.createElement("div");n.className="ask";n.style.cssText="margin:10px 0 12px;padding:12px";
    const t=document.createElement("strong");t.textContent="Tuas escolhas nesta viagem";n.append(t);
    const linkBtn=(txt,fn)=>{const b=document.createElement("button");b.className="lnk";b.textContent=txt;b.onclick=fn;return b};
    const grupo=(titulo,lista,fmt,desfazer)=>{if(!lista.length)return;const h=document.createElement("div");h.style.cssText="font-size:14px;margin-top:8px;font-weight:700";h.textContent=titulo;n.append(h);
      lista.forEach((x,i)=>{const r=document.createElement("div");r.style.cssText="font-size:14px;margin-top:2px";r.append(fmt(x,i));r.append(linkBtn("desfazer",()=>desfazer(x,i)));n.append(r)})};
    const nomeDe=c=>{const p=byCode(c);return c+(p?" — "+p.nome:"")};
    grupo("Incluídas por ti (sempre vão na mala):",vInc,nomeDe,c=>saveViagem({incluidas:vInc.filter(x=>x!==c),desatualizada:true}));
    grupo("Excluídas por ti (nunca voltam):",vEx,nomeDe,c=>saveViagem({excluidas:vEx.filter(x=>x!==c),desatualizada:true}));
    grupo("Pedidos feitos (em ordem; vale o mais recente):",vFb,(f,i)=>(i+1)+". “"+f.texto+"”",(f,i)=>saveViagem({feedbacks:vFb.filter((_,j)=>j!==i),desatualizada:true}));
    out.append(n);
  }
  if(v.ativa){const n=document.createElement("p");n.className="status";n.style.marginTop="0";n.textContent="Modo viagem ativo: em Montar look, o assessor usa só as peças desta mala.";out.append(n)}
  v.pecas.forEach(code=>{
    const p=byCode(code);if(!p)return;const done=feitas.includes(code);
    const r=document.createElement("div");r.className="ck"+(done?" done":"");
    const img=document.createElement("img");img.src=imgUrl(p);img.alt=p.nome||code;img.loading="lazy";
    const t=document.createElement("div");t.innerHTML="";const c=document.createElement("div");c.style.fontWeight="800";c.textContent=code;
    const d=document.createElement("div");d.className="status";d.style.margin="0";d.style.fontSize="14px";d.textContent=p.nome||"";t.append(c,d);
    const cb=document.createElement("input");cb.type="checkbox";cb.checked=done;cb.setAttribute("aria-label","Na mala: "+code);
    cb.onchange=()=>saveViagem({feitas:cb.checked?[...feitas,code]:feitas.filter(x=>x!==code)});
    const cbw=document.createElement("label");cbw.className="cbw";cbw.append(cb);
    const rm=document.createElement("button");rm.className="btn ghost sm";rm.textContent="Tirar";rm.setAttribute("aria-label","Tirar "+code+" da mala");
    rm.onclick=()=>saveViagem({pecas:v.pecas.filter(x=>x!==code),feitas:feitas.filter(x=>x!==code),desatualizada:true,excluidas:uniq([...(v.excluidas||[]),code]),incluidas:(v.incluidas||[]).filter(x=>x!==code)});
    r.append(img,t,cbw,rm);out.append(r);
  });
  const addRow=document.createElement("div");addRow.className="row";addRow.style.margin="10px 0 4px";
  const sel=document.createElement("select");sel.style.flex="1";sel.setAttribute("aria-label","Adicionar peça à mala");
  const o0=document.createElement("option");o0.value="";o0.textContent="Adicionar peça à mala…";sel.append(o0);
  state.pieces.filter(p=>!v.pecas.includes(p.code)).forEach(p=>{const o=document.createElement("option");o.value=p.code;o.textContent=p.code+" — "+(p.nome||"");sel.append(o)});
  sel.onchange=()=>{if(sel.value)saveViagem({pecas:sortCodes([...v.pecas,sel.value]),desatualizada:true,incluidas:uniq([...(v.incluidas||[]),sel.value]),excluidas:(v.excluidas||[]).filter(x=>x!==sel.value)})};
  addRow.append(sel);out.append(addRow);
  if((v.plano||[]).length){
    const h3=document.createElement("h3");h3.textContent="Looks da viagem";out.append(h3);
    v.plano.forEach(dia=>{
      const s=document.createElement("div");s.className="look";s.style.marginTop="14px";
      const t=document.createElement("h2");t.textContent=dia.titulo;
      const w=comoUsar(dia.porque);s.append(t);
      if((v.tipo==="trab"||v.tipo==="trab_reun")&&(dia.tipo==="trabalho"||dia.tipo==="terno")){const tg=document.createElement("p");tg.className="status";tg.style.margin="0 0 4px";tg.textContent=dia.tipo==="terno"?(fem()?"Reunião ou evento":"Terno (reunião ou evento)"):"Trabalho";s.append(tg)}
      s.append(w,lkGrid(sortCodes(dia.pecas),gravLevar(dia.pecas,(v.tipo==="trab"||v.tipo==="trab_reun")&&(dia.tipo==="trabalho"||dia.tipo==="terno"))));
      if(dia.aviso){const a=document.createElement("p");a.className="notice";a.style.marginTop="8px";a.textContent=dia.aviso;s.append(a)}
      out.append(s);
    });
  }
  if(v.dicas){const n=document.createElement("p");n.className="notice";n.style.marginTop="16px";n.textContent="Dica: "+v.dicas;out.append(n)}
  const box=document.createElement("div");box.className="ask";box.style.marginTop="20px";
  const lb=document.createElement("label");lb.className="f";lb.style.marginTop="0";lb.htmlFor="vg-ajuste";lb.textContent="Ajustar mala";
  const ta=document.createElement("textarea");ta.id="vg-ajuste";ta.value=vgTxt;ta.placeholder="Ex.: quero levar o terno cinza no lugar do blazer marinho; no dia 3 não preciso de gravata";
  const row=document.createElement("div");row.className="row";row.style.marginTop="12px";
  const b1=document.createElement("button");b1.className="btn";b1.textContent="Ajustar mala";b1.onclick=()=>{const t=ta.value.trim();if(!t){ta.focus();return}replanMala("ajustar",t)};
  const b2=document.createElement("button");b2.className="btn ghost";b2.textContent="Rever looks";b2.onclick=()=>replanMala("rever","");
  row.append(b1,b2);box.append(lb,ta,row);out.append(box);
}
