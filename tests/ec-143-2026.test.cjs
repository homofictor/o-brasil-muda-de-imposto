const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('EC 143/2026 registrada e card antigo de proposta removido',()=>{
  const index=read('index.html');
  assert.match(index,/EC 143\/2026/);
  assert.match(index,/IPI mantido até o Imposto Seletivo entrar em vigor/);
  assert.doesNotMatch(index,/A proposta ainda depende de aprovação/);
  assert.doesNotMatch(index,/Proposta constitucional · IPI/);
});

test('Radar detalha fato, vigência, impactos e limites',()=>{
  const page=read('atualizacoes-reforma.html');
  assert.match(page,/id="ec-143-2026"/);
  assert.match(page,/promulgada em 11 de dezembro de 2026/);
  assert.match(page,/edição extra do Diário Oficial da União/);
  assert.match(page,/CIDE digital/);
  assert.match(page,/80% do demonstrativo/);
  assert.match(page,/créditos de PIS\/Pasep e Cofins compensados com débitos de CBS/);
  assert.doesNotMatch(page,/alíquota de 5%/i);
});

test('Simuladores avisam limite do motor sem presumir IPI zerado',()=>{
  for(const f of ['simulador/guiado/index.html','simulador/v3/index.html','simples-decisao/index.html','diagnostico-caixa-2027.html','motor-rt-credito-360/index.html']){
    const page=read(f);
    assert.match(page,/Limite EC 143\/2026/,f);
    assert.match(page,/Não presuma IPI zerado em janeiro de 2027/,f);
  }
});
