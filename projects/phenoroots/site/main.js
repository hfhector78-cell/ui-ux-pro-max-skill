/* Phenoroots: Reveal, Scroll-Scrub, Bauteile, Hero-Video, Menü, Größenwahl */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  /* Reveal */
  var rev = $('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    rev.forEach(function (el) { io.observe(el); });
  } else rev.forEach(function (el) { el.classList.add('is-in'); });

  /* Header + Scrub */
  var header = document.querySelector('.header');
  var scrubs = $('[data-scrub]');
  var hsP = $('.hs__p'), partLi = $('.parts li'), count = document.querySelector('[data-count]');
  var azoom = document.querySelector('[data-azoom]');
  var lastStage = 0, ticking = false;
  function setStage(st) {
    if (st === lastStage) return; lastStage = st;
    hsP.concat(partLi).forEach(function (el) {
      var n = +el.getAttribute('data-n');
      el.classList.toggle('is-on', n <= st);
      el.classList.toggle('is-cur', n === st);
    });
    if (count) count.textContent = '0' + st;
  }
  function frame() {
    ticking = false;
    var vh = innerHeight;
    header.classList.toggle('is-scrolled', scrollY > 40);
    scrubs.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      var span = r.height - vh;
      var p = span > 0 ? clamp(-r.top / span, 0, 1) : 0;
      s.style.setProperty('--p', p.toFixed(4));
      if (s.hasAttribute('data-story')) setStage(Math.min(4, 1 + Math.floor(p * 4.2)));
      if (s.classList.contains('analyze') && azoom) {
        azoom.textContent = p < .2 ? '01×' : p < .45 ? '02×' : p < .7 ? '03×' : '04×';
      }
    });
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', req);
  setStage(1);
  frame();

  /* Hero-Video: Pause-Knopf, bei "Bewegung reduzieren" nicht automatisch starten,
     außerhalb des Bildschirms anhalten */
  var vid = document.querySelector('.hero__video'), vbtn = document.querySelector('[data-video-toggle]');
  if (vid && vbtn) {
    var userPaused = reduce;
    if (reduce) { vid.removeAttribute('autoplay'); vid.pause(); }
    var sync = function () { var paused = vid.paused; vbtn.textContent = paused ? 'Abspielen' : 'Pause'; vbtn.setAttribute('aria-label', paused ? 'Video abspielen' : 'Video anhalten'); vbtn.setAttribute('aria-pressed', String(paused)); };
    vbtn.addEventListener('click', function () {
      if (vid.paused) { userPaused = false; vid.play(); } else { userPaused = true; vid.pause(); }
    });
    vid.addEventListener('play', sync); vid.addEventListener('pause', sync); sync();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) vid.pause();
          else if (!userPaused) { var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {}); }
        });
      }, { threshold: .1 }).observe(vid);
    }
  }

  /* Größenwahl Aironix */
  var out = document.querySelector('[data-price-out]'), vOut = document.querySelector('[data-variant]'), ask = document.querySelector('[data-ask]');
  $('input[name="aironix"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (r.dataset.price) { out.textContent = r.dataset.price + ' €'; vOut.textContent = r.value + ' Pflanzplätze'; }
      else out.textContent = r.value + ' Pflanzplätze';
      ask.href = 'mailto:info@phenoroots.de?subject=' + encodeURIComponent('Anfrage Aironix ' + r.value + ' Pflanzplätze');
    });
  });

  /* Menü (Vollbild, mit Fokusfalle) */
  var btn = document.querySelector('.menu-btn'), menu = document.getElementById('menu');
  var links = $('a', menu);
  function toggle(open) {
    menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    btn.querySelector('.menu-btn__t').textContent = open ? 'Schließen' : 'Menü';
    btn.querySelector('.menu-btn__i').textContent = open ? '×' : '+';
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) links[0].focus();
  }
  btn.addEventListener('click', function () { toggle(menu.hidden); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) toggle(false); });
  addEventListener('keydown', function (e) {
    if (menu.hidden) return;
    if (e.key === 'Escape') { toggle(false); btn.focus(); return; }
    if (e.key === 'Tab') {
      var items = [btn].concat(links), i = items.indexOf(document.activeElement);
      e.preventDefault();
      var n = (i + (e.shiftKey ? -1 : 1) + items.length) % items.length;
      items[n].focus();
    }
  });
})();
