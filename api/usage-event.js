const {originAllowed,isJson,bodyTooLarge,parseBody}=require('../lib/api-guard.js');
const ALLOWED=new Set(['site_view','simulator_open','simulator_cta_click','cnpj_lookup_started',
 'cnpj_lookup_success','cnpj_lookup_failure','documents_selected','automation_mode_selected',
 'step_2','step_3','step_4','diagnosis_started','diagnosis_generated','report_opened',
 'lead_form_view','lead_saved','lead_email_prepared','lead_fallback_email','lead_skipped','feedback_email_prepared']);
const KEYS=new Set(['page','source','step','count','mode','profile','device']);
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método não permitido.'});}
  if(!originAllowed(req))return res.status(403).json({error:'Origem não permitida.'});
  if(!isJson(req))return res.status(415).json({error:'Content-Type não suportado.'});
  if(bodyTooLarge(req,2048))return res.status(413).json({error:'Payload muito grande.'});
  const body=parseBody(req);
  if(!body||!ALLOWED.has(String(body.event||'')))return res.status(400).json({error:'Evento inválido.'});
  const data={};
  for(const [k,v] of Object.entries(body.data||{})){
    if(!KEYS.has(k))continue;
    if(typeof v==='boolean'||typeof v==='number')data[k]=v;
    else if(typeof v==='string')data[k]=v.replace(/[^\w\-./ ]/g,'').slice(0,80);
  }
  console.log('BRMI_USAGE '+JSON.stringify({event:body.event,data,at:new Date().toISOString()}));
  return res.status(204).end();
};
