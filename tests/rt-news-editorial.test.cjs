const test = require('node:test');
const assert = require('node:assert/strict');
const {
  excerpt,
  summarizeText,
  extractArticleSummary,
  extractArticleImage,
  validateImageCandidate,
  ensureImage,
  fallbackSummary,
  validatePublicUrl,
  enrichItem,
  resolveGoogleNewsUrl,
  _clearEnrichmentCache
} = require('../lib/rt-news-editorial.js');

test('excerpt rejeita descrição do Google News igual ao título', () => {
  assert.equal(excerpt('Reforma tributária avança no Congresso', 'Reforma tributária avança no Congresso - Fonte'), '');
});

test('resumo extrativo prioriza frases com órgão, data e decisão', () => {
  const summary = summarizeText(
    'Receita define prazo do Simples Nacional na reforma tributária',
    'O tema foi discutido por especialistas durante a semana em diferentes capitais do país. A Receita Federal definiu que empresas do Simples Nacional devem concluir a opção até 15/12/2026 para efeitos em 2027. O CGIBS informou que a lista de associados também deve ser enviada dentro do prazo. A medida foi comentada em redes sociais por profissionais da área.'
  );
  assert.match(summary, /Receita Federal/);
  assert.match(summary, /15\/12\/2026/);
  assert.ok(summary.length <= 520);
});

test('extrai JSON-LD description e articleBody', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@type': 'NewsArticle',
    description: 'A Receita Federal divulgou novas orientações sobre IBS e CBS para empresas em transição.',
    articleBody: 'A Receita Federal divulgou novas orientações sobre IBS e CBS para empresas em transição. O documento define procedimentos de escrituração e estabelece prazo de adaptação até 2027. Contadores devem revisar cadastros, documentos fiscais e créditos antes da entrada em vigor.'
  })}</script></head><body><p>Texto secundário sem relevância suficiente para o resumo principal da matéria publicada.</p></body></html>`;
  const result = extractArticleSummary('Receita divulga orientações de IBS e CBS', html);
  assert.match(result.origin, /json-ld/);
  assert.match(result.summary, /Receita Federal/);
  assert.ok(result.summary.length > 80);
});

test('extrai meta description quando não há JSON-LD', () => {
  const html = '<meta content="O Ministério da Fazenda anunciou cronograma do split payment e informou que empresas terão período de adaptação em 2027." name="description">';
  const result = extractArticleSummary('Fazenda anuncia cronograma do split payment', html);
  assert.equal(result.origin, 'meta-description');
  assert.match(result.summary, /split payment/);
});

test('extrai og:description e twitter:description', () => {
  const og = extractArticleSummary('IBS e CBS terão nova etapa', '<meta property="og:description" content="O Comitê Gestor do IBS aprovou nova etapa de implantação e definiu responsabilidades para estados e municípios em 2027.">');
  assert.equal(og.origin, 'og-description');
  const twitter = extractArticleSummary('Créditos de CBS são regulamentados', '<meta name="twitter:description" content="A regulamentação dos créditos de CBS estabelece comprovação documental e limites para aproveitamento pelas empresas a partir de 2027.">');
  assert.equal(twitter.origin, 'twitter-description');
});

test('extrai parágrafos editoriais e ignora navegação e legendas', () => {
  const html = `<body><nav><p>Menu principal com links para economia política esportes cultura e tecnologia nacional.</p></nav>
  <article><figure><figcaption>Foto: divulgação do órgão responsável pela reunião realizada em Brasília.</figcaption></figure>
  <p>O Senado aprovou o texto que regulamenta pontos do IBS e da CBS e definiu a vigência escalonada das novas regras.</p>
  <p>Empresas e contadores deverão revisar contratos, créditos e documentos fiscais antes da etapa prevista para 2027.</p>
  <p>Leia também outras notícias sobre economia e política publicadas pela redação nesta semana.</p></article></body>`;
  const result = extractArticleSummary('Senado aprova regulamentação do IBS e da CBS', html);
  assert.equal(result.origin, 'paragraphs');
  assert.match(result.summary, /Senado aprovou/);
  assert.doesNotMatch(result.summary, /Menu principal|Foto:/);
});

test('fallback é específico, identificado pelo tema e não inventa fato', () => {
  const summary = fallbackSummary({
    title: 'Split payment pode afetar o caixa de empresas em 2027',
    source: 'Jornal Exemplo',
    topic: 'split-payment'
  });
  assert.match(summary, /manchete publicada por Jornal Exemplo indica/);
  assert.match(summary, /caixa/);
  assert.match(summary, /Na fonte, confira/);
  assert.doesNotMatch(summary, /não disponibilizou informações suficientes/);
});

test('validação SSRF bloqueia localhost e IPs privados', async () => {
  assert.equal(await validatePublicUrl('http://localhost/admin'), null);
  assert.equal(await validatePublicUrl('http://127.0.0.1/admin'), null);
  assert.equal(await validatePublicUrl('http://192.168.0.10/admin'), null);
  assert.equal(await validatePublicUrl('http://[::1]/admin'), null);
  assert.ok(await validatePublicUrl('https://93.184.216.34/noticia'));
});

test('enriquecimento segue redirecionamento e extrai da fonte final', async () => {
  _clearEnrichmentCache();
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (calls.length === 1) {
      return new Response('', {status: 302, headers: {location: 'https://93.184.216.35/materia'}});
    }
    return new Response('<meta name="description" content="A Receita Federal publicou orientação sobre documentos fiscais da CBS e definiu prazo de adaptação para empresas em 2027.">', {
      status: 200,
      headers: {'content-type': 'text/html; charset=utf-8'}
    });
  };
  const item = await enrichItem({
    title: 'Receita publica orientação sobre documentos fiscais da CBS',
    source: 'Fonte Exemplo',
    topic: 'documentos-fiscais',
    url: 'https://93.184.216.34/redireciona',
    summary: ''
  }, {fetchImpl, noCache: true});
  assert.equal(item.summaryType, 'fonte');
  assert.equal(item.resolvedUrl, 'https://93.184.216.35/materia');
  assert.match(item.summary, /Receita Federal/);
});

test('enriquecimento bloqueado usa leitura pelo título', async () => {
  _clearEnrichmentCache();
  const fetchImpl = async () => new Response('bloqueado', {status: 403, headers: {'content-type': 'text/html'}});
  const item = await enrichItem({
    title: 'Empresas avaliam créditos de IBS e CBS',
    source: 'Fonte Bloqueada',
    topic: 'creditos',
    url: 'https://93.184.216.34/materia',
    summary: ''
  }, {fetchImpl, noCache: true});
  assert.equal(item.summaryType, 'titulo');
  assert.equal(item.summaryLabel, 'Leitura rápida pelo título');
  assert.match(item.summary, /créditos de IBS e CBS/i);
});


test('decodifica link do Google News via assinatura e batchexecute', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({url: String(url), method: init.method || 'GET'});
    if (String(url).includes('/rss/articles/')) {
      return new Response('<div data-n-a-ts="1797174979" data-n-a-sg="assinatura"></div>', {status: 200, headers: {'content-type': 'text/html'}});
    }
    const body = JSON.stringify([['wrb.fr','Fbv4je',JSON.stringify(['garturlres','https://www.exemplo.com.br/materia-reforma',1]),null,null,null,'generic']]);
    return new Response(body, {status: 200, headers: {'content-type': 'text/plain'}});
  };
  const resolved = await resolveGoogleNewsUrl('https://news.google.com/rss/articles/CBMiExemplo?oc=5', {fetchImpl});
  assert.equal(resolved, 'https://www.exemplo.com.br/materia-reforma');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].method, 'POST');
});

test('rejeita descrição genérica do site sem relação com a manchete', () => {
  const html = '<meta name="description" content="O mais completo veículo independente sobre Direito e Justiça em língua portuguesa. Dezenas de notícias, artigos e entrevistas diariamente.">';
  const result = extractArticleSummary('Competência judicial da reforma tributária segue indefinida', html);
  assert.equal(result.summary, '');
});


test('extrai imagem JSON-LD com crédito e dimensões', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({'@type':'NewsArticle',image:{url:'/imagens/materia.jpg',caption:'Reunião sobre IBS',creditText:'Foto: Agência Exemplo',width:1200,height:675}})}</script>`;
  const image = extractArticleImage(html, 'https://exemplo.com/noticias/materia', 'IBS em debate');
  assert.equal(image.imageUrl, 'https://exemplo.com/imagens/materia.jpg');
  assert.equal(image.imageAlt, 'Reunião sobre IBS');
  assert.equal(image.imageCredit, 'Foto: Agência Exemplo');
  assert.equal(image.imageOrigin, 'json-ld-image');
});

