const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class FakeClassList {
  constructor() { this.values = new Set(); }
  add(value) { this.values.add(value); }
  remove(value) { this.values.delete(value); }
  contains(value) { return this.values.has(value); }
}

class FakeElement {
  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.classList = new FakeClassList();
    this.dataset = {};
    this.hidden = false;
    this.isConnected = true;
    this.listeners = new Map();
    this._innerHTML = '';
    this.focused = false;
  }
  set innerHTML(value) { this._innerHTML = String(value); }
  get innerHTML() { return this._innerHTML; }
  appendChild(child) { this.children.push(child); child.parentElement = this; return child; }
  addEventListener(type, handler, capture) {
    const key = `${type}:${capture ? 'capture' : 'bubble'}`;
    this.listeners.set(key, handler);
  }
  removeEventListener() {}
  querySelector(selector) {
    if (!this._queries) this._queries = new Map();
    if (!this._queries.has(selector)) this._queries.set(selector, new FakeElement());
    return this._queries.get(selector);
  }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() { this.focused = true; }
  getClientRects() { return [{}]; }
}

function loadDialog() {
  const documentListeners = new Map();
  const content = new FakeElement();
  const body = new FakeElement('body');
  const document = {
    body,
    activeElement: new FakeElement('a'),
    createElement: tag => new FakeElement(tag),
    getElementById: id => id === 'rtNewsDialogContent' ? content : null,
    addEventListener(type, handler, capture) {
      documentListeners.set(`${type}:${capture ? 'capture' : 'bubble'}`, handler);
    },
    removeEventListener() {}
  };
  const window = {};
  const context = vm.createContext({
    window,
    document,
    location: {href: 'https://preview.example/noticias-reforma.html'},
    URL,
    console,
    setTimeout,
    clearTimeout
  });
  const code = fs.readFileSync(path.join(__dirname, '..', 'assets', 'news-dialog-2026.js'), 'utf8');
  vm.runInContext(code, context);
  return {window, document, body, content, documentListeners};
}

function clickEvent(previewKey) {
  const link = {
    getAttribute: name => name === 'data-news-preview' ? previewKey : null
  };
  const imageChild = {
    nodeType: 1,
    closest: selector => selector === '[data-news-preview]' ? link : null
  };
  return {
    button: 0,
    target: imageChild,
    defaultPrevented: false,
    prevented: false,
    stopped: false,
    preventDefault() { this.prevented = true; this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; }
  };
}

test('clique na imagem do card abre resumo com imagem antes do texto e leitor em popup', () => {
  const {window, body, content, documentListeners} = loadDialog();
  const item = {
    title: 'Matéria com imagem real',
    summary: 'Resumo factual da matéria para leitura dentro do portal.',
    summaryType: 'fonte',
    source: 'Fonte Exemplo',
    topic: 'ibs-cbs',
    publishedAt: '2026-12-13T12:00:00-03:00',
    url: 'https://example.com/materia',
    resolvedUrl: 'https://example.com/materia',
    imageUrl: 'https://example.com/imagem.jpg',
    imageAlt: 'Imagem principal',
    imageCredit: 'Imagem: Fonte Exemplo'
  };
  window.BRMINewsPreview.register('list', [item]);

  const handler = documentListeners.get('click:capture');
  assert.equal(typeof handler, 'function', 'clique deve ser interceptado em captura');
  const event = clickEvent('list:0');
  handler(event);

  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.equal(body.classList.contains('rt-news-dialog-open'), true);
  const summaryHtml = content.innerHTML;
  assert.match(summaryHtml, /rt-news-dialog-photo/);
  assert.match(summaryHtml, /https:\/\/example\.com\/imagem\.jpg/);
  assert.match(summaryHtml, /Imagem: Fonte Exemplo/);
  assert.ok(summaryHtml.indexOf('rtNewsDialogTitle') < summaryHtml.indexOf('rt-news-dialog-photo'));
  assert.ok(summaryHtml.indexOf('rt-news-dialog-photo') < summaryHtml.indexOf('rt-news-summary-card'));
  assert.ok(summaryHtml.indexOf('rt-news-summary-card') < summaryHtml.indexOf('data-news-open-reader'));
  assert.match(summaryHtml, /<button type="button" class="rt-news-dialog-original" data-news-open-reader>/);
  assert.doesNotMatch(summaryHtml, /<a[^>]+class="rt-news-dialog-original"/);

  const layer = body.children[0];
  const layerClick = layer.listeners.get('click:bubble');
  assert.equal(typeof layerClick, 'function');
  layerClick({target: {closest: selector => selector === '[data-news-open-reader]' ? {} : null}});
  assert.match(content.innerHTML, /rt-news-reader/);
  assert.match(content.innerHTML, /<iframe[^>]+src="https:\/\/example\.com\/materia"/);
  assert.match(content.innerHTML, /data-news-back-summary/);
  assert.match(content.innerHTML, /Abrir em nova aba/);

  layerClick({target: {closest: selector => selector === '[data-news-back-summary]' ? {} : null}});
  assert.match(content.innerHTML, /rt-news-summary-card/);
  assert.match(content.innerHTML, /imagem\.jpg/);

  layerClick({target: {closest: selector => selector === '[data-news-dismiss]' ? {} : null}});
  assert.equal(layer.hidden, true);
  assert.equal(content.innerHTML, '');
});

test('item sem imagem usa capa editorial identificada no resumo', () => {
  const {window, content, documentListeners} = loadDialog();
  window.BRMINewsPreview.register('home', [{
    title: 'Matéria sem imagem da fonte',
    summary: 'Resumo disponível mesmo sem imagem original.',
    source: 'Fonte Sem Foto',
    topic: 'simples',
    date: '2026-12-13',
    url: 'https://example.com/sem-foto'
  }]);
  documentListeners.get('click:capture')(clickEvent('home:0'));
  assert.match(content.innerHTML, /\/assets\/news-covers\/simples\.svg/);
  assert.match(content.innerHTML, /Capa editorial do portal/);
  assert.match(content.innerHTML, /data-news-open-reader/);
});

test('páginas usam news4 e service worker não serve diálogo antigo pelo caminho', () => {
  const root = path.join(__dirname, '..');
  for (const file of ['index.html', 'noticias-reforma.html', 'atualizacoes-reforma.html', 'app/index.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, /news-dialog-2026\.js\?v=20261213-news4/, file);
    assert.match(html, /noticias-editorial-2026\.css\?v=20261213-news4/, file);
    assert.doesNotMatch(html, /20261213-news3/, file);
  }
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /brmi-pwa-20261213-news4/);
  assert.match(sw, /NETWORK_FIRST_PATHS/);
  assert.match(sw, /news-dialog-2026\.js\?v=20261213-news4/);
  assert.doesNotMatch(sw, /caches\.match\(path\)\.then\(cached=>cached\|\|fetch\(req\)\)/);
});
