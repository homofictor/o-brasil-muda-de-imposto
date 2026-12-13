const curated = require("../data/noticias-reforma.json");
const {excerpt, enrichItems, fallbackSummary, likelySameEvent, ensureImage} = require("../lib/rt-news-editorial.js");

function decodeXml(value=""){
  return String(value||"")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
    .replace(/&amp;/g,"&")
    .replace(/&quot;/g,'"')
    .replace(/&#39;|&apos;/g,"'")
    .replace(/&lt;/g,"<")
    .replace(/&gt;/g,">")
    .replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n)||32));
}
function stripHtml(value=""){
  return decodeXml(value).replace(/<br\s*\/?\s*>/gi," ").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
}
function tag(block,name){
  const m=String(block||"").match(new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+name+">","i"));
  return m?decodeXml(m[1]).trim():"";
}
function normalize(value=""){
  return stripHtml(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function cleanTitle(title,source){
  let t=stripHtml(title);
  const s=stripHtml(source);
  if(s && t.endsWith(" - "+s)) t=t.slice(0,-(" - "+s).length).trim();
  const suffix=t.match(/\s+[—–-]\s+([^—–-]{2,60})$/);
  if(suffix){
    const tail=normalize(suffix[1]);
    const sourceNorm=normalize(s);
    if(tail && (sourceNorm.includes(tail)||tail.includes(sourceNorm)||/noticias|news|jornal|portal|receita federal|senado federal|camara dos deputados|ministerio da fazenda|agencia brasil/.test(tail))){
      t=t.slice(0,suffix.index).trim();
    }
  }
  return t;
}
function safeExternalUrl(value){
  try{
    const url=new URL(String(value||"").trim());
    if(url.username||url.password)return "";
    if(url.port&&url.port!==(url.protocol==="https:"?"443":"80"))return "";
    return url.protocol==="https:"||url.protocol==="http:"?url.href:"";
  }catch(_){return "";}
}
function isRelevant(item){
  const n=normalize((item.title||"")+" "+(item.summary||""));
  return /(reforma tributaria|\bibs\b|\bcbs\b|imposto seletivo|split payment|simples nacional|iva dual|tributacao do consumo|documentos fiscais|nota fiscal|credito tributario)/.test(n);
}
function isOfficialSource(source=""){
  return /(Receita Federal|Comitê Gestor|CGIBS|Senado Federal|Câmara dos Deputados|Tribunal de Contas|TCU|Diário Oficial|Planalto|Ministério da Fazenda|Agência Brasil|Sefaz|Secretaria da Fazenda|Portal Nacional da NFS-e|SVRS|ENCAT|Prefeitura)/i.test(source);
}
function regionFor(item){
  const n=normalize((item.title||"")+" "+(item.summary||"")+" "+(item.source||""));
  if(/espirito santo|capixab|sefaz es|sebrae es|vitoria/.test(n)) return "Espírito Santo";
  if(/sao paulo|rio de janeiro|minas gerais|parana|bahia|pernambuco|ceara|goias|santa catarina|rio grande do sul/.test(n)) return "Regional";
  return "Brasil";
}
function topicFor(item){
  const n=normalize((item.title||"")+" "+(item.summary||""));
  if(/simples nacional|mei\b|microempresa|empresa de pequeno porte/.test(n)) return "simples";
  if(/split payment|pagamento fracionado/.test(n)) return "split-payment";
  if(/documento fiscal|nota fiscal|nf e|nfs e|escrituracao|obrigacao acessoria/.test(n)) return "documentos-fiscais";
  if(/imposto seletivo|\bis\b/.test(n)) return "imposto-seletivo";
  if(/credito tributario|creditos tributarios|nao cumulatividade/.test(n)) return "creditos";
  if(/municipio|estado|sefaz|sebrae|capacitacao|setor|construcao|saude|agronegocio|varejo|industria|servicos/.test(n)) return "setorial";
  if(/\bibs\b|\bcbs\b|iva dual/.test(n)) return "ibs-cbs";
  return "geral";
}
function key(item){
  return normalize(item.title).replace(/\b(reforma tributaria|tributaria)\b/g,"").trim().slice(0,160);
}
async function googleNews(query){
  const qs=new URLSearchParams({q:query,hl:"pt-BR",gl:"BR",ceid:"BR:pt-419"});
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),4500);
  try{
    const r=await fetch("https://news.google.com/rss/search?"+qs.toString(),{
      headers:{Accept:"application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.8","User-Agent":"O-Brasil-Muda-de-Imposto-News/2.0 (+https://www.obrasilmudadeimposto.com.br/noticias-reforma.html)"},
      signal:ctrl.signal
    });
    if(!r.ok) return [];
    let xml="";const declared=Number(r.headers.get("content-length")||0);
    if(declared>1048576){try{await r.body?.cancel()}catch(_){} return [];}
    if(r.body&&typeof r.body.getReader==="function"){
      const reader=r.body.getReader(),decoder=new TextDecoder();let received=0;
      while(received<1048576){const{done,value}=await reader.read();if(done)break;
        received+=value.byteLength;xml+=decoder.decode(value,{stream:true});
        if(received>=1048576){try{await reader.cancel()}catch(_){} break;}}
      xml+=decoder.decode();
    }else{xml=(await r.text()).slice(0,1048576);}
    const blocks=xml.match(/<item>[\s\S]*?<\/item>/gi)||[];
    return blocks.slice(0,35).map(block=>{
      const source=stripHtml(tag(block,"source"))||"Fonte externa";
      const rawTitle=tag(block,"title");
      const title=cleanTitle(rawTitle,source);
      const rawDescription=tag(block,"description");
      const publishedAt=tag(block,"pubDate")||null;
      const url=safeExternalUrl(tag(block,"link"));
      const summary=excerpt(title,rawDescription);
      const item={
        id:"rss-"+normalize(title).replace(/\s+/g,"-").slice(0,110),
        date: publishedAt && !Number.isNaN(Date.parse(publishedAt)) ? new Date(publishedAt).toISOString().slice(0,10) : null,
        publishedAt,
        source,
        type:isOfficialSource(source)?"Fonte oficial":"Imprensa",
        region:"Brasil",
        title,
        summary,
        summaryType:summary?"fonte":"",
        summaryLabel:summary?"Resumo extraído da fonte":"",
        summaryOrigin:summary?"feed":"",
        url,
        provider:"Google News RSS"
      };
      return {...item,region:regionFor(item),topic:topicFor(item)};
    }).filter(x=>x.title&&x.url&&isRelevant(x));
  }catch(_){
    return [];
  }finally{
    clearTimeout(timer);
  }
}
function curatedItems(){
  return (curated.items||[]).map(x=>{
    const base={
      ...x,
      url:safeExternalUrl(x.url),
      publishedAt:x.date?x.date+"T12:00:00-03:00":null,
      provider:"Curadoria editorial",
      summaryType:"curadoria",
      summaryLabel:"Resumo da curadoria",
      summaryOrigin:"curadoria-editorial"
    };
    return {...base,region:x.region||regionFor(base),topic:x.topic||topicFor(base)};
  });
}
function itemTime(item){
  return Date.parse(item.publishedAt||item.date||0)||0;
}
function ageHours(item,now=Date.now()){
  const t=itemTime(item);
  return t?Math.max(0,(now-t)/3600000):24*365;
}
function preliminaryScore(item,now=Date.now()){
  const age=ageHours(item,now);
  let score=0;
  if(age<=12)score+=34;
  else if(age<=48)score+=28;
  else if(age<=7*24)score+=20;
  else if(age<=30*24)score+=10;
  else if(age<=90*24)score+=3;
  if(isOfficialSource(item.source)||/oficial/i.test(item.type||""))score+=12;
  if(item.region==="Espírito Santo")score+=5;
  if(item.summary)score+=6;
  return score;
}
function finalScore(item,now=Date.now()){
  let score=preliminaryScore(item,now);
  if(item.summaryType==="fonte")score+=18;
  else if(item.summaryType==="curadoria")score+=15;
  else if(item.summaryType==="titulo")score-=8;
  if(item.provider==="Curadoria editorial"&&ageHours(item,now)<=21*24)score+=8;
  if(item.summary&&item.summary.length>=180)score+=3;
  if(item.imageSource==="fonte"&&item.imageUrl)score+=8;
  else if(item.imageUrl)score+=2;
  return score;
}
function dedupe(items){
  const seen=new Set();
  const out=[];
  const ordered=[...items].sort((a,b)=>preliminaryScore(b)-preliminaryScore(a)||itemTime(b)-itemTime(a));
  for(const item of ordered){
    const k=key(item);
    if(!k||seen.has(k)||out.some(other=>likelySameEvent(item,other)))continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}
function selectItems(items,requested){
  const now=Date.now();
  const ranked=[...items].sort((a,b)=>finalScore(b,now)-finalScore(a,now)||itemTime(b)-itemTime(a));
  const selected=[];
  const topicCounts=new Map();
  const sourceCounts=new Map();
  const take=(item)=>{
    if(selected.includes(item))return false;
    selected.push(item);
    topicCounts.set(item.topic,(topicCounts.get(item.topic)||0)+1);
    sourceCounts.set(item.source,(sourceCounts.get(item.source)||0)+1);
    return true;
  };

  // Reserva editorial: fontes oficiais curadas e recentes não somem atrás do RSS.
  const reserveTarget=Math.min(4,Math.max(1,Math.ceil(requested/5)));
  const curatedRecent=ranked.filter(x=>x.provider==="Curadoria editorial"&&/oficial/i.test(x.type||"")&&ageHours(x,now)<=45*24);
  if(ranked[0])take(ranked[0]);
  for(const item of curatedRecent){
    if(selected.filter(x=>x.provider==="Curadoria editorial").length>=reserveTarget)break;
    take(item);
  }

  // Seleção gulosa com diversidade de tema e fonte, sem sacrificar atualidade.
  while(selected.length<requested){
    let best=null,bestScore=-Infinity;
    const curatedCap=Math.max(reserveTarget,Math.ceil(requested/3));
    const curatedCount=selected.filter(x=>x.provider==="Curadoria editorial").length;
    const hasLiveAlternative=ranked.some(x=>!selected.includes(x)&&x.provider!=="Curadoria editorial");
    for(const item of ranked){
      if(selected.includes(item))continue;
      if(item.provider==="Curadoria editorial"&&curatedCount>=curatedCap&&hasLiveAlternative)continue;
      let score=finalScore(item,now);
      score-=(topicCounts.get(item.topic)||0)*3;
      score-=(sourceCounts.get(item.source)||0)*5;
      if(item.summaryType==="titulo"&&selected.filter(x=>x.summaryType==="titulo").length>=Math.ceil(requested/2))score-=16;
      if(score>bestScore){best=item;bestScore=score;}
    }
    if(!best)break;
    take(best);
  }

  // Exibição cronológica: a qualidade decide a seleção, mas curadoria antiga
  // não esconde o noticiário recente.
  return selected.sort((a,b)=>itemTime(b)-itemTime(a)||finalScore(b,now)-finalScore(a,now));
}
function ensureSummary(item){
  if(item.summary)return ensureImage(item);
  return ensureImage({
    ...item,
    summary:fallbackSummary(item),
    summaryType:"titulo",
    summaryLabel:"Leitura rápida pelo título",
    summaryOrigin:"manchete-e-tema"
  });
}

const responseCache=new Map();
async function handler(req,res){
  if(req.method!=="GET"){
    res.setHeader("Allow","GET");
    return res.status(405).json({error:"Método não permitido."});
  }
  const requested=Math.max(3,Math.min(24,Number(req.query?.limit)||18));
  const cached=responseCache.get(requested);
  if(cached&&cached.expiresAt>Date.now()){
    res.setHeader("Cache-Control","public, s-maxage=1800, stale-while-revalidate=21600");
    return res.status(200).json(cached.body);
  }
  const queries=[
    '"reforma tributária" (IBS OR CBS OR "Imposto Seletivo" OR "split payment")',
    '"reforma tributária" "Simples Nacional"',
    '"reforma tributária" empresas municípios'
  ];
  const live=(await Promise.all(queries.map(q=>googleNews(q)))).flat();
  const curatedList=curatedItems();
  const deduped=dedupe([...live,...curatedList].filter(x=>x.title&&x.url));

  // Enriquece um conjunto maior que o exibido para o ranking poder preferir
  // matérias cuja fonte permitiu leitura, sem buscar centenas de páginas.
  const liveCandidates=deduped.filter(x=>x.provider!=="Curadoria editorial")
    .sort((a,b)=>preliminaryScore(b)-preliminaryScore(a)||itemTime(b)-itemTime(a))
    .slice(0,Math.min(30,Math.max(20,requested+8)));
  const candidateIds=new Set(liveCandidates.map(x=>x.id));
  const enrichCandidates=deduped.filter(x=>x.provider==="Curadoria editorial"||candidateIds.has(x.id));
  const enriched=await enrichItems(enrichCandidates,{concurrency:8,timeoutMs:2000,maxBytes:750000,deadlineMs:6500});
  const enrichedById=new Map(enriched.map(x=>[x.id,x]));
  const pool=enrichCandidates.map(x=>ensureSummary(enrichedById.get(x.id)||x));
  const items=selectItems(pool,requested).map(ensureSummary);
  const imageStats={
    fonte:items.filter(x=>x.imageSource==="fonte"&&x.imageUrl).length,
    portal:items.filter(x=>x.imageSource==="portal"&&x.imageUrl).length,
    sem_imagem:items.filter(x=>!x.imageUrl).length,
    total:items.length
  };
  const summaryStats={
    fonte:items.filter(x=>x.summaryType==="fonte").length,
    curadoria:items.filter(x=>x.summaryType==="curadoria").length,
    titulo:items.filter(x=>x.summaryType==="titulo").length,
    total:items.length
  };

  const body={
    ok:true,
    provider:"Google News RSS + leitura e imagem da fonte original + curadoria editorial",
    updated_at:new Date().toISOString(),
    automatic:true,
    criteria:"Notícias filtradas por relevância para a Reforma Tributária do Consumo. Resumos extrativos usam somente texto da fonte; quando a leitura é bloqueada, a leitura pelo título é identificada e não afirma fatos além da manchete. Mudanças legais só devem ser tratadas como regra vigente quando confirmadas por fonte oficial.",
    summary_stats:summaryStats,
    image_stats:imageStats,
    topics:[
      {key:"geral",label:"Geral"},
      {key:"ibs-cbs",label:"IBS e CBS"},
      {key:"simples",label:"Simples Nacional"},
      {key:"split-payment",label:"Split payment"},
      {key:"imposto-seletivo",label:"Imposto Seletivo"},
      {key:"documentos-fiscais",label:"Documentos fiscais"},
      {key:"creditos",label:"Créditos"},
      {key:"setorial",label:"Setorial e regional"}
    ],
    items
  };
  if(responseCache.size>=8)responseCache.delete(responseCache.keys().next().value);
  responseCache.set(requested,{body,expiresAt:Date.now()+10*60000});
  res.setHeader("Cache-Control","public, s-maxage=1800, stale-while-revalidate=21600");
  return res.status(200).json(body);
}

module.exports=handler;
module.exports._test={selectItems,finalScore,preliminaryScore,dedupe,ensureSummary};
