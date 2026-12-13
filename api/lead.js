const {originAllowed,isJson,bodyTooLarge,parseBody,sheetSafe,fetchWithTimeout}=require('../lib/api-guard.js');
const PROFILES=new Set(['Empresário ou gestor','Contador','Consultor','Advogado','Administrador ou economista','Outro']);
const SOURCES=/^(simulador|simulador-v3-diagnostico|\/simulador\/(guiado|v3)\/?)$/;
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método não permitido.'});}
  if(!originAllowed(req))return res.status(403).json({error:'Origem não permitida.'});
  if(!isJson(req))return res.status(415).json({error:'Content-Type não suportado.'});
  if(bodyTooLarge(req,4096))return res.status(413).json({error:'Payload muito grande.'});
  const webhook=process.env.GOOGLE_SHEETS_LEAD_WEBHOOK||'';
  if(!/^https:\/\/script\.google\.com\//.test(webhook)){
    return res.status(503).json({error:'Registro temporariamente indisponível.',code:'LEAD_NOT_CONFIGURED'});
  }
  const body=parseBody(req);
  if(!body)return res.status(400).json({error:'Payload inválido.'});
  const email=sheetSafe(body.email,160).toLowerCase();
  const profile=sheetSafe(body.profile,80);
  const source=sheetSafe(body.source||'simulador',120);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Informe um e-mail válido.'});
  if(!PROFILES.has(profile))return res.status(400).json({error:'Informe um perfil válido.'});
  if(!SOURCES.test(source))return res.status(400).json({error:'Origem do formulário inválida.'});
  if(body.consent!==true)return res.status(400).json({error:'É necessário autorizar o envio antes de registrar o contato.'});
  const payload={name:sheetSafe(body.name,100),email,whatsapp:sheetSafe(body.whatsapp,30),
    company:sheetSafe(body.company,120),profile,source,consent:true,submittedAt:new Date().toISOString()};
  try{
    const r=await fetchWithTimeout(webhook,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload),redirect:'follow'},8000);
    const text=await r.text();let data={};try{data=JSON.parse(text)}catch(_){data={ok:r.ok}}
    if(!r.ok||data?.ok===false)return res.status(502).json({error:'Não foi possível registrar o contato.'});
    return res.status(201).json({ok:true});
  }catch(_){return res.status(502).json({error:'Falha temporária ao registrar o contato.'});}
};
