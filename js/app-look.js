/* Aba Look: pedido, quando, onde, previsão, montagem do look e ações */

/* Limites de Quando: até 16 dias, contando hoje (o alcance da previsão); refeitos se o app passar da meia-noite aberto */
function limitesQuando(){const q=$("#quando");q.min=today();q.max=today(15);if(!q.value||q.value<today())q.value=today();syncQuando()}
/* Quando: botões Hoje, Amanhã e Outra data (esta abre o calendário do celular) */
function syncQuando(){const q=$("#quando");if(!q)return;const v=q.value||today(),k=v===today()?"0":v===today(1)?"1":"outra";
  document.querySelectorAll(".qchip").forEach(b=>{b.setAttribute("aria-pressed",b.dataset.q===k);if(b.dataset.q==="outra")b.textContent=k==="outra"?new Date(v+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"short",day:"numeric",month:"numeric"}):"Outra data"});
  const o=$("#qOutra");if(o)o.classList.toggle("hidden",k!=="outra"&&!state.qOutra);
  const ev=$("#eventoTxt");if(ev)ev.textContent=(k==="0"?"Hoje":k==="1"?"Amanhã":"Nesse dia")+" tenho reunião, sessão ou evento"}
document.querySelectorAll(".qchip").forEach(b=>b.onclick=()=>{const q=$("#quando");
  if(b.dataset.q==="outra"){state.qOutra=true;syncQuando();try{q.showPicker()}catch{q.focus()}return}
  state.qOutra=false;q.value=today(Number(b.dataset.q));syncQuando();q.dispatchEvent(new Event("change"))});
$("#quando").addEventListener("change",()=>{if(($("#quando").value||today())!==today()&&$("#quando").value!==today(1))state.qOutra=true;syncQuando()});
limitesQuando();document.addEventListener("visibilitychange",()=>{if(!document.hidden)limitesQuando()});
function nomeDia(iso){if(iso===today())return "hoje";if(iso===today(1))return "amanhã";return new Date(iso+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"})}

/* Previsão do tempo pela Open-Meteo (sem chave), com tempo-limite e última previsão salva neste aparelho */
const FONTE_PREV="Open-Meteo";const lugarCache={},agoraCache={};
const chaveCidade=l=>semAcento(l).replace(/[^a-z0-9]+/g,"_");
function fmtHora(iso){const d=new Date(iso);return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})+" às "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}
/* Busca os dias de previsão de uma cidade; se a consulta falhar (sem internet, por exemplo), devolve a última previsão salva */
async function obterDias(local){
  const ref=state.col?state.col.doc("prev_cache"):null;const k=chaveCidade(local);
  let erro=null;
  try{
    /* Previsão salva há menos de 2 horas para a mesma cidade: usa sem consultar de novo */
    if(ref){try{const ex=await ref.get();const c=ex.exists&&ex.data().cidades&&ex.data().cidades[k];
      if(c&&Array.isArray(c.dias)&&c.dias.length&&c.obtidoEm&&Date.now()-new Date(c.obtidoEm).getTime()<2*3600e3){
        if(c.agora&&!agoraCache[k])agoraCache[k]={txt:String(c.agora),em:new Date(c.obtidoEm).getTime()};
        return {dias:c.dias,salvo:false,obtidoEm:c.obtidoEm,nome:String(c.nome||"")}}}catch{}}
    const lugar=lugarCache[k]||(lugarCache[k]=await Clima.buscarLugar(local));
    const pv=await Clima.previsao(lugar);
    const obtidoEm=new Date().toISOString();agoraCache[k]={txt:pv.agora,em:Date.now()};
    if(ref){try{const ex=await ref.get();const cid=(ex.exists&&ex.data().cidades)||{};cid[k]={local,nome:lugar.nome,obtidoEm,dias:pv.dias,agora:pv.agora};
      const cidades=Object.fromEntries(Object.entries(cid).sort((a,b)=>String(b[1]&&b[1].obtidoEm||"").localeCompare(String(a[1]&&a[1].obtidoEm||""))).slice(0,15));
      await ref.set({kind:"prev_cache",cidades})}catch{}}
    return {dias:pv.dias,salvo:false,obtidoEm,nome:lugar.nome};
  }catch(e){erro=e;if(e&&e.code==="nao_achou")delete lugarCache[k]}
  if(ref){try{const ex=await ref.get();const c=ex.exists&&ex.data().cidades&&ex.data().cidades[k];if(c&&c.dias&&c.dias.length)return {dias:c.dias,salvo:true,obtidoEm:c.obtidoEm,nome:String(c.nome||""),erro:(erro&&erro.msg)||""}}catch{}}
  throw {msg:(erro&&erro.msg)||"Não consegui a previsão agora.",code:erro&&erro.code};
}
const primeiroNome=s=>semAcento(String(s||"").split(",")[0]).trim();
/* Clima de um dia para as regras: máxima, mínima, chuva (maior chance) e sol */
function climaDoDia(d){const pc=s=>Number(String(s||"").replace("%",""))||0;const ch=Math.max(pc(d.day.rainProbability),pc(d.night.rainProbability));
  return {max:Math.round(d.day.temperature),min:Math.round(d.night.temperature),chuva:ch,sol:ch<30&&/sol|limpo/i.test(String(d.day.longPhrase))}}
function linhaDia(d){return `máxima ${Math.round(d.day.temperature)} °C, mínima ${Math.round(d.night.temperature)} °C, ${String(d.day.longPhrase).toLowerCase()}, chance de chuva de ${d.day.rainProbability||"-"} de dia e ${d.night.rainProbability||"-"} à noite${d.day.wind?", vento "+d.day.wind:""}`}
async function buscarPrevisao(local,quando){
  const r=await obterDias(local);
  const alvo=/^\d{4}-/.test(quando)?quando:today(quando==="amanha"?1:0);
  const d=r.dias.find(x=>x.date===alvo);
  if(!d)throw{msg:r.salvo?"Sem conexão, e a previsão salva não cobre esta data.":"A previsão só cobre até 16 dias."};
  return `${local}${r.nome&&primeiroNome(r.nome)!==primeiroNome(local)?` (lugar encontrado: ${r.nome})`:""}, ${d.longDisplayDate||(quando==="amanha"?"amanhã":"hoje")}: ${linhaDia(d)}`+(r.salvo?` (previsão salva em ${fmtHora(r.obtidoEm)}, porque não houve conexão agora)`:"");
}
/* Condições de agora e próximas horas (só para pedidos de hoje): vêm junto com a previsão, sem nova consulta */
function agoraEHoras(local){const c=agoraCache[chaveCidade(local)];return c&&Date.now()-c.em<2*3600e3?c.txt:""}
/* Regras de bagagem para a mala */
const BAG={mao:"só mala de mão (até cerca de 10 kg): mala enxuta ao máximo, no máximo 2 pares de sapatos (um deles no pé), repita calças e blazers, prefira peças que não amassam; diga em dicas o que vestir no deslocamento (o blazer e o sapato mais pesado)",mao_mochila:"mala de mão (até cerca de 10 kg) mais uma mochila como item pessoal: as roupas e os sapatos vão na mala de mão, com no máximo 2 pares de sapatos (um deles no pé); a mochila dá um pouco de folga para peças pequenas e dobráveis (gravatas, cintos, camisetas, roupa de treino), então pode haver um pouco mais de variedade que só com a mala de mão; prefira peças que não amassam e diga em dicas o que vai na mochila e o que vestir no deslocamento",mao_desp:"mala de mão e mala despachada: pode haver mais variedade, até 3 pares de sapatos; ternos vão na despachada, de preferência em porta-terno",carro:"viagem de carro, sem limite de peso: ternos podem ir pendurados ou em porta-terno; ainda assim, mala sem exageros"};
/* Previsão diária do destino para a aba Viagem (até 16 dias) */
async function previsaoViagem(local,ida,dias){
  const r=await obterDias(local);
  const fim=somarDias(ida,Math.max(dias,1)-1);
  const sel=r.dias.filter(d=>d.date>=ida&&d.date<=fim);
  const linhas=sel.map(d=>`${d.longDisplayDate}: ${linhaDia(d)}`);
  if(r.salvo&&linhas.length)linhas.push(`(previsão salva em ${fmtHora(r.obtidoEm)}, porque não houve conexão agora)`);
  return {linhas,cobertos:sel.length,climaDias:sel.map(climaDoDia)};
}

/* Onde: a cidade de Meu estilo; no modo viagem, o destino.
   Só muda quando o pedido cita outra cidade ("jantar em Gramado"): "em" ou "para" seguido de nome com inicial maiúscula. */
const NAO_CIDADE=new Set("trabalho escritorio empresa tribunal forum sessao reuniao secretaria assessoria gabinete plenario diretoria escola faculdade universidade academia casa clube igreja restaurante hotel shopping festa jantar almoco evento formatura casamento aniversario janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro segunda terca quarta quinta sexta sabado domingo".split(" "));
function cidadeDoPedido(t){
  const re=/(?:^|[^\wÀ-ÿ])(?:em|para|pra)\s+((?:[A-ZÀ-Ý][\wÀ-ÿ'’-]+)(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][\wÀ-ÿ'’-]+){0,3})/g;let m;
  while((m=re.exec(String(t||"")))){const c=m[1].trim();if(!NAO_CIDADE.has(semAcento(c.split(/\s+/)[0])))return c.slice(0,60)}
  return "";
}
function ondeDoLook(ocasiao){
  const vg=state.viagem&&state.viagem.ativa?state.viagem:null,c=cidadeDoPedido(ocasiao);
  if(c)return {local:c,origem:"citada no pedido"};
  if(vg&&vg.destino)return {local:vg.destino,origem:"destino da viagem"};
  const pc=String((state.perfil&&state.perfil.cidade)||"").trim();
  return pc?{local:pc,origem:"cidade de Meu estilo"}:{local:"",origem:"preencha a cidade em Meu estilo para usar a previsão"};
}
/* A caixa do pedido começa com duas linhas e cresce conforme o texto */
/* A caixa do pedido cresce com o texto. Escondida (outra aba aberta, pedido recolhido), ela não tem altura:
   aí a medida fica para quando ela aparecer de novo (ResizeObserver), senão a caixa ficaria cortada. */
function crescerPedido(){const o=$("#ocasiao");if(!o)return;
  if(!o.getClientRects().length||!o.clientWidth){state.alturaPendente=true;return}
  state.alturaPendente=false;o.style.height="auto";o.style.height=Math.max(48,o.scrollHeight+3)+"px"}
(()=>{const o=$("#ocasiao");if(!o)return;let larg=0;
  if("ResizeObserver" in window)new ResizeObserver(en=>{const w=Math.round(en[0].contentRect.width);if(w&&(w!==larg||state.alturaPendente)){larg=w;requestAnimationFrame(crescerPedido)}}).observe(o);
  o.addEventListener("input",crescerPedido);window.addEventListener("resize",()=>requestAnimationFrame(crescerPedido));
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>crescerPedido())})();
function mostrarOnde(){crescerPedido();const o=ondeDoLook($("#ocasiao").value),el=$("#onde");el.textContent="";const sm=document.createElement("small");sm.textContent=o.origem;el.append(o.local||"sem cidade",sm)}
$("#ocasiao").addEventListener("input",mostrarOnde);
/* Pré-consulta: enquanto ele escreve o pedido, a previsão e a agenda já vão sendo buscadas (cache de 10 minutos) */
const preCache={};
function preBusca(chave,fn){const c=preCache[chave];if(c&&Date.now()-c.t<10*60e3)return c.p;const p=Promise.resolve().then(fn);preCache[chave]={t:Date.now(),p};p.catch(()=>{if(preCache[chave]&&preCache[chave].p===p)delete preCache[chave]});return p}
async function previsaoCompleta(local,quando){
  const hoje=quando===today();
  let pv=await buscarPrevisao(local,quando);
  if(pv&&hoje&&!/previsão salva em/.test(pv)){const ag=agoraEHoras(local);if(ag)pv+="\n"+ag}
  return pv;
}
let preTimer=null;
function preConsultar(){clearTimeout(preTimer);preTimer=setTimeout(()=>{
  if(!state.col||state.montando||state.emMontagem)return;
  const oc=$("#ocasiao").value.trim();if(oc.length<4)return;
  const vg=state.viagem&&state.viagem.ativa;const quando=$("#quando").value||today();
  try{const local=ondeDoLook(oc).local;
    if(!$("#temp").value&&local)preBusca("prev|"+local+"|"+quando,()=>previsaoCompleta(local,quando)).catch(()=>{});
  }catch{}
},900)}
$("#ocasiao").addEventListener("input",preConsultar);$("#quando").addEventListener("change",preConsultar);
mostrarOnde();

