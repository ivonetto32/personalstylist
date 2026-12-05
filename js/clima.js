/* Previsão do tempo pela Open-Meteo (sem chave): busca da cidade e previsão de até 16 dias.
   Só o nome da cidade sai do aparelho (para a busca) e as coordenadas (para a previsão). */
"use strict";
const Clima=(()=>{
  const GEO="https://geocoding-api.open-meteo.com/v1/search",PREV="https://api.open-meteo.com/v1/forecast";
  const WMO={0:"céu limpo",1:"predomínio de sol",2:"parcialmente nublado",3:"nublado",45:"nevoeiro",48:"nevoeiro com geada",
    51:"garoa fraca",53:"garoa",55:"garoa forte",56:"garoa congelante",57:"garoa congelante forte",61:"chuva fraca",63:"chuva",65:"chuva forte",
    66:"chuva congelante",67:"chuva congelante forte",71:"neve fraca",73:"neve",75:"neve forte",77:"grãos de neve",80:"pancadas de chuva fracas",
    81:"pancadas de chuva",82:"pancadas de chuva fortes",85:"pancadas de neve",86:"pancadas de neve fortes",95:"trovoadas",96:"trovoadas com granizo",99:"trovoadas com granizo forte"};
  const frase=c=>WMO[c]||"tempo variável";
  function comLimite(p,ms,ctl){let t;return Promise.race([p,new Promise((_,rej)=>{t=setTimeout(()=>{try{ctl&&ctl.abort()}catch{}rej({code:"timeout"})},ms)})]).finally(()=>clearTimeout(t))}
  async function pegar(url){
    if(navigator.onLine===false)throw {code:"offline",msg:"Sem conexão com a internet: a previsão do tempo não pôde ser consultada."};
    const ctl=new AbortController();let r;
    try{r=await comLimite(fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:ctl.signal}),10000,ctl)}
    catch(e){throw e&&e.code==="timeout"?{code:"timeout",msg:"A previsão do tempo não respondeu a tempo."}:{code:"offline",msg:"Sem conexão: a previsão do tempo não pôde ser consultada."}}
    if(!r.ok)throw {code:"http",msg:"O serviço de previsão respondeu com erro ("+r.status+")."};
    const j=await r.json();if(!j||typeof j!=="object")throw {code:"formato",msg:"A previsão veio num formato inesperado."};return j;
  }
  const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
  const txt=(v,n)=>String(v==null?"":v).slice(0,n||80);
  /* Busca a cidade: aceita "Cidade" ou "Cidade, Estado/País" (a parte depois da vírgula ajuda a escolher) */
  async function buscarLugar(local){
    const [nome,...resto]=String(local).split(",");const dica=resto.join(",").trim().toLowerCase();
    const u=GEO+"?"+new URLSearchParams({name:nome.trim().slice(0,60),count:"5",language:"pt",format:"json"});
    const j=await pegar(u);const lst=Array.isArray(j.results)?j.results:[];
    if(!lst.length)throw {code:"nao_achou",msg:`Não encontrei “${String(local).slice(0,60)}” na previsão. Confira a cidade em Meu estilo ou informe a temperatura.`};
    const sem=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
    const f=(dica&&lst.find(x=>[x.admin1,x.country,x.country_code].some(v=>sem(v).includes(sem(dica)))))||lst[0];
    const lat=num(f.latitude),lon=num(f.longitude);if(lat==null||lon==null)throw {code:"formato",msg:"A busca da cidade veio incompleta."};
    return {lat,lon,nome:[txt(f.name),txt(f.admin1),txt(f.country)].filter(Boolean).join(", ")};
  }
  const longa=iso=>new Date(iso+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
  /* Dias no formato que o app usa (o mesmo de antes): máxima, mínima, frase, chuva de dia e à noite, vento */
  async function previsao(lugar){
    const u=PREV+"?"+new URLSearchParams({latitude:String(lugar.lat),longitude:String(lugar.lon),timezone:"auto",forecast_days:"16",
      daily:"temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,wind_speed_10m_max",
      hourly:"temperature_2m,precipitation_probability,weather_code",
      current:"temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code"});
    const j=await pegar(u);const d=j.daily||{},h=j.hourly||{};
    const datas=Array.isArray(d.time)?d.time:[];
    /* Chance de chuva à noite: a maior entre 18 h e 6 h do dia seguinte */
    const hp={};(Array.isArray(h.time)?h.time:[]).forEach((t,i)=>{hp[String(t)]=num(h.precipitation_probability&&h.precipitation_probability[i])});
    const noite=dia=>{let m=null;for(let k=18;k<30;k++){const dd=k<24?dia:addDia(dia,1),hh=String(k%24).padStart(2,"0");const v=hp[dd+"T"+hh+":00"];if(v!=null)m=Math.max(m??0,v)}return m};
    const dias=datas.map((dt,i)=>{const mx=num(d.temperature_2m_max&&d.temperature_2m_max[i]),mn=num(d.temperature_2m_min&&d.temperature_2m_min[i]);
      if(mx==null||mn==null)return null;const pc=num(d.precipitation_probability_max&&d.precipitation_probability_max[i]),vt=num(d.wind_speed_10m_max&&d.wind_speed_10m_max[i]),pn=noite(String(dt));
      return {date:String(dt).slice(0,10),longDisplayDate:longa(String(dt).slice(0,10)),
        day:{temperature:mx,longPhrase:frase(num(d.weather_code&&d.weather_code[i])),rainProbability:pc==null?"":Math.round(pc)+"%",wind:vt==null?"":"até "+Math.round(vt)+" km/h"},
        night:{temperature:mn,rainProbability:pn==null?"":Math.round(pn)+"%"}}}).filter(Boolean);
    if(!dias.length)throw {code:"formato",msg:"A previsão veio incompleta."};
    /* Agora e próximas 12 horas (só usado nos pedidos de hoje) */
    const c=j.current||{};let agora="";
    if(num(c.temperature_2m)!=null)agora=`Agora: ${Math.round(c.temperature_2m)} °C, sensação ${Math.round(num(c.apparent_temperature)??c.temperature_2m)} °C, ${frase(num(c.weather_code))}, umidade ${num(c.relative_humidity_2m)??"-"}%, vento ${num(c.wind_speed_10m)!=null?Math.round(c.wind_speed_10m)+" km/h":"-"}`;
    let horas="";
    if(Array.isArray(h.time)&&typeof c.time==="string"){const i0=h.time.findIndex(t=>String(t)>=c.time.slice(0,13)+":00");
      if(i0>=0)horas="Próximas horas: "+h.time.slice(i0,i0+12).map((t,k)=>`${String(t).slice(11,13)}h ${Math.round(num(h.temperature_2m[i0+k])??0)} °C (chuva ${num(h.precipitation_probability[i0+k])??0}%)`).join(", ")}
    return {dias,agora:[agora,horas].filter(Boolean).join("\n")};
  }
  function addDia(iso,n){const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
  return {buscarLugar,previsao,frase};
})();
