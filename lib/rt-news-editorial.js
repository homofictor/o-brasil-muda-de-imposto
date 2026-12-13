/* Regras editoriais adaptadas do radar de notícias da ANALIZI.
 * O resumo é extrativo: usa somente texto publicado pela fonte.
 * Quando a fonte bloqueia a leitura, o fallback é identificado como
 * leitura pelo título e não afirma fatos além da manchete.
 */
const dns = require('node:dns').promises;
const net = require('node:net');

const STOP = new Set(['para','com','sobre','brasil','reforma','tributaria','tributario','receita','federal','governo','novo','novos','nova','novas','pela','pelos','entre','como','mais','outros','outro','essa','esta','esse','este','apos','ainda','depois','antes','desde','todas','todos','sem','dos','das','uma','que','nos','nas','por','nao','sim','ser','sao','foi','era','ter','tem','vai','vem','ano','anos','dia','dias']);
const THEME_TERMS = ['ibs','cbs','imposto seletivo','split payment','simples nacional','credito','creditos','aliquota','prazo','vigencia','documento fiscal','nota fiscal','nf-e','nfs-e','escrituracao','obrigacao acessoria','regime','transicao','regulamento','resolucao','decreto','lei complementar','comite gestor','cgibs','receita federal','ministerio da fazenda','senado','camara','sefaz','municipio','empresa','empresas','contador','contadores','caixa','margem','preco'];
const DECISION_VERBS = ['aprovou','aprova','publicou','publica','divulgou','divulga','definiu','define','prorrogou','prorroga','alterou','altera','regulamentou','regulamenta','determinou','determina','anunciou','anuncia','sancionou','sanciona','vetou','veta','decidiu','decide','estabeleceu','estabelece','autorizou','autoriza','suspendeu','suspende','encerrou','encerra','iniciou','inicia','comeca','comecara','passa','passara','deve','devera','precisa','precisara'];
const ORGAN_TERMS = ['receita federal','cgibs','comite gestor','ministerio da fazenda','planalto','senado','camara dos deputados','congresso','tcu','sefaz','secretaria da fazenda','diario oficial','agencia brasil','pgr','stf','stj'];