/* Look completo: vestido (ou macacão), ou parte de cima com calça, saia, short ou bermuda; e sapato */
function lookCompleto(cats){return cats.has("S")&&(cats.has("V")||(["C","K","O"].some(k=>cats.has(k))&&["P","B","J"].some(k=>cats.has(k))))}
/* Regras gerais do look, por modo */
function regrasLookTxt(){
  if(!fem())return `Regras: cada look tem parte de cima, calça e sapato; inclua casaco ou malha se o frio ou a formalidade pedirem. ${TXT_CALOR} ${TXT_SAPATO} Sempre que houver cinto no inventário, todo look com calça de passantes leva cinto, da mesma família de cor do sapato (marrom ou caramelo com sapato marrom, preto com sapato preto; um cinto reversível serve para as duas cores, e então diga no porque qual lado usar). Se houver relógio no inventário, inclua um em todo look: pulseira de couro acompanhando cinto e sapato (marrom com marrom, preto com preto), pulseira de aço combina com tudo; relógio social no trabalho e em ocasiões formais, esportivo ou smartwatch no fim de semana e em atividades físicas. Inclua óculos de sol em looks de passeio, viagem ou atividade ao ar livre quando o clima indicar sol ou poucas nuvens. Quando o clima trouxer as condições de agora e por hora, vista para o dia inteiro: se a manhã for bem mais fria que a tarde, use camadas que possam ser tiradas (blazer, suéter fino), e preveja proteção para chuva no horário em que ela estiver prevista; mencione isso no porque. Seja franco: combine cores e formalidade com bom gosto. Se faltar no guarda-roupa uma peça de roupa, sapato ou acessório de vestir que faria diferença para esta ocasião, descreva em "lacuna": "item" com o tipo da peça em 2 a 5 palavras, sem cor (ex.: "camisa de passeio manga curta"), "cor" com as cores sugeridas que favorecem ele (pela cartela de cores do perfil, se houver), "tecido" com o tecido ideal e "motivo" com uma frase curta sobre quando ela serviria. Pense como assessor atual: não sugira peças datadas (como camisa social de manga curta). Guarda-chuva, capa, avisos de clima e conselhos não são lacunas: vão no porque. Se nada faltar, deixe "lacuna" com campos vazios.`;
  return `Regras: cada look tem parte de cima e parte de baixo (calça, saia, short ou bermuda) OU um vestido ou macacão (categoria V, que já vale pelas duas), e sapato; inclua casaco, blazer ou malha se o frio ou a formalidade pedirem. ${TXT_CALOR} Respeite o estilo, as cores que a favorecem, o caimento e os acessórios que ela prefere (perfil): o look deve parecer dela, não um look genérico. Equilibre proporções (peça ampla com peça ajustada; cintura marcada quando o perfil pedir) e estampas (no máximo uma estampa protagonista).
ACESSÓRIOS (ela valoriza muito): todo look leva acessórios do inventário que conversem entre si, com o look e com a ocasião. Inclua uma bolsa (categoria L) adequada à ocasião e ao tamanho do dia (estruturada no trabalho, transversal ou menor no passeio, clutch ou carteira à noite). Escolha um ponto de destaque (brinco, colar, lenço ou pulseira) e deixe o resto discreto: brinco grande pede colar discreto ou nenhum; colar marcante pede brinco pequeno. Mantenha os metais coerentes (dourado com dourado, prateado com prateado), salvo se o perfil disser outra coisa. Use cinto quando ele marcar a cintura ou completar o look; relógio se combinar; óculos de sol em passeio ou viagem com sol; lenço ou acessório de cabelo quando valorizar. Em academia e atividades físicas, poucos ou nenhum acessório. No porque, diga em poucas palavras qual acessório é o destaque.
Quando o clima trouxer as condições de agora e por hora, vista para o dia inteiro: camadas que possam ser tiradas se a manhã for mais fria, e proteção para chuva no horário previsto; mencione no porque. Seja franca: combine cores, proporções e formalidade com bom gosto e com as tendências atuais quando combinarem com ela. Se faltar no guarda-roupa uma peça ou um acessório que faria diferença para esta ocasião (inclusive bolsa, brinco, colar ou sapato), descreva em "lacuna": "item" com o tipo da peça em 2 a 5 palavras, sem cor (ex.: "brinco de argola média", "bolsa transversal pequena"), "cor" com as cores sugeridas que a favorecem (pela cartela de cores do perfil, se houver), "tecido" com o material ideal e "motivo" com uma frase curta sobre quando serviria. Não sugira peças datadas. Guarda-chuva, avisos de clima e conselhos não são lacunas: vão no porque. Se nada faltar, deixe "lacuna" com campos vazios.`;
}
/* Mostra o modo de usar com o rótulo "Como usar" */
function comoUsar(texto){
  const w=document.createElement("p");w.className="why";
  if(texto){const b=document.createElement("strong");b.textContent="Como usar: ";w.append(b,document.createTextNode(texto))}
  return w;
}
/* Ocasiões fora do trabalho em que a calça continua mesmo no calor (texto sem acento) */
const RE_FORMAL_CASUAL=/jantar|restaurante|teatro|casamento|formatura|cerimonia|festa|evento|reuniao|entrevista|igreja|missa|culto|aniversario|gala|velorio|batizado|posse|solenidade|congresso|seminario|palestra/;
/* Pedidos simples do dia a dia: só para o registro do diagnóstico (o modelo rápido foi desligado em 16/12/2026) */
const RE_SIMPLES=/academia|treino|muscula|corrida|caminhada|mercado|(?<!-)\bfeira\b|farm[aá]cia|padaria|barbeiro|cabeleireiro|m[eé]dico|dentista|consulta|exame|laborat[oó]rio|\bbanco\b|correio|lot[eé]rica/i;
/* Registro de cada montagem (tempos, modelo, tentativas, motivos e correções), para medir: guarda as 40 últimas */
function salvarDiag(d){if(!d||!state.col)return;try{d.total_ms=Date.now()-new Date(d.em).getTime();
  const lista=[...((state.diagnostico&&Array.isArray(state.diagnostico.lista))?state.diagnostico.lista:[]),d].slice(-40);
  state.diagnostico={kind:"diagnostico",lista};state.col.doc("diagnostico").set({kind:"diagnostico",lista}).catch(()=>{})}catch{}}
/* IA sobrecarregada (desde 14/12/2026): no Montar look, tenta de novo depois de 3 s e de 8 s; se ainda falhar,
   monta pelas regras do app e avisa. Os testes podem encurtar as esperas */
const ESPERA_SOBRECARGA=[3000,8000];
function esperarOuParar(ms,signal){return new Promise((ok,nao)=>{if(signal&&signal.aborted)return nao({code:"cancelled"});
  const t=setTimeout(ok,ms);if(signal)signal.addEventListener("abort",()=>{clearTimeout(t);nao({code:"cancelled"})},{once:true})})}
/* IA e modelo para o registro, também nas falhas (o detalhe do erro já vem sem a chave) */
const iaRotulo=()=>{try{return String(IA.provedor()+(IA.modelo()?" "+IA.modelo():"")).slice(0,60)}catch{return ""}};
/* Montar look */
let ctl=null;
$("#pararBtn").onclick=()=>ctl?.abort();
$("#montarBtn").onclick=()=>montar();
/* Data dita no pedido ("amanhã", "na sexta"), usada quando o campo Quando ficou em hoje */
function dataDoTexto(t){
  const s=semAcento(t);
  if(/\bhoje\b/.test(s))return "";
  if(/depois de amanha/.test(s))return today(2);
  if(/\bamanha\b/.test(s))return today(1);
  const dias=[["domingo",0],["segunda",1],["terca",2],["quarta",3],["quinta",4],["sexta",5],["sabado",6]];
  for(const [n,w] of dias){
    const re=new RegExp("(\\b(na|no|de|para|pra|nesta|neste|esta|este|proxima|proximo)\\s+"+n+"\\b|\\b"+n+"-feira\\b|\\b"+n+"\\s+que\\s+vem\\b)");
    if(re.test(s)){let off=(w-new Date().getDay()+7)%7;
      /* "próxima sexta" ou "sexta que vem" dito numa sexta é a semana seguinte */
      if(!off&&new RegExp("\\bproxim[ao]\\s+"+n+"\\b|\\b"+n+"(-feira)?\\s+que\\s+vem\\b").test(s))off=7;
      return off?today(off):""}
  }
  return "";
}
/* Peças e tipos recusados no pedido: saem do inventário; um tipo só sai da categoria se houver outra opção nela */
function pecaEhTipo(p,t){const k=semAcento(t).trim();if(k.length<3)return false;return semAcento([p.nome,p.tecido,p.estampa,p.cor].join(" ")).includes(k)}
/* Ajuste (desde 18/12/2026): grupos de peça que a crítica cita, para o app manter o resto do look como estava.
   Antes, a IA podia trocar o look inteiro num pedido como "não gosto de sapato preto com bermuda clara". */
const GRUPOS_AJ=[["cima",/\b(camisa|camiseta|polo|regata|blusa|top|cropped|body|bata|parte de cima)/],
  ["baixo",/\b(calcas?\b|bermuda|short|saia|jeans|legging|parte de baixo|terno)/],
  ["vestido",/\b(vestido|macacao|macaquinho)/],
  ["casaco",/\b(blazer|paleto|casaco|malha|jaqueta|sueter|cardigan|sobretudo|colete|terno)/],
  ["sapato",/\b(sapato|calcado|tenis|mocassim|bota|chinelo|sandalia|sapatilha|scarpin|salto|rasteira|loafer|alpargata)/]];
const grupoAj=p=>!p?null:p.cat==="C"?"cima":["P","B","J"].includes(p.cat)?"baixo":p.cat==="V"?"vestido":p.cat==="K"?"casaco":p.cat==="S"?"sapato":null;
const RE_NAO_GOSTA=/nao gost|nao curt|nao combina|nao fica|nao quero|nada de|evit|odeio|detesto|nunca|\bsem\b/;
/* Grupos citados pelo nome ou pelo código; null quando a crítica pede outro look ou não cita nenhum grupo (aí a IA decide).
   Em "não gosto de X com Y", Y é só o contexto: troca X e Y fica. */
function gruposDaCritica(t){
  const s=semAcento(t);
  if(/\b(tudo|look (todo|inteiro|novo|diferente)|outro look|refaz|recomeca|nada a ver|as duas|os dois|ambos|ambas)\b/.test(s))return null;
  const de=(txt,orig)=>{const g=new Set();GRUPOS_AJ.forEach(([k,re])=>{if(re.test(txt))g.add(k)});
    codigosNoTexto(orig).forEach(c=>{const k=grupoAj(byCode(c));if(k)g.add(k)});return g};
  let g=de(s,t);const i=s.search(/\bcom\b/);
  if(i>0&&RE_NAO_GOSTA.test(s.slice(0,i))){const antes=de(s.slice(0,i),String(t).slice(0,i));if(antes.size)g=antes}
  return g.size?g:null;
}
/* Cor recusada junto com o tipo da peça ("não gosto de sapato preto", "sem camisa branca"): vale para o pedido todo */
const CORES_AJ=["preto","branco","marrom","bege","cinza","azul","marinho","vermelho","verde","amarelo","rosa","roxo","lilas","laranja","vinho","bordo","caramelo","caqui","nude","dourado","prateado","creme","grafite","chumbo","mostarda","terracota","coral","salmao","turquesa","oliva","off-white"];
const reCorAj=c=>new RegExp("\\b"+(/[oa]$/.test(c)?c.slice(0,-1)+"(o|a|os|as)":c+"(s|es)?")+"\\b");
const corDaPalavra=w=>CORES_AJ.find(c=>reCorAj(c).test(w))||"";
function coresDaCritica(t){
  const s=semAcento(t),out=[],re=new RegExp(RE_NAO_GOSTA.source,"g");let m;
  while((m=re.exec(s))){
    const trecho=s.slice(m.index+m[0].length).split(/[,.;!?]|\b(?:com|mas|prefiro|quero|coloca|poe|pode ser|melhor)\b/)[0];
    const pal=trecho.split(/[^a-z0-9-]+/).filter(Boolean);
    pal.forEach((w,i)=>{const g=(GRUPOS_AJ.find(([,r])=>r.test(w))||[])[0];if(!g)return;
      const cor=pal.slice(i+1,i+4).filter(x=>!/^(de|da|do|cor)$/.test(x)).slice(0,1).map(corDaPalavra)[0];
      if(cor&&!out.some(x=>x.g===g&&x.cor===cor))out.push({g,cor})});
  }
  return out;
}
const pecaTemCor=(p,cor)=>reCorAj(cor).test(semAcento(p.cor));
function aplicarCores(lista,cores,avisos,reserva){
  let out=lista;
  cores.forEach(({g,cor})=>{const tem=p=>grupoAj(p)===g&&pecaTemCor(p,cor);
    if(!out.some(tem))return;
    if(!out.some(p=>grupoAj(p)===g&&!tem(p))&&reserva){const ja=new Set(out.map(p=>p.code));
      out=[...out,...reserva.filter(p=>grupoAj(p)===g&&!tem(p)&&!ja.has(p.code)).slice(0,3)]}
    if(out.some(p=>grupoAj(p)===g&&!tem(p)))out=out.filter(p=>!tem(p));
    else if(avisos)avisos.push("Pediste para evitar "+NOME_GRUPO_AJ[g]+" "+cor+", mas não sobrou outra opção disponível.")});
  return out;
}
const NOME_GRUPO_AJ={cima:"parte de cima",baixo:"parte de baixo",vestido:"vestido",casaco:"casaco",sapato:"sapato"};
/* Depois do ajuste: os grupos que a crítica não citou voltam a ser os do look anterior (se as peças ainda podem entrar).
   O casaco pode entrar ou sair (frio, calor, blazer do trabalho); só não é trocado por outro. */
