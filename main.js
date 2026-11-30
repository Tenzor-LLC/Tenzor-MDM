/* Tenzor Solutions: progressive enhancement. The page reads fine without this file. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Reveal-once on scroll ---------- */
  var revealables = document.querySelectorAll('[data-reveal], [data-stagger], .timeline');
  document.querySelectorAll('[data-stagger]').forEach(function (list) {
    Array.prototype.forEach.call(list.children, function (child, i) { child.style.setProperty('--i', i); });
  });
  if ('IntersectionObserver' in window) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('is-in'); revealObserver.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    revealables.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealables.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Hero: filterable sample map ---------- */
  var panel = document.querySelector('[data-map]');
  if (panel) {
    var pins = Array.prototype.slice.call(panel.querySelectorAll('.pin'));
    var chips = Array.prototype.slice.call(panel.querySelectorAll('.chip'));
    var countEl = panel.querySelector('[data-count-num]');
    var captionEl = panel.querySelector('[data-caption]');
    var liveEl = panel.querySelector('[data-live]');
    var toggle = panel.querySelector('[data-toggle]');
    var toggleLabel = panel.querySelector('[data-toggle-label]');
    var total = pins.length;
    var current = -1;
    var shown = Number(countEl.textContent);
    var userPaused = reduce;          // Reduced motion: no autoplay; filters still work on click.
    var holds = { hover: false, focus: false, hidden: false, offscreen: false };
    var timer = null;
    var INTERVAL = 3600;

    countEl.textContent = '';
    var numSpan = document.createElement('span');
    numSpan.textContent = shown;
    countEl.appendChild(numSpan);

    function roll(to) {
      if (to === shown) return;
      var dir = to > shown ? 1 : -1;
      shown = to;
      var old = countEl.querySelector('span:not(.roll-out)');
      var next = document.createElement('span');
      next.textContent = to;
      if (reduce || !old || !next.animate) {
        countEl.textContent = ''; countEl.appendChild(next); return;
      }
      next.className = 'roll';
      old.classList.add('roll-out', 'roll');
      countEl.appendChild(next);
      var opts = { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };
      old.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(' + (-100 * dir) + '%)', opacity: 0 }], opts)
        .onfinish = function () { old.remove(); };
      next.animate([{ transform: 'translateY(' + (100 * dir) + '%)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], opts)
        .onfinish = function () { next.classList.remove('roll'); };
    }

    function apply(i, byUser) {
      current = i;
      var n = 0;
      pins.forEach(function (pin) {
        var match = (' ' + pin.getAttribute('data-f') + ' ').indexOf(' ' + i + ' ') !== -1;
        pin.classList.toggle('is-match', match);
        if (match) n++;
      });
      chips.forEach(function (chip, j) {
        chip.setAttribute('aria-checked', j === i ? 'true' : 'false');
        chip.tabIndex = j === i ? 0 : -1;
      });
      roll(n);
      captionEl.textContent = chips[i].getAttribute('data-hint');
      if (byUser) liveEl.textContent = chips[i].textContent + ': ' + n + ' of ' + total + ' facilities match.';
    }

    function running() {
      return !userPaused && !holds.hover && !holds.focus && !holds.hidden && !holds.offscreen;
    }
    function schedule() {
      clearTimeout(timer);
      if (running()) timer = setTimeout(function () { apply((current + 1) % chips.length, false); schedule(); }, INTERVAL);
    }
    function setPaused(p) {
      userPaused = p;
      toggle.setAttribute('aria-pressed', p ? 'true' : 'false');
      toggleLabel.textContent = p ? 'Play filter demo' : 'Pause filter demo';
      schedule();
    }

    chips.forEach(function (chip, j) {
      chip.addEventListener('click', function () { apply(j, true); setPaused(true); });
      chip.addEventListener('keydown', function (e) {
        var k = e.key, to = null;
        if (k === 'ArrowRight' || k === 'ArrowDown') to = (j + 1) % chips.length;
        if (k === 'ArrowLeft' || k === 'ArrowUp') to = (j - 1 + chips.length) % chips.length;
        if (k === 'Home') to = 0;
        if (k === 'End') to = chips.length - 1;
        if (to === null) return;
        e.preventDefault();
        chips[to].focus();
        chips[to].scrollIntoView({ block: 'nearest', inline: 'nearest' });
        apply(to, true); setPaused(true);
      });
    });
    toggle.addEventListener('click', function () { setPaused(!userPaused); });

    var mapCanvas = panel.querySelector('.map-canvas');
    mapCanvas.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { holds.hover = true; schedule(); } });
    mapCanvas.addEventListener('pointerleave', function () { holds.hover = false; schedule(); });
    panel.addEventListener('focusin', function () { holds.focus = true; schedule(); });
    panel.addEventListener('focusout', function (e) { if (!panel.contains(e.relatedTarget)) { holds.focus = false; schedule(); } });
    document.addEventListener('visibilitychange', function () { holds.hidden = document.hidden; schedule(); });
    if ('IntersectionObserver' in window) {
      var heroObserver = new IntersectionObserver(function (entries) {
        holds.offscreen = !entries[0].isIntersecting; schedule();
      });
      heroObserver.observe(panel);
    }

    toggle.setAttribute('aria-pressed', userPaused ? 'true' : 'false');
    toggleLabel.textContent = userPaused ? 'Play filter demo' : 'Pause filter demo';
    setTimeout(function () { apply(0, false); schedule(); }, reduce ? 0 : 550);
  }

  /* ---------- Who it's for: tabs ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.seg-tab'));
  function selectTab(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls'));
      if (on) {
        if (p.hasAttribute('data-inactive')) {
          p.removeAttribute('data-inactive');
          p.classList.remove('is-entering'); void p.offsetWidth; p.classList.add('is-entering');
        }
      } else {
        p.setAttribute('data-inactive', '');
      }
    });
    if (focus) tab.focus();
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { selectTab(tab, false); });
    tab.addEventListener('keydown', function (e) {
      var k = e.key, to = null;
      if (k === 'ArrowDown' || k === 'ArrowRight') to = tabs[(i + 1) % tabs.length];
      if (k === 'ArrowUp' || k === 'ArrowLeft') to = tabs[(i - 1 + tabs.length) % tabs.length];
      if (k === 'Home') to = tabs[0];
      if (k === 'End') to = tabs[tabs.length - 1];
      if (!to) return;
      e.preventDefault();
      selectTab(to, true);
    });
  });
  document.querySelectorAll('.seg-panel').forEach(function (p) {
    p.addEventListener('animationend', function () { p.classList.remove('is-entering'); });
  });
  var segTablist = document.querySelector('.seg-tabs');
  if (segTablist) {
    var mq = window.matchMedia('(min-width: 900px)');
    var setOrient = function () { segTablist.setAttribute('aria-orientation', mq.matches ? 'vertical' : 'horizontal'); };
    setOrient();
    if (mq.addEventListener) mq.addEventListener('change', setOrient);
  }

  /* ---------- Contact form ---------- */
  var form = document.querySelector('[data-contact-form]');
  if (!form) return;
  var CONTACT_EMAIL = 'info@tenzorllc.com';
  var status = form.querySelector('[data-status]');
  var submit = form.querySelector('[data-submit]');
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var messages = {
    'f-name': 'Enter your name.',
    'f-company': 'Enter your company name.',
    'f-email': 'Enter your work email, like name@company.com.',
    'f-segment': 'Choose what you sell, or “Something else”.',
    'f-region': 'Tell us the area you need first, like a state or county.'
  };
  var started = form.querySelector('[data-started]');
  if (started) started.value = String(Date.now());
  function check(field) {
    var value = field.value.trim();
    var valid = value.length > 0 && (field.type !== 'email' || EMAIL_RE.test(value));
    field.setAttribute('aria-invalid', valid ? 'false' : 'true');
    form.querySelector('[data-error-for="' + field.id + '"]').textContent = valid ? '' : messages[field.id];
    return valid;
  }
  var fields = Array.prototype.slice.call(form.querySelectorAll('input[required], select[required], textarea[required]'));
  fields.forEach(function (field) {
    field.addEventListener('blur', function () {
      if (field.value.trim() !== '' || field.dataset.touched) check(field);
      field.dataset.touched = '1';
    });
    field.addEventListener(field.tagName === 'SELECT' ? 'change' : 'input', function () { if (field.getAttribute('aria-invalid') === 'true') check(field); });
  });
  form.querySelector('textarea').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) form.requestSubmit();
  });
  function setStatus(text, isError) { status.textContent = text; status.classList.toggle('is-error', !!isError); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    setStatus('');
    var firstInvalid = null;
    fields.forEach(function (field) { if (!check(field) && !firstInvalid) firstInvalid = field; });
    if (firstInvalid) { firstInvalid.focus(); return; }
    var hp = form.elements.namedItem('website');
    if (hp && hp.value) return;
    var endpoint = form.getAttribute('data-endpoint'); // Set data-endpoint on the form, e.g. /api/contact.
    if (!endpoint) { setStatus('This form isn’t connected yet. Please email ' + CONTACT_EMAIL + '.', true); return; }

    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    submit.textContent = 'Sending…';
    var payload = {};
    new FormData(form).forEach(function (v, k) { payload[k] = v; });
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) })
      .then(function (res) {
        if (!res.ok) throw new Error('Request failed');
        var name = form.elements.namedItem('name').value.trim().split(' ')[0];
        var email = form.elements.namedItem('email').value.trim();
        var done = document.createElement('div');
        done.className = 'form-done';
        done.setAttribute('tabindex', '-1');
        done.innerHTML = '<h3><svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span></h3><p></p>';
        done.querySelector('h3 span').textContent = 'Thanks, ' + name + '. You’re on the early access list.';
        done.querySelector('p').textContent = 'We’ll reply to ' + email + ' from ' + CONTACT_EMAIL + '.';
        form.replaceWith(done);
        done.focus();
      })
      .catch(function () {
        submit.disabled = false;
        form.removeAttribute('aria-busy');
        submit.textContent = 'Get early access';
        setStatus('Your request didn’t send. Try again, or email ' + CONTACT_EMAIL + '.', true);
      });
  });
})();
