/* Editorial hygiene adapted from ANALIZI's news reader. 
 * Real summaries only: prefer publisher synopsis; never manufacture facts from headlines.
 * Automatically extracted text is a short, attributed source excerpt, not an editorial paraphrase.
 */
const STOP=new Set(['para','com','sobre','brasil','reforma','tributaria','tributario','receita','federal','governo','novo','novos','nova','novas','pela','pelos','entre','como','mais','outros','outro','essa','esta','esse','este','apos','ainda','depois','antes','desde','todas','todos','sem','dos','das','uma','que','nos','nas','por','nao','sim','noticias']);
const ENT={amp:"&",nbsp:" ",quot:'"',apos:"'",lt:"<",gt:">",ndash:"–",mdash:"—",aacute:"á",eacute:"é",iacute:"í",oacute:"ó",uacute:"ú",atilde:"ã",otilde:"õ",acirc:"â",ecirc:"ê",ocirc:"ô",ccedil:"ç",agrave:"à",rsquo:"’",lsquo:"‘",ldquo:"“",rdquo:"”",hellip:"…"};
function decode(value=""){return String(value??"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
 if(key[0]==="#"){const hex=key[1]?.toLowerCase()==="x";const n=parseInt(key.slice(hex?2:1),hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):" ";}
 const v=ENT[key.toLowerCase()];return v===undefined?all:(key[0]===key[0].toUpperCase()&&/^[a-záéíóúãõçâêôà]$/i.test(v)?v.toUpperCase():v);
});}
function clean(value){
 return decode(decode(value)).replace(/<(?:script|style|figure|figcaption|noscript|iframe)\b[^>]*>[\s\S]*?<\/(?:script|style|figure|figcaption|noscript|iframe)>/gi," ")
 .replace(/<[^>]+>/g," ").replace(/\b(?:data-[\w-]+|alt|src|srcset|class|width|height|loading|decoding)\s*=\s*(?:"[^"]*"|'[^']*'|\S+)/gi," ")
 .replace(/\[\+?\d+\s*chars?\]/gi," ").replace(/\s+/g," ").trim();
}
function normalize(value){return clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function noise(value){const raw=String(value||""),t=clean(raw),n=normalize(t);
 return !t||/data-(?:image|photo|caption)|image-caption\s*=|\b(?:alt|srcset)\s*=/i.test(raw)||
 /^(?:foto|fotografia|imagem|credito da foto|creditos? da imagem|vista de|vista da|vista do|leia tambem|veja tambem|publicidade|newsletter|assine agora|clique aqui|confira mais|compartilhe|todos os direitos|the post|o post|acesse|cookies)\b/.test(n)||
 /\b(?:Getty Images|Reuters)\s*\//i.test(t)||/https?:\/\//i.test(t)||/^(?:conteudo indisponivel|nao ha informacoes|nao foi possivel|a fonte nao disponibilizou|resumo indisponivel)/.test(n);
}
const tokens=text=>new Set(normalize(text).split(" ").filter(t=>(t.length>=4||t==="ibs"||t==="cbs")&&!STOP.has(t)&&!/^\d+$/.test(t)));
function titleLike(title,text,source=""){
 const a=normalize(title),b=normalize(text),s=normalize(source);
 if(!a||!b||b===a||b===a+" "+s||b===s)return true;
 const x=new Set(a.split(" ")),y=b.split(" ");let extra=y.filter(t=>t.length>2&&!x.has(t)&&!s.split(" ").includes(t));
 return extra.length<4 && y.length<=x.size+6;
}
function shortExcerpt(text,maxWords=24){
 const parts=text.split(/\s+/);if(parts.length<=maxWords)return text;
 const head=parts.slice(0,maxWords).join(" ");
 // Prefer a complete, meaningful first sentence; otherwise mark the cut.
 const end=Math.max(head.lastIndexOf(". "),head.lastIndexOf("! "),head.lastIndexOf("? "));
 return end>=65?head.slice(0,end+1):head.replace(/[,:;\-/]+$/,"")+"…";
}
function excerpt(title,description,source=""){
 // Test markup noise after removing complete photo elements; refuse broken captions.
 let raw=String(description||"").replace(/<(?:figure|figcaption)\b[^>]*>[\s\S]*?<\/(?:figure|figcaption)>/gi," ").replace(/<img\b[^>]*>/gi," ");
 if(noise(raw))return "";
 let out=clean(raw);
 if(title&&out.toLowerCase().startsWith(String(title).toLowerCase()))out=out.slice(String(title).length).replace(/^[. :\-–—]+/,"").trim();
 out=out.replace(/(?:\s+the post\s+|\s+o post\s+|\s+leia tamb[eé]m\s*[:.]|\s+veja tamb[eé]m\s*[:.])[\s\S]*$/i,"").trim();
 if(noise(out)||out.length<48||out.split(/\s+/).length<8||titleLike(title,out,source))return "";
 return shortExcerpt(out);
}
function sameHeadline(a,b){
 const x=normalize(a),y=normalize(b);if(!x||!y)return false;
 if(x===y||x.length>=45&&(y.startsWith(x+" ")||x.startsWith(y+" ")))return true;
 const as=tokens(a),bs=tokens(b);if(as.size<4||bs.size<4)return false;
 let n=0;for(const w of as)if(bs.has(w))n++;
 return n/Math.min(as.size,bs.size)>=.86&&n/(as.size+bs.size-n)>=.75;
}
function likelySameEvent(a,b){
 if(sameHeadline(a.title,b.title)){const ad=Date.parse(a.publishedAt||a.date||""),bd=Date.parse(b.publishedAt||b.date||"");return !(Number.isFinite(ad)&&Number.isFinite(bd)&&Math.abs(ad-bd)>5*86400000);}
 return false;
}
function xmlTag(block,name){const m=String(block||"").match(new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+name+">","i"));return m?decode(m[1]).trim():"";}
function parsePublisherRss(xml,source,allowedUrl,max=35){
 const articles=[],seen=new Set();
 for(const block of (String(xml||"").match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).slice(0,max)){
  const title=clean(xmlTag(block,"title")),url=allowedUrl(xmlTag(block,"link")),d=Date.parse(xmlTag(block,"pubDate")||xmlTag(block,"dc:date"));
  if(!title||!url||seen.has(url)||!Number.isFinite(d)||d>Date.now()+3600000)continue;
  seen.add(url);const description=xmlTag(block,"description"),content=xmlTag(block,"content:encoded");
  const summary=excerpt(title,description,source)||excerpt(title,content,source);
  articles.push({title,url,source,publishedAt:new Date(d).toISOString(),date:new Date(d).toISOString().slice(0,10),summary,summary_kind:summary?"publisher_excerpt":null,provider:"RSS da publicação"});
 }return articles;
}
function readAttrs(tag){const attrs={};for(const m of String(tag).matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]??"");return attrs;}
function articleMetadata(html,title,source){
 const meta={};for(const m of String(html||"").matchAll(/<meta\b[^>]*>/gi)){const a=readAttrs(m[0]);const k=(a.property||a.name||"").toLowerCase();if(k&&a.content&&!meta[k])meta[k]=a.content;}
 const nodes=[];function walk(v){if(Array.isArray(v)){v.forEach(walk);return}if(!v||typeof v!=="object")return;nodes.push(v);if(v["@graph"])walk(v["@graph"]);}
 for(const m of String(html||"").matchAll(/<script\b([^>]*?)>([\s\S]*?)<\/script>/gi)){if(readAttrs(m[1]).type!=="application/ld+json")continue;try{walk(JSON.parse(m[2]));}catch{}}
 const news=nodes.filter(n=>/NewsArticle|Article|ReportageNewsArticle/i.test([n["@type"]].flat().join(" ")));
 const h=clean(meta["og:title"]||meta["twitter:title"]||news.find(n=>n.headline)?.headline||String(html).match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||"");
 if(h&&!sameHeadline(title,h))return "";
 if(!h&&!news.some(n=>sameHeadline(title,n.headline||"")))return "";
 // Only public metadata or publicly visible article lead. No requests to unlock content.
 for(const value of [...news.filter(n=>!n.headline||sameHeadline(title,n.headline)).map(n=>n.description),meta["og:description"],meta.description,meta["twitter:description"]]){
  const result=excerpt(title,value,source);if(result)return result;
 }
 // Use only an article-scoped paragraph, skip paywall text and generic boilerplate.
 const article=String(html||"").match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||"";
 if(/(?:assine para continuar|conte[uú]do exclusivo para assinantes|subscriber.only|paywall)/i.test(article))return "";
 for(const m of article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)){const result=excerpt(title,m[1],source);if(result&&tokens(result).size>=4)return result;}
 return "";
}
module.exports={decode,clean,normalize,excerpt,sameHeadline,likelySameEvent,parsePublisherRss,articleMetadata,xmlTag};