function manterNaoCitadas(novo,ant,alvo,ok){
  const gk=c=>grupoAj(byCode(c)),de=(l,k)=>l.filter(c=>gk(c)===k),temV=l=>l.some(c=>gk(c)==="vestido");
  const corpo=["cima","baixo","vestido"],voltou=[];let out=[...novo];
  const volta=ks=>{const a=ant.filter(c=>ks.includes(gk(c)));if(!a.every(ok))return;
    const n=out.filter(c=>ks.includes(gk(c)));if(n.slice().sort().join()===a.slice().sort().join())return;
    out=[...out.filter(c=>!ks.includes(gk(c))),...a];voltou.push(...a)};
  if(temV(ant)!==temV(out)){if(!corpo.some(k=>alvo.has(k)))volta(corpo)}
  else corpo.forEach(k=>{if(!alvo.has(k))volta([k])});
  if(!alvo.has("sapato")&&de(ant,"sapato").length)volta(["sapato"]);
  if(!alvo.has("casaco")&&de(ant,"casaco").length&&de(out,"casaco").length)volta(["casaco"]);
  return {pecas:uniq(out),voltou};
}
function aplicarRecusas(lista,rec,tipos,avisos){
  let out=lista.filter(p=>!rec.has(p.code));
  tipos.forEach(t=>{
    const cats=[...new Set(out.filter(p=>pecaEhTipo(p,t)).map(p=>p.cat))];
    cats.forEach(cat=>{
      if(out.some(p=>p.cat===cat&&!pecaEhTipo(p,t)))out=out.filter(p=>p.cat!==cat||!pecaEhTipo(p,t));
      else if(avisos)avisos.push("Pediste para evitar “"+t+"”, mas não sobrou outra opção em "+(CATS[cat]||CAT_TODAS[cat]).toLowerCase()+".");
    });
  });
  return out;
}
/* Uma montagem por vez: o botão fica desligado desde a consulta da previsão e da agenda até o fim */
async function montar(critica,opts){
  if(state.emMontagem)return;state.emMontagem=true;$("#montarBtn").disabled=true;
  try{return await montarLook(critica,opts)}finally{state.emMontagem=false;$("#montarBtn").disabled=false}
}
/* Pedido em branco: look do dia a dia, como diz a Ajuda (até 17/12/2026 virava "dia de trabalho", com blazer, gravata e só peças do trabalho) */
const PEDIDO_VAZIO="dia a dia";
async function montarLook(critica,opts){
  const st=$("#lookStatus"),out=$("#lookOut");const lookAnterior=state.current;limitesQuando();
  const t0=Date.now();let diag=null;
  /* Com chave da API, o assessor (IA) monta; sem chave, ou se a pessoa pediu, as regras do próprio app */
  const usarIA=IA.ativa()&&!(opts&&opts.regras);
  /* novo: Montar outro (com ou sem texto no campo de ajuste); sem novo, o texto é um ajuste do look atual */
  const novo=!!(opts&&opts.novo);if(critica!=null)critica=String(critica).trim().slice(0,500)||undefined;
  const avisos=[];
  if(!critica){const q=$("#quando");const d=dataDoTexto($("#ocasiao").value);
    if(d&&(q.value||today())===today()&&d!==today()&&d<=today(15)){q.value=d}}
  const vg=state.viagem&&state.viagem.ativa?state.viagem:null;
  let disp=state.pieces.filter(p=>vg?(vg.pecas||[]).includes(p.code):!p.indisponivel);
  /* Regra: traje para o trabalho sempre com blazer ou paletó, em expediente comum ou evento.
     Só não vale no modo viagem ou se o pedido ou o ajuste disser "sem blazer". */
  const blz=ehBlazer;
  const semBlz=RE_SEM_BLZ.test(($("#ocasiao").value||"")+" "+(critica||""));
  /* No modo viagem, as regras do trabalho valem quando a viagem é a trabalho */
  const vgTrab=!!vg&&(vg.tipo==="trab"||vg.tipo==="trab_reun");
  const trabBlz=!fem()&&(!vg||vgTrab)&&!semBlz&&ehTrabalho($("#ocasiao").value.trim()||PEDIDO_VAZIO);
  /* Peças fora (lavanderia, sem passar) valem para a data do look, não para o dia de hoje */
  const foraHoje=state.foraHoje&&state.foraHoje.data===($("#quando").value||today())?(state.foraHoje.pecas||[]):[];
  disp=disp.filter(p=>!foraHoje.includes(p.code));
  /* Pedido de trabalho (fora do modo viagem): só vão para o assessor as peças marcadas para o trabalho,
     mais cintos, relógios e óculos, que não precisam de marcação. Sem nenhuma peça marcada, a regra não se aplica. */
  const trabTrib=(!vg||vgTrab)&&ehTrabalho($("#ocasiao").value.trim()||PEDIDO_VAZIO)&&disp.some(p=>p.tribunal);
  const okTrib=p=>!trabTrib||!!p.tribunal||livreTrib(p);
  disp=disp.filter(okTrib);
  /* Gravata em todo look de trabalho (mesmo sem terno: vai junto para reunião de última hora) */
  const trabGrav=!fem()&&(!vg||vgTrab)&&ehTrabalho($("#ocasiao").value.trim()||PEDIDO_VAZIO);
  /* Descanso das peças (fora do modo viagem): camisas 10 dias e gravatas 7 (contando o próprio dia); calças, bermudas, saias, vestidos, casacos e sapatos 4 dias;
     o look principal sugerido nos 2 dias anteriores também descansa (camisas, calças, bermudas, saias, vestidos, casacos e sapatos), mesmo sem registro de uso */
  const quandoBase=$("#quando").value||today();
  /* Peças que voltaram do descanso: o aviso de repetição só aparece se a peça entrar no look (abaixo, depois de montado) */
  const voltas=[];
  if(!vg){
    const janela=n=>{const a=somarDias(quandoBase,-n),b=somarDias(quandoBase,n);return d=>d>=a&&d<=b};
    const em9=janela(9),em6=janela(6),em3=janela(3),uCam=new Set(),uGrav=new Set(),uPeca=new Set(),ultimo={};
    const usoReal={};
    state.looks.forEach(l=>usosDe(l).forEach(dt=>(l.pecas||[]).forEach(c=>{if(em9(dt))uCam.add(c);if(em6(dt))uGrav.add(c);if(em3(dt))uPeca.add(c);if(dt<=quandoBase&&(!ultimo[c]||dt>ultimo[c]))ultimo[c]=usoReal[c]=dt})));
    const ini2=somarDias(quandoBase,-2),sugP=new Set();
    ((state.sugestoes&&state.sugestoes.lista)||[]).forEach(s=>{const d=s.quando||s.data;if(typeof d==="string"&&d>=ini2&&d<quandoBase&&Array.isArray(s.principal))s.principal.forEach(c=>{if(typeof c!=="string")return;sugP.add(c);if(!ultimo[c]||d>ultimo[c])ultimo[c]=d})});
    const doLook=new Set(critica&&!novo&&lookAnterior?[...((lookAnterior.principal||{}).pecas||[]),...((lookAnterior.alternativa||{}).pecas||[])]:[]);
    const descansa0=p=>{if(doLook.has(p.code))return false;
      if(p.cat==="A")return subOf(p)==="Gravatas"&&uGrav.has(p.code);
      if(p.cat==="C")return uCam.has(p.code)||sugP.has(p.code);
      if(p.cat==="S")return uPeca.has(p.code)||sugP.has(p.code);/* sapatos de trabalho também descansam, e o sugerido também (desde 17/12/2026) */
      if(["P","B","K","J","V"].includes(p.cat))return uPeca.has(p.code)||sugP.has(p.code);
      return false};
    const blzLivre=disp.some(p=>blz(p)&&!descansa0(p));
    const gravLivre=disp.some(p=>ehGravata(p)&&!descansa0(p));
    const descansa=p=>descansa0(p)&&!(trabBlz&&blz(p)&&!blzLivre)&&!(trabGrav&&ehGravata(p)&&!gravLivre);
    /* Cada uso especial (academia, praia, jogo… em Configurações) conta à parte do geral: se todas as peças do grupo descansam, volta a parada há mais tempo, com aviso */
    const usoDe=p=>{if(ehDiaADia(p))return "g";const e=usosEsp(p);return e.length?"u:"+e[0].nome:"g"};
    ["C","V","J","P","B","S","K","L","A"].forEach(cat=>{
      const grupos={};disp.filter(p=>p.cat===cat).forEach(p=>{const u=usoDe(p);(grupos[u]=grupos[u]||[]).push(p)});
      Object.values(grupos).forEach(gr=>{
        const cans=gr.filter(descansa);if(!cans.length)return;
        let sai=cans;
        if(cans.length===gr.length&&!["K","A","L"].includes(cat)){
          const volta=cans.slice().sort((a,b)=>(ultimo[a.code]||"0000").localeCompare(ultimo[b.code]||"0000")||a.code.localeCompare(b.code))[0];
          sai=cans.filter(p=>p!==volta);
          voltas.push({code:volta.code,cat,dt:ultimo[volta.code]||"",usada:!!ultimo[volta.code]&&usoReal[volta.code]===ultimo[volta.code]});
        }
        const s=new Set(sai.map(p=>p.code));disp=disp.filter(p=>!s.has(p.code));
      });
    });
  }
  if(disp.length<3){st.classList.remove("hidden");st.textContent=fem()?"Cadastre pelo menos uma blusa e uma calça ou saia (ou um vestido) e um sapato na aba Peças.":"Cadastre pelo menos uma camisa, uma calça e um sapato na aba Peças.";return}
  const ocasiao=$("#ocasiao").value.trim()||PEDIDO_VAZIO;const temp=$("#temp").value;const tempo=$("#chuva").value;
  const quando=$("#quando").value||today();const ondeO=ondeDoLook(ocasiao),local=ondeO.local;
  /* Reunião, sessão ou evento no dia: marcado pela pessoa (no lugar da agenda) */
  const evento=!!$("#evento").checked||(!vg&&FORMAL.test(ocasiao)&&ehTrabalho(ocasiao)&&!/expediente/i.test(ocasiao));
  let previsao="",prevErro="",agenda=null;
  const tarefas=[];let consPrev=false,consAg=false;
  if(!temp&&!local)prevErro="Preencha a cidade em Meu estilo para usar a previsão do tempo.";
  if(!temp&&local){
    if(critica&&state.current&&state.current.previsao&&state.current.quando===quando&&state.current.local===local)previsao=state.current.previsao;
    else{const pc=preCache["prev|"+local+"|"+quando];consPrev=!pc;tarefas.push((async()=>{try{
      previsao=await preBusca("prev|"+local+"|"+quando,()=>previsaoCompleta(local,quando));
    }catch(e){prevErro=(e&&e.msg)||"Não consegui a previsão agora."}})())}
  }
  /* Dia de trabalho: com ou sem reunião, sessão ou evento (marcação da pessoa) */
  if(ehTrabalho(ocasiao)||evento)agenda={evento,dia:quando};
  if(tarefas.length){const oq=[consPrev?"a previsão do tempo":"",consAg?"":""].filter(Boolean).join(" e ");
    st.classList.remove("hidden");st.textContent=oq?"Consultando "+oq+"…":"Preparando…";await Promise.all(tarefas)}
  const msConsultas=Date.now()-t0;
  const agendaTxt=!agenda?"":fem()?(agenda.evento
    ?"DIA DE REUNIÃO, SESSÃO OU EVENTO (marcado por ela): o look principal e a alternativa devem ser mais formais e elegantes (alfaiataria, conjunto, vestido ou saia midi com blazer), com sapato, bolsa e acessórios à altura, sem exagero.\n"
    :"Ela não marcou reunião, sessão ou evento neste dia: é expediente comum, salvo se o pedido disser outra coisa.\n"):agenda.evento
    ?"DIA DE REUNIÃO, SESSÃO OU EVENTO (marcado por ele): é dia de terno. O look principal e a alternativa devem ser terno completo (paletó e calça que formam terno, entre as peças de trabalho), com camisa social e gravata.\n"
    :"Ele não marcou reunião, sessão ou evento neste dia: é expediente comum, salvo se o pedido disser outra coisa.\n";
  /* Só as peças pertinentes ao pedido (fora do modo viagem): as de usos especiais (academia, praia, jogo…) só quando o pedido cita o uso; peças de inverno fora dos dias quentes e de verão fora dos dias frios; com máxima a partir de CALOR_SEM_CASACO (25 °C), nenhum casaco, jaqueta ou malha, só o blazer exigido no trabalho */
  const usosPedido=(state.usos||[]).filter(u=>citaUso(ocasiao,u));
  let calorSemCalca=false;
  if(!vg){
    const pertinente=p=>{if(ehDiaADia(p))return true;const e=usosEsp(p);if(!e.length)return true;return e.some(u=>usosPedido.includes(u))};
    let maxT=temp?Number(temp):NaN;
    if(isNaN(maxT)){const m=/máxima (-?\d+)/.exec(previsao||"");if(m)maxT=Number(m[1])}
    const climaOk=p=>{if(trabBlz&&blz(p))return true;if(!["C","P","B","K","V","J"].includes(p.cat)||isNaN(maxT))return true;if(p.cat==="K"&&maxT>=CALOR_SEM_CASACO)return false;const e=(p.estacao||"").toLowerCase();if(maxT>=27&&e==="inverno")return false;if(maxT<=15&&e==="verão")return false;return true};
    const filtrado=disp.filter(p=>pertinente(p)&&climaOk(p));
    /* O filtro vale se ainda der um look completo; saia e vestido contam (desde 18/12/2026: antes, guarda-roupa feminino sem calça nem bermuda perdia o filtro inteiro) */
    if(lookCompleto(new Set(filtrado.map(p=>p.cat))))disp=filtrado;
    /* Calor em ocasião casual (desde 16/12/2026): com máxima a partir de CALOR_BERMUDA, fora do trabalho, de evento e de ocasião formal,
       as calças não vão ao pedido se houver bermuda (no feminino: short, bermuda, saia ou vestido). Pedido que cita "calça" mantém as calças */
    if(!isNaN(maxT)&&maxT>=CALOR_BERMUDA&&!ehTrabalho(ocasiao)&&!evento&&!RE_FORMAL_CASUAL.test(semAcento(ocasiao))&&!/\bcalca/.test(semAcento(ocasiao))){
      const alt=disp.filter(p=>fem()?["B","J","V"].includes(p.cat):p.cat==="B");
      if(alt.length&&disp.some(p=>p.cat==="P")){disp=disp.filter(p=>p.cat!=="P");calorSemCalca=true}
    }
  }
  /* Rodízio forçado (fora do modo viagem): peça usada em 3 dias diferentes da semana anterior descansa nesta montagem.
     No Montar outro para o mesmo pedido, as peças de cima, calças, bermudas, saias, vestidos e casacos dos looks anteriores ficam de fora.
     Acessórios não entram na regra e cada grupo fica com pelo menos 2 opções (blazers contam à parte no trabalho). */
  if(!vg){
    const ini=somarDias(quandoBase,-6),dias={};
    const marca=(c,d)=>{(dias[c]=dias[c]||new Set()).add(d)};
    /* Só conta o que ele usou (looks registrados); sugestões não usadas não tiram peças do rodízio (desde 04/12/2026) */
    state.looks.forEach(l=>usosDe(l).forEach(d=>{if(d>=ini&&d<quandoBase)(l.pecas||[]).forEach(c=>marca(c,d))}));
    const pecasDe=l=>l?[...((l.principal||{}).pecas||[]),...((l.alternativa||{}).pecas||[])]:[];
    const manter=new Set(critica&&!novo?pecasDe(lookAnterior):[]);
    const outro=novo&&lookAnterior&&lookAnterior.quando===quandoBase&&semAcento(lookAnterior.ocasiao||"")===semAcento(ocasiao)?new Set(pecasDe(lookAnterior).filter(c=>/^[CPBKJV]/.test(c))):new Set();
    const temTrib=ehTrabalho(ocasiao)&&disp.some(p=>p.tribunal);/* blazers de trabalho contam à parte */
    const conta=p=>!temTrib||p.tribunal;
    const evita=p=>["C","P","B","J","V","K","S"].includes(p.cat)&&!manter.has(p.code)&&(outro.has(p.code)||(dias[p.code]?dias[p.code].size:0)>=3);
    const grupo=p=>p.cat==="K"&&trabBlz&&blz(p)?"blz":p.cat;
    [...new Set(disp.map(grupo))].forEach(g=>{
      if(g==="A"||g==="O")return;
      const doG=disp.filter(p=>grupo(p)===g&&conta(p)),tira=doG.filter(evita);
      if(!tira.length)return;
      /* Se não der para tirar todas, tira primeiro as que apareceram em mais dias */
      const podem=Math.max(0,doG.length-2);if(!podem)return;
      const sai=new Set(tira.sort((a,b)=>(outro.has(b.code)-outro.has(a.code))||((dias[b.code]||{size:0}).size-(dias[a.code]||{size:0}).size)).slice(0,podem).map(p=>p.code));
      disp=disp.filter(p=>!sai.has(p.code));
    });
  }
  /* Memória do pedido: críticas, peças e tipos recusados valem nos ajustes e no Montar outro, até mudar o pedido ou a data */
  const chavePed=semAcento(ocasiao)+"|"+quando;
  if(!state.pedido||state.pedido.chave!==chavePed)state.pedido={kind:"pedido",chave:chavePed,criticas:[],recusadas:[],tipos:[]};
  const ped=state.pedido;
  const semTipoGrav=t=>!(trabGrav&&/gravata/i.test(t));
  const recusadas=new Set(Array.isArray(ped.recusadas)?ped.recusadas:[]),tiposRec=(Array.isArray(ped.tipos)?ped.tipos:[]).filter(semTipoGrav);
  disp=aplicarRecusas(disp,recusadas,tiposRec,avisos);
  /* Cores recusadas por tipo de peça ("não gosto de sapato preto"): desta crítica e das anteriores do mesmo pedido */
  const coresNow=critica?coresDaCritica(critica):[];
  const coresRec=[...(Array.isArray(ped.cores)?ped.cores:[]),...coresNow].filter((x,i,a)=>x&&GRUPOS_AJ.some(([k])=>k===x.g)&&CORES_AJ.includes(x.cor)&&a.findIndex(y=>y.g===x.g&&y.cor===x.cor)===i);
  /* Ajuste: vale para o look que ele está vendo (até 18/12/2026, a tela voltava sempre para o principal) */
  const ajuste=!!(critica&&!novo&&lookAnterior&&lookAnterior.principal);
  const lookAlvo=ajuste&&state.lookVer==="alternativa"&&((lookAnterior.alternativa||{}).pecas||[]).length?"alternativa":"principal";
  const gruposAlvo=ajuste?gruposDaCritica(critica):null;
  /* Rodízio obrigatório (fora do modo viagem, desde 17/12/2026): em cada grupo com 5 opções ou mais, só vai ao pedido a metade
     há mais tempo sem aparecer (no mínimo 4, para a IA ainda ter como combinar cores), com IA ou por regras. Vale o último uso registrado; a peça nunca registrada vale pela
     última vez em que foi sugerida no look principal, para o rodízio andar mesmo sem "Usei hoje". Ficam sempre: as peças do look
     em ajuste, as citadas pelo código no pedido ou no ajuste e as que formam terno ou conjunto. */
  let foraRodizio=0;
  if(!vg){
    const ultUso={},ultSug={};
    state.looks.forEach(l=>usosDe(l).forEach(dt=>{if(dt<=quandoBase)(l.pecas||[]).forEach(c=>{if(!ultUso[c]||dt>ultUso[c])ultUso[c]=dt})}));
    ((state.sugestoes&&state.sugestoes.lista)||[]).forEach(s=>{const d=s.quando||s.data;
      if(typeof d==="string"&&Array.isArray(s.principal))s.principal.forEach(c=>{if(typeof c==="string"&&(!ultSug[c]||d>ultSug[c]))ultSug[c]=d})});
    const fixas=new Set([...codigosNoTexto(ocasiao+" "+(critica||"")),...(critica&&!novo&&lookAnterior?[...((lookAnterior.principal||{}).pecas||[]),...((lookAnterior.alternativa||{}).pecas||[])]:[])]);
    const fixa=p=>fixas.has(p.code)||!!p.terno;
    /* Nunca usada antes de usada; entre as nunca usadas, a sugerida há mais tempo (ou nunca) primeiro; empate sorteado */
    const chave=p=>ultUso[p.code]?"1"+ultUso[p.code]:"0"+(ultSug[p.code]||"0000");
    const grupoR=p=>{if(p.cat==="A")return ehGravata(p)?"grav":null;if(!["C","P","B","J","V","K","S"].includes(p.cat))return null;
      const u=ehDiaADia(p)?"g":(usosEsp(p)[0]||{nome:"g"}).nome;return (p.cat==="K"&&blz(p)?"blz":p.cat)+"|"+u};
    const grupos={};disp.forEach(p=>{const g=grupoR(p);if(g)(grupos[g]=grupos[g]||[]).push(p)});
    const sai=new Set();
    Object.values(grupos).forEach(gr=>{
      const tira=gr.length-Math.max(4,Math.ceil(gr.length/2));if(tira<=0)return;
      gr.filter(p=>!fixa(p)).map(p=>({p,k:chave(p),r:Math.random()})).sort((a,b)=>b.k.localeCompare(a.k)||a.r-b.r).slice(0,tira).forEach(x=>sai.add(x.p.code));
    });
    if(sai.size){disp=disp.filter(p=>!sai.has(p.code));foraRodizio=sai.size}
  }
  /* Cores recusadas: se todas as opções que sobraram do grupo têm a cor, voltam as de outra cor que estavam fora por descanso ou rodízio */
  if(coresRec.length){const base=state.pieces.filter(p=>(vg?(vg.pecas||[]).includes(p.code):!p.indisponivel)&&!foraHoje.includes(p.code)&&okTrib(p));
    disp=aplicarCores(disp,coresRec,avisos,aplicarRecusas(base,recusadas,tiposRec,null))}
  const lim=today(-13);
  /* Só os códigos que ainda podem entrar: código fora do inventário no pedido leva a IA a copiá-lo (desde 04/12/2026) */
  const noInv=new Set(disp.map(p=>p.code));
  const usados=state.looks.flatMap(l=>{const cs=(l.pecas||[]).filter(c=>noInv.has(c)&&!/^A/.test(c));return cs.length>=2?usosDe(l).filter(dt=>dt>=lim).map(dt=>dt+": "+cs.join(", ")):[]}).sort();
  /* Variedade: peças já sugeridas para a mesma data (sem uso registrado não contam para outros dias) e rodízio das que não aparecem há mais tempo */
  const sugs=((state.sugestoes&&state.sugestoes.lista)||[]);
  const sugRecentes=[...new Set(sugs.filter(s=>(s.quando||s.data)===quandoBase).flatMap(s=>s.pecas||[]))].filter(c=>disp.some(p=>p.code===c)&&!/^A/.test(c));
  const visto={};
  state.looks.forEach(l=>{const us=usosDe(l);const d=us[us.length-1]||(l.criadoEm||"").slice(0,10);(l.pecas||[]).forEach(c=>{if(d&&(!visto[c]||d>visto[c]))visto[c]=d})});
  /* Rodízio por categoria: até 7 peças esquecidas de cada tipo (empate entre nunca usadas é sorteado) */
  const rodizio=["C","V","J","P","B","K","L","O"].flatMap(cat=>disp.filter(p=>p.cat===cat&&!sugRecentes.includes(p.code)).map(p=>({p,r:Math.random()})).sort((a,b)=>(visto[a.p.code]||"0000").localeCompare(visto[b.p.code]||"0000")||a.r-b.r).slice(0,7).map(x=>x.p.code));
  const pf=state.perfil;
  /* Inventário enxuto (desde 04/12/2026): sem "lisa" e "todas", detalhe com limite e a marca de trabalho só quando ainda faz diferença */
  const ehTrab=ehTrabalho(ocasiao);
  const inv=disp.map(p=>invLineCurta(p,ehTrab&&!trabTrib)).join("\n");
  /* Outras peças do guarda-roupa (desde 18/12/2026): as que ficaram fora deste look (descanso, rodízio, clima, ocasião, indisponíveis)
     vão só como tipo e cor, sem código, para a IA não apontar como lacuna o que a pessoa já tem */
  const noDisp=new Set(disp.map(p=>p.code));
  const outras=uniq(state.pieces.filter(p=>!noDisp.has(p.code)&&p.cat!=="A"||(!noDisp.has(p.code)&&ehGravata(p))).map(p=>[p.nome,p.cor].map(x=>String(x||"").trim()).filter(Boolean).join(" ").toLowerCase()).filter(Boolean));
  const outrasTxt=outras.length?`
OUTRAS PEÇAS ${fem()?"DELA":"DELE"} (fora deste look por descanso, rodízio, clima, ocasião ou indisponibilidade; não use no look, mas considere antes de apontar uma lacuna: o que está aqui ele já tem):
${outras.join("; ")}
`:"";
  const regraTrib=trabTrib?`Todas as peças do inventário (fora cintos, relógios e óculos) foram marcadas por ele como adequadas ao trabalho, inclusive as de formalidade 3 (como calças chino): varie entre elas e não se limite às mais formais. No expediente comum, calça chino ou social com camisa social e blazer é a base; de vez em quando, sobretudo em dias frios ou em semanas com poucos eventos, o terno completo também pode entrar, para os ternos não ficarem parados (com terno completo, a gravata vai no look). Em sessão, reunião formal ou evento, o terno completo é obrigatório.
`:ehTrab&&disp.some(p=>p.tribunal)?`Peças marcadas com "trabalho: sim" são as que o usuário considera adequadas para trabalhar. Quando a ocasião for no trabalho, use SOMENTE essas peças; nas demais ocasiões, use qualquer peça. Exceção: cintos, relógios e óculos não precisam de marcação e podem ser usados em qualquer ocasião. Todas as peças marcadas foram escolhidas por ele como adequadas ao trabalho, inclusive as de formalidade 3 (como calças chino): varie entre elas e não se limite às mais formais. No expediente comum, calça chino ou social com camisa social e blazer é a base; de vez em quando, sobretudo em dias frios ou em semanas com poucos eventos, o terno completo também pode entrar, para os ternos não ficarem parados (com terno completo, a gravata vai no look). Em sessão, reunião formal ou evento, o terno completo é obrigatório.
`:"";
  const regraTribF=fem()&&trabTrib?`Peças marcadas com "trabalho: sim" são as que ela considera adequadas para trabalhar: na ocasião de trabalho, use SOMENTE essas peças de roupa e sapatos (bolsas e acessórios não precisam de marcação). Varie entre elas e não se limite às mais formais.
`:"";
  if(trabTrib){const falta=[];
    if(!disp.some(p=>p.cat==="C"||p.cat==="V"||(p.cat==="K"&&!blz(p))))falta.push(fem()?"blusas ou vestidos":"camisas");
    if(!disp.some(p=>p.cat==="P"||p.cat==="J"||p.cat==="V"))falta.push(fem()?"calças, saias ou vestidos":"calças");
    if(!disp.some(p=>p.cat==="S"))falta.push("sapatos");
    if(falta.length)avisos.push("Entre as peças marcadas para o trabalho e disponíveis hoje, faltam "+(falta.length>1?falta.slice(0,-1).join(", ")+" e "+falta[falta.length-1]:falta[0])+". O look veio só com peças de trabalho; marque mais peças ou libere alguma que esteja fora.")}
  const exigeBlz=trabBlz&&disp.some(blz);
  if(trabBlz&&!exigeBlz)avisos.push("Nenhum blazer disponível para o trabalho (todos fora ou indisponíveis). O look veio sem blazer.");
  const regraBlazer=exigeBlz?`REGRA FIXA DELE: todo traje para o trabalho leva blazer, no expediente comum ou em evento, inclusive em dia quente. O look principal e a alternativa precisam ter um blazer ou um paletó de terno (categoria K: ${disp.filter(blz).map(p=>p.code).join(", ")}). Em dia quente, escolha o blazer mais leve.
`:"";
  const gravsDisp=disp.filter(ehGravata),exigeGrav=trabGrav&&gravsDisp.length>0;
  if(trabGrav&&!exigeGrav)avisos.push("Nenhuma gravata disponível para o trabalho (marque gravatas para o trabalho ou libere alguma). O look veio sem gravata para levar junto.");
  const regraGrav=exigeGrav?`REGRA FIXA DELE: todo look para o trabalho leva UMA gravata (categoria A: ${gravsDisp.map(p=>p.code).join(", ")}), no principal e na alternativa, mesmo fora de dia de terno: se ele não for usá-la, ela vai junto para uma reunião de última hora. Escolha a gravata que combine com a camisa e o blazer do look. Sem terno completo, diga no porque que a gravata é para levar junto. Se ele pedir "sem gravata", entenda que não vai usá-la no corpo: continue com a gravata em "pecas", para levar junto, e não a registre em "recusadas" nem "gravata" em "tipos_recusados".
`:"";
  const prev=state.current;
  const crit=critica&&(prev||novo)?(novo?`
${prev?"LOOKS ANTERIORES (não repita estas combinações; as peças que já saíram do inventário não aparecem aqui):\nPrincipal: "+(prev.principal.pecas.filter(c=>noInv.has(c)).join(", ")||"-")+"\nAlternativa: "+(prev.alternativa.pecas.filter(c=>noInv.has(c)).join(", ")||"-")+"\n":""}PEDIDO DO USUÁRIO PARA ESTE NOVO LOOK (trate como crítica aos anteriores): ${critica}
Monte dois looks NOVOS, diferentes dos anteriores, seguindo esse pedido. `:`
LOOK ANTERIOR
Principal: ${prev.principal.pecas.filter(c=>noInv.has(c)).join(", ")||"-"}
Alternativa: ${prev.alternativa.pecas.filter(c=>noInv.has(c)).join(", ")||"-"}
Ele está vendo o look ${lookAlvo==="alternativa"?"ALTERNATIVO":"PRINCIPAL"}: a crítica é sobre esse look.
CRÍTICA DO USUÁRIO: ${critica}
Isto é um AJUSTE, não um look novo: parta dos looks anteriores, mantenha todas as peças que a crítica não mencionou e troque ou acrescente só o que ela pedir. No outro look, troque só se a mesma crítica valer para ele (ex.: a mesma combinação que ele não gosta). Em "não gosto de X com Y", troque X e mantenha Y; Y não vai em "recusadas" nem em "tipos_recusados". Se a crítica recusar uma cor (ex.: "sapato preto"), a peça nova não pode ter essa cor. Só monte um look diferente se a crítica pedir isso explicitamente. `)+`Se a crítica disser que uma peça está indisponível por agora (lavanderia, suja, sem passar, emprestada, molhada), apenas troque essa peça por outra equivalente do inventário, liste o código dela em "indisponiveis" e NÃO registre isso em "correcoes" nem em "aprendizado": é uma situação temporária, não uma característica da peça. Se ela corrigir um dado de uma peça (cor, formalidade, estação) ou revelar uma característica dela (ex.: esquenta muito, está justa), registre em "correcoes". Se revelar um gosto, uma regra ou uma preferência dele que pode valer em outros looks (ex.: "não gosto de X com Y", "prefiro…", "nunca…", "muito formal para…", "essa cor não combina com…"), resuma em "aprendizado" numa frase curta e geral, sem códigos de peça quando der; só deixe vazio se a crítica tratar apenas deste look (ex.: "troca a C39") ou se o perfil já disser isso.
`:"";
  const hist=(ped.criticas||[]).length||recusadas.size||tiposRec.length||coresRec.length?`
PEDIDOS ANTERIORES DELE PARA ESTE LOOK (todos continuam valendo; se conflitarem, vale o mais recente)
${(ped.criticas||[]).map((c,i)=>(i+1)+". "+c).join("\n")||"-"}
Peças que ele recusou (já retiradas do inventário; nunca use): ${[...recusadas].join(", ")||"nenhuma"}
Tipos de peça que ele recusou (nunca use peças desse tipo): ${tiposRec.join(", ")||"nenhum"}
${coresRec.length?"Cores que ele recusou neste pedido (peças assim já saíram do inventário): "+coresRec.map(x=>NOME_GRUPO_AJ[x.g]+" "+x.cor).join(", ")+"\n":""}`:"";
  const prompt=`Você é o assessor de moda pessoal de um homem. Monte DOIS looks completos usando SOMENTE as peças do inventário abaixo, citadas pelo código: o principal e uma alternativa. A alternativa é obrigatória e deve ser outra combinação para a mesma ocasião (troque pelo menos a parte de cima ou a calça); só repita peças do principal quando não houver outra opção no inventário.

${perfilTxt()}

PEDIDO
Ocasião: ${ocasiao}
${vg?"Ele está em viagem ("+vg.destino+") e só tem consigo as peças do inventário abaixo.\n":""}Quando: ${nomeDia(quando)}, em ${local}
Clima: ${temp?temp+" °C":(previsao||"não informado")}${tempo?"; tempo informado por ele: "+tempo:""}
${agendaTxt}
LOOKS USADOS NOS ÚLTIMOS DIAS (evite repetir as mesmas combinações):
${usados.join("\n")||"nenhum"}

VARIEDADE (ele pediu para variar mais)
Peças já sugeridas para esta mesma data (evite-as; use alternativas equivalentes sempre que houver): ${sugRecentes.join(", ")||"nenhuma"}
Peças há mais tempo sem aparecer em looks (prefira-as quando combinarem com a ocasião): ${rodizio.join(", ")||"-"}

INVENTÁRIO (código | nome | cor | tecido | estampa | formalidade | estação | detalhe | obs; estampa lisa e estação "todas" não aparecem)
${inv}
${outrasTxt}
${regraBlazer}${regraGrav}${fem()?regraTribF:regraTrib}${regraTerno()}
${regrasLookTxt()}${lacTxt()}
${comoUsarTxt()}
${hist}${crit}
Responda só com JSON neste formato:
{"principal":{"pecas":["K02","C07","P03","A04","S01"],"porque":"como usar, em até duas frases curtas"},"alternativa":{"pecas":["C05","P01","A04","S03"],"porque":"como usar, em até duas frases curtas"},"lacuna":{"item":"","cor":"","tecido":"","motivo":""},"correcoes":[{"code":"C07","cor":"","formalidade":0,"estacao":"","obs":""}],"aprendizado":"","indisponiveis":[],"recusadas":[],"tipos_recusados":[]}
(Sem crítica, deixe "correcoes", "recusadas" e "tipos_recusados" como [] e "aprendizado" vazio. Com crítica: em "recusadas", os códigos das peças que a crítica atual manda tirar ou trocar porque ele não as quer (as indisponíveis vão só em "indisponiveis"); em "tipos_recusados", os tipos de peça que ele recusou, em uma ou duas palavras como aparecem nos nomes do inventário (ex.: "camiseta", "polo", "jeans", "moletom"). Nenhuma peça recusada, nesta crítica ou nas anteriores, pode aparecer no look principal nem na alternativa. Use somente códigos do INVENTÁRIO acima, nunca da lista de looks usados.)`;
  /* Todos os pedidos vão ao modelo padrão desde 16/12/2026; "simples" fica só no registro do diagnóstico */
  const simples=!vg&&!ehTrab&&!critica&&RE_SIMPLES.test(ocasiao);
  const tier0="default";/* modelo rápido desligado em 16/12/2026: seguia pior o perfil e as regras */
  diag={em:new Date().toISOString(),modo:usarIA?"ia":"regras",tipo:ehTrab?"trabalho":simples?"simples":"outro",viagem:!!vg,ajuste:!!critica,novo,pecas:disp.length,rodizio_fora:foraRodizio,caracteres:usarIA?prompt.length:0,consultas_ms:msConsultas,tentativas:[],motivos:[],correcoes:[]};
  /* Montagem por regras: mesmas peças filtradas acima, clima tirado da previsão ou do que foi informado */
  const numDe=(re,t)=>{const m=re.exec(t||"");return m?Number(m[1]):null};
  const climaR={maxT:temp?Number(temp):numDe(/máxima (-?\d+)/,previsao),minT:temp?Number(temp):numDe(/mínima (-?\d+)/,previsao),
    chuva:tempo==="Chuva"?80:numDe(/chance de chuva de (\d+)%/,previsao)};
  climaR.sol=tempo==="Sol"||(!tempo&&/sol|c[ée]u limpo/i.test(String(previsao).split("\n")[0])&&(climaR.chuva==null||climaR.chuva<40));
  const porRegras=tent=>Regras.montarLook({disp,todas:state.pieces,ocasiao,critica,anterior:lookAnterior,trab:ehTrab||vgTrab,terno:evento,
    exigeBlz,exigeGrav,semBlz,...climaR,visto,hoje:quandoBase,sugRecentes,
    manter:new Set(critica&&!novo&&lookAnterior?[...((lookAnterior.principal||{}).pecas||[])]:[]),
    evitar:novo&&lookAnterior?[...((lookAnterior.principal||{}).pecas||[]),...((lookAnterior.alternativa||{}).pecas||[])]:[],
    usoAlvo:p=>usosEsp(p).some(u=>usosPedido.includes(u)),usoPraiaTreino:usosPedido.length>0,seed:Date.now()+tent});
  ctl=new AbortController();$("#montarBtn").disabled=true;$("#pararBtn").classList.toggle("hidden",!usarIA);
  st.classList.remove("hidden");st.textContent=!usarIA?"Montando o look pelas regras do app…":"Montando o look… costuma levar de 10 a 40 segundos.";out.innerHTML="";
  try{
    state.montando=true;
    const arr=x=>Array.isArray(x)?x:[];
    const codOk=c=>typeof c==="string"&&!!byCode(c);
    let r,res,recNow=[],tiposNow=[],ruins=[],extra="",altOk=false,blzOk=false,gravOk=false,okSetUlt=new Set();
    const temBlz=c=>{const p=byCode(c);return !!p&&blz(p)};
    /* A alternativa vale se tiver parte de cima, calça ou bermuda e sapato e não for igual ao principal */
    const altValida=x=>{const a=x.alternativa.pecas,cats=new Set(a.map(c=>c[0]));
      return lookCompleto(cats)&&a.slice().sort().join()!==x.principal.pecas.slice().sort().join()};
    /* Troca equivalente: peça que não podia entrar (recusada, em descanso, fora do trabalho) e deixou o look sem a parte dela
       é trocada por outra da mesma categoria, de formalidade mais próxima e há mais tempo sem uso (desde 04/12/2026) */
    const trocar=(l,outro,tirados,okSet,onde)=>{
      tirados.forEach(c=>{const p=byCode(c);if(!p||!["C","P","B","J","V","S"].includes(p.cat))return;
        const cats=new Set(l.pecas.map(x=>x[0]));
        const falta=p.cat==="C"?!cats.has("C")&&!cats.has("O")&&!cats.has("V"):p.cat==="S"?!cats.has("S"):p.cat==="V"?!cats.has("V")&&!(cats.has("C")&&["P","B","J"].some(k=>cats.has(k))):!cats.has("P")&&!cats.has("B")&&!cats.has("J")&&!cats.has("V");
        if(!falta)return;
        const usados=new Set([...l.pecas,...outro.pecas]);
        const cand=disp.filter(q=>q.cat===p.cat&&okSet.has(q.code)&&!usados.has(q.code)&&!(q.cat==="P"&&q.terno&&!q.ternoSep&&!l.pecas.includes(q.terno)))
          .sort((a,b)=>Math.abs((a.formalidade||3)-(p.formalidade||3))-Math.abs((b.formalidade||3)-(p.formalidade||3))||(visto[a.code]||"0000").localeCompare(visto[b.code]||"0000"));
        if(!cand.length)return;
        l.pecas.push(cand[0].code);diag.correcoes.push("troca "+c+">"+cand[0].code)});
    };
    let sobrecargas=0,viaRegras=false;
    for(let tent=0;tent<2;tent++){
      const tier=tent?"default":tier0,ti=Date.now(),comIA=usarIA&&!viaRegras;
      try{r=comIA?await jsonDoAssessor(prompt+extra+FIM_JSON,{signal:ctl.signal,modelTier:tier},"principal"):porRegras(tent);diag.tentativas.push({modelo:comIA?tier:"regras",...(comIA?{ia:IA.provedor()+" "+IA.ultimoModelo()}:{}),ms:Date.now()-ti,ok:true})}
      catch(e){diag.tentativas.push({modelo:comIA?tier:"regras",...(comIA?{ia:iaRotulo()}:{}),ms:Date.now()-ti,ok:false,erro:String((e&&e.code)||"erro").slice(0,30),...(e&&e.detalhe?{detalhe:String(e.detalhe).slice(0,120)}:{})});
        /* IA sobrecarregada: espera e tenta de novo (3 s, depois 8 s); se continuar, monta pelas regras e avisa */
        if(comIA&&e&&e.code==="overloaded"){
          /* Se a IA reserva já foi tentada nesta volta, não repete: vai direto para as regras */
          if(sobrecargas<ESPERA_SOBRECARGA.length&&!e.reservaTentada){const ms=ESPERA_SOBRECARGA[sobrecargas++];diag.motivos.push("sobrecarga");
            st.textContent="O serviço de IA está sobrecarregado. Tentando de novo em "+Math.max(1,Math.round(ms/1000))+" s…";
            await esperarOuParar(ms,ctl.signal);st.textContent="Montando o look… tentando de novo.";tent--;continue}
          viaRegras=true;diag.modo="ia>regras";diag.motivos.push("sobrecarga: regras");$("#pararBtn").classList.add("hidden");
          avisos.push((e.reservaTentada?"A IA principal e a IA reserva não responderam agora":"A IA está sobrecarregada agora (tentei "+(sobrecargas+1)+" vezes)")+": este look foi montado pelas regras do app. Para tentar de novo com a IA, toque em Outro daqui a pouco.");
          st.textContent="Montando o look pelas regras do app…";tent--;continue}
        /* Resposta fora do formato na primeira vez: pede de novo uma vez, no modelo padrão */
        if(e&&e.code==="invalid_json"&&!tent){diag.motivos.push("formato");state.ultimaResposta="";
          extra="\n\nATENÇÃO: a resposta anterior não veio como um único objeto JSON válido. Responda só com o objeto JSON, no formato pedido, sem nenhum texto fora dele.";continue}
        throw e}
      const indNow=arr(r.indisponiveis).filter(codOk);
      recNow=critica?arr(r.recusadas).filter(codOk):[];
      tiposNow=critica?arr(r.tipos_recusados).map(t=>String(t||"").trim()).filter(t=>t.length>=3&&t.length<=30&&semTipoGrav(t)).slice(0,5):[];
      const okSet=new Set(aplicarRecusas(disp,new Set([...recusadas,...recNow,...indNow]),uniq([...tiposRec,...tiposNow]),null).map(p=>p.code));
      ruins=[];okSetUlt=okSet;
      const clean=l=>{const fora=[];const pecas=uniq(arr(l&&l.pecas).filter(codOk)).filter(c=>{if(okSet.has(c))return true;ruins.push(c);fora.push(c);return false});return {pecas,porque:String((l&&l.porque)||""),fora}};
      const pr=clean(r.principal),al=clean(r.alternativa);
      trocar(pr,al,pr.fora,okSet,"no look principal");trocar(al,pr,al.fora,okSet,"na alternativa");
      res={principal:{pecas:pr.pecas,porque:pr.porque},alternativa:{pecas:al.pecas,porque:al.porque},lacuna:normLacuna(r.lacuna)};res.falta=textoLacuna(res.lacuna);
      if(ruins.length)diag.motivos.push("pecas fora: "+uniq(ruins).join(","));
      /* Só pede de novo se o principal continuar sem parte de cima, calça ou bermuda e sapato; o resto o app corrige abaixo */
      const pc=new Set(res.principal.pecas.map(c=>c[0]));
      const prinOk=lookCompleto(pc);
      if(prinOk)break;
      diag.motivos.push("principal incompleto");
      extra=fem()?"\n\nATENÇÃO: o look principal veio incompleto. Ele precisa de vestido (ou macacão), ou de parte de cima com calça, saia, short ou bermuda, e de sapato.":"\n\nATENÇÃO: o look principal veio incompleto. Ele precisa de parte de cima (camisa, camiseta ou casaco), calça ou bermuda e sapato."
        +(ruins.length?`\n\nATENÇÃO: a resposta anterior usou peças que não podem entrar (${uniq(ruins).join(", ")}): recusadas por ele, indisponíveis, em descanso ou fora do inventário. Refaça usando só o inventário acima, sem elas.`:"");
    }
    /* Ajuste que cita só alguns tipos de peça: o resto de cada look volta a ser o de antes (desde 18/12/2026) */
    if(ajuste&&gruposAlvo)["principal","alternativa"].forEach(k=>{
      const ant=((lookAnterior[k]||{}).pecas||[]).filter(c=>byCode(c));if(!ant.length||!res[k].pecas.length)return;
      const m=manterNaoCitadas(res[k].pecas,ant,gruposAlvo,c=>okSetUlt.has(c));
      if(m.voltou.length){res[k].pecas=m.pecas;diag.correcoes.push("mantem "+k+" "+m.voltou.join(","))}});
    altOk=altValida(res);
    /* Blazer que faltou no trabalho: o app inclui um (o paletó da calça de terno do look, o blazer do outro look ou o mais parado), com aviso */
    if(exigeBlz){
      const livresB=disp.filter(p=>blz(p)&&okSetUlt.has(p.code));
      [["principal","no look principal"],["alternativa","na alternativa"]].forEach(([k,onde],i,all)=>{
        const ps=res[k].pecas;if(!ps.length||ps.some(temBlz)||!livresB.length)return;
        const pal=ps.map(c=>byCode(c)).find(p=>p&&p.cat==="P"&&p.terno&&livresB.some(b=>b.code===p.terno));
        const doOutro=res[all[1-i][0]].pecas.find(c=>temBlz(c)&&livresB.some(b=>b.code===c));
        const esc=pal?pal.terno:doOutro||livresB.slice().sort((a,b)=>(visto[a.code]||"0000").localeCompare(visto[b.code]||"0000"))[0].code;
        res[k].pecas=[...ps,esc];diag.correcoes.push("blazer "+esc)});
    }
    blzOk=!exigeBlz||(res.principal.pecas.some(temBlz)&&(!res.alternativa.pecas.length||res.alternativa.pecas.some(temBlz)));
    /* Calça de terno que ainda veio sem o paletó: troca o blazer pelo paletó dela, se ele puder entrar; senão tira a calça */
    [["principal","no look principal","do look principal"],["alternativa","na alternativa","da alternativa"]].forEach(([k,onde,de])=>{
      calcaSemPaleto(res[k].pecas).forEach(c=>{const pal=byCode(c).terno;
        if(okSetUlt.has(pal))res[k].pecas=uniq([...res[k].pecas.filter(x=>!blz(byCode(x)||{})),pal]);
        else{res[k].pecas=res[k].pecas.filter(x=>x!==c);avisos.push("Tirei "+c+" "+de+": é calça de terno e o paletó "+pal+" não está disponível. Toque em Montar outro.")}})});
    /* Gravata que ainda faltou: o app inclui uma (a do outro look, se houver; senão a que está há mais tempo sem aparecer), com aviso */
    if(exigeGrav){
      const livres=gravsDisp.filter(p=>okSetUlt.has(p.code));
      [["principal","no look principal"],["alternativa","na alternativa"]].forEach(([k,onde],i,all)=>{
        const ps=res[k].pecas;if(!ps.length)return;
        const gs=ps.filter(c=>ehGravata(byCode(c)));
        if(gs.length>1){res[k].pecas=ps.filter(c=>!ehGravata(byCode(c))||c===gs[0]);return}
        if(gs.length||!livres.length)return;
        const outra=res[all[1-i][0]].pecas.find(c=>ehGravata(byCode(c))&&livres.some(p=>p.code===c));
        const esc=outra||livres.slice().sort((a,b)=>(visto[a.code]||"0000").localeCompare(visto[b.code]||"0000"))[0].code;
        res[k].pecas=[...ps,esc]});
    }
    /* Sapato social com jeans, calça de cinco bolsos, esportiva ou bermuda (só no masculino): o app troca pelo tênis ou sapato casual
       de formalidade mais próxima, há mais tempo sem uso, com aviso (desde 16/12/2026) */
    if(!fem())[["principal","no look principal"],["alternativa","na alternativa"]].forEach(([k,onde],i,all)=>{
      const ps=res[k].pecas,sap=ps.map(byCode).find(ehSapatoSocial),baixo=ps.map(byCode).find(ehBaixoCasual);
      if(!sap||!baixo)return;
      const outros=new Set([...ps,...res[all[1-i][0]].pecas]);
      const cand=disp.filter(q=>q.cat==="S"&&!ehSapatoSocial(q)&&okSetUlt.has(q.code)&&!outros.has(q.code)&&!usosEsp(q).length)
        .sort((a,b)=>Math.abs((a.formalidade||3)-3)-Math.abs((b.formalidade||3)-3)||(visto[a.code]||"0000").localeCompare(visto[b.code]||"0000"));
      const sub=cand[0]||disp.find(q=>q.cat==="S"&&!ehSapatoSocial(q)&&okSetUlt.has(q.code)&&!usosEsp(q).length);
      if(!sub){avisos.push(sap.code+" é sapato social e não combina com "+baixo.code+" "+onde+", mas não há tênis ou sapato casual disponível.");return}
      res[k].pecas=ps.map(c=>c===sap.code?sub.code:c);diag.correcoes.push("sapato "+sap.code+">"+sub.code);
      avisos.push("Troquei "+sap.code+" por "+sub.code+" "+onde+": sapato social não combina com "+baixo.code+" ("+(baixo.cat==="B"?"bermuda":"calça casual")+").")});
    /* Look principal ainda incompleto depois das tentativas (desde 17/12/2026; antes saía sem aviso quando o app não tinha tirado nada):
       o app completa com a peça disponível de formalidade mais próxima à do look, parada há mais tempo, e avisa;
       sem peça para completar, avisa o que falta */
    const trocadas=new Set(diag.correcoes.filter(x=>x.startsWith("troca ")).map(x=>x.slice(6).split(">")[0]));
    const soTiradas=uniq(ruins).filter(c=>!trocadas.has(c));
    if(!lookCompleto(new Set(res.principal.pecas.map(c=>c[0])))){
      const ps=res.principal.pecas,cats=new Set(ps.map(c=>c[0])),usados=new Set([...ps,...res.alternativa.pecas]);
      const fs=ps.map(byCode).filter(p=>p&&["C","K","O","P","B","J","V","S"].includes(p.cat)).map(p=>Number(p.formalidade)||3);
      const alvo=fs.length?fs.reduce((a,b)=>a+b,0)/fs.length:(ehTrab?4:3);
      const escolhe=f=>disp.filter(q=>f(q)&&okSetUlt.has(q.code)&&!usados.has(q.code))
        .sort((a,b)=>Math.abs((Number(a.formalidade)||3)-alvo)-Math.abs((Number(b.formalidade)||3)-alvo)||(visto[a.code]||"0000").localeCompare(visto[b.code]||"0000"))[0];
      const faltas=[];
      if(!cats.has("V")&&!["C","K","O"].some(k=>cats.has(k)))faltas.push(["parte de cima",q=>q.cat==="C"]);
      if(!cats.has("V")&&!["P","B","J"].some(k=>cats.has(k)))faltas.push([fem()?"calça, saia ou bermuda":"calça ou bermuda",q=>["P","B","J"].includes(q.cat)&&!(q.cat==="P"&&q.terno&&!q.ternoSep&&!ps.includes(q.terno))]);
      if(!cats.has("S"))faltas.push(["sapato",q=>q.cat==="S"&&!(!fem()&&ehSapatoSocial(q)&&ps.map(byCode).some(ehBaixoCasual))]);
      const inc=[],sem=[];
      faltas.forEach(([nome,f])=>{const q=escolhe(f);if(q){ps.push(q.code);usados.add(q.code);inc.push(q.code+" ("+nome+")");diag.correcoes.push("completa "+q.code)}else sem.push(nome)});
      const tirei=soTiradas.length?"tirei "+soTiradas.join(", ")+", que não podia entrar, e ":"";
      if(inc.length)avisos.push("O look veio incompleto: "+tirei+"incluí "+inc.join(" e ")+". Se não combinar, toque em Ajustar ou em Montar outro.");
      if(sem.length)avisos.push("O look ficou sem "+sem.join(" e ")+(inc.length||!soTiradas.length?"":" (tirei "+soTiradas.join(", ")+", que não podia entrar)")+": não há peça disponível para completar. Confira as peças em descanso ou indisponíveis, ou toque em Montar outro.");
    }
    if(!res.principal.pecas.length)throw{code:"vazio"};
    /* Repetição: diz qual peça repetiu, quando foi usada (ou sugerida) e por quê */
    voltas.forEach(({code,cat,dt,usada})=>{
      const noPrin=res.principal.pecas.includes(code),naAlt=res.alternativa.pecas.includes(code);
      if(!noPrin&&!naAlt)return;
      const n=dt?Math.round((Date.parse(quandoBase)-Date.parse(dt))/864e5):-1;
      const quandoFoi=n<0?"":(usada?", usada ":", sugerida ")+(n===0?"hoje":n===1?"ontem":"há "+n+" dias");
      avisos.push("Repeti a "+code+(noPrin?"":" na alternativa")+quandoFoi+": todas as peças de "+(CATS[cat]||CAT_TODAS[cat]).toLowerCase()+" para esta ocasião foram usadas nos últimos dias, e ela é a que descansou mais.")});
    if(!res.alternativa.pecas.length)avisos.push("O assessor não mandou alternativa desta vez. Toque em Montar outro para uma nova sugestão.");
    else if(!altOk)avisos.push("A alternativa veio incompleta ou igual ao principal. Se quiser outra, toque em Montar outro.");
    if(!blzOk)avisos.push("Um dos looks veio sem blazer. Toque em Montar outro ou peça o blazer no ajuste.");
    state.current={...res,ocasiao,temp,previsao,prevErro,agenda,quando:quandoBase,local,localOrigem:ondeO.origem,notas:[],avisos};
    state.askAberto=false;state.lookVer=ajuste?lookAlvo:"principal";state.feitos=new Set();
    /* Guarda a lacuna apontada na lista única (sem repetir item; itens marcados como "Já tenho" não voltam) para o Resumo do guarda-roupa */
    const lc=res.lacuna;
    if(lc&&lc.item){const ch=chaveLac(lc.item),L=state.lacunas||{},ant=Array.isArray(L.lista)?L.lista:[],ign=Array.isArray(L.ignoradas)?L.ignoradas:[];
      if(!ign.includes(ch)){
        /* Lista única: se o item já está na lista, atualiza a mesma entrada (data, contagem e detalhes novos) em vez de repetir */
        const i=ant.findIndex(x=>chaveLac(x.item||x.texto)===ch);let lista;
        if(i>=0){const x=ant[i];if(x.data===today())lista=null;else{const n=(Number(x.n)||1)+1;
          lista=ant.map((y,j)=>j===i?{...y,data:today(),n,cor:lc.cor||y.cor,tecido:lc.tecido||y.tecido,motivo:lc.motivo||y.motivo}:y)}}
        else lista=[...ant,{data:today(),texto:lc.item,item:lc.item,cor:lc.cor,tecido:lc.tecido,motivo:lc.motivo,n:1}].slice(-60);
        if(lista){state.lacunas={kind:"lacunas",lista,ignoradas:ign};state.col.doc("lacunas").set(state.lacunas).catch(()=>{})}}}
    if(critica){
      ped.criticas=[...(ped.criticas||[]),critica.slice(0,500)].slice(-15);
      ped.recusadas=uniq([...(ped.recusadas||[]),...recNow]).slice(-40);
      ped.tipos=uniq([...(ped.tipos||[]),...tiposNow]).slice(-15);
      ped.cores=coresRec.slice(-10);
      const {_id:_x,...pd}=ped;state.col.doc("pedido").set({...pd,kind:"pedido",atualizadoEm:new Date().toISOString()}).catch(()=>{});
      if(recNow.length||tiposNow.length)state.current.notas.push("Não volta neste pedido: "+[...recNow,...tiposNow].join(", "));
    }
    try{
      const novas=[...new Set([...res.principal.pecas,...res.alternativa.pecas])];
      /* 30 dias de sugestões (eram 7 até 17/12/2026): o rodízio obrigatório usa a data da última sugestão de cada peça nunca registrada */
      const lim30=today(-29);
      const lista=[...((state.sugestoes&&state.sugestoes.lista)||[]).filter(s=>s.data>=lim30),{data:today(),quando:quandoBase,pecas:novas,principal:uniq(res.principal.pecas)}].slice(-150);
      state.sugestoes={kind:"sugestoes",lista};
      state.col.doc("sugestoes").set({kind:"sugestoes",lista}).catch(()=>{});
    }catch{}
    if(critica){
      const ind=(Array.isArray(r.indisponiveis)?r.indisponiveis:[]).filter(c=>byCode(c));
      if(ind.length){
        const base=state.foraHoje&&state.foraHoje.data===quandoBase?(state.foraHoje.pecas||[]):[];
        const fh={kind:"fora_hoje",data:quandoBase,pecas:[...new Set([...base,...ind])]};
        state.foraHoje=fh;
        try{await state.col.doc("fora_hoje").set(fh);state.current.notas.push("Fora "+nomeDia(quandoBase)+": "+ind.join(", "))}
        catch{state.current.avisos.push("Não foi possível salvar que "+ind.join(", ")+(ind.length>1?" estão fora ":" está fora ")+nomeDia(quandoBase)+". Tente de novo.")}
      }
      /* Correções só nas peças que a crítica cita ou que estavam no look criticado; textos curtos e estação entre as opções */
      const alvoCorr=new Set([...codigosNoTexto(critica),...(lookAnterior?[...(lookAnterior.principal?.pecas||[]),...(lookAnterior.alternativa?.pecas||[])]:[])]);
      /* Correções das fichas sugeridas pela IA: só são gravadas com o toque em Guardar (desde 18/12/2026; antes eram gravadas sozinhas) */
      const corrs=[];
      for(const c of (Array.isArray(r.correcoes)?r.correcoes:[])){
        const p=byCode(c&&c.code);if(!p||ind.includes(p.code)||!alvoCorr.has(p.code))continue;const upd={};
        if(c.cor&&String(c.cor).trim()!==String(p.cor||"").trim())upd.cor=String(c.cor).trim().slice(0,100);
        const f=Number(c.formalidade);if(f>=1&&f<=5&&f!==Number(p.formalidade))upd.formalidade=f;
        if(ESTACOES.includes(c.estacao)&&c.estacao!==p.estacao)upd.estacao=c.estacao;
        if(c.obs)upd.obs=String(c.obs).trim().slice(0,100);
        if(Object.keys(upd).length)corrs.push({code:p.code,upd});
      }
      if(corrs.length)state.current.correcoes=corrs;
      const a=String(r.aprendizado||"").replace(/\s+/g," ").trim().slice(0,200);
      /* A observação só vai para Meu estilo com o toque em Guardar (desde 18/12/2026; antes era gravada sozinha); repetida não entra */
      if(a&&!aprendizadoRepetido(a))state.current.aprendizado=a;
    }
    st.classList.add("hidden");renderLook();
    salvarDiag(diag);
  }catch(e){
    if(diag){diag.erro=String((e&&e.code)||"erro").slice(0,30);salvarDiag(diag)}
    if(e&&e.code==="invalid_json")erroJson(st,e,"A resposta do assessor veio num formato que o app não conseguiu ler. Toque em Montar look de novo.");
    else st.textContent=e&&e.code==="vazio"?"Não foi possível montar com as peças disponíveis. Confira o cadastro e tente de novo.":msgErroIA(e,usarIA?"Não foi possível montar o look com a IA agora.":"Não foi possível montar o look agora. Tente de novo.");
    /* Falhou a IA: oferece a montagem por regras, no próprio aparelho */
    if(usarIA&&!(e&&(e.code==="cancelled"||e.code==="vazio")))botaoRegras(st,()=>montar(critica,{...(opts||{}),regras:true}));
    if(!usarIA&&e&&e.code!=="vazio"&&e.code!=="cancelled")console.error(e);
  }finally{state.montando=false;$("#montarBtn").disabled=false;$("#pararBtn").classList.add("hidden")}
}
/* Cartão de peça com foto, código, nome e detalhe; toque abre a ficha */
function pecaCard(code,linha,lista){
  const p=byCode(code);const b=document.createElement(p?"button":"div");b.className="pc";
  if(p){b.type="button";b.title=lista?"Ver a foto em tela cheia":"Abrir a ficha da peça";b.onclick=()=>lista?verFoto(lista,code):openPeca(p);
    const i=document.createElement("img");i.src=imgUrl(p);i.alt="";i.loading="lazy";b.append(i)}
  else{const x=document.createElement("div");x.className="ph";x.textContent="Excluída";b.append(x)}
  const c=document.createElement("span");c.className="c";c.textContent=code;
  const n=document.createElement("span");n.className="n";n.textContent=linha||(p?(p.nome||""):"Peça excluída do guarda-roupa");
  b.append(c,n);
  if(!linha&&p&&p.detalhe){const d=document.createElement("span");d.className="d";d.textContent=p.detalhe;b.append(d)}
  if(p)b.setAttribute("aria-label",code+", "+(p.nome||"")+(linha?", "+linha:"")+(lista?". Ver a foto em tela cheia":". Abrir a ficha"));
  return b;
}
/* Look com terno completo: calça de terno junto com o próprio paletó */
function temTernoCompleto(codes){return codes.some(c=>{const p=byCode(c);return !!p&&p.cat==="P"&&!!p.terno&&codes.includes(p.terno)})}
/* Look de trabalho sem terno completo: a gravata aparece como "levar junto" */
function gravLevar(codes,trab){return trab&&!temTernoCompleto(codes)?new Set(codes.filter(c=>ehGravata(byCode(c)))):new Set()}
function lkGrid(codes,levar){
  const ord=[...codes].sort((a,b)=>ORDER.indexOf(a[0])-ORDER.indexOf(b[0]));
  const main=ord.filter(c=>c[0]!=="A"),acc=ord.filter(c=>c[0]==="A"),lista=[...main,...acc];
  const card=c=>{const p=byCode(c);return pecaCard(c,levar&&levar.has(c)&&p?(p.nome||"Gravata")+" · levar junto (reunião de última hora)":undefined,lista)};
  const w=document.createElement("div");
  const g=document.createElement("div");g.className="lk-grid main";main.forEach(c=>g.append(card(c)));w.append(g);
  if(acc.length){const a=document.createElement("div");a.className="lk-grid acc";acc.forEach(c=>a.append(card(c)));w.append(a)}
  return w}
