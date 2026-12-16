/* Ajudantes usados por mais de um arquivo do app (carregado antes de dados.js, ia.js, clima.js, regras.js e dos js/app-*.js) */
/* Lista sem repetições, na ordem em que aparecem */
const uniq=a=>[...new Set(a)];
/* Calor: com máxima a partir daqui, o look não leva casaco, jaqueta, malha nem agasalho (só o blazer exigido no trabalho), desde 16/12/2026 */
const CALOR_SEM_CASACO=25;
/* Calor em ocasião casual: a partir daqui, as calças saem do pedido quando há bermuda (desde 16/12/2026) */
const CALOR_BERMUDA=27;
const TXT_CALOR=`Com máxima de ${CALOR_SEM_CASACO} °C ou mais, não inclua casaco, jaqueta, malha nem agasalho; no trabalho, o blazer exigido é a única exceção.`;
"use strict";
/* Texto em minúsculas e sem acento, para comparar palavras */
const semAcento=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
/* Estações de uma peça */
const ESTACOES=["todas","verão","meia-estação","inverno"];
/* Códigos de peça citados num texto ("sem a C03", "inclui a p2"): letra da categoria e número */
const codigosNoTexto=t=>String(t||"").toUpperCase().match(/\b[A-Z]\d{1,4}\b/g)||[];
/* Data local no formato AAAA-MM-DD */
const dataIso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
/* Soma n dias a uma data AAAA-MM-DD (conta ao meio-dia, para a mudança de horário não trocar o dia) */
function somarDias(iso,n){const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return dataIso(d)}
/* Combinação de sapato e calça (modo masculino, desde 16/12/2026): sapato social (derby, oxford, cap toe, sapato social)
   não vai com jeans, calça de cinco bolsos, calça esportiva nem bermuda. Mocassim e tênis ficam fora da regra. */
const ehSapatoSocial=p=>!!p&&p.cat==="S"&&!/t[eê]nis|mocassim|loafer|bota|sand[aá]lia|chinelo|alpargata|dock|iate/i.test(p.nome||"")&&(/sapato social|\bderby\b|oxford|cap ?toe|brogue|monk/i.test(semAcento([p.nome,p.detalhe].join(" ")))||Number(p.formalidade)>=5);
const ehBaixoCasual=p=>!!p&&(p.cat==="B"||(p.cat==="P"&&/jeans|denim|cinco bolsos|5 bolsos|esportiv|moletom|jogger|abrigo|cargo/.test(semAcento([p.nome,p.tecido,p.detalhe].join(" ")))));
const TXT_SAPATO=`Sapato social (derby, oxford, cap toe) só vai com calça social, de alfaiataria ou chino, nunca com jeans, calça de cinco bolsos, calça esportiva ou bermuda: com essas, use tênis limpo, mocassim ou sapato casual. Em compromissos do dia a dia e passeios, prefira tênis ou mocassim ao sapato social. Em ocasião casual com calor forte (máxima de 28 °C ou mais), bermuda é melhor que calça, se houver no inventário.`;
