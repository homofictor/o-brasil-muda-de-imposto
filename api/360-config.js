module.exports=function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método não permitido.'});}
  const url=process.env.SUPABASE_URL||'';
  const anonKey=process.env.SUPABASE_ANON_KEY||'';
  // Falha fechada: so expoe configuracao publica valida (host Supabase + chave anon/publishable).
  let hostOk=false;
  try{const u=new URL(url);hostOk=u.protocol==='https:'&&/\.supabase\.co$/.test(u.hostname);}catch(_){}
  const keyOk=/^(sb_publishable_|eyJ)/.test(anonKey)&&!/service_role/.test(anonKey);
  if(!hostOk||!keyOk)return res.status(503).json({configured:false});
  return res.status(200).json({configured:true,url,anonKey});
};
