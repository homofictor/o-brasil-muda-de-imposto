const test=require("node:test");
const assert=require("node:assert/strict");
const {excerpt,parsePublisherRss,articleMetadata,sameHeadline}=require("../lib/rt-news-editorial.js");
const handler=require("../api/noticias-reforma.js");
const {mergeNews,publisherUrl}=handler._test;
const title="Reforma Tributária: empresas iniciam nova fase de emissão de notas";
const desc="O novo cronograma detalha etapas de adaptação dos sistemas contábeis, com datas diferentes para cada grupo de contribuintes.";
test("Google headline repeated with source is not a summary",()=>{
 assert.equal(excerpt(title,'<a href="https://news.google.com/">'+title+'</a> <font color="#6f6f6f">Jornal Exemplo</font>',"Jornal Exemplo"),"");
 assert.equal(excerpt(title,""),"");
});
test("Source description is useful and is limited to 24 words",()=>{
 const result=excerpt(title,desc+" A matéria apresenta procedimentos e datas para os diversos documentos eletrônicos.");
 assert.ok(result.includes("cronograma"));assert.ok(result.split(/\s+/).length<=24);
 assert.equal(excerpt(title,'Crédito da foto: exemplo. <img src="https://example.org/asset.jpg">'),"");
});
test("Recognises publisher RSS and refuses arbitrary and off-domain URLs",()=>{
 const hosts=["example.org"];
 const xml='<rss><channel><item><title>'+title+'</title><link>https://example.org/materia</link><description><![CDATA[<p>'+desc+'</p>]]></description><pubDate>'+new Date().toUTCString()+'</pubDate></item><item><title>'+title+'</title><link>https://127.0.0.1/private</link><description>'+desc+'</description><pubDate>'+new Date().toUTCString()+'</pubDate></item></channel></rss>';
 const rows=parsePublisherRss(xml,"Jornal Exemplo",v=>publisherUrl(v,hosts));
 assert.equal(rows.length,1);assert.equal(rows[0].summary_kind,"publisher_excerpt");assert.ok(rows[0].summary.includes("cronograma"));
 for(const url of ["http://example.org/x","https://example.org@evil.example/x","https://example.org:123/x","https://example.org.evil/x","https://localhost/x","https://example.org@127.0.0.1/x"])assert.equal(publisherUrl(url,hosts),"");
});
test("Public metadata genuine article, not unrelated homepage or photo caption",()=>{
 const html='<html><meta property="og:title" content="'+title+'"><meta name="description" content="'+desc+'"><article><p>Texto do artigo.</p></article></html>';
 assert.ok(articleMetadata(html,title,"Jornal Exemplo").includes("cronograma"));
 assert.equal(articleMetadata(html,"Outra notícia sobre ações","Jornal Exemplo"),"");
 assert.equal(articleMetadata('<meta property="og:title" content="'+title+'"><meta name="description" content="Foto: teste">',title,"Jornal Exemplo"),"");
});
test("Dedup favours verified editorial or publisher summary instead of empty aggregator",()=>{
 const now=Date.now(),publishedAt=new Date(now).toISOString(),empty={title,url:"https://news.google.com/rss/articles/a",source:"Jornal Exemplo",publishedAt,summary:"",provider:"Google News RSS"};
 const rss={...empty,url:"https://example.org/materia",summary:desc,summary_kind:"publisher_excerpt",provider:"RSS da publicação",_hosts:["example.org"]};
 const editorial={...rss,summary_kind:"editorial",provider:"Curadoria editorial"};
 const rows=mergeNews([empty,rss,editorial,{...empty,title:"Sem material suficiente"}],24,now);
 assert.equal(rows.length,1);assert.equal(rows[0].summary_kind,"editorial");assert.equal(rows[0].url,"https://example.org/materia");assert.ok(!rows[0]._hosts);
 assert.ok(sameHeadline(title,title+" - Jornal Exemplo"));
});
test("Feed handler produces nonempty attributed summaries and excludes headline-only results",async()=>{
 const oldFetch=global.fetch;
 global.fetch=async url=>{
   const u=new URL(url),today=new Date().toUTCString();
   if(u.hostname==="news.google.com")return new Response('<rss><channel><item><title>'+title+' - Jornal Exemplo</title><source>Jornal Exemplo</source><link>https://news.google.com/rss/articles/a</link><description><![CDATA[<a>'+title+'</a> Jornal Exemplo]]></description><pubDate>'+today+'</pubDate></item></channel></rss>');
   if(u.hostname==="agenciabrasil.ebc.com.br")return new Response('<rss><channel><item><title>'+title+'</title><link>https://agenciabrasil.ebc.com.br/materia-exemplo</link><description>'+desc+'</description><pubDate>'+today+'</pubDate></item></channel></rss>');
   return new Response("",{status:503});
 };
 try{
  let payload,status;const res={setHeader(){},status(x){status=x;return this},json(x){payload=x;return x;}};
  await handler({method:"GET",query:{limit:24}},res);
  assert.equal(status,200);assert.equal(payload.items.length,24);assert.equal(payload.summary_coverage.with_summary,24);assert.ok(payload.items.every(x=>x.summary.trim().length>=35));assert.ok(payload.items.some(x=>x.url==="https://agenciabrasil.ebc.com.br/materia-exemplo"));assert.ok(payload.items.every(x=>!x.url.includes("news.google.com/rss/articles/a")));
 }finally{global.fetch=oldFetch;}
});

test("Frontend shares one feed request and displays dated editorial fallback if both routes fail",async()=>{
 const vm=require("node:vm"),fs=require("node:fs");
 let requests=0;
 const context={window:{},document:{addEventListener(){}},URL,AbortController,setTimeout,clearTimeout,fetch:async()=>{requests++;throw Error("network unavailable")}};
 vm.runInNewContext(fs.readFileSync(require.resolve("../assets/news-dialog-2026.js"),"utf8"),context);
 const [full,home]=await Promise.all([context.window.BRMINewsPreview.loadFeed(24),context.window.BRMINewsPreview.loadFeed(8)]);
 assert.equal(requests,2);assert.equal(full.items.length,24);assert.equal(home.items.length,8);
 assert.equal(full.fallback,true);assert.equal(full.updated_at,"2026-12-29");
 assert.ok(full.items.every(x=>x.summary.length>=35&&x.summary_kind==="editorial"&&x.url.startsWith("https://")));
});
