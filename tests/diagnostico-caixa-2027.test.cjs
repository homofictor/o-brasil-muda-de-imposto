const test=require('node:test');const assert=require('node:assert/strict');const {caixa,antecipacao}=require('../assets/diagnostico-caixa-2027.js');
test('DAS adicional e lacuna',()=>assert.deepEqual(caixa({sem:8000,com:20000,reserva:5000}),{adicional:12000,insuficiencia:7000}));
test('Reserva suficiente',()=>assert.equal(caixa({sem:100,com:150,reserva:80}).insuficiencia,0));
test('DAS menor e dado ausente bloqueados',()=>{assert.throws(()=>caixa({sem:100,com:90,reserva:0}));assert.throws(()=>caixa({sem:null,com:0,reserva:0}));});
test('Créditos segregados com tributos inclusos',()=>{const r=antecipacao({desconto:2200,di:1000,cbs:6,ibs:4,elegivel:true});assert.equal(r.cbs,65.45);assert.equal(r.ibs,43.64)});
test('Sem crédito se diferença não positiva',()=>assert.equal(antecipacao({desconto:100,di:120,cbs:6,ibs:4,elegivel:true}).base,0));
test('Bloqueios de elegibilidade e alíquota',()=>{assert.throws(()=>antecipacao({desconto:100,di:0,cbs:1,ibs:1,elegivel:false}));assert.throws(()=>antecipacao({desconto:100,di:0,cbs:110,ibs:0,elegivel:true}));});
