const {fetchWithTimeout}=require('../lib/api-guard.js');
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método não permitido.'});}
  const url=process.env.SUPABASE_URL||'',key=process.env.SUPABASE_ANON_KEY||'';
  let hostOk=false;try{const u=new URL(url);hostOk=u.protocol==='https:'&&/\.supabase\.co$/.test(u.hostname);}catch(_){}
  if(!hostOk||!key)return res.status(503).json({ok:false,configured:false});
  try{
    const r=await fetchWithTimeout(url.replace(/\/$/,'')+'/auth/v1/settings',
      {headers:{apikey:key,Authorization:'Bearer '+key}},5000);
    return res.status(r.ok?200:502).json({ok:r.ok,configured:true});
  }catch(_){return res.status(502).json({ok:false,configured:true});}
};
