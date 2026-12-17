/* Regras do traje de trabalho e do terno, comuns ao Montar look e à viagem a trabalho (carregado antes das abas) */

/* Pedido de trabalho (as palavras ficam só aqui, para reconhecer o pedido).
   "Sessão" e "reunião" sozinhas contam como trabalho (e, com FORMAL, como dia de terno), mas não quando o pedido diz que são
   de outra coisa: "sessão de cinema", "sessão de terapia", "reunião de pais na escola", "reunião de condomínio" (desde 17/12/2026).
   Uma palavra que é sempre de trabalho (tribunal, cliente, expediente…) vale mesmo junto dessas. */
const RE_TRAB=/trabalh|expediente|escrit[oó]rio|empresa|firma|gabinete|f[oó]rum|tribunal|consult[oó]rio|plant[aã]o|cliente/i;
const RE_TRAB_AMBIGUO=/sess[aã]o|reuni[aã]o/i;
const RE_FORA_TRAB=/cinema|filme|teatro|show|terapia|psic[oó]log|psiquiatr|fisioterap|massagem|est[eé]tica|depila|cabel|barbe|manicure|sal[aã]o de beleza|fotos?|academia|treino|pilates|yoga|ioga|personal|escola|col[eé]gio|creche|pais|condom[ií]nio|fam[ií]lia|amig[oa]s|igreja|culto|missa|esp[ií]rita|clube|bar|festa|anivers|churrasco|jogo|est[aá]dio|dentista|m[eé]dic|nutricion|spa|tatuag|bairro|moradores/i;
const ehTrabalho=oc=>RE_TRAB.test(oc)||(RE_TRAB_AMBIGUO.test(oc)&&!RE_FORA_TRAB.test(oc));
/* Dia com reunião, sessão ou evento: marcado pela pessoa no Montar look (no lugar da agenda) */
const FORMAL=/sess[aã]o|reuni[aã]o|evento|solenidade|cerim[oô]nia|posse|audi[eê]ncia|palestra|semin[aá]rio|congresso|comit[eê]|plen[aá]ri[oa]|f[oó]rum|workshop|confer[eê]ncia|apresenta[cç][aã]o/i;
/* Regras do traje de trabalho e do terno, comuns ao Montar look e à viagem a trabalho */
const ehBlazer=p=>!!p&&p.cat==="K"&&subOf(p)==="Blazers";
const ehGravata=p=>!!p&&p.cat==="A"&&subOf(p)==="Gravatas";
const livreTrib=p=>!!p&&(fem()?(p.cat==="A"||p.cat==="L"):p.cat==="A"&&["Cintos","Relógios","Óculos"].includes(subOf(p)));
const okTribP=p=>!!p&&(!!p.tribunal||livreTrib(p));
const REGRA_TERNO_M=`Peças que "formam terno com" outra são paletó e calça do mesmo terno. O paletó pode ir sozinho, com outras calças, quando a ocasião pedir algo menos formal. A calça do terno só entra no look junto com o próprio paletó: nunca com outro blazer nem sem paletó. Exceção: a calça marcada no inventário com "calça pode ir separada" (terno de algodão ou malha) também pode ir com outro blazer ou sem paletó, como uma chino.`;
const regraTerno=()=>fem()?`Peças que "formam conjunto com" outra são partes do mesmo conjunto (por exemplo, blazer e calça ou saia): podem ir juntas, como conjunto, ou separadas, combinadas com outras peças.`:REGRA_TERNO_M;
const RE_SEM_BLZ=/\bsem\s+(o\s+)?(blazer|palet[oó])|\btir(a|ar|e)\s+o\s+(blazer|palet[oó])/i;
/* Calças de terno que estão no look sem o próprio paletó */
function calcaSemPaleto(codes){if(fem())return [];const s=new Set(codes);return codes.filter(c=>{const p=byCode(c);return !!p&&p.cat==="P"&&!!p.terno&&!p.ternoSep&&!s.has(p.terno)&&!!byCode(p.terno)})}
