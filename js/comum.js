/* Ajudantes usados por mais de um arquivo do app (carregado antes de dados.js, ia.js, clima.js, regras.js e dos js/app-*.js) */
/* Lista sem repetições, na ordem em que aparecem */
const uniq=a=>[...new Set(a)];
/* Calor: com máxima a partir daqui, o look não leva casaco, jaqueta, malha nem agasalho (só o blazer exigido no trabalho), desde 16/12/2026 */
const CALOR_SEM_CASACO=25;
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
