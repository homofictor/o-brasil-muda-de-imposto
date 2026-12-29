const curated=require("../data/noticias-reforma.json");
const {clean,normalize:editorialNormalize,xmlTag,excerpt,sameHeadline,likelySameEvent,parsePublisherRss,articleMetadata}=require("../lib/rt-news-editorial.js");
function normalize(value=""){return editorialNormalize(value);}
function stripHtml(value=""){return clean(value);}
function tag(block,name){return xmlTag(block,name);}
function cleanTitle(title,source){
  let t=stripHtml(title);
  const s=stripHtml(source);
  if(s && t.endsWith(" - "+s)) t=t.slice(0,-(" - "+s).length).trim();
  return t;
}
function safeExternalUrl(value){
  try{
    const url=new URL(String(value||"").trim());
    return url.protocol==="https:"||url.protocol==="http:"?url.href:"";
  }catch(_){return "";}
}
function isRelevant(item){
  const n=normalize((item.title||"")+" "+(item.summary||""));
  return /(reforma tributaria|imposto seletivo|split payment|simples nacional|iva dual|tributacao do consumo|\bibs\b|\bcbs\b)/.test(n) && !/cbs news|cbs sports|cbs television|\bnfl\b/.test(n);
}
function isOfficialSource(source=""){
  return /(Receita Federal|Comitê Gestor|CGIBS|Senado Federal|Câmara dos Deputados|Tribunal de Contas|TCU|Diário Oficial|Planalto|Ministério da Fazenda|Sefaz|Secretaria da Fazenda)/i.test(source);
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

const PUBLISHERS=[
 {source:"Agência Brasil",feed:"https://agenciabrasil.ebc.com.br/rss/economia/feed.xml",hosts:["agenciabrasil.ebc.com.br"]},
 {source:"Portal Contábeis",feed:"https://www.contabeis.com.br/rss/noticias/",hosts:["www.contabeis.com.br","contabeis.com.br"]},
 {source:"Portal Contábeis",feed:"https://www.contabeis.com.br/rss/artigos/",hosts:["www.contabeis.com.br","contabeis.com.br"]},
 {source:"InfoMoney",feed:"https://www.infomoney.com.br/feed/",hosts:["www.infomoney.com.br","infomoney.com.br"]},
 {source:"Money Times",feed:"https://www.moneytimes.com.br/feed/",hosts:["www.moneytimes.com.br","moneytimes.com.br"]},
 {source:"Jornal Contábil",feed:"https://jornalcontabil.com.br/feed/",hosts:["jornalcontabil.com.br","www.jornalcontabil.com.br"]}
];
function publisherUrl(value,hosts){
 try{const u=new URL(String(value||"").trim());return u.protocol==="https:"&&!u.username&&!u.password&&(!u.port||u.port==="443")&&hosts.includes(u.hostname.toLowerCase())?u.href:"";}catch{return "";}
}
// Fetch only fixed publisher hosts, never user-supplied arbitrary URLs or unchecked redirects.
async function boundedText(url,hosts,{timeout=4000,maxBytes=850000,accept="application/rss+xml,application/xml,text/xml,*/*;q=0.6"}={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
 try{
  let next=publisherUrl(url,hosts);
  for(let i=0;i<=2&&next;i++){
   const r=await fetch(next,{redirect:"manual",signal:ctrl.signal,headers:{Accept:accept,"User-Agent":"O-Brasil-Muda-de-Imposto/2.0"}});
   if([301,302,303,307,308].includes(r.status)){const location=r.headers.get("location");await r.body?.cancel().catch(()=>{});if(!location)return "";next=publisherUrl(new URL(location,next).href,hosts);continue;}
   if(!r.ok||!r.body){await r.body?.cancel().catch(()=>{});return "";}
   const reader=r.body.getReader(),decoder=new TextDecoder();let total=0,out="";
   try{while(total<maxBytes){const {done,value}=await reader.read();if(done)break;const bytes=value.subarray(0,maxBytes-total);total+=bytes.length;out+=decoder.decode(bytes,{stream:true});if(total>=maxBytes)break;}out+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
   return out;
  }
  return "";
 }catch{return "";}finally{clearTimeout(timer);}
}
async function googleNews(query){
 const qs=new URLSearchParams({q:query,hl:"pt-BR",gl:"BR",ceid:"BR:pt-419"});
 const xml=await boundedText("https://news.google.com/rss/search?"+qs.toString(),["news.google.com"]);
 return (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).slice(0,35).map(block=>{
  const source=stripHtml(tag(block,"source"))||"Fonte externa", title=cleanTitle(tag(block,"title"),source), raw=tag(block,"description"), publishedAt=tag(block,"pubDate")||null;
  const url=safeExternalUrl(tag(block,"link")),summary=excerpt(title,raw,source);
  const item={id:"rss-"+normalize(title).replace(/\s+/g,"-").slice(0,110),date:publishedAt&&!Number.isNaN(Date.parse(publishedAt))?new Date(publishedAt).toISOString().slice(0,10):null,publishedAt,source,type:isOfficialSource(source)?"Fonte oficial":"Imprensa",region:"Brasil",title,summary,summary_kind:summary?"publisher_excerpt":null,url,provider:"Google News RSS"};
  return {...item,region:regionFor(item),topic:topicFor(item)};
 }).filter(x=>x.title&&x.url&&isRelevant(x));
}
async function publisherFeed(p){
 const xml=await boundedText(p.feed,p.hosts);
 return parsePublisherRss(xml,p.source,value=>publisherUrl(value,p.hosts),45).filter(isRelevant).map(x=>({...x,id:"pub-"+normalize(x.title).replace(/\s+/g,"-").slice(0,110),type:"Imprensa",region:regionFor(x),topic:topicFor(x),_hosts:p.hosts}));
}
function curatedItems(){
 return (curated.items||[]).map(x=>{
  const base={...x,url:safeExternalUrl(x.url),publishedAt:x.publishedAt||(x.date?x.date+"T12:00:00-03:00":null),provider:"Curadoria editorial",summary_kind:"editorial"};
  return {...base,region:x.region||regionFor(base),topic:x.topic||topicFor(base)};
 });
}
function mergeNews(all,requested,now=Date.now()){
 const ready=all.filter(x=>x.title&&x.url&&typeof x.summary==="string"&&x.summary.trim().length>=35);
 // Priority on duplicate publication: original editorial synthesis; publisher RSS/metadata; aggregate feed.
 const quality=x=>x.summary_kind==="editorial"?3:x.provider==="RSS da publicação"||x.provider==="Publicação original"?2:1;
 ready.sort((a,b)=>quality(b)-quality(a));
 const seen=new Set(),deduped=[];
 for(const item of ready){const k=key(item);if(!k||seen.has(k)||deduped.some(other=>likelySameEvent(item,other)))continue;seen.add(k);const {_hosts,...cleanItem}=item;deduped.push(cleanItem);}
 deduped.sort((a,b)=>{
  const at=Date.parse(a.publishedAt||a.date||0)||0,bt=Date.parse(b.publishedAt||b.date||0)||0;
  const ar=now-at<=48*3600000?2:now-at<=7*86400000?1:0,br=now-bt<=48*3600000?2:now-bt<=7*86400000?1:0;
  // Keep current press and official publications in the same recent-news tier.
  return br-ar||bt-at||(isOfficialSource(b.source)?1:0)-(isOfficialSource(a.source)?1:0);
 });
 return deduped.slice(0,requested);
}
module.exports=async function handler(req,res){
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Método não permitido."});}
 const requested=Math.max(3,Math.min(24,Math.floor(Number(req.query?.limit)||18)));
 const queries=['"reforma tributária" (IBS OR CBS OR "Imposto Seletivo" OR "split payment")','"reforma tributária" "Simples Nacional"','"reforma tributária" empresas municípios'];
 const [live,feeds]=await Promise.all([Promise.all(queries.map(googleNews)),Promise.all(PUBLISHERS.map(publisherFeed))]);
 const google=live.flat(),publisher=feeds.flat(),editorial=curatedItems();
 // Enrich missing descriptions only when the RSS reveals a genuine publisher URL.
 // Never try to bypass Google News wrappers, paywalls or restricted content.
 const pending=publisher.filter(x=>!x.summary&&!editorial.some(y=>sameHeadline(x.title,y.title))).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,8);
 await Promise.all(pending.map(async item=>{
  const html=await boundedText(item.url,item._hosts,{timeout:2300,maxBytes:500000,accept:"text/html,application/xhtml+xml"});
  const summary=articleMetadata(html,item.title,item.source);
  if(summary){item.summary=summary;item.summary_kind="publisher_excerpt";item.provider="Publicação original";}
 }));
 const all=[...editorial,...publisher,...google];
 const items=mergeNews(all,requested);
 res.setHeader("Cache-Control","public, s-maxage=900, stale-while-revalidate=3600");
 return res.status(200).json({ok:true,provider:"RSS dos veículos + Google News RSS + curadoria editorial",updated_at:new Date().toISOString(),automatic:true,
  criteria:"Somente matérias com síntese editorial ou descrição factual da publicação. Manchetes sem conteúdo suficiente não são apresentadas como resumos. Notícias não comprovam alterações normativas.",
  summary_coverage:{displayed:items.length,with_summary:items.filter(x=>x.summary).length,publisher_feed_articles:publisher.length,publisher_with_summary:publisher.filter(x=>x.summary).length,headline_only:google.filter(x=>!x.summary).length,metadata_enriched:pending.filter(x=>!!x.summary).length},
  topics:[{key:"geral",label:"Geral"},{key:"ibs-cbs",label:"IBS e CBS"},{key:"simples",label:"Simples Nacional"},{key:"split-payment",label:"Split payment"},{key:"imposto-seletivo",label:"Imposto Seletivo"},{key:"documentos-fiscais",label:"Documentos fiscais"},{key:"creditos",label:"Créditos"},{key:"setorial",label:"Setorial e regional"}],items
 });
};
module.exports._test={mergeNews,publisherUrl,PUBLISHERS};
