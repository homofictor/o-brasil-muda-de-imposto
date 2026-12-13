const {validCnpjDigits,fetchWithTimeout}=require('../lib/api-guard.js');
const FIELDS=['cnpj','razao_social','nome_fantasia','descricao_situacao_cadastral','data_inicio_atividade','descricao_identificador_matriz_filial','porte','descricao_porte','natureza_juridica','descricao_natureza_juridica','cnae_fiscal','cnae_fiscal_descricao','municipio','uf','opcao_pelo_simples','opcao_pelo_mei','capital_social'];
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método não permitido.'});}
  const raw=String(req.query?.cnpj||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(raw.length!==14||!/^[A-Z0-9]{12}[0-9]{2}$/.test(raw))return res.status(400).json({error:'Formato de CNPJ inválido.'});
  if(/[A-Z]/.test(raw))return res.status(422).json({error:'O provedor gratuito atual ainda não oferece consulta para CNPJ alfanumérico.',code:'ALPHANUMERIC_PROVIDER_REQUIRED'});
  if(!validCnpjDigits(raw))return res.status(400).json({error:'Dígito verificador do CNPJ inválido.'});
  try{
    const r=await fetchWithTimeout('https://brasilapi.com.br/api/cnpj/v1/'+raw,
      {headers:{Accept:'application/json','User-Agent':'HomoFictor-Simulador-Reforma-Tributaria/3.0'}},7000);
    if(r.status===404)return res.status(404).json({error:'CNPJ não localizado na base pública.'});
    if(!r.ok)return res.status(502).json({error:'Não foi possível consultar o CNPJ agora.'});
    const source=await r.json().catch(()=>null);
    if(!source)return res.status(502).json({error:'Resposta inválida da base pública.'});
    const data={};for(const f of FIELDS)if(source[f]!==undefined)data[f]=source[f];
    data.cnaes_secundarios_count=Array.isArray(source.cnaes_secundarios)?source.cnaes_secundarios.length:null;
    res.setHeader('Cache-Control','s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({provider:'BrasilAPI / Minha Receita',data});
  }catch(_){return res.status(502).json({error:'Falha temporária ao consultar a base pública.'});}
};