/* Foto em tela cheia: toque amplia, setas ou deslizar passam para a próxima peça do look, "Ficha" abre a ficha */
function verFoto(lista,code){
  const cods=(lista||[code]).filter(c=>byCode(c));let i=Math.max(0,cods.indexOf(code));if(!cods.length)return;
  let d=$("#fotoDlg");
  if(!d){d=document.createElement("dialog");d.id="fotoDlg";d.setAttribute("aria-label","Foto da peça");
    d.innerHTML='<div class="fv"><div class="fv-zoom"><img alt=""></div><div class="fv-cap" aria-live="polite"></div><div class="fv-acts"><button class="btn ghost" type="button" data-a="ant" aria-label="Peça anterior">‹</button><button class="btn ghost" type="button" data-a="ficha">Ficha</button><button class="btn" type="button" data-a="fechar">Fechar</button><button class="btn ghost" type="button" data-a="prox" aria-label="Próxima peça">›</button></div></div>';
    document.body.append(d);
    const z=d.querySelector(".fv-zoom"),im=z.querySelector("img");
    im.addEventListener("click",e=>{const r=im.getBoundingClientRect(),fx=(e.clientX-r.left)/r.width,fy=(e.clientY-r.top)/r.height;
      z.classList.toggle("z");if(z.classList.contains("z"))requestAnimationFrame(()=>{z.scrollLeft=fx*z.scrollWidth-z.clientWidth/2;z.scrollTop=fy*z.scrollHeight-z.clientHeight/2})});
    let x0=null;z.addEventListener("pointerdown",e=>{x0=z.classList.contains("z")?null:e.clientX});
    z.addEventListener("pointerup",e=>{if(x0==null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>60)d._ir(dx<0?1:-1)});
    d.addEventListener("cancel",()=>z.classList.remove("z"))}
  const z=d.querySelector(".fv-zoom"),im=z.querySelector("img"),cap=d.querySelector(".fv-cap");
  const mostra=()=>{const p=byCode(cods[i]);z.classList.remove("z");im.src=imgUrl(p);im.alt=p.code+" — "+(p.nome||"");
    cap.textContent="";const b=document.createElement("b");b.textContent=p.code+" · "+(p.nome||"");cap.append(b);
    const sm=document.createElement("small");sm.textContent=[p.detalhe,cods.length>1?(i+1)+" de "+cods.length:""].filter(Boolean).join(" · ");cap.append(sm);
    d.querySelector('[data-a="ant"]').disabled=d.querySelector('[data-a="prox"]').disabled=cods.length<2};
  d._ir=n=>{i=(i+n+cods.length)%cods.length;mostra()};
  d.querySelector('[data-a="ant"]').onclick=()=>d._ir(-1);d.querySelector('[data-a="prox"]').onclick=()=>d._ir(1);
  d.querySelector('[data-a="fechar"]').onclick=()=>d.close();
  d.querySelector('[data-a="ficha"]').onclick=()=>{const p=byCode(cods[i]);d.close();if(p&&!$("#pecaDlg").open)openPeca(p)};
  mostra();if(!d.open)d.showModal();
}
function lookBlock(l,trab){
  const s=document.createElement("div");s.className="look";
  const w=comoUsar(l.porque);
  s.append(w,lkGrid(l.pecas,gravLevar(l.pecas,trab)));return s;
}
/* Gaveta de ajuste: sobe de baixo; o texto vale no Ajustar look e no Montar outro */
function gavetaAjuste(){
  let d=$("#dlgAjuste");if(d)return d;
  d=document.createElement("dialog");d.id="dlgAjuste";d.setAttribute("aria-labelledby","dlgAjT");
  d.innerHTML='<div class="dlg"><h2 id="dlgAjT">Ajustar o look</h2><p class="status" style="margin:0 0 8px">Diga o que mudar. O texto vale no Ajustar look e no Montar outro.</p><label class="vh" for="critica">O que ajustar</label><textarea id="critica" placeholder="Ex.: troca a camisa"></textarea><div class="acts fixo"><button class="btn" id="ajOk" type="button">Ajustar look</button><button class="btn ghost" id="ajOutro" type="button">Montar outro</button><button class="btn ghost" id="ajFechar" type="button" aria-label="Fechar">✕</button></div></div>';
  document.body.append(d);
  const ta=d.querySelector("#critica");
  d.querySelector("#ajOk").onclick=()=>{const v=ta.value.trim();if(!v){ta.focus();return}d.close();montar(v)};
  d.querySelector("#ajOutro").onclick=()=>{const v=ta.value.trim();d.close();montar(v||undefined,{novo:true})};
  d.querySelector("#ajFechar").onclick=()=>d.close();
  d.addEventListener("click",e=>{if(e.target===d)d.close()});
  return d;
}
const SVG_ESTRELA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
/* Barra de ações presa embaixo, acima das abas: usar, favoritar, ajustar e montar outro */
function barraLook(l){
  const bar=document.createElement("div");bar.className="lk-bar";
  const dq=(state.current&&state.current.quando)||today();const key=lookKey(l.pecas);const feitos=state.feitos||(state.feitos=new Set());
  const used=document.createElement("button");used.type="button";used.className="btn";used.textContent=dq===today()?"Usei hoje":"Vou usar";used.title=dq===today()?"Registrar que usei hoje":"Registrar para "+nomeDia(dq);
  const fav=document.createElement("button");fav.type="button";fav.className="btn ghost fav";fav.innerHTML=SVG_ESTRELA;fav.setAttribute("aria-label","Favoritar");fav.setAttribute("aria-pressed","false");
  if(feitos.has(key+"|u")){used.textContent="Registrado";used.disabled=true}
  if(feitos.has(key+"|f")){fav.setAttribute("aria-pressed","true");fav.setAttribute("aria-label","Favoritado");fav.disabled=true}
  used.onclick=()=>saveLook(l,{usadoEm:dq},used,"Registrado").then(ok=>{if(ok)feitos.add(key+"|u")});
  fav.onclick=()=>{fav.disabled=true;saveLook(l,{favorito:true},{set disabled(v){},set textContent(v){}},"").then(ok=>{if(ok){feitos.add(key+"|f");fav.setAttribute("aria-pressed","true");fav.setAttribute("aria-label","Favoritado")}else fav.disabled=false})};
  const aj=document.createElement("button");aj.type="button";aj.className="btn ghost";aj.textContent="Ajustar";
  aj.onclick=()=>{const d=gavetaAjuste();d.showModal();d.querySelector("#critica").focus()};
  const outro=document.createElement("button");outro.type="button";outro.className="btn ghost";outro.textContent="Outro";outro.setAttribute("aria-label","Montar outro look");
  outro.onclick=()=>montar(undefined,{novo:true});
  bar.append(used,fav,aj,outro);return bar;
}
/* Linha compacta de contexto (temperatura, chuva, agenda); toque abre os detalhes da previsão e da agenda */
function contextoCompacto(c){
  const box=contexto(c);if(!box)return null;
  const partes=[];const pv=String(c.previsao||"").split("\n")[0];
  if(c.temp)partes.push(c.temp+"°");else{const mx=/máxima (-?\d+)/.exec(pv),mn=/mínima (-?\d+)/.exec(pv);if(mx)partes.push((mn?mn[1]+"° a ":"")+mx[1]+"°")}
  const ch=/chuva[^0-9%]{0,30}(\d+)\s*%|(\d+)\s*%[^.;]{0,25}chuva/i.exec(pv);if(ch)partes.push("chuva "+(ch[1]||ch[2])+"%");
  if(c.prevErro&&!c.previsao)partes.push("sem previsão");
  if(c.agenda)partes.push(c.agenda.evento?"dia de terno":"expediente comum");
  const d=document.createElement("details");d.className="ctx-c";
  const sm=document.createElement("summary");const t=document.createElement("template");t.innerHTML=ICO_CTX.sol;sm.append(t.content.firstChild);
  const tx=document.createElement("span");tx.textContent=partes.join(" · ")||"Previsão";const mais=document.createElement("span");mais.className="mais";mais.textContent="detalhes";
  sm.append(tx,mais);d.append(sm,box);return d;
}
/* Previsão e tipo do dia juntos num aviso só; as horas ficam recolhidas */
const ICO_CTX={sol:SVG_I+'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  agenda:SVG_I+'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>'};
function linhaCtx(ico,el){const d=document.createElement("div");d.className="l";const t=document.createElement("template");t.innerHTML=ICO_CTX[ico];d.append(t.content.firstChild,el);return d}
function contexto(c){
  const box=document.createElement("div");box.className="ctx";
  if(c.previsao){const [l1,...resto]=String(c.previsao).split("\n");const t=document.createElement("div");
    const b=document.createElement("strong");b.textContent="Previsão: ";t.append(b,l1+" ("+FONTE_PREV+")");
    if(resto.length){const dt=document.createElement("details");const sm=document.createElement("summary");sm.textContent="Agora e próximas horas";
      const p=document.createElement("div");p.style.whiteSpace="pre-line";p.textContent=resto.join("\n");dt.append(sm,p);t.append(dt)}
    box.append(linhaCtx("sol",t))}
  else if(c.prevErro){const t=document.createElement("div");t.textContent=c.prevErro+" O look foi montado sem a previsão.";box.append(linhaCtx("sol",t))}
  if(c.agenda){const a=c.agenda,t=document.createElement("div");const dia=nomeDia(a.dia||c.quando||today());
    const s=document.createElement("strong");t.append(s);
    if(a.evento){s.textContent="Dia de terno: ";t.append("reunião, sessão ou evento em "+dia+".")}
    else{s.textContent="Expediente comum: ";t.append("sem reunião, sessão ou evento marcado para "+dia+". Se houver, marque a opção no pedido e toque em Montar outro.")}
    box.append(linhaCtx("agenda",t))}
  return box.childNodes.length?box:null;
}
/* Depois de montar, o pedido vira uma linha de resumo (abaixo de 1100 px); Editar pedido reabre o formulário */
function resumoPedido(){
  const c=state.current,fechar=!!c&&!state.askAberto;
  $("#askBox").classList.toggle("recolhido",fechar);$("#askRes").classList.toggle("hidden",!fechar);
  if(!fechar)return;
  const t=$("#askResT");t.textContent="";const b=document.createElement("b");b.textContent=c.ocasiao||"Look salvo";
  const partes=[];if(c.quando)partes.push(nomeDia(c.quando));if(c.local)partes.push(c.local);
  if(c.temp)partes.push(c.temp+" °C");else{const mx=/máxima (-?\d+)/.exec(c.previsao||""),mn=/mínima (-?\d+)/.exec(c.previsao||"");if(mx)partes.push(mx[1]+"°"+(mn?"/"+mn[1]+"°":""))}
  if(c.agenda&&c.agenda.evento)partes.push("dia de terno");
  t.append(b,partes.join(" · "));
}
$("#askEdit").onclick=()=>{state.askAberto=true;resumoPedido();$("#ocasiao").focus()};
function renderLook(){
  syncQuando();
  if(state.current&&state.current.local){const el=$("#onde");el.textContent="";const sm=document.createElement("small");sm.textContent="look montado aqui · "+(state.current.localOrigem||"");el.append(state.current.local,sm)}
  const out=$("#lookOut");out.innerHTML="";const c=state.current;resumoPedido();if(!c)return;
  const ctx=contextoCompacto(c);if(ctx)out.append(ctx);
  const temAlt=c.alternativa.pecas.length>0,vis=temAlt&&state.lookVer==="alternativa"?"alternativa":"principal";
  const head=document.createElement("div");head.className="lk-head";
  if(temAlt){const seg=document.createElement("div");seg.className="seg";seg.setAttribute("role","group");seg.setAttribute("aria-label","Qual look mostrar");
    [["principal","Look principal"],["alternativa","Alternativa"]].forEach(([k,tx])=>{const b=document.createElement("button");b.type="button";b.textContent=tx;b.setAttribute("aria-pressed",vis===k);
      b.onclick=()=>{if(vis===k)return;state.lookVer=k;renderLook();const f=document.querySelector('#lookOut .seg [aria-pressed="true"]');if(f)f.focus()};seg.append(b)});
    head.append(seg)}
  else{const h=document.createElement("h2");h.textContent="Look principal";head.append(h)}
  const l=vis==="alternativa"?c.alternativa:c.principal;
  out.append(head,lookBlock(l,ehTrabalho(c.ocasiao||"")));
  /* Avisos, lacuna e o que foi registrado ficam juntos, abaixo das fotos */
  const linhas=[...(c.avisos||[]),...(c.falta?["Lacuna no guarda-roupa: "+c.falta]:[])];
  if(linhas.length){const n=document.createElement("div");n.className="notice lk-notas";linhas.forEach(t=>{const d=document.createElement("div");d.textContent=t;n.append(d)});out.append(n)}
  if(c.correcoes&&c.correcoes.length)out.append(caixaCorrecoes(c));
  if(c.aprendizado)out.append(caixaAprendizado(c));
  out.append(barraLook(l));
}
/* Correções das fichas tiradas da crítica: pergunta antes de gravar (a observação entra no fim da que a peça já tem) */
function caixaCorrecoes(c){
  const box=document.createElement("div");box.className="lk-ap";const t=document.createElement("p");t.className="lk-ap-t";
  const desc=x=>x.code+": "+[x.upd.cor?"cor "+x.upd.cor:"",x.upd.formalidade?"formalidade "+x.upd.formalidade:"",x.upd.estacao?"estação "+x.upd.estacao:"",x.upd.obs?"observação “"+x.upd.obs+"”":""].filter(Boolean).join(", ");
  if(c.correcoesResp){t.textContent=c.correcoesResp;box.append(t);return box}
  t.textContent="Atualizar "+(c.correcoes.length>1?"as fichas":"a ficha")+"? "+c.correcoes.map(desc).join("; ");
  const r=document.createElement("div");r.className="lk-ap-a";
  const sim=document.createElement("button");sim.type="button";sim.className="btn sm";sim.textContent="Guardar";
  const nao=document.createElement("button");nao.type="button";nao.className="btn ghost sm";nao.textContent="Não";
  sim.onclick=async()=>{sim.disabled=nao.disabled=true;const falhas=[];
    for(const x of c.correcoes){const p=byCode(x.code);if(!p)continue;const upd={...x.upd};
      if(upd.obs)upd.obs=[p.obs,upd.obs].filter(Boolean).join("; ").slice(0,500);
      try{await savePeca(p,upd)}catch{falhas.push(x.code)}}
    c.correcoesResp=falhas.length?"Não foi possível atualizar "+falhas.join(", ")+". Corrija na ficha da peça.":"Fichas atualizadas: "+c.correcoes.map(x=>x.code).join(", ")+".";
    if(state.current===c)renderLook()};
  nao.onclick=()=>{c.correcoes=[];if(state.current===c)renderLook()};
  r.append(sim,nao);box.append(t,r);return box}
/* Observação tirada da crítica: pergunta antes de guardar em Meu estilo (Vem das suas críticas aos looks) */
const normAp=t=>semAcento(String(t||"")).toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
function aprendizadoRepetido(a){const n=normAp(a);return String((state.perfil&&state.perfil.aprendizados)||"").split("\n").some(x=>normAp(x)===n)}
function caixaAprendizado(c){
  const box=document.createElement("div");box.className="lk-ap";
  const t=document.createElement("p");t.className="lk-ap-t";
  if(c.aprendizadoResp){t.textContent=c.aprendizadoResp==="ok"?"Guardado em Meu estilo: "+c.aprendizado:c.aprendizadoResp;box.append(t);return box}
  t.textContent="Guardar esta observação em Meu estilo? “"+c.aprendizado+"”";
  const r=document.createElement("div");r.className="lk-ap-a";
  const sim=document.createElement("button");sim.type="button";sim.className="btn sm";sim.textContent="Guardar";
  const nao=document.createElement("button");nao.type="button";nao.className="btn ghost sm";nao.textContent="Não";
  sim.onclick=async()=>{sim.disabled=nao.disabled=true;
    try{if(!aprendizadoRepetido(c.aprendizado)){const pf=copiaPerfil();pf.aprendizados=[String(pf.aprendizados||"").trim(),c.aprendizado].filter(Boolean).join("\n");
        await state.col.doc("perfil").set(pf);state.perfil=pf;if(!state.perfilDirty)fillPerfil()}
      c.aprendizadoResp="ok"}
    catch{c.aprendizadoResp="Não foi possível guardar. Se quiser, escreva em Meu estilo."}
    if(state.current===c)renderLook()};
  nao.onclick=()=>{c.aprendizado="";if(state.current===c)renderLook()};
  r.append(sim,nao);box.append(t,r);return box}
/* Cada combinação guarda todas as datas de uso em "usos" (usadoEm = a mais recente, para compatibilidade) */
/* Histórico de uso (desde 18/12/2026): só os últimos 90 dias, o máximo que as regras e o Resumo usam (descanso: até 10 dias;
   rodízio da semana: 7; looks enviados à IA: 13; paradas há mais de 3 meses: 90). Ao abrir o app, as datas mais antigas são
   apagadas, e o look que fica sem nenhuma data sai; os favoritos ficam (só sem as datas antigas). */
const HIST_DIAS=90;
async function podarHistorico(){
  if(!state.col)return;const lim=today(-HIST_DIAS);
  for(const l of state.looks){const us=usosDe(l),ficam=us.filter(d=>d>=lim);if(ficam.length===us.length)continue;
    try{if(!ficam.length&&!l.favorito)await state.col.doc(l._id).delete();
      else{const {_id,...v}=l;await state.col.doc(_id).set({...v,usos:ficam,usadoEm:ficam.length?ficam[ficam.length-1]:null})}}catch{}}
}
function usosDe(l){const u=(Array.isArray(l.usos)?l.usos:[]).filter(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d));if(typeof l.usadoEm==="string"&&!u.includes(l.usadoEm))u.push(l.usadoEm);return uniq(u).sort()}
function lookKey(pecas){return "look_"+[...pecas].sort().join("-")}
function mesclarLooks(a,b){
  if(!a)return b;const usos=uniq([...usosDe(a),...usosDe(b)]).sort().slice(-60);
  return {...a,...b,favorito:!!(a.favorito||b.favorito),usos,usadoEm:usos[usos.length-1]||null,criadoEm:[a.criadoEm,b.criadoEm].filter(Boolean).sort()[0]||new Date().toISOString()};
}
async function saveLook(l,extra,btn,done){
  if(!state.col)return false;btn.disabled=true;
  const key=lookKey(l.pecas);
  try{
    const ref=state.col.doc(key);const ex=await ref.get();const agora=new Date().toISOString();
    const base=ex.exists?{...ex.data()}:{kind:"look",pecas:l.pecas,porque:l.porque,ocasiao:state.current?.ocasiao||"",favorito:false,usadoEm:null,usos:[],criadoEm:agora};
    const novo={...base,atualizadoEm:agora};if(!novo.criadoEm)novo.criadoEm=agora;
    if(extra.favorito)novo.favorito=true;
    if(extra.usadoEm){const usos=uniq([...usosDe(base),extra.usadoEm]).sort().slice(-60);novo.usos=usos;novo.usadoEm=usos[usos.length-1]}
    await ref.set(novo);btn.textContent=done;return true;
  }catch(e){btn.disabled=false;btn.textContent="Não foi possível salvar";return false}
}

