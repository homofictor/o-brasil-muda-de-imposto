'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),api=require('../das-2027.js');
const cases=[["I",120000,10000,2027,400,61.32,0.68,136],["I",120000,10000,2029,400,62,13.6,122.4],["I",120000,10000,2033,400,62,136,0],["II",120000,10000,2032,450,63,57.6,86.4],["III",120000,10000,2031,600,93.6,60.3,140.7],["IV",120000,10000,2032,450,96.75,80.1,120.15],["V",120000,10000,2033,1550,265.83,217,0],["III",3600000,300000,2029,52530,8715.4,1873.44,13500],["IV",2400000,200000,2030,28685,6691.6,2432.56,8000]];
const close=(a,b)=>assert.ok(Math.abs(a-b)<.011,a+' != '+b);
for(const [anexo,rbt12,receita,ano,das,cbs,ibs,local] of cases)test(anexo+' '+ano+' fixture',()=>{const r=api.calcular({anexo,rbt12,receita,ano});close(r.dasTotal,das);close(r.cbs,cbs);close(r.ibs,ibs);close((r.partilha.ICMS||0)+(r.partilha.ISS||0),local)});
for(const anexo of ['I','II','III','IV','V'])for(let ano=2027;ano<=2033;ano++)for(const rbt12 of [180000,360000,720000,1800000,3600000])test(anexo+' '+ano+' '+rbt12+' reconciliação',()=>{const r=api.calcular({anexo,ano,rbt12,receita:rbt12/12});close(Object.values(r.partilha).reduce((a,b)=>a+b,0),r.dasTotal);assert.ok(Object.values(r.partilha).every(x=>x>=0));if(ano===2033)assert.equal((r.partilha.ICMS||0)+(r.partilha.ISS||0),0)});
test('ano não suportado',()=>assert.throws(()=>api.calcular({ano:2034,anexo:'I',rbt12:100000,receita:10000})));
test('sexta faixa bloqueada',()=>assert.throws(()=>api.calcular({ano:2033,anexo:'I',rbt12:3600001,receita:10000})));
