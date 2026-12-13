const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const R=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(R,p),'utf8');
const {sheetSafe,validCnpjDigits,originAllowed}=require('../lib/api-guard.js');
const {isPrivateIp,validatePublicUrl}=require('../lib/rt-news-editorial.js');

test('confianca sem precos nem oferta nao aprovada, com noindex',()=>{
  const s=read('confianca-e-piloto.html');
  assert.doesNotMatch(s,/R\$ ?(59|249|299|349)/);assert.doesNotMatch(s,/garantia de 30 dias|14 dias sem cartão/);
  assert.match(s,/noindex/);assert.match(s,/em definição/);assert.match(s,/desenho previsto/);
  assert.doesNotMatch(read('sitemap.xml'),/confianca-e-piloto|plataforma-demo/);
  assert.match(read('sitemap.xml'),/noticias-reforma/);assert.match(s,/piloto em formação/);assert.match(read('index.html'),/Confiança e piloto/);
});
test('feedback reconhece piloto e plataforma sem avaliacao',()=>{
  const s=read('feedback.html');
  assert.match(s,/origemParam==='piloto'/);assert.match(s,/Interesse no piloto/);
  assert.match(s,/ratingField.*hidden=true/);assert.match(s,/aria-live="polite"/);
});
test('formula injection neutralizada e CNPJ validado',()=>{
  assert.equal(sheetSafe('=2+2'),"'=2+2");assert.equal(sheetSafe('@SUM(A1)'),"'@SUM(A1)");
  assert.equal(sheetSafe('Empresa Alfa'),'Empresa Alfa');
  assert.equal(validCnpjDigits('11222333000181'),true);
  assert.equal(validCnpjDigits('11222333000182'),false);
  assert.equal(validCnpjDigits('11111111111111'),false);
});
test('lead sem fallback hardcoded e sem probe',()=>{
  const s=read('api/lead.js');
  assert.doesNotMatch(s,/script\.google\.com\/macros/);assert.doesNotMatch(s,/probe/);
  assert.match(s,/LEAD_NOT_CONFIGURED/);assert.match(read('integrations/google-sheets-leads/Code.gs'),/PROFILES/);
});
test('origem restrita nas APIs POST',()=>{
  assert.equal(originAllowed({headers:{origin:'https://www.obrasilmudadeimposto.com.br'}}),true);
  assert.equal(originAllowed({headers:{origin:'https://evil.example'}}),false);
  assert.equal(originAllowed({headers:{}}),false);
});
test('noticias: portas e faixas privadas ampliadas',async()=>{
  assert.equal(isPrivateIp('100.64.1.1'),true);assert.equal(isPrivateIp('203.0.113.9'),true);
  assert.equal(isPrivateIp('8.8.8.8'),false);
  assert.equal(await validatePublicUrl('https://example.com:8443/x',{skipDns:true}),null);
  assert.ok(await validatePublicUrl('https://example.com:443/x',{skipDns:true}));
  assert.equal(await validatePublicUrl('http://127.0.0.1/x',{skipDns:true}),null);
});
test('ferramentas com faixa de confianca e app no guiado',()=>{
  for(const p of ['simulador/guiado/index.html','simulador/v3/index.html','simples-decisao/index.html',
   'simples-decisao/transicao.html','diagnostico-caixa-2027.html','motor-rt-credito-360/index.html',
   '360/index.html','empresa-360/index.html','bolsa-360/index.html'])
    assert.match(read(p),/brmi-trust/,p);
  assert.doesNotMatch(read('app/index.html'),/\/simulador\/v3\//);
  assert.match(read('360/index.html'),/Carteira 360[\s\S]{0,200}Indisponível/);
});
test('divergencia 16,41 x 16,42 documentada, nao mascarada',()=>{
  // Registro de regressao: DAS usa 16.41 e motor V3 usa 16.42 no Anexo III.
  // Nao corrigir sem fonte oficial; este teste falha se alguem alinhar em silencio.
  assert.match(read('simples-decisao/das-2027.js'),/16\.41/);
  assert.match(read('simulador/v3/data.js'),/16\.42/);
});
test('headers de seguranca e vercelignore',()=>{
  const cfg=JSON.parse(read('vercel.json'));const flat=JSON.stringify(cfg);
  for(const h of ['nosniff','Referrer-Policy','Permissions-Policy','X-Frame-Options','Content-Security-Policy-Report-Only'])
    assert.match(flat,new RegExp(h));
  assert.match(read('.vercelignore'),/tests\//);assert.match(read('.vercelignore'),/\*\.sql/);
});