/* Salvos */
function savedCard(l){
  const d=document.createElement("div");d.className="sv";
  const tt=document.createElement("div");tt.className="tt";const t=document.createElement("span");t.textContent=l.ocasiao||"Look";tt.append(t);
  if(l.favorito){const f=document.createElement("span");f.className="fav";f.textContent="★ Favorito";tt.append(f)}
  const th=document.createElement("div");th.className="thumbs";
  [...l.pecas].sort((a,b)=>ORDER.indexOf(a[0])-ORDER.indexOf(b[0])).forEach(c=>{const p=byCode(c);if(!p){const x=document.createElement("div");x.className="ph";x.textContent=c+" excluída";x.title=c+": peça excluída do guarda-roupa";th.append(x);return}const i=document.createElement("img");i.src=imgUrl(p);i.alt=c+" — "+(p.nome||"");i.title=c+" — "+(p.nome||"");i.loading="lazy";th.append(i)});
  const faltam=l.pecas.filter(c=>!byCode(c));
  const m=document.createElement("div");m.className="meta";
  const us=usosDe(l),br=dt=>dt.split("-").reverse().join("/");
  m.textContent=(us.length?"Usado em "+us.slice(-3).reverse().map(br).join(", ")+(us.length>3?" e mais "+(us.length-3)+" vez"+(us.length-3===1?"":"es"):""):"Ainda não usado");
  const acts=document.createElement("div");acts.className="acts";
  const ver=document.createElement("button");ver.className="btn ghost sm";ver.textContent="Ver look";
  ver.onclick=()=>{$("#ocasiao").value=l.ocasiao||"";mostrarOnde();state.current={principal:{pecas:l.pecas,porque:l.porque||""},alternativa:{pecas:[],porque:""},falta:"",ocasiao:l.ocasiao,notas:[],avisos:faltam.length?["Look salvo incompleto: "+faltam.join(", ")+(faltam.length>1?" foram excluídas":" foi excluída")+" do guarda-roupa. Para um look completo parecido, toque em Montar outro."]:[]};state.askAberto=false;state.lookVer="principal";state.feitos=new Set();renderLook();document.querySelector('nav button[data-tab="look"]').click();$("#lookOut").scrollIntoView({block:"start"})};
  const rm=document.createElement("button");rm.className="lnk perigo";rm.textContent="Remover";
  rm.onclick=async()=>{
    if(rm.dataset.armed!=="1"){rm.dataset.armed="1";rm.textContent="Toque de novo para remover";setTimeout(()=>{rm.dataset.armed="";rm.textContent="Remover"},4000);return}
    await state.col.doc(l._id).delete().catch(()=>{rm.textContent="Não foi possível remover"})};
  acts.append(ver,rm);d.append(tt,th,m);
  if(faltam.length){const a=document.createElement("div");a.className="meta";a.style.color="var(--danger)";a.textContent="Look incompleto: "+faltam.join(", ")+(faltam.length>1?" foram excluídas":" foi excluída")+" do guarda-roupa. Se não precisar mais dele, toque em Remover.";d.append(a)}
  d.append(acts);return d;
}
/* Redesenhar uma lista devolve o foco ao controle equivalente (pelo id ou pelo nome acessível) e o cursor ao campo */
function manterFoco(fn){return function(){
  const a=document.activeElement;const ok=a&&a!==document.body&&a.closest&&a.closest("main,.wrap,section");
  const id=ok&&a.id,rot=ok&&(a.getAttribute("aria-label")||(a.tagName==="BUTTON"?a.textContent.trim():"")),tag=ok&&a.tagName;
  const sel=ok&&typeof a.selectionStart==="number"?[a.selectionStart,a.selectionEnd]:null;
  fn.apply(this,arguments);
  if(!ok||document.activeElement===a&&a.isConnected)return;
  let el=id?document.getElementById(id):null;
  if(!el&&rot)el=[...document.querySelectorAll(tag)].find(x=>(x.getAttribute("aria-label")||(x.tagName==="BUTTON"?x.textContent.trim():""))===rot&&!x.disabled);
  if(el){el.focus({preventScroll:true});if(sel)try{el.setSelectionRange(sel[0],sel[1])}catch{}}
}}
