/* Shell único: menu móvel e página atual. Sem dependências. */
(function () {
  var btn = document.querySelector('.brmi-menu-btn');
  var nav = document.getElementById('brmi-main-navigation');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = document.body.classList.toggle('brmi-nav-open');
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) {
        document.body.classList.remove('brmi-nav-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  var path = location.pathname;
  document.querySelectorAll('.brmi-main-nav a[data-match]').forEach(function (link) {
    var patterns = link.getAttribute('data-match').split(' ');
    var current = patterns.some(function (pattern) {
      return pattern === '/' ? path === '/' : path.indexOf(pattern) === 0;
    });
    if (current) link.setAttribute('aria-current', 'page');
  });
})();
