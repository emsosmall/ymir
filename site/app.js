/* Legend of YMIR — the interactions the handoff spec lists as "not implemented".
   Everything here is progressive enhancement: with JS off, all list items render
   unfiltered and the form falls back to native validation. */
'use strict';

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* Keep a filter/selection in the URL so views are shareable, per the spec. */
function setParam(key, val, fallback) {
  const u = new URL(location.href);
  if (val === fallback) u.searchParams.delete(key); else u.searchParams.set(key, val);
  history.replaceState(null, '', u);
}
const getParam = key => new URL(location.href).searchParams.get(key);

/* ---------- Classes: tablist over the six panels ---------- */
(function classes() {
  const tabs = $$('.cls-row');
  if (!tabs.length) return;

  function select(slug, focus) {
    const tab = tabs.find(t => t.dataset.slug === slug) || tabs[0];
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    $$('.cls-panel').forEach(p => { p.hidden = p.id !== 'panel-' + tab.dataset.slug; });
    // Re-run the width transition from 0 so the bars animate on every switch.
    $$('#panel-' + tab.dataset.slug + ' .fill').forEach(f => {
      const w = f.style.width;
      f.style.width = '0';
      requestAnimationFrame(() => { f.style.width = w; });
    });
    if (focus) tab.focus();
    setParam('class', tab.dataset.slug, tabs[0].dataset.slug);
  }

  tabs.forEach(t => t.addEventListener('click', () => select(t.dataset.slug)));
  // Arrow-key navigation, expected of a real tablist.
  $('.cls-rail-list').addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
    select(tabs[(i + step + tabs.length) % tabs.length].dataset.slug, true);
  });

  const want = getParam('class');
  if (want && tabs.some(t => t.dataset.slug === want)) select(want);
})();

/* ---------- News: category filter with an empty state ---------- */
(function news() {
  const tabs = $$('.tabs .tab');
  if (!tabs.length) return;
  const rows = $$('.news-row');
  const empty = $('.news-list .empty');

  function apply(cat) {
    tabs.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.cat === cat)));
    let shown = 0;
    rows.forEach(r => {
      const on = cat === 'all' || r.dataset.cat === cat;
      r.hidden = !on;
      if (on) shown++;
    });
    empty.hidden = shown > 0;
    setParam('tab', cat, 'all');
  }

  tabs.forEach(t => t.addEventListener('click', () => apply(t.dataset.cat)));
  const want = getParam('tab');
  apply(tabs.some(t => t.dataset.cat === want) ? want : 'all');
})();

/* ---------- Market: category filter + real search ---------- */
(function market() {
  const grid = $('#mkt-grid');
  if (!grid) return;
  const tabs = $$('.chip-tab');
  const items = $$('.item', grid);
  const empty = $('#mkt-empty');
  const search = $('#mkt-search');
  let cat = 'all';

  function apply() {
    const q = search.value.trim().toLowerCase();
    tabs.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.cat === cat)));
    let shown = 0;
    items.forEach(el => {
      const on = (cat === 'all' || el.dataset.cat === cat) && el.dataset.name.includes(q);
      el.hidden = !on;
      if (on) shown++;
    });
    empty.hidden = shown > 0;
    setParam('cat', cat, 'all');
    setParam('q', q, '');
  }

  tabs.forEach(t => t.addEventListener('click', () => { cat = t.dataset.cat; apply(); }));
  search.addEventListener('input', apply);

  const wantCat = getParam('cat');
  if (tabs.some(t => t.dataset.cat === wantCat)) cat = wantCat;
  search.value = getParam('q') || '';
  apply();
})();

/* ---------- Rankings: live countdown to the next inter-server reset ---------- */
(function countdown() {
  const el = $('#countdown');
  if (!el) return;
  // ponytail: the reset time is hardcoded as "now + N hours" because there is no
  // backend yet. Swap data-reset-hours for a server-supplied ISO timestamp.
  const target = Date.now() + parseFloat(el.dataset.resetHours) * 3600e3;
  const pad = n => String(n).padStart(2, '0');

  function tick() {
    let left = Math.max(0, target - Date.now());
    const h = Math.floor(left / 3600e3);
    const m = Math.floor(left % 3600e3 / 60e3);
    const s = Math.floor(left % 60e3 / 1000);
    el.textContent = `${pad(h)} : ${pad(m)} : ${pad(s)}`;
    if (left === 0) el.textContent = 'RESETTING';
  }
  tick();
  setInterval(tick, 1000);
})();

/* ---------- Download: lead with the visitor's platform ---------- */
(function platform() {
  const wrap = $('#plats');
  if (!wrap) return;
  const ua = navigator.userAgent;
  const key = /Mac|iPhone|iPad/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'win' : null;
  if (!key) return;
  const card = $(`.plat[data-platform="${key}"]`, wrap);
  if (!card) return;
  card.dataset.detected = 'true';
  $('.hint', card).hidden = false;
  wrap.prepend(card);
})();