function decodeEntities(value = '') {
  const named = {nbsp:' ',amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',ccedil:'ç',Ccedil:'Ç',atilde:'ã',Atilde:'Ã',otilde:'õ',Otilde:'Õ',aacute:'á',Aacute:'Á',eacute:'é',Eacute:'É',iacute:'í',Iacute:'Í',oacute:'ó',Oacute:'Ó',uacute:'ú',Uacute:'Ú',agrave:'à',Agrave:'À',acirc:'â',Acirc:'Â',ecirc:'ê',Ecirc:'Ê',ocirc:'ô',Ocirc:'Ô',uuml:'ü',Uuml:'Ü',ordm:'º',ordf:'ª',ndash:'-',mdash:'-',hellip:'...',rsquo:"'",lsquo:"'",rdquo:'"',ldquo:'"',raquo:'»',laquo:'«',middot:'·',bull:'•'};
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16) || 32))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) || 32))
    .replace(/&([a-z]+);/gi, (m, n) => Object.prototype.hasOwnProperty.call(named, n) ? named[n] : m);
}
function normalize(value) {
  return decodeEntities(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function clean(value) {
  return decodeEntities(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?\s*>/gi, ' ')
    .replace(/<\/(?:p|div|section|article|li|h[1-6]|blockquote)>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\b(?:data-[\w-]+|alt|src|srcset|class|width|height|loading)\s*=\s*(?:"[^"]*"|'[^']*'|\S+)/gi, ' ')
    .replace(/\bIMAGEM\s*:\s*[^.]{0,80}(?=\.|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function noise(value) {
  const raw = String(value || '').toLowerCase();
  const text = clean(value);
  const n = normalize(text);
  return !text ||
    /\b(?:data-image|data-photo|image-caption|srcset|alt=)\b/i.test(raw) ||
    /^(?:foto|fotografia|imagem|credito da foto|leia tambem|veja tambem|publicidade|newsletter|assine agora|clique aqui|compartilhe|ouca|assista|saiba mais)\b/.test(n) ||
    /\b(?:Getty Images|Reuters|AFP|EFE)\s*\//i.test(text) ||
    /(?:todos os direitos reservados|politica de privacidade|termos de uso|inscreva-se|receba as principais noticias|conteudo exclusivo para assinantes|ja e assinante|faca login|planejamento tributario reforma tributaria|analise comparativa dos regimes tributarios|simule gratuitamente|fale com um especialista|diferencial de aliquotas simule|simule o diferencial)/.test(n);
}
function tokens(text) {
  return new Set(normalize(text).split(' ').filter(t => (t.length >= 4 || t === 'ibs' || t === 'cbs') && !STOP.has(t) && !/^\d+$/.test(t)));
}
function splitSentences(text) {
  const protectedText = clean(text)
    .replace(/\b(art|arts|inc|al|dr|dra|sr|sra|prof|profa|nº|no|pág|pag|fls|ed|vol)\./gi, '$1§')
    .replace(/(\d)\.(\d)/g, '$1§$2')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = protectedText.match(/[^.!?]+(?:[.!?]+["'”’)]*)?/g) || [];
  return parts.map(s => s.replace(/§/g, '.').replace(/\s+/g, ' ').trim())
    .filter(s => s.length >= 35 && s.length <= 420 && !noise(s));
}
function sentenceScore(sentence, titleTokens, index) {
  const n = ' ' + normalize(sentence) + ' ';
  const words = tokens(sentence);
  let score = 0;
  for (const word of words) if (titleTokens.has(word)) score += 3;
  for (const term of THEME_TERMS) if (n.includes(' ' + normalize(term) + ' ') || n.includes(' ' + normalize(term))) score += term.includes(' ') ? 4 : 2;
  for (const term of ORGAN_TERMS) if (n.includes(normalize(term))) score += 3;
  for (const verb of DECISION_VERBS) if (n.includes(' ' + verb + ' ')) score += 2;
  if (/\b\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?\b/.test(sentence)) score += 4;
  if (/\b(?:20\d{2}|19\d{2})\b/.test(sentence)) score += 2;
  if (/\b\d+(?:[.,]\d+)?\s*(?:%|por cento|mil|milhoes|bilhoes|dias|meses|anos)\b/i.test(normalize(sentence))) score += 3;
  if (/\b(?:r\$|us\$)\s*\d/i.test(sentence)) score += 2;
  if (sentence.length >= 80 && sentence.length <= 240) score += 2;
  if (sentence.length > 320) score -= 3;
  score += Math.max(0, 5 - index) * 0.7;
  return score;
}
function summarizeText(title, text, maxChars = 520) {
  if (!text || noise(text)) return '';
  let source = clean(text);
  const cleanTitle = clean(title);
  if (cleanTitle && source.toLowerCase().startsWith(cleanTitle.toLowerCase())) {
    source = source.slice(cleanTitle.length).replace(/^[. :\-–—]+/, '').trim();
  }
  if (!source || normalize(source) === normalize(cleanTitle)) return '';
  const sentences = splitSentences(source);
  if (!sentences.length) {
    if (source.length < 38 || normalize(source) === normalize(cleanTitle)) return '';
    return source.length <= maxChars ? source : source.slice(0, maxChars - 1).replace(/\s+\S*$/, '').trim() + '…';
  }
  const titleTokens = tokens(cleanTitle);
  const ranked = sentences.map((sentence, index) => ({sentence, index, score: sentenceScore(sentence, titleTokens, index)}))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = [];
  let total = 0;
  for (const candidate of ranked) {
    if (selected.length >= 4) break;
    const extra = candidate.sentence.length + (selected.length ? 1 : 0);
    if (selected.length && total + extra > maxChars) continue;
    if (!selected.length && candidate.sentence.length > maxChars) {
      selected.push({...candidate, sentence: candidate.sentence.slice(0, maxChars - 1).replace(/\s+\S*$/, '').trim() + '…'});
      total = selected[0].sentence.length;
      break;
    }
    selected.push(candidate);
    total += extra;
    if (selected.length >= 2 && total >= 260) break;
  }
  return selected.sort((a, b) => a.index - b.index).map(x => x.sentence).join(' ').trim();
}
function excerpt(title, description) {
  return summarizeText(title, description, 520);
}

function parseAttributes(tag) {
  const attrs = {};
  const re = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(tag))) attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  return attrs;
}
function metaContent(html, keys) {
  const tags = String(html || '').match(/<meta\b[^>]*>/gi) || [];
  for (const key of keys) {
    for (const tag of tags) {
      const attrs = parseAttributes(tag);
      const id = String(attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
      if (id === key && attrs.content && !noise(attrs.content)) return clean(attrs.content);
    }
  }
  return '';
}
function collectJsonLd(value, out) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) { value.forEach(v => collectJsonLd(v, out)); return; }
  const type = Array.isArray(value['@type']) ? value['@type'].join(' ') : String(value['@type'] || '');
  const isArticle = /article|news|report|blogposting/i.test(type);
  if (value.description) out.descriptions.push({text: clean(value.description), article: isArticle});
  if (value.articleBody) out.bodies.push({text: clean(value.articleBody), article: isArticle});
  for (const key of ['@graph','mainEntity','mainEntityOfPage','itemListElement']) {
    if (value[key]) collectJsonLd(value[key], out);
  }
}
function jsonLdCandidates(html) {
  const out = {descriptions: [], bodies: []};
  const scripts = String(html || '').matchAll(/<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of scripts) {
    try { collectJsonLd(JSON.parse(decodeEntities(match[1]).trim()), out); } catch (_) {}
  }
  const sort = arr => arr.filter(x => x.text && !noise(x.text)).sort((a, b) => Number(b.article) - Number(a.article) || b.text.length - a.text.length).map(x => x.text);
  return {descriptions: sort(out.descriptions), bodies: sort(out.bodies)};
}
function paragraphCandidates(html) {
  let body = String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(nav|header|footer|aside|form|figure|figcaption|button|select|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const article = body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const main = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = article ? article[1] : (main ? main[1] : body);
  const seen = new Set();
  const paragraphs = [];
  for (const match of scope.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = clean(match[1]);
    const key = normalize(text).slice(0, 180);
    if (text.length < 60 || text.length > 900 || noise(text) || seen.has(key)) continue;
    if ((text.match(/[.!?]/g) || []).length === 0 && text.length < 110) continue;
    seen.add(key);
    paragraphs.push(text);
    if (paragraphs.length >= 18) break;
  }
  return paragraphs;
}
function summaryRelevance(title, summary) {
  const titleTokens = tokens(title);
  const summaryTokens = tokens(summary);
  let overlap = 0;
  for (const word of summaryTokens) if (titleTokens.has(word)) overlap++;
  const n = ' ' + normalize(summary) + ' ';
  let theme = 0;
  for (const term of THEME_TERMS) if (n.includes(' ' + normalize(term))) theme++;
  const generic = /(mais completo veiculo|legislacao comentarios e consultoria|noticias artigos e entrevistas diariamente|portal de noticias|site de noticias|acompanhe as principais noticias)/.test(normalize(summary));
  return {overlap, theme, generic, score: overlap * 6 + theme * 2 - (generic ? 30 : 0)};
}
function extractArticleSummary(title, html) {
  const json = jsonLdCandidates(html);
  const candidates = [
    ...json.descriptions.map(text => ({text, origin: 'json-ld-description', priority: 50})),
    ...json.bodies.map(text => ({text, origin: 'json-ld-article-body', priority: 46})),
    {text: metaContent(html, ['description']), origin: 'meta-description', priority: 42},
    {text: metaContent(html, ['og:description']), origin: 'og-description', priority: 40},
    {text: metaContent(html, ['twitter:description']), origin: 'twitter-description', priority: 38}
  ].filter(x => x.text && !noise(x.text));
  const paragraphs = paragraphCandidates(html);
  if (paragraphs.length) candidates.push({text: paragraphs.join(' '), origin: 'paragraphs', priority: 34});

  let best = null;
  for (const candidate of candidates) {
    const summary = summarizeText(title, candidate.text, 520);
    if (!summary) continue;
    const relevance = summaryRelevance(title, summary);
    if (relevance.generic || (relevance.overlap === 0 && relevance.theme < 2)) continue;
    const quality = candidate.priority + relevance.score + Math.min(24, summary.length / 18) + (splitSentences(summary).length >= 2 ? 8 : 0);
    if (!best || quality > best.quality) best = {...candidate, summary, quality};
  }
  return best ? {summary: best.summary, origin: best.origin} : {summary: '', origin: ''};
}

const TOPIC_COVERS = {
  'ibs-cbs': '/assets/news-covers/ibs-cbs.svg',
  'simples': '/assets/news-covers/simples.svg',
  'split-payment': '/assets/news-covers/split-payment.svg',
  'imposto-seletivo': '/assets/news-covers/imposto-seletivo.svg',
  'documentos-fiscais': '/assets/news-covers/documentos-fiscais.svg',
  'creditos': '/assets/news-covers/creditos.svg',
  'setorial': '/assets/news-covers/setorial.svg',
  'geral': '/assets/news-covers/geral.svg'
};
function coverForTopic(topic, title = '') {
  return {
    imageUrl: TOPIC_COVERS[topic] || TOPIC_COVERS.geral,
    imageAlt: `Capa editorial do portal sobre ${topic || 'Reforma Tributária'}${title ? ': ' + clean(title) : ''}`,
    imageCredit: 'Capa editorial · O Brasil Muda de Imposto',
    imageSource: 'portal',
    imageOrigin: 'capa-editorial-tema'
  };
}
function numericDimension(value) {
  const n = Number(String(value || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function imageUrlDimensions(url) {
  let width = 0, height = 0;
  for (const key of ['w','width','largura']) width = Math.max(width, numericDimension(url.searchParams.get(key)));
  for (const key of ['h','height','altura']) height = Math.max(height, numericDimension(url.searchParams.get(key)));
  const match = decodeURIComponent(url.pathname).match(/(?:^|[-_/])(\d{2,4})x(\d{2,4})(?:[-_./]|$)/i);
  if (match) { width = Math.max(width, Number(match[1])); height = Math.max(height, Number(match[2])); }
  return {width, height};
}
function validateImageCandidate(candidate, baseUrl) {
  if (!candidate || !candidate.url) return null;
  let url;
  try { url = new URL(decodeEntities(String(candidate.url).trim()), baseUrl); } catch (_) { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  const path = decodeURIComponent(url.pathname).toLowerCase();
  const whole = decodeURIComponent(url.href).toLowerCase();
  if (/\.(?:svg|ico)(?:$|\?)/.test(path)) return null;
  if (/(?:^|[\/_.\-])(logo|logotipo|icon|icone|favicon|avatar|sprite|pixel|tracking|tracker|placeholder|brand|marca|profile|perfil|author|autor|assinatura|watermark)(?:[\/_.\-]|$)/i.test(path)) return null;
  if (/(?:1x1|transparent|spacer|blank)\.(?:png|gif|jpe?g|webp)/i.test(path)) return null;
  const dims = imageUrlDimensions(url);
  const width = numericDimension(candidate.width) || dims.width;
  const height = numericDimension(candidate.height) || dims.height;
  if ((width && width < 300) || (height && height < 160) || (width && height && width * height < 60000)) return null;
  if (width && height && (width / height > 5 || height / width > 3)) return null;
  return {
    imageUrl: url.href,
    imageAlt: clean(candidate.alt || candidate.caption || ''),
    imageCredit: clean(candidate.credit || ''),
    imageSource: 'fonte',
    imageOrigin: candidate.origin || 'fonte',
    imageWidth: width || undefined,
    imageHeight: height || undefined
  };
}
function collectJsonLdImages(value, out, articleContext = false) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) { value.forEach(v => collectJsonLdImages(v, out, articleContext)); return; }
  const type = Array.isArray(value['@type']) ? value['@type'].join(' ') : String(value['@type'] || '');
  const isArticle = articleContext || /article|news|report|blogposting/i.test(type);
  const pushImage = (image, origin) => {
    if (!image) return;
    if (typeof image === 'string') out.push({url: image, origin, article: isArticle});
    else if (Array.isArray(image)) image.forEach(x => pushImage(x, origin));
    else if (typeof image === 'object') {
      const credit = typeof image.creator === 'object' ? image.creator.name : image.creator;
      out.push({
        url: image.url || image.contentUrl || image.thumbnailUrl,
        alt: image.caption || image.name || image.description,
        caption: image.caption,
        credit: image.creditText || credit,
        width: image.width,
        height: image.height,
        origin,
        article: isArticle
      });
    }
  };
  pushImage(value.image, 'json-ld-image');
  if (isArticle) pushImage(value.thumbnailUrl, 'json-ld-thumbnail');
  for (const key of ['@graph','mainEntity','mainEntityOfPage','itemListElement']) {
    if (value[key]) collectJsonLdImages(value[key], out, isArticle);
  }
}
function jsonLdImageCandidates(html) {
  const out = [];
  const scripts = String(html || '').matchAll(/<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of scripts) {
    try { collectJsonLdImages(JSON.parse(decodeEntities(match[1]).trim()), out); } catch (_) {}
  }
  return out.sort((a, b) => Number(b.article) - Number(a.article));
}
function metaImageCandidates(html) {
  const tags = String(html || '').match(/<meta\b[^>]*>/gi) || [];
  const parsed = tags.map(tag => parseAttributes(tag));
  const byKey = key => parsed.filter(a => String(a.property || a.name || a.itemprop || '').toLowerCase() === key && a.content);
  const width = numericDimension((byKey('og:image:width')[0] || {}).content);
  const height = numericDimension((byKey('og:image:height')[0] || {}).content);
  const alt = clean((byKey('og:image:alt')[0] || byKey('twitter:image:alt')[0] || {}).content || '');
  const out = [];
  for (const key of ['og:image:secure_url','og:image','twitter:image','twitter:image:src','image']) {
    for (const attrs of byKey(key)) out.push({url: attrs.content, alt, width, height, origin: key});
  }
  return out;
}
function linkImageCandidates(html) {
  const out = [];
  for (const tag of String(html || '').match(/<link\b[^>]*>/gi) || []) {
    const attrs = parseAttributes(tag);
    if (String(attrs.rel || '').toLowerCase().split(/\s+/).includes('image_src') && attrs.href) {
      out.push({url: attrs.href, origin: 'link-image-src'});
    }
  }
  return out;
}
function srcsetBest(value) {
  const entries = String(value || '').split(',').map(part => {
    const bits = part.trim().split(/\s+/);
    const descriptor = bits[bits.length - 1] || '';
    const width = /^\d+w$/.test(descriptor) ? Number(descriptor.slice(0, -1)) : 0;
    return {url: bits[0], width};
  }).filter(x => x.url);
  entries.sort((a, b) => b.width - a.width);
  return entries[0] || {};
}
function editorialImageCandidates(html) {
  let body = String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const article = body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const main = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scope = article ? article[1] : (main ? main[1] : body);
  const captions = [];
  for (const match of scope.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)) captions.push(clean(match[1]));
  const out = [];
  let index = 0;
  for (const match of scope.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const best = srcsetBest(attrs.srcset || attrs['data-srcset']);
    const url = best.url || attrs.src || attrs['data-src'] || attrs['data-original'] || attrs['data-lazy-src'];
    const alt = clean(attrs.alt || attrs.title || '');
    const caption = captions[index] || '';
    out.push({
      url,
      alt: alt || caption,
      caption,
      credit: caption,
      width: numericDimension(attrs.width) || best.width,
      height: numericDimension(attrs.height),
      origin: 'imagem-editorial',
      score: (index === 0 ? 20 : 0) + Math.min(20, (numericDimension(attrs.width) || best.width || 0) / 60) + (alt ? 4 : 0)
    });
    index++;
    if (out.length >= 24) break;
  }
  return out.sort((a, b) => b.score - a.score);
}
function extractArticleImage(html, baseUrl, title = '') {
  const candidates = [
    ...jsonLdImageCandidates(html),
    ...metaImageCandidates(html),
    ...linkImageCandidates(html),
    ...editorialImageCandidates(html)
  ];
  for (const candidate of candidates) {
    const valid = validateImageCandidate(candidate, baseUrl);
    if (valid) {
      if (!valid.imageAlt) valid.imageAlt = clean(title) || 'Imagem da matéria original';
      return valid;
    }
  }
  return null;
}
function ensureImage(item = {}) {
  if (item.imageUrl) {
    const valid = validateImageCandidate({url: item.imageUrl, alt: item.imageAlt, credit: item.imageCredit, origin: item.imageOrigin || 'curadoria'}, item.resolvedUrl || item.url || 'https://www.obrasilmudadeimposto.com.br/');
    if (valid) return {...item, ...valid, imageSource: item.imageSource || valid.imageSource};
    if (String(item.imageUrl).startsWith('/assets/news-covers/')) return {...item, ...coverForTopic(item.topic, item.title)};
  }
  return {...item, ...coverForTopic(item.topic, item.title)};
}

function extractRedirectTarget(html, currentUrl) {
  const text = String(html || '');
  const candidates = [];
  const canonical = text.match(/<link\b[^>]*rel\s*=\s*(?:"canonical"|'canonical')[^>]*>/i);
  if (canonical) candidates.push(parseAttributes(canonical[0]).href);
  candidates.push(metaContent(text, ['og:url']));
  const refresh = text.match(/<meta\b[^>]*http-equiv\s*=\s*(?:"refresh"|'refresh')[^>]*>/i);
  if (refresh) {
    const content = parseAttributes(refresh[0]).content || '';
    const m = content.match(/url\s*=\s*(.+)$/i);
    if (m) candidates.push(m[1].replace(/^['"]|['"]$/g, ''));
  }
  for (const match of text.matchAll(/(?:data-n-au|data-url|href)\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    candidates.push(decodeEntities(match[1] || match[2] || ''));
  }
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate, currentUrl);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) continue;
      if (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) continue;
      if (/(^|\.)google\.(com|com\.br)$/i.test(url.hostname) || /(^|\.)gstatic\.com$/i.test(url.hostname) || /(^|\.)googleusercontent\.com$/i.test(url.hostname) || /(^|\.)google-analytics\.com$/i.test(url.hostname) || /(^|\.)googletagmanager\.com$/i.test(url.hostname) || /\.(?:png|jpe?g|webp|gif|svg|ico|js|css)(?:\?|$)/i.test(url.pathname)) continue;
      return url.href;
    } catch (_) {}
  }
  return '';
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 192 && p[1] === 0) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 192 && p[1] === 0 && p[2] === 2) || (p[0] === 198 && p[1] === 51 && p[2] === 100) ||
      (p[0] === 203 && p[1] === 0 && p[2] === 113) || p[0] >= 240 ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
      p[0] >= 224;
  }
  if (net.isIPv6(ip)) {
    const n = ip.toLowerCase();
    return n === '::' || n === '::1' || n.startsWith('fc') || n.startsWith('fd') ||
      /^fe[89ab]/.test(n) || n.startsWith('ff') || n.startsWith('2001:db8') ||
      n.startsWith('::ffff:127.') || n.startsWith('::ffff:10.') || n.startsWith('::ffff:192.168.') ||
      /^::ffff:(?:0|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|169\.254|172\.(?:1[6-9]|2\d|3[01]))\./.test(n) ||
      n.startsWith('64:ff9b:') || n.startsWith('100::');
  }
  return true;
}
const dnsValidationCache = new Map();
async function validatePublicUrl(value, options = {}) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch (_) { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  if (url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home') || host.endsWith('.lan')) return null;
  if (net.isIP(host)) return isPrivateIp(host) ? null : url;
  if (options.skipDns) return url;
  const cached = dnsValidationCache.get(host);
  if (cached && cached.expiresAt > Date.now()) return cached.ok ? url : null;
  const lookup = options.lookup || (hostname => dns.lookup(hostname, {all: true, verbatim: true}));
  try {
    const addresses = await lookup(host);
    const list = Array.isArray(addresses) ? addresses : [addresses];
    const ok = Boolean(list.length && !list.some(x => isPrivateIp(x.address || x)));
    if (dnsValidationCache.size >= 300) dnsValidationCache.delete(dnsValidationCache.keys().next().value);
    dnsValidationCache.set(host, {ok, expiresAt: Date.now() + 10 * 60000});
    return ok ? url : null;
  } catch (_) {
    dnsValidationCache.set(host, {ok: false, expiresAt: Date.now() + 60000});
    return null;
  }
}
async function readLimitedText(response, maxBytes) {
  const declared = Number(response.headers?.get?.('content-length') || 0);
  if (declared > maxBytes * 2) return '';
  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: false});
  let received = 0;
  let text = '';
  while (received < maxBytes) {
    const {done, value} = await reader.read();
    if (done) break;
    received += value.byteLength;
    text += decoder.decode(value, {stream: true});
    if (received >= maxBytes) {
      try { await reader.cancel(); } catch (_) {}
      break;
    }
  }
  text += decoder.decode();
  return text.slice(0, maxBytes);
}
async function fetchArticleHtml(startUrl, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return {html: '', finalUrl: startUrl};
  const timeoutMs = options.timeoutMs || 2800;
  const maxBytes = options.maxBytes || 750000;
  let current = startUrl;
  const resolvedGoogle = await resolveGoogleNewsUrl(startUrl, options);
  if (resolvedGoogle) current = resolvedGoogle;
  for (let hop = 0; hop <= 4; hop++) {
    const url = await validatePublicUrl(current, options);
    if (!url) return {html: '', finalUrl: current};
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url.href, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5',
          'User-Agent': 'O-Brasil-Muda-de-Imposto-News/2.0 (+https://www.obrasilmudadeimposto.com.br/noticias-reforma.html)'
        }
      });
    } catch (_) {
      clearTimeout(timer);
      return {html: '', finalUrl: url.href};
    }
    const location = response.headers?.get?.('location');
    if ([301,302,303,307,308].includes(response.status) && location) {
      clearTimeout(timer);
      try { current = new URL(location, url.href).href; } catch (_) { return {html: '', finalUrl: url.href}; }
      continue;
    }
    if (!response.ok) {
      clearTimeout(timer);
      return {html: '', finalUrl: url.href};
    }
    const type = String(response.headers?.get?.('content-type') || '').toLowerCase();
    if (type && !/(text\/html|application\/xhtml\+xml|text\/plain)/.test(type)) {
      clearTimeout(timer);
      return {html: '', finalUrl: url.href};
    }
    let html = '';
    try { html = await readLimitedText(response, maxBytes); } catch (_) { html = ''; }
    clearTimeout(timer);
    const host = new URL(url.href).hostname;
    if (/(^|\.)news\.google\./i.test(host) || /(^|\.)google\.(com|com\.br)$/i.test(host)) {
      const target = extractRedirectTarget(html, url.href);
      if (target && target !== url.href && hop < 4) {
        current = target;
        continue;
      }
    }
    return {html, finalUrl: url.href};
  }
  return {html: '', finalUrl: current};
}

