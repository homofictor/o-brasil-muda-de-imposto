/* Destaques jornalísticos em linguagem editorial: sem imagens com textos embutidos ou manchetes sobrepostas. */
(async function(){
'use strict';
const grid=document.getElementById('newsHomeGrid');
if(!grid)return;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const safe=s=>{try{const u=new URL(String(s||''));return ['https:','http:'].includes(u.protocol)?u.href:''}catch(_){return ''}};
const fmt=s=>{if(!s)return 'Data não informada';const d=new Date(s.includes('T')?s:s+'T12:00:00');return Number.isNaN(d.getTime())?'Data não informada':d.toLocaleDateString('pt-BR')};
const topics={'ibs-cbs':'IBS e CBS','simples':'Simples Nacional','split-payment':'Split payment','imposto-seletivo':'Imposto Seletivo','documentos-fiscais':'Documentos fiscais','creditos':'Créditos','setorial':'Impactos setoriais'};
const render=(n,i)=>{
 const title=esc(n.title),label=esc(n.topicLabel||topics[n.topic]||'Reforma Tributária');
 const url=esc(safe(n.url)),date=esc(fmt(n.publishedAt||n.date)),source=esc(n.source||'Fonte externa');
 const head='<span class="rt-news-topic">'+label+'</span>';
 const summary='<p class="rt-news-preview-summary">'+esc(n.summary)+'</p>';
 const meta='<div class="news-home-source"><span>'+source+'</span><span>'+date+'</span></div>';
 if(i===0){
  return '<a class="news-home-card featured" href="'+url+'" data-news-preview="home:0" aria-haspopup="dialog"><div class="news-feature-copy"><div class="rt-news-leading"><span class="rt-news-overline">Notícia em destaque</span>'+head+'</div><div class="rt-news-feature-body"><h3>'+title+'</h3>'+summary+meta+'<span class="rt-news-read">Ler resumo</span></div></div></a>';
 }
 return '<a class="news-home-card rt-news-side" href="'+url+'" data-news-preview="home:'+i+'" aria-haspopup="dialog"><div class="rt-news-side-copy">'+head+'<h3>'+title+'</h3>'+summary+meta+'<span class="rt-news-read">Ler resumo</span></div></a>';
};
try{
 const data=await window.BRMINewsPreview.loadFeed(8),items=data.items.filter(n=>n&&n.title&&safe(n.url)&&n.summary).slice(0,4);
 if(!items.length)throw Error('feed empty');
 if(window.BRMINewsPreview)window.BRMINewsPreview.register('home',items);
 grid.innerHTML=items.map(render).join('');
 const stamp=document.getElementById('newsHomeChecked');
 if(stamp)stamp.textContent=(data.fallback?'Seleção editorial disponível em ':'Feed consultado em ')+fmt(data.updated_at)+'. Resumos com identificação do veículo.';
}catch(_){grid.innerHTML='<div class="news-home-empty">O radar está temporariamente indisponível. <a href="/noticias-reforma.html">Abrir página de notícias</a>.</div>';}
})();