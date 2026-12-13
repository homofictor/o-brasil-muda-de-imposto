/* Leitura editorial e matéria original em popup dentro do portal. */
(function(){
 'use strict';
 const records=new Map();let layer=null,lastFocus=null,currentItem=null,readerTimer=null;
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const safe=s=>{try{const u=new URL(String(s||''),location.href);return ['https:','http:'].includes(u.protocol)?u.href:''}catch(_){return ''}};
 const date=s=>{if(!s)return 'Data não informada';const d=new Date(s.includes('T')?s:s+'T12:00:00');return Number.isNaN(d.getTime())?'Data não informada':d.toLocaleDateString('pt-BR')};
 const topic=t=>({'ibs-cbs':'IBS e CBS','simples':'Simples Nacional','split-payment':'Split payment','imposto-seletivo':'Imposto Seletivo','documentos-fiscais':'Documentos fiscais','creditos':'Créditos tributários','setorial':'Setores e regiões','geral':'Reforma Tributária'})[t]||'Reforma Tributária';
 const covers={'ibs-cbs':'/assets/news-covers/ibs-cbs.svg','simples':'/assets/news-covers/simples.svg','split-payment':'/assets/news-covers/split-payment.svg','imposto-seletivo':'/assets/news-covers/imposto-seletivo.svg','documentos-fiscais':'/assets/news-covers/documentos-fiscais.svg','creditos':'/assets/news-covers/creditos.svg','setorial':'/assets/news-covers/setorial.svg','geral':'/assets/news-covers/geral.svg'};
 const guidance={
  'simples':['O tema pode afetar a escolha de regime, o aproveitamento de créditos e a rotina de empresas do Simples Nacional e de seus contadores.','Na fonte, confira quem é alcançado, prazos, condições da opção e se há ato oficial publicado.'],
  'split-payment':['O tema interessa a empresas e contadores porque o recolhimento no pagamento pode repercutir no caixa, na conciliação e nos sistemas de cobrança.','Na fonte, confira o alcance do mecanismo, o cronograma e quais operações ou contribuintes são mencionados.'],
  'documentos-fiscais':['O tema interessa a empresas e escritórios porque documentos fiscais e obrigações acessórias exigem adaptação de sistemas, cadastros e rotinas.','Na fonte, confira leiaute, ambiente de implantação, data de entrada e contribuintes alcançados.'],
  'imposto-seletivo':['O tema interessa a empresas e contadores porque o Imposto Seletivo pode alterar preço, margem e decisões de portfólio nos setores citados.','Na fonte, confira produtos ou serviços alcançados, alíquotas mencionadas e vigência proposta ou publicada.'],
  'creditos':['O tema interessa a empresas e contadores porque créditos de IBS e CBS influenciam custo, preço, margem e capital de giro.','Na fonte, confira quais aquisições geram crédito, limites, comprovação exigida e período de aproveitamento.'],
  'ibs-cbs':['O tema interessa a empresas e contadores porque regras de IBS e CBS afetam regime, créditos, formação de preço e obrigações durante a transição.','Na fonte, confira se o texto trata de regra vigente, proposta ou interpretação, além de prazos e responsáveis pela implementação.'],
  'setorial':['O tema interessa a empresas e contadores do setor ou da região citada porque a adaptação pode envolver sistemas, contratos, preços e rotinas locais.','Na fonte, confira o setor ou ente envolvido, o alcance da medida e os próximos passos anunciados.'],
  'geral':['O tema interessa a empresas e contadores que acompanham decisões da transição e seus efeitos sobre regime, créditos, preço, margem e caixa.','Na fonte, confira se há decisão formal, prazo, órgão responsável e documento oficial relacionado.']
 };
 function fallback(item){
  const title=String(item.title||'um novo desdobramento da Reforma Tributária').replace(/[.!?]+$/,'');
  const lead=title.charAt(0).toLowerCase()+title.slice(1);
  const g=guidance[item.topic]||guidance.geral;
  return 'A manchete publicada por '+(item.source||'fonte original')+' indica que '+lead+'. '+g[0]+' '+g[1];
 }
 function summaryKind(item){
  if(item.summaryType==='curadoria')return {label:item.summaryLabel||'Resumo da curadoria',note:'Resumo preparado pela curadoria editorial a partir da fonte indicada. Confira o documento original antes de tratar qualquer ponto como regra vigente.'};
  if(item.summaryType==='titulo'||!item.summary)return {label:item.summaryLabel||'Leitura rápida pelo título',note:'A fonte não permitiu a leitura automática do texto completo. Esta leitura usa somente a manchete, a fonte, a data e o tema, sem afirmar fatos além do título.'};
  return {label:item.summaryLabel||'Resumo extraído da fonte',note:'Resumo extrativo montado somente com trechos publicados pela fonte. Não representa leitura integral da reportagem nem comprovação de mudança normativa.'};
 }
 function imageHtml(item){
  const cover=covers[item.topic]||covers.geral;
  const sourceImage=safe(item.imageUrl);
  const image=sourceImage||safe(cover);
  const credit=item.imageCredit||(sourceImage?'Imagem: '+(item.source||'fonte original'):'Capa editorial do portal');
  return '<figure class="rt-news-dialog-photo"><img src="'+esc(image)+'" data-news-cover="'+esc(cover)+'" data-news-cover-credit="Capa editorial do portal" alt="'+esc(item.imageAlt||('Imagem da matéria: '+(item.title||'')))+'" loading="eager" fetchpriority="high" decoding="async" referrerpolicy="no-referrer" width="1200" height="675"><figcaption>'+esc(credit)+'</figcaption></figure>';
 }
 function ensure(){
  if(layer)return layer;
  layer=document.createElement('div');layer.className='rt-news-dialog-layer';layer.hidden=true;
  layer.innerHTML='<div class="rt-news-dialog-scrim" data-news-dismiss></div><section class="rt-news-dialog" role="dialog" aria-modal="true" aria-labelledby="rtNewsDialogTitle" aria-describedby="rtNewsDialogDescription" tabindex="-1"><div class="rt-news-dialog-top"><span>LEITURA DA MATÉRIA · O BRASIL MUDA DE IMPOSTO</span><button class="rt-news-dialog-close" type="button" data-news-dismiss>Fechar <span aria-hidden="true">×</span></button></div><div id="rtNewsDialogContent"></div></section>';
  document.body.appendChild(layer);
  layer.addEventListener('click',e=>{
   if(e.target.closest('[data-news-dismiss]')){close();return;}
   if(e.target.closest('[data-news-open-reader]')){openReader();return;}
   if(e.target.closest('[data-news-back-summary]')){renderSummary();}
  });
  layer.addEventListener('error',e=>{
   const img=e.target;
   if(img&&img.tagName==='IMG'&&img.dataset.newsCover&&img.src!==new URL(img.dataset.newsCover,location.href).href){
    img.src=img.dataset.newsCover;
    const caption=img.closest('figure')?.querySelector('figcaption');
    if(caption)caption.textContent=img.dataset.newsCoverCredit||'Capa editorial do portal';
   }
  },true);
  return layer;
 }
 function renderSummary(){
  clearTimeout(readerTimer);
  const item=currentItem;if(!item)return;
  const dialog=layer.querySelector('.rt-news-dialog');
  dialog.classList.remove('is-reader');
  const kind=summaryKind(item);
  const title=esc(item.title||'Notícia da Reforma Tributária');
  const description=esc(item.summary&&String(item.summary).trim()?item.summary:fallback(item));
  document.getElementById('rtNewsDialogContent').innerHTML='<div class="rt-news-dialog-body"><div class="rt-news-dialog-meta"><span>'+esc(kind.label)+'</span><span>'+esc(item.topicLabel||topic(item.topic))+'</span><span>'+esc(item.source||'Fonte original')+'</span><span>'+esc(date(item.publishedAt||item.date))+'</span></div><h2 id="rtNewsDialogTitle">'+title+'</h2>'+imageHtml(item)+'<section class="rt-news-summary-card" aria-label="Resumo da matéria"><span>Resumo</span><p id="rtNewsDialogDescription" class="rt-news-dialog-text">'+description+'</p></section><div class="rt-news-dialog-notice"><strong>Nota editorial</strong><p>'+esc(kind.note)+'</p></div><div class="rt-news-dialog-actions"><button type="button" class="rt-news-dialog-original" data-news-open-reader>Ler reportagem na fonte original</button><button type="button" data-news-dismiss class="rt-news-dialog-secondary">Voltar ao portal</button></div></div>';
 }
 function openReader(){
  const item=currentItem;if(!item)return;
  const url=safe(item.resolvedUrl||item.url);if(!url)return;
  const dialog=layer.querySelector('.rt-news-dialog');
  dialog.classList.add('is-reader');
  dialog.scrollTop=0;
  document.getElementById('rtNewsDialogContent').innerHTML=
   '<div class="rt-news-reader">'+
    '<div class="rt-news-reader-head"><button type="button" class="rt-news-reader-back" data-news-back-summary>← Voltar ao resumo</button>'+
    '<div class="rt-news-reader-title"><strong id="rtNewsDialogTitle">'+esc(item.title||'Matéria original')+'</strong><span>'+esc(item.source||'Fonte original')+' · '+esc(date(item.publishedAt||item.date))+'</span></div>'+
    '<a class="rt-news-reader-external" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Abrir em nova aba ↗</a></div>'+
    '<p id="rtNewsDialogDescription" class="rt-news-reader-status" role="status">Carregando a matéria original dentro do portal. Alguns veículos bloqueiam a leitura incorporada por segurança ou paywall.</p>'+
    '<div class="rt-news-reader-frame-wrap"><iframe class="rt-news-reader-frame" title="Matéria original de '+esc(item.source||'fonte externa')+'" src="'+esc(url)+'" sandbox="allow-scripts allow-same-origin" referrerpolicy="strict-origin-when-cross-origin" loading="eager"></iframe>'+
    '<div class="rt-news-reader-fallback" hidden><strong>A fonte pode ter bloqueado a leitura incorporada.</strong><p>Se a área abaixo estiver em branco, o veículo não permitiu exibir a matéria dentro do portal. Você continua nesta página e pode voltar ao resumo ou abrir a fonte em nova aba.</p><div class="rt-news-dialog-actions"><button type="button" class="rt-news-dialog-secondary" data-news-back-summary>Voltar ao resumo</button><a class="rt-news-dialog-original" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Abrir fonte em nova aba ↗</a></div></div></div>'+
   '</div>';
  const frame=layer.querySelector('.rt-news-reader-frame');
  const status=layer.querySelector('.rt-news-reader-status');
  const fallbackBox=layer.querySelector('.rt-news-reader-fallback');
  let loaded=false;
  frame.addEventListener('load',()=>{
   loaded=true;
   status.textContent='Matéria solicitada à fonte original. Se a área estiver em branco ou pedir assinatura, o veículo bloqueou a leitura incorporada; use “Abrir em nova aba” ou volte ao resumo.';
  });
  clearTimeout(readerTimer);
  readerTimer=setTimeout(()=>{
   if(!loaded){
    status.textContent='A fonte demorou a responder ou bloqueou a leitura incorporada. O resumo continua disponível neste popup.';
    fallbackBox.hidden=false;
   }
  },8000);
  const back=layer.querySelector('[data-news-back-summary]');
  if(back)back.focus();
 }
 function open(item){
  const url=safe(item&& (item.resolvedUrl||item.url));if(!url)return;
  ensure();currentItem=item;lastFocus=document.activeElement;
  renderSummary();
  layer.hidden=false;document.body.classList.add('rt-news-dialog-open');layer.querySelector('.rt-news-dialog-close').focus();
  document.addEventListener('keydown',handleKey);
 }
 function close(){
  if(!layer||layer.hidden)return;
  clearTimeout(readerTimer);
  layer.hidden=true;document.body.classList.remove('rt-news-dialog-open');document.removeEventListener('keydown',handleKey);
  const content=document.getElementById('rtNewsDialogContent');if(content)content.innerHTML='';
  if(lastFocus&&typeof lastFocus.focus==='function'&&lastFocus.isConnected)lastFocus.focus();
 }
 function handleKey(e){
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key!=='Tab'||!layer||layer.hidden)return;
  const selectors='button:not(:disabled),a[href],iframe';
  const f=[...layer.querySelectorAll(selectors)].filter(el=>el.getClientRects().length&&!el.closest('[hidden]'));
  if(!f.length)return;
  if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}
  else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}
 }
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  const target=e.target&&e.target.nodeType===1?e.target:e.target?.parentElement;
  const link=target?.closest?.('[data-news-preview]');if(!link)return;
  const article=records.get(link.getAttribute('data-news-preview'));if(!article)return;
  e.preventDefault();e.stopPropagation();open(article);
 },true);
 window.BRMINewsPreview={register(namespace,items){(Array.isArray(items)?items:[]).forEach((x,i)=>records.set(namespace+':'+i,x))},close};
})();
