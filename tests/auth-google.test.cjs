const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('auth-health expoe somente google booleano e nao usa Bearer com publishable',()=>{
 const s=read('api/auth-health.js');assert.match(s,/external:\{google:/);assert.doesNotMatch(s,/Authorization/);assert.match(s,/apikey:key/);
});
test('cadastro prioriza Google sem checkbox e mantem email',()=>{
 const s=read('cadastro.html');assert.ok(s.indexOf('Continuar com Google')<s.indexOf('id="authForm"'));assert.doesNotMatch(s,/googleTerms/);assert.match(s,/ou use e-mail e senha/);assert.match(s,/Sem cobrança/);
 const js=read('assets/cadastro.js');assert.match(js,/signInWithOAuth\(\{provider:'google'/);assert.match(js,/oauth_return/);assert.doesNotMatch(js,/googleTerms/);
});
test('retornos internos sem open redirect',()=>{
 const login=read('360/login.html');assert.doesNotMatch(login,/location\.replace\(next\)/);assert.match(login,/location\.replace\(nextPath\(\)\)/);
 const confirm=read('auth/confirm.html');assert.match(confirm,/u\.origin===location\.origin/);assert.match(confirm,/Acesso cancelado/);
 const cad=read('assets/cadastro.js');assert.match(cad,/url\.origin===location\.origin/);
});
test('callback unico e sessao persistente',()=>{
 assert.match(read('360/auth.js'),/\/auth\/confirm\.html\?next=/);assert.match(read('360/auth.js'),/persistSession:true/);
 assert.match(read('assets/cadastro.js'),/\/auth\/confirm\.html\?next=/);assert.match(read('assets/cadastro.js'),/persistSession:true/);
});
test('auth sem cache',()=>{const v=JSON.parse(read('vercel.json'));for(const src of ['/cadastro.html','/auth/(.*)','/360/login.html'])assert.ok(v.headers.some(h=>h.source===src&&h.headers.some(x=>x.key==='Cache-Control'&&/no-store/.test(x.value))),src)});
