/* Ajudantes usados por mais de um arquivo do app (carregado antes de dados.js, ia.js, clima.js, regras.js e app.js) */
"use strict";
/* Texto em minúsculas e sem acento, para comparar palavras */
const semAcento=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
/* Data local no formato AAAA-MM-DD */
const dataIso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
/* Soma n dias a uma data AAAA-MM-DD (conta ao meio-dia, para a mudança de horário não trocar o dia) */
function somarDias(iso,n){const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return dataIso(d)}
