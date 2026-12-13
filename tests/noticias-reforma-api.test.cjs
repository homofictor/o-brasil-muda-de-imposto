const test = require('node:test');
const assert = require('node:assert/strict');

function responseJson() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('API enriquece RSS, mistura curadoria e nunca entrega resumo vazio', async () => {
  const originalFetch = global.fetch;
  const now = new Date().toUTCString();
  const rss = `<?xml version="1.0" encoding="UTF-8"?><rss><channel>
    <item><title>Receita define documentos fiscais da CBS - Fonte Exemplo</title>
    <link>https://93.184.216.34/materia-cbs</link>
    <description>Receita define documentos fiscais da CBS Fonte Exemplo</description>
    <pubDate>${now}</pubDate><source>Fonte Exemplo</source></item>
    <item><title>Empresas avaliam split payment e caixa - Jornal Bloqueado</title>
    <link>https://93.184.216.35/materia-split</link>
    <description>Empresas avaliam split payment e caixa Jornal Bloqueado</description>
    <pubDate>${now}</pubDate><source>Jornal Bloqueado</source></item>
  </channel></rss>`;

  global.fetch = async (url) => {
    const href = String(url);
    if (href.includes('news.google.com/rss/search')) {
      return new Response(rss, {status: 200, headers: {'content-type': 'application/rss+xml'}});
    }
    if (href.includes('93.184.216.34')) {
      return new Response('<html><head><meta property="og:image" content="/imagens/documentos-cbs.jpg"><meta property="og:image:alt" content="Documentos fiscais da CBS"><meta name="description" content="A Receita Federal definiu procedimentos para documentos fiscais da CBS e estabeleceu prazo de adaptação das empresas em 2027."></head></html>', {
        status: 200,
        headers: {'content-type': 'text/html'}
      });
    }
    return new Response('bloqueado', {status: 403, headers: {'content-type': 'text/html'}});
  };

  try {
    delete require.cache[require.resolve('../api/noticias-reforma.js')];
    const handler = require('../api/noticias-reforma.js');
    const res = responseJson();
    await handler({method: 'GET', query: {limit: '18'}}, res);
    assert.equal(res.statusCode, 200);
    assert.ok(res.body.items.length >= 3);
    assert.ok(res.body.items.every(item => item.summary && item.summary.length > 40));
    assert.ok(res.body.items.some(item => item.summaryType === 'fonte'));
    assert.ok(res.body.items.some(item => item.summaryType === 'curadoria'));
    assert.ok(res.body.items.some(item => item.summaryType === 'titulo'));
    assert.equal(res.body.summary_stats.total, res.body.items.length);
    assert.ok(res.body.items.every(item => item.imageUrl));
    assert.ok(res.body.items.some(item => item.imageSource === 'fonte'));
    assert.ok(res.body.items.some(item => item.imageSource === 'portal'));
    assert.equal(res.body.image_stats.sem_imagem, 0);
    assert.equal(res.body.image_stats.total, res.body.items.length);
    assert.doesNotMatch(JSON.stringify(res.body), /não disponibilizou informações suficientes/);
  } finally {
    global.fetch = originalFetch;
  }
});