async function resolveGoogleNewsUrl(value, options = {}) {
  let url;
  try { url = new URL(value); } catch (_) { return ''; }
  if (!/(^|\.)news\.google\./i.test(url.hostname)) return '';
  const match = url.pathname.match(/\/(?:rss\/)?articles\/([^/?#]+)/i);
  if (!match) return '';
  const articleId = decodeURIComponent(match[1]);
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return '';
  const timeoutMs = options.timeoutMs || 2800;
  const headers = {
    Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
    'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5',
    'User-Agent': 'O-Brasil-Muda-de-Imposto-News/2.0 (+https://www.obrasilmudadeimposto.com.br/noticias-reforma.html)'
  };
  async function request(target, init = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetchImpl(target, {...init, signal: ctrl.signal, headers: {...headers, ...(init.headers || {})}});
    } finally {
      clearTimeout(timer);
    }
  }
  try {
    const pageUrl = `https://news.google.com/rss/articles/${encodeURIComponent(articleId)}`;
    const page = await request(pageUrl, {method: 'GET', redirect: 'follow'});
    if (!page.ok) return '';
    const html = await readLimitedText(page, 1600000);
    const signature = (html.match(/data-n-a-sg="([^"]+)"/i) || [])[1];
    const timestamp = (html.match(/data-n-a-ts="([^"]+)"/i) || [])[1];
    if (!signature || !timestamp) return extractRedirectTarget(html, pageUrl);
    const inner = [
      'garturlreq',
      [['X','X',['X','X'],null,null,1,1,'US:en',null,1,null,null,null,null,null,0,1],
       'X','X',1,[1,1,1],1,1,null,0,0,null,0],
      articleId,
      Number(timestamp),
      signature
    ];
    const payload = new URLSearchParams({
      'f.req': JSON.stringify([[['Fbv4je', JSON.stringify(inner), null, 'generic']]])
    });
    const response = await request('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      redirect: 'manual',
      headers: {'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'},
      body: payload.toString()
    });
    if (!response.ok) return '';
    const text = await readLimitedText(response, 500000);
    const urls = text.replace(/\\u0026/g, '&').replace(/\\\//g, '/').match(/https?:\/\/[^"\\\s]+/g) || [];
    for (const candidate of urls) {
      try {
        const parsed = new URL(candidate);
        if (!/(^|\.)google\.(com|com\.br)$/i.test(parsed.hostname) && !/(^|\.)gstatic\.com$/i.test(parsed.hostname) && !/(^|\.)googleusercontent\.com$/i.test(parsed.hostname) && !/(^|\.)google-analytics\.com$/i.test(parsed.hostname) && !/(^|\.)googletagmanager\.com$/i.test(parsed.hostname) && !/\.(?:png|jpe?g|webp|gif|svg|ico|js|css)(?:\?|$)/i.test(parsed.pathname)) {
          return parsed.href;
        }
      } catch (_) {}
    }
  } catch (_) {}
  return '';
}

const TOPIC_GUIDANCE = {
  'simples': {
    why: 'O tema pode afetar a escolha de regime, o aproveitamento de créditos e a rotina de empresas do Simples Nacional e de seus contadores.',
    check: 'Na fonte, confira quem é alcançado, prazos, condições da opção e se há ato oficial publicado.'
  },
  'split-payment': {
    why: 'O tema interessa a empresas e contadores porque o recolhimento no pagamento pode repercutir no caixa, na conciliação e nos sistemas de cobrança.',
    check: 'Na fonte, confira o alcance do mecanismo, o cronograma e quais operações ou contribuintes são mencionados.'
  },
  'documentos-fiscais': {
    why: 'O tema interessa a empresas e escritórios porque documentos fiscais e obrigações acessórias exigem adaptação de sistemas, cadastros e rotinas.',
    check: 'Na fonte, confira leiaute, ambiente de implantação, data de entrada e contribuintes alcançados.'
  },
  'imposto-seletivo': {
    why: 'O tema interessa a empresas e contadores porque o Imposto Seletivo pode alterar preço, margem e decisões de portfólio nos setores citados.',
    check: 'Na fonte, confira produtos ou serviços alcançados, alíquotas mencionadas e vigência proposta ou publicada.'
  },
  'creditos': {
    why: 'O tema interessa a empresas e contadores porque créditos de IBS e CBS influenciam custo, preço, margem e capital de giro.',
    check: 'Na fonte, confira quais aquisições geram crédito, limites, comprovação exigida e período de aproveitamento.'
  },
  'ibs-cbs': {
    why: 'O tema interessa a empresas e contadores porque regras de IBS e CBS afetam regime, créditos, formação de preço e obrigações durante a transição.',
    check: 'Na fonte, confira se o texto trata de regra vigente, proposta ou interpretação, além de prazos e responsáveis pela implementação.'
  },
  'setorial': {
    why: 'O tema interessa a empresas e contadores do setor ou da região citada porque a adaptação pode envolver sistemas, contratos, preços e rotinas locais.',
    check: 'Na fonte, confira o setor ou ente envolvido, o alcance da medida e os próximos passos anunciados.'
  },
  'geral': {
    why: 'O tema interessa a empresas e contadores que acompanham decisões da transição e seus efeitos sobre regime, créditos, preço, margem e caixa.',
    check: 'Na fonte, confira se há decisão formal, prazo, órgão responsável e documento oficial relacionado.'
  }
};
function titleLead(title) {
  const text = clean(title).replace(/[.!?]+$/, '');
  if (!text) return 'um novo desdobramento da Reforma Tributária';
  return text.charAt(0).toLowerCase() + text.slice(1);
}
function fallbackSummary(item = {}) {
  const topic = TOPIC_GUIDANCE[item.topic] || TOPIC_GUIDANCE.geral;
  const source = clean(item.source || 'A fonte');
  const n = normalize(item.title || '');
  let check = topic.check;
  if (/\b(prazo|prorroga|vencimento|ate|data)\b/.test(n)) check = 'Na fonte, confira a data exata, quem deve cumprir a providência e se o prazo já está formalizado em ato oficial.';
  else if (/\b(aliquota|percentual|taxa)\b/.test(n)) check = 'Na fonte, confira a alíquota citada, a base de cálculo, o setor alcançado e se o percentual já é regra vigente ou proposta.';
  else if (/\b(sistema|nota fiscal|documento fiscal|leiaute|homologacao|producao)\b/.test(n)) check = 'Na fonte, confira sistema, leiaute, ambiente de implantação, cronograma e contribuintes alcançados.';
  else if (/\b(aprov|public|regulament|decreto|resolucao|lei)\b/.test(n)) check = 'Na fonte, confira o número e a data do ato, sua vigência e quais dispositivos produzem efeitos imediatos ou futuros.';
  return `A manchete publicada por ${source} indica que ${titleLead(item.title)}. ${topic.why} ${check}`;
}

const enrichmentCache = new Map();
function cacheGet(key) {
  const entry = enrichmentCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { enrichmentCache.delete(key); return null; }
  return entry.value;
}
function cacheSet(key, value, ttlMs) {
  if (enrichmentCache.size >= 240) {
    const first = enrichmentCache.keys().next().value;
    if (first) enrichmentCache.delete(first);
  }
  enrichmentCache.set(key, {value, expiresAt: Date.now() + ttlMs});
}
async function enrichItem(item, options = {}) {
  const base = {...item};
  const curated = base.provider === 'Curadoria editorial';
  const hasSummary = Boolean(base.summary && (curated || base.summary.length >= 80));
  const suppliedImage = base.imageUrl ? ensureImage(base) : null;
  if (hasSummary && suppliedImage && suppliedImage.imageSource === 'fonte') {
    return {
      ...suppliedImage,
      summaryType: curated ? 'curadoria' : (base.summaryType || 'fonte'),
      summaryLabel: curated ? 'Resumo da curadoria' : (base.summaryLabel || 'Resumo extraído da fonte'),
      summaryOrigin: curated ? 'curadoria-editorial' : (base.summaryOrigin || 'feed')
    };
  }
  const cacheKey = (base.url || normalize(base.title)) + '|news3';
  const cached = !options.noCache && cacheGet(cacheKey);
  if (cached) return ensureImage({...base, ...cached});
  let result = null;
  try {
    const {html, finalUrl} = await fetchArticleHtml(base.url, options);
    const extracted = !hasSummary && html ? extractArticleSummary(base.title, html) : {summary: '', origin: ''};
    const image = html ? extractArticleImage(html, finalUrl || base.url, base.title) : null;
    result = {
      resolvedUrl: finalUrl || base.url,
      ...(image || coverForTopic(base.topic, base.title))
    };
    if (curated && base.summary) {
      Object.assign(result, {summary: base.summary, summaryType: 'curadoria', summaryLabel: 'Resumo da curadoria', summaryOrigin: 'curadoria-editorial'});
    } else if (hasSummary) {
      Object.assign(result, {summary: base.summary, summaryType: 'fonte', summaryLabel: 'Resumo extraído da fonte', summaryOrigin: base.summaryOrigin || 'feed'});
    } else if (extracted.summary) {
      Object.assign(result, {summary: extracted.summary, summaryType: 'fonte', summaryLabel: 'Resumo extraído da fonte', summaryOrigin: extracted.origin});
    }
  } catch (_) {}
  if (!result || !result.summary) {
    result = {
      ...(result || {}),
      summary: curated && base.summary ? base.summary : (hasSummary ? base.summary : fallbackSummary(base)),
      summaryType: curated && base.summary ? 'curadoria' : (hasSummary ? 'fonte' : 'titulo'),
      summaryLabel: curated && base.summary ? 'Resumo da curadoria' : (hasSummary ? 'Resumo extraído da fonte' : 'Leitura rápida pelo título'),
      summaryOrigin: curated && base.summary ? 'curadoria-editorial' : (hasSummary ? (base.summaryOrigin || 'feed') : 'manchete-e-tema'),
      resolvedUrl: (result && result.resolvedUrl) || base.url,
      ...(result && result.imageUrl ? {} : coverForTopic(base.topic, base.title))
    };
  }
  if (!options.noCache) cacheSet(cacheKey, result, result.summaryType === 'titulo' && result.imageSource !== 'fonte' ? 30 * 60000 : 6 * 3600000);
  return ensureImage({...base, ...result});
}
async function enrichItems(items, options = {}) {
  const concurrency = Math.max(1, Math.min(8, options.concurrency || 5));
  const deadlineMs = options.deadlineMs || 7000;
  const startedAt = Date.now();
  const out = new Array(items.length);
  let cursor = 0;
  function fallback(item) {
    return ensureImage({
      ...item,
      summary: item.summary || fallbackSummary(item),
      summaryType: item.summary ? (item.summaryType || 'fonte') : 'titulo',
      summaryLabel: item.summary ? (item.summaryLabel || 'Resumo extraído da fonte') : 'Leitura rápida pelo título',
      summaryOrigin: item.summary ? (item.summaryOrigin || 'feed') : 'manchete-e-tema',
      resolvedUrl: item.resolvedUrl || item.url
    });
  }
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      const remaining = deadlineMs - (Date.now() - startedAt);
      if (remaining <= 250) {
        out[index] = fallback(items[index]);
        continue;
      }
      let timer;
      try {
        out[index] = await Promise.race([
          enrichItem(items[index], options),
          new Promise(resolve => { timer = setTimeout(() => resolve(fallback(items[index])), remaining); })
        ]);
      } catch (_) {
        out[index] = fallback(items[index]);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  await Promise.all(Array.from({length: Math.min(concurrency, items.length)}, worker));
  return out;
}
function likelySameEvent(a, b) {
  const x = tokens(a.title), y = tokens(b.title);
  if (x.size < 5 || y.size < 5) return false;
  let common = 0;
  for (const word of x) if (y.has(word)) common++;
  const contain = common / Math.min(x.size, y.size);
  const jaccard = common / (x.size + y.size - common);
  if (contain < .83 || jaccard < .69) return false;
  const aDate = Date.parse(a.publishedAt || a.date || ''), bDate = Date.parse(b.publishedAt || b.date || '');
  return !(Number.isFinite(aDate) && Number.isFinite(bDate) && Math.abs(aDate - bDate) > 5 * 86400000);
}

module.exports = {
  clean,
  decodeEntities,
  excerpt,
  summarizeText,
  extractArticleSummary,
  extractArticleImage,
  validateImageCandidate,
  coverForTopic,
  ensureImage,
  summaryRelevance,
  extractRedirectTarget,
  resolveGoogleNewsUrl,
  fallbackSummary,
  validatePublicUrl,
  isPrivateIp,
  fetchArticleHtml,
  enrichItem,
  enrichItems,
  likelySameEvent,
  _clearEnrichmentCache: () => enrichmentCache.clear()
};
