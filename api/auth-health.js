const {fetchWithTimeout}=require('../lib/api-guard.js');
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método não permitido.'});}
  const url=process.env.SUPABASE_URL||'',key=process.env.SUPABASE_ANON_KEY||'';
  let hostOk=false;try{const u=new URL(url);hostOk=u.protocol==='https:'&&/\.supabase\.co$/.test(u.hostname);}catch(_){}
  const keyOk=/^(sb_publishable_|eyJ)/.test(key)&&!/service_role/.test(key);
  if(!hostOk||!keyOk)return res.status(503).json({ok:false,configured:false,external:{google:false}});
  try{
    // Chave publishable nao e JWT: enviar somente apikey, sem cabecalho de portador.
    const r=await fetchWithTimeout(url.replace(/\/$/,'')+'/auth/v1/settings',{headers:{apikey:key,Accept:'application/json'}},5000);
    if(!r.ok)return res.status(502).json({ok:false,configured:true,external:{google:false},upstreamStatus:r.status});
    const settings=await r.json().catch(()=>({}));
    return res.status(200).json({ok:true,configured:true,external:{google:settings?.external?.google===true}});
  }catch(e){return res.status(502).json({ok:false,configured:true,external:{google:false},upstreamError:String(e?.name||'fetch_error').slice(0,40)});}
};
