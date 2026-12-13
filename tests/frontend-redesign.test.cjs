const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const pages=['index.html','noticias-reforma.html','atualizacoes-reforma.html','biblioteca-academica.html','confianca-e-piloto.html','plataforma-demo.html','app/index.html','comunidade.html','feedback.html','simulador/guiado/index.html','simulador/v3/index.html','simples-decisao/index.html','diagnostico-caixa-2027.html','motor-rt-credito-360/index.html','360/index.html','empresa-360/index.html','bolsa-360/index.html'];
test('redesign perceptível está carregado nas páginas e ferramentas principais',()=>{
  for(const page of pages) assert.match(read(page),/platform-2027\.css\?v=20261213-redesign2/,page);
});
test('home mostra nova experiência, caminhos e fluxo de decisão',()=>{
  const home=read('index.html');
  for(const marker of ['Nova experiência da plataforma','Sou empresa','Sou escritório ou contador','platform-workflow','Monitorar','Simular','Decidir','Registrar','Dados fictícios']) assert.ok(home.includes(marker),marker);
});
test('sistema visual define foco, alvos, responsivo e impressão',()=>{
  const css=read('assets/platform-2027.css');
  for(const marker of [':focus-visible','min-height:44px','@media (max-width:640px)','@media print','overflow-x:hidden','.decision-hero','.guidedHero']) assert.ok(css.includes(marker),marker);
});
test('cache novo evita servir o frontend anterior',()=>{
  const sw=read('sw.js');
  assert.ok(sw.includes('brmi-pwa-20261213-redesign2'));
  assert.ok(sw.includes('/assets/platform-2027.css?v=20261213-redesign2'));
  assert.ok(sw.includes('20261213-news6'));
});
test('notícias preservam popup real e imagem no resumo',()=>{
  const js=read('assets/news-dialog-2026.js');
  assert.match(js,/window\.open/);assert.match(js,/Abrir matéria original em popup/);assert.match(js,/imageUrl|imagem/i);
});