test('extrai og:image relativa e twitter:image', () => {
  const og = extractArticleImage('<meta property="og:image" content="../foto-cbs.webp"><meta property="og:image:alt" content="Equipe da Receita">', 'https://exemplo.com/a/b/materia', 'CBS');
  assert.equal(og.imageUrl, 'https://exemplo.com/a/foto-cbs.webp');
  assert.equal(og.imageAlt, 'Equipe da Receita');
  const twitter = extractArticleImage('<meta name="twitter:image" content="https://cdn.exemplo.com/materia.jpg">', 'https://exemplo.com/materia', 'CBS');
  assert.equal(twitter.imageOrigin, 'twitter:image');
});

test('extrai link image_src e imagem editorial com srcset', () => {
  const linked = extractArticleImage('<link rel="image_src" href="/capa.jpg">', 'https://exemplo.com/materia', 'Capa');
  assert.equal(linked.imageOrigin, 'link-image-src');
  const editorial = extractArticleImage('<article><figure><img src="/pequena.jpg" srcset="/media.jpg 600w, /grande.jpg 1200w" alt="Foto da reunião"><figcaption>Foto: Divulgação</figcaption></figure></article>', 'https://exemplo.com/materia', 'Reunião');
  assert.equal(editorial.imageUrl, 'https://exemplo.com/grande.jpg');
  assert.equal(editorial.imageCredit, 'Foto: Divulgação');
});

test('rejeita logo, ícone, avatar, pixel e imagem pequena', () => {
  for (const url of [
    'https://exemplo.com/assets/logo.png',
    'https://exemplo.com/assets/icon-512.png',
    'https://exemplo.com/avatar/autor.jpg',
    'https://exemplo.com/pixel.gif',
    'https://exemplo.com/foto-120x80.jpg'
  ]) assert.equal(validateImageCandidate({url}, 'https://exemplo.com/materia'), null, url);
  assert.equal(validateImageCandidate({url:'https://exemplo.com/foto.jpg',width:200,height:120}, 'https://exemplo.com/materia'), null);
});

test('sem imagem confiável usa capa editorial do portal por tema', () => {
  const item = ensureImage({title:'Split payment em 2027',topic:'split-payment',url:'https://exemplo.com/materia'});
  assert.equal(item.imageUrl, '/assets/news-covers/split-payment.svg');
  assert.equal(item.imageSource, 'portal');
  assert.match(item.imageCredit, /Capa editorial/);
});