/* ---------- Account: class picker, validation, submit, wallet ---------- */
(function account() {
  const form = $('#prereg');
  if (!form) return;
  const picks = $$('.pick');
  const email = $('#email');
  const cname = $('#cname');
  const done = $('#done');
  const submit = $('.submit', form);

  /* class chips — also honour ?class=slug from the Classes page */
  function pick(el) {
    picks.forEach(p => {
      const on = p === el;
      p.setAttribute('aria-checked', String(on));
      p.setAttribute('aria-pressed', String(on));
    });
  }
  picks.forEach(p => p.addEventListener('click', () => pick(p)));
  const want = getParam('class');
  const preset = picks.find(p => p.dataset.slug === want);
  if (preset) pick(preset);

  const setErr = (input, msg) => {
    const box = $('#' + input.id + '-err');
    box.textContent = msg || '';
    if (msg) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    return !msg;
  };

  // Deliberately loose: one @, a dot in the domain. Real verification is the
  // confirmation email's job, not a regex's.
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  const checkEmail = () =>
    setErr(email, !email.value.trim() ? 'Enter your email address.'
                : !emailOk(email.value.trim()) ? 'That does not look like an email address.' : '');

  // ponytail: name availability is faked with a timeout and a small taken-list.
  // Point takenLookup at the real endpoint when it exists.
  const TAKEN = ['skadi', 'odin', 'thor', 'loki', 'freya'];
  const takenLookup = name =>
    new Promise(res => setTimeout(() => res(TAKEN.includes(name.toLowerCase())), 400));

  let nameToken = 0;
  function checkName() {
    const v = cname.value.trim();
    const box = $('#cname-err');
    if (!v) return setErr(cname, 'Choose a character name.');
    if (v.length < 2) return setErr(cname, 'At least 2 characters.');
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(v))
      return setErr(cname, 'Letters and numbers only, starting with a letter.');
    setErr(cname, '');
    const token = ++nameToken;
    box.className = 'err hint-busy';
    box.textContent = 'checking availability…';
    takenLookup(v).then(taken => {
      if (token !== nameToken) return;       // a newer keystroke won
      box.className = taken ? 'err' : 'err hint-ok';
      box.textContent = taken ? `“${v}” is taken.` : `“${v}” is available.`;
      cname.toggleAttribute('aria-invalid', taken);
    });
    return true;
  }

  email.addEventListener('blur', checkEmail);
  email.addEventListener('input', () => { if (email.getAttribute('aria-invalid')) checkEmail(); });
  cname.addEventListener('blur', checkName);

  form.addEventListener('submit', e => {
    e.preventDefault();
    const ok = checkEmail() & checkName();
    const nameTaken = cname.getAttribute('aria-invalid') === 'true';
    if (!ok || nameTaken) {
      (email.getAttribute('aria-invalid') ? email : cname).focus();
      return;
    }
    submit.disabled = true;
    submit.textContent = 'Reserving…';
    // ponytail: no backend — resolve after a beat. Replace with the real POST.
    setTimeout(() => {
      const cls = picks.find(p => p.getAttribute('aria-checked') === 'true');
      form.querySelectorAll('.field, .picks, .submit, .fine').forEach(n => n.hidden = true);
      done.hidden = false;
      done.textContent = `You are in. We reserved “${cname.value.trim()}” as a ${cls.textContent.trim()} `
        + `and sent a confirmation to ${email.value.trim()}.`;
      done.focus?.();
    }, 700);
  });

  /* wallet — the mock only had a connected state */
  const btn = $('#wallet-btn');
  const parts = { st: $('#wallet-st'), addr: $('#wallet-addr'), bal: $('#wallet-bal'), usd: $('#wallet-usd') };
  const CONNECTED = { st: '● connected', addr: '0x7f2e…a41c', bal: '1,284.60', usd: '≈ $1,041.52 USD' };
  let on = true;

  function render() {
    parts.st.textContent = on ? CONNECTED.st : '○ not connected';
    parts.st.style.color = on ? 'var(--ok)' : 'var(--t-mono-dim)';
    parts.addr.textContent = on ? CONNECTED.addr : 'no wallet linked';
    parts.bal.textContent = on ? CONNECTED.bal : '—';
    parts.usd.textContent = on ? CONNECTED.usd : 'Link a wallet to see your balance.';
    btn.hidden = on;
  }
  parts.st.addEventListener('click', () => { on = false; render(); });   // dev: click to disconnect
  btn.addEventListener('click', () => { on = true; render(); });
  render();
})();
