const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const pages=['index.html','noticias-reforma.html','atualizacoes-reforma.html','biblioteca-academica.html','confianca-e-piloto.html','plataforma-demo.html','app/index.html','comunidade.html','feedback.html','simulador/guiado/index.html','simulador/v3/index.html','simples-decisao/index.html','diagnostico-caixa-2027.html','motor-rt-credito-360/index.html','360/index.html','empresa-360/index.html','bolsa-360/index.html'];
function luminance(hex){const c=hex.replace('#','');const rgb=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4));return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];}
function contrast(a,b){const pair=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (pair[0]+0.05)/(pair[1]+0.05);}
test('shell único: mesmo cabeçalho e rodapé nas páginas e ferramentas principais',()=>{
  for(const page of pages){const html=read(page);
    assert.equal((html.match(/brmi-shell-header/g)||[]).length,1,page+' header');
    assert.equal((html.match(/brmi-shell-footer/g)||[]).length,1,page+' footer');
    assert.match(html,/platform-shell\.css\?v=20261213-shell1/,page);
    assert.doesNotMatch(html,/platform-2027\.css/,page);
    assert.ok(html.includes('O Brasil Muda de Imposto</strong>'),page+' marca legível');
  }
});
test('camada rejeitada foi removida',()=>{assert.equal(fs.existsSync(path.join(root,'assets/platform-2027.css')),false);});
test('home explica entrada, trabalho e saída sem anúncio de vitrine',()=>{
  const home=read('index.html');
  for(const marker of ['Sou empresa','Sou escritório ou contador','decision-flow','Entrada','Trabalho','Saída','Quem precisa decidir primeiro','Exemplo fictício','Monitorar','Simular','Decidir','Registrar']) assert.ok(home.includes(marker),marker);
  assert.doesNotMatch(home,/decision-announcement/);
});
test('escala tipográfica contida e foco visível',()=>{
  const css=read('assets/platform-shell.css');
  assert.match(css,/decision-copy h1\{font-size:clamp\(2rem,3\.6vw,2\.9rem\)/);
  assert.doesNotMatch(css,/6\.15rem|5\.4rem/);
  for(const marker of [':focus-visible','min-height:44px','@media (max-width:640px)','@media print','overflow-x:hidden','.brmi-shell-header','.brmi-shell-footer','.brmi-context-bar']) assert.ok(css.includes(marker),marker);
});
test('contraste WCAG AA dos pares principais',()=>{
  const pairs=[['#142433','#ffffff'],['#2c4356','#ffffff'],['#4d6172','#ffffff'],['#084f43','#ffffff'],['#ffffff','#084f43'],['#ffffff','#102a3e'],['#b9cbd8','#102a3e'],['#9fd8c6','#102a3e'],['#33240a','#f0cd85'],['#6d4a08','#fdf3dd'],['#155e91','#ffffff']];
  for(const pair of pairs) assert.ok(contrast(pair[0],pair[1])>=4.5,pair.join(' sobre ')+': '+contrast(pair[0],pair[1]).toFixed(2));
});
test('simuladores: contexto secundário, ids preservados e confiança compacta',()=>{
  const guided=read('simulador/guiado/index.html');
  for(const marker of ['brmi-context-bar','id="printBtn"','id="clearAllBtn"','id="erpCompanyContext"','id="erpStepMeta"','<details><summary>Finalidade, limites e próxima ação</summary>']) assert.ok(guided.includes(marker),marker);
  const v3=read('simulador/v3/index.html');
  for(const marker of ['brmi-context-bar','id="printBtn"','id="clearAllBtn"']) assert.ok(v3.includes(marker),marker);
});
test('cache novo evita servir o frontend anterior',()=>{
  const sw=read('sw.js');
  assert.ok(sw.includes('brmi-pwa-20261213-shell1'));
  assert.ok(sw.includes('/assets/platform-shell.css?v=20261213-shell1'));
  assert.ok(sw.includes('20261213-news6'));
});
test('notícias preservam popup real e imagem no resumo',()=>{
  const js=read('assets/news-dialog-2026.js');
  assert.match(js,/window\.open/);assert.match(js,/Abrir matéria original em popup/);assert.match(js,/imageUrl|imagem/i);
});
