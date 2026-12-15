// TV interface over music.apple.com, driven by the remote through MainActivity:
//   __tv.key('up'|'down'|'left'|'right'|'ok'|'hold'|'back') → true when handled.
// Data comes from the page's own signed-in MusicKit session (MusicKit.getInstance().api.music),
// playback goes through the official player. Nothing here touches streams or tokens.
// Files: tv_i18n.js (translations), tv_core.js (this: shell, focus, navigation, API), tv_screens.js, tv_player.js.
// Re-running them replaces the old interface: `node tools/cdp.mjs run res/raw/tv_i18n.js res/raw/tv_core.js res/raw/tv_screens.js res/raw/tv_player.js`.
(function () {
  'use strict';
  if (window.__tv) try { window.__tv.destroy(); } catch (e) { console.log('amtv destroy', e); }

  const native = window.AmtvNative || { mode() {}, exit() {}, keyboard() {} };
  const T = window.__tv = { screens: {}, native };
  const listeners = [];

  // Interface language: the one picked in Settings, else the system's when there is a table for it,
  // else English. Strings are written in Russian in the code; tv_i18n.js maps them to each language.
  const I18N = window.__amtvI18n || { LANGS: [['en', 'English'], ['ru', 'Русский']], en: {} };
  const known = (l) => l === 'ru' || !!I18N[l];
  function systemLang() {
    const nl = String(navigator.language || '').toLowerCase(), l = nl.split(/[-_]/)[0];
    if (l === 'zh') return !/hant|-tw|-hk|-mo/.test(nl) && known('zh') ? 'zh' : 'en';   // Simplified only
    return known(l) ? l : 'en';
  }
  let lang = '';
  try { lang = localStorage.getItem('amtv.lang') || ''; } catch (e) {}
  if (!known(lang)) lang = '';
  try { native.lang && native.lang(lang); } catch (e) {}                 // the splash follows the same choice
  if (!lang) lang = systemLang();
  T.lang = lang;
  T.LANGS = I18N.LANGS.filter(([id]) => known(id));                    // each under its own name
  T.t = (ru, ...args) => {
    const table = I18N[lang] || {}, en = I18N.en || {};
    let out = lang === 'ru' ? ru : (table[ru] != null ? table[ru] : (en[ru] != null ? en[ru] : ru));
    for (const a of args) out = out.replace('%s', a);
    return out;
  };
  T.setLang = (l) => {
    try { localStorage.setItem('amtv.lang', l); } catch (e) {}
    try { native.lang && native.lang(l); } catch (e) {}
    if (native.reload) native.reload(); else location.reload();   // the app reloads behind its splash
  };

  // ---------------------------------------------------------------- DOM helpers

  // h('div', 'cls', kids…) or h('div', {class, text, style, onok, onhold, onfocus, onkey, attr…}, kids…)
  function h(tag, a, ...kids) {
    const e = document.createElement(tag);
    if (typeof a === 'string') e.className = a;
    else if (a) for (const k in a) {
      const v = a[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e['_' + k] = v;           // our own handlers, not DOM events
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
    return e;
  }
  T.h = h;

  T.img = (url, cls) => url
    ? h('img', { class: cls, src: url, loading: 'lazy', decoding: 'async', alt: '' })
    : h('div', (cls || '') + ' noart');

  // Apple artwork URLs are templates: …/{w}x{h}bb.{f}. Ask for exactly what the screen shows.
  T.art = (a, px, py) => a && a.url
    ? a.url.replace('{w}', Math.round(px)).replace('{h}', Math.round(py || px)).replace('{f}', 'jpg') : '';
  T.color = (a) => a && a.bgColor ? '#' + a.bgColor : '#1c1c1e';

  T.title = (x) => {
    const a = x && x.attributes || {};
    const t = a.name != null ? a.name : a.title;
    return typeof t === 'object' && t ? (t.stringForDisplay || '') : (t || '');
  };
  T.notes = (a) => {
    const n = a && (a.editorialNotes || a.description);
    return !n ? '' : typeof n === 'string' ? n : (n.short || n.standard || '');
  };
  T.plain = (s) => String(s || '').replace(/<[^>]*>/g, '');
  T.dur = (ms) => {
    const s = Math.round((ms || 0) / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  // ---------------------------------------------------------------- icons

  const OWN = {
    play: 'M7.5 5.25a1.5 1.5 0 0 1 2.27-1.29l10.2 6.75a1.5 1.5 0 0 1 0 2.58l-10.2 6.75A1.5 1.5 0 0 1 7.5 18.75V5.25z',
    pause: 'M6.5 5A1.5 1.5 0 0 1 8 3.5h1.5A1.5 1.5 0 0 1 11 5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5zm6.5 0a1.5 1.5 0 0 1 1.5-1.5H16A1.5 1.5 0 0 1 17.5 5v14a1.5 1.5 0 0 1-1.5 1.5h-1.5A1.5 1.5 0 0 1 13 19V5z',
    prev: 'M5 5.5A1.25 1.25 0 0 1 6.25 4.25h.5A1.25 1.25 0 0 1 8 5.5v13a1.25 1.25 0 0 1-1.25 1.25h-.5A1.25 1.25 0 0 1 5 18.5v-13zm4.7 7.62a1.3 1.3 0 0 1 0-2.24l8.1-5.15A1.3 1.3 0 0 1 19.8 6.85v10.3a1.3 1.3 0 0 1-2 1.12l-8.1-5.15z',
    next: 'M19 5.5a1.25 1.25 0 0 0-1.25-1.25h-.5A1.25 1.25 0 0 0 16 5.5v13a1.25 1.25 0 0 0 1.25 1.25h.5A1.25 1.25 0 0 0 19 18.5v-13zm-4.7 7.62a1.3 1.3 0 0 0 0-2.24L6.2 5.73A1.3 1.3 0 0 0 4.2 6.85v10.3a1.3 1.3 0 0 0 2 1.12l8.1-5.15z',
    shuffle: 'M10.6 9.2 5.4 4 4 5.4l5.2 5.2zM14.5 4l2 2L4 18.6 5.4 20 17.9 7.5l2.1 2.1V4zm.3 9.4-1.4 1.4 3.1 3.1L14.5 20H20v-5.5l-2.1 2.1z',
    repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
    favorite: 'M12 2.5l2.85 5.77 6.37.93-4.61 4.49 1.09 6.34L12 17.04 6.3 20.03l1.09-6.34-4.61-4.49 6.37-.93L12 2.5z',
    lyrics: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9.2L5 20.5V17a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 4.5v1.8h8V8.5H8zm0 3.7V14h5.5v-1.8H8z',
    more: 'M6 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z',
    plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
    search: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 9.5 16a6.5 6.5 0 0 0 4.2-1.6l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
    explicit: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm5 4v10h6v-2h-4v-2h4v-2h-4V9h4V7z',
    chevron: 'm9 6 6 6-6 6-1.4-1.4 4.6-4.6-4.6-4.6z',
    settings: 'M10.25 3.51L10.48 2.61Q10.67 1.89 11.42 1.82A10.2 10.2 0 0 1 12.58 1.82Q13.33 1.89 13.52 2.61L13.75 3.51Q13.94 4.24 14.65 4.45A8 8 0 0 1 15.46 4.79Q16.12 5.14 16.77 4.76L17.56 4.29Q18.21 3.91 18.79 4.39A10.2 10.2 0 0 1 19.61 5.21Q20.09 5.79 19.71 6.44L19.24 7.23Q18.86 7.88 19.21 8.54A8 8 0 0 1 19.55 9.35Q19.76 10.06 20.49 10.25L21.39 10.48Q22.11 10.67 22.18 11.42A10.2 10.2 0 0 1 22.18 12.58Q22.11 13.33 21.39 13.52L20.49 13.75Q19.76 13.94 19.55 14.65A8 8 0 0 1 19.21 15.46Q18.86 16.12 19.24 16.77L19.71 17.56Q20.09 18.21 19.61 18.79A10.2 10.2 0 0 1 18.79 19.61Q18.21 20.09 17.56 19.71L16.77 19.24Q16.12 18.86 15.46 19.21A8 8 0 0 1 14.65 19.55Q13.94 19.76 13.75 20.49L13.52 21.39Q13.33 22.11 12.58 22.18A10.2 10.2 0 0 1 11.42 22.18Q10.67 22.11 10.48 21.39L10.25 20.49Q10.06 19.76 9.35 19.55A8 8 0 0 1 8.54 19.21Q7.88 18.86 7.23 19.24L6.44 19.71Q5.79 20.09 5.21 19.61A10.2 10.2 0 0 1 4.39 18.79Q3.91 18.21 4.29 17.56L4.76 16.77Q5.14 16.12 4.79 15.46A8 8 0 0 1 4.45 14.65Q4.24 13.94 3.51 13.75L2.61 13.52Q1.89 13.33 1.82 12.58A10.2 10.2 0 0 1 1.82 11.42Q1.89 10.67 2.61 10.48L3.51 10.25Q4.24 10.06 4.45 9.35A8 8 0 0 1 4.79 8.54Q5.14 7.88 4.76 7.23L4.29 6.44Q3.91 5.79 4.39 5.21A10.2 10.2 0 0 1 5.21 4.39Q5.79 3.91 6.44 4.29L7.23 4.76Q7.88 5.14 8.54 4.79A8 8 0 0 1 9.35 4.45Q10.06 4.24 10.25 3.51ZM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0 -7.2Z',
  };
  const customIcons = (window.__amtvBrand && window.__amtvBrand.icons) || {};
  T.icon = (name, cls) => {
    const el = h('span', { class: 'ic' + (cls ? ' ' + cls : '') });
    el.innerHTML = customIcons[name] || (OWN[name] ? '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + OWN[name] + '"/></svg>' : '');
    return el;
  };

  // ---------------------------------------------------------------- API

  T.mk = () => window.MusicKit && MusicKit.getInstance && MusicKit.getInstance();
  T.sf = () => (T.mk() && T.mk().storefrontId) || 'us';

  // GET through the page's MusicKit (it adds both tokens). Promise cache; failures are not cached.
  // Apple's AMP sometimes answers 500 "Upstream Service Error" (~1 in 10): retried.
  // persist: also kept on the box between launches (home, browse, radio): shown at once on the next
  // start while a fresh copy loads quietly for the time after.
  const cache = new Map(), STORE = 'amtv.api.';
  T.api = function (path, params, ttl, persist) {
    path = path.replace('{sf}', T.sf());
    const key = path + '?' + JSON.stringify(params || {});
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < (ttl || 5 * 60e3)) return hit.p;
    if (persist && !hit) {
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem(STORE + key)); } catch (e) {}
      if (stored) {
        const p = Promise.resolve(stored);
        cache.set(key, { t: Date.now(), p });
        fetchFresh(key, path, params).then((d) => keep(key, d)).catch(() => {});
        return p;
      }
    }
    const p = fetchFresh(key, path, params);
    cache.set(key, { t: Date.now(), p });
    p.catch(() => cache.delete(key));
    if (persist) p.then((d) => keep(key, d)).catch(() => {});
    return p;
  };
  function keep(key, data) {
    cache.set(key, { t: Date.now(), p: Promise.resolve(data) });
    try { localStorage.setItem(STORE + key, JSON.stringify(data)); } catch (e) { /* quota: just not kept */ }
  }
  function fetchFresh(key, path, params) {
    return (async () => {
      for (let i = 0; ; i++) {
        try { return (await T.mk().api.music(path, params || {})).data; }
        catch (e) {
          if (i >= 2 || !/50\d|upstream/i.test(String(e && (e.errorCode || e.status || e.message)))) throw e;
          await new Promise(r => setTimeout(r, 400 * (i + 1)));
        }
      }
    })();
  }
  T.forget = (prefix) => {
    for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k);
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(STORE + prefix)) localStorage.removeItem(k); } catch (e) {}
  };

  // ---------------------------------------------------------------- shell

  const hostCss = document.createElement('style');
  hostCss.id = 'amtv-host-css';
  // Apple's own interface stays loaded (it owns the player) but is never laid out or painted.
  // A build may ship a font in the APK (brand.font; MainActivity serves /amtv/…): no network, first frame.
  const brandFont = (window.__amtvBrand || {}).font;
  hostCss.textContent = (brandFont ? '@font-face{font-family:"AMTV Brand";src:url(/amtv/' + brandFont
      + ') format("woff2");font-weight:1 1000;font-display:block}' : '')
    + '#amtv-tv{position:fixed;inset:0;z-index:2147483646;background:#000;contain:strict;display:none}';
  // TV mode on/off is this sheet's media switch, not a class on <html>: the site rewrites <html>'s
  // classes while it starts, which wiped ours and showed its own (signed-out looking) page for a moment.
  // Hidden with display:none, not content-visibility:hidden. Apple's interface still follows the music
  // (its mini player cross-fades every new cover); in a content-visibility subtree such a transition
  // got stuck and kept the page drawing 60 frames a second for minutes after a track change.
  const modeCss = document.createElement('style');
  modeCss.id = 'amtv-mode-css';
  modeCss.textContent = '.body-container{display:none!important}'
    + 'html,body{overflow:hidden!important}#amtv-tv{display:block!important}';
  modeCss.media = 'not all';
  document.head.append(hostCss, modeCss);
  const tvMode = (on) => { modeCss.media = on ? 'all' : 'not all'; };

  const host = h('div', { id: 'amtv-tv' });
  const root = host.attachShadow({ mode: 'open' });
  document.body.append(host);
  T.root = root;

  const style = h('style');
  root.append(style);
  T.css = (text) => { style.textContent += '\n' + text; };

  const nav = h('nav', 'nav row');
  const stage = h('div', 'stage');
  const ambA = h('div', 'ambient'), ambB = h('div', 'ambient');
  const toastEl = h('div', 'toast');
  const layer = h('div', 'layer');                          // menus and dialogs
  const svgEl = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };
  const spinner = (cls) => {
    const svg = svgEl('svg', { class: 'sp', viewBox: '0 0 28 28', 'aria-hidden': 'true' });
    svg.append(
      svgEl('circle', { class: 'trk', cx: '14', cy: '14', r: '10.5', fill: 'none', 'stroke-width': '2.6' }),
      svgEl('circle', { class: 'arc', cx: '14', cy: '14', r: '10.5', fill: 'none', 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-dasharray': '24 66' })
    );
    return h('div', cls, svg);
  };
  T.spinner = spinner;
  const busyEl = spinner('busy');
  root.append(nav, stage, ambA, ambB, toastEl, layer, busyEl);

  // Subtle GPU-composited top ambient tint matched to the focused card's artwork color (debounced).
  let ambFront = ambA, ambHex = '', ambTimer = 0;
  T.ambient = function (hex) {
    clearTimeout(ambTimer);
    const clean = hex && /^[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : '';
    if (!clean) {
      ambHex = '';
      ambA.classList.remove('on');
      ambB.classList.remove('on');
      ambA.hidden = ambB.hidden = true;
      return;
    }
    if (clean === ambHex) return;
    ambTimer = setTimeout(() => {
      const s = active();
      if (!s || s.name === 'now' || s.el.classList.contains('detail')) return;
      ambHex = clean;
      const r = parseInt(clean.slice(0, 2), 16), g = parseInt(clean.slice(2, 4), 16), b = parseInt(clean.slice(4, 6), 16);
      const back = ambFront === ambA ? ambB : ambA;
      back.hidden = false;
      back.style.background = 'radial-gradient(ellipse 90% 100% at 50% -18%, rgba(' + r + ',' + g + ',' + b + ',.24) 0%, transparent 72%)';
      void back.offsetWidth;
      back.classList.add('on');
      const old = ambFront;
      old.classList.remove('on');
      setTimeout(() => { if (!old.classList.contains('on')) old.hidden = true; }, 700);
      ambFront = back;
    }, 220);
  };
  ambA.hidden = ambB.hidden = true;

  // Apple's activity spinner while something we asked for is on its way (shown only past 120 ms):
  // on the card/row/button that was pressed (faded under it), or mid-screen when nothing was.
  let busyN = 0, busyShow = 0, busyGuard = 0;
  function unbusy(el) {
    el._busy = 0;
    clearTimeout(el._busyT);
    clearTimeout(el._busyG);
    el.classList.remove('loading');
    if (el._spin) { el._spin.remove(); el._spin = null; }
  }
  T.busy = function (on, el) {
    if (el && el.nodeType && !nav.contains(el)) {
      if (on) {
        el._busy = (el._busy || 0) + 1;                       // (undefined + 1 is NaN: the spinner never left)
        if (el._busy > 1) return;
        el._busyT = setTimeout(() => {
          el.classList.add('loading');
          (el.querySelector('.art') || el).append(el._spin = spinner('mspin'));
        }, 120);
        el._busyG = setTimeout(() => unbusy(el), 25000);
      } else if (el._busy && --el._busy === 0) unbusy(el);
      return;
    }
    busyN = Math.max(0, busyN + (on ? 1 : -1));
    clearTimeout(busyShow);
    clearTimeout(busyGuard);
    if (busyN) {
      busyShow = setTimeout(() => busyEl.classList.add('on'), 120);
      busyGuard = setTimeout(() => { busyN = 0; busyEl.classList.remove('on'); }, 25000);
    } else busyEl.classList.remove('on');
  };
  T.stage = stage;

  T.css(`
:host { all: initial; }
* { box-sizing: border-box; }
:host, .stage { font-family: "AMTV Brand", "SF Pro", -apple-system, BlinkMacSystemFont, Roboto, "Noto Sans", system-ui, sans-serif; color: #f5f5f7; -webkit-font-smoothing: antialiased; font-feature-settings: "kern" 1, "liga" 1; }
.ic { display: inline-flex; width: 1em; height: 1em; flex: none; align-items: center; justify-content: center; }
.ic svg { width: 100%; height: 100%; fill: currentColor; }
.ic.flip svg { transform: scaleX(-1); }
img { display: block; }
[hidden] { display: none !important; }

.nav { position: absolute; top: 0; left: 0; right: 0; height: 68px; z-index: 6; display: flex; justify-content: center;
  align-items: center; background: linear-gradient(180deg, rgba(13,14,17,.92) 0%, rgba(13,14,17,.55) 68%, transparent 100%);
  transition: opacity .35s ease; pointer-events: none; }
.nav.ghost { background: none; }
.nav.ghost:not(:focus-within):not(.has-focus) { opacity: 0; }
.pill { display: flex; align-items: center; gap: 4px; padding: 5px 6px; border-radius: 999px;
  background: rgba(38, 38, 42, .92); border: 1px solid rgba(255,255,255,.11); box-shadow: 0 6px 18px rgba(0,0,0,.42); }
.tab { padding: 7px 16px; border-radius: 999px; font-size: 13.5px; font-weight: 500; color: rgba(255,255,255,.68); white-space: nowrap;
  display: flex; align-items: center; gap: 6px; transition: transform .14s ease-out; }
.tab.icon-only { padding: 7px 11px; }
.tab .ic { font-size: 15px; }
.tab.sel { color: #fff; font-weight: 600; background: rgba(255,255,255,.14); }
/* A label is as wide as its bold self, so turning bold (a variable font eases into it) moves nothing. */
.tab .lb { display: inline-flex; flex-direction: column; align-items: center; }
.tab .lb::after { content: attr(data-t); font-weight: 600; height: 0; overflow: hidden; visibility: hidden; }
.tab.focus { background: #f5f5f7; color: #000; font-weight: 600; transform: scale(1.04); }
.eq { display: flex; gap: 2px; align-items: flex-end; height: 11px; }
.eq i { width: 2px; height: 100%; border-radius: 1px; background: rgba(255,255,255,.55); transform-origin: 50% 100%; }
.tab.focus .eq i { background: #000; }
.playing .eq i, .tab.focus.playing .eq i { background: #fa233b; }

.stage { position: absolute; inset: 0; }
.ambient { position: absolute; left: 0; right: 0; top: 0; height: 240px; pointer-events: none; z-index: 4; opacity: 0; transition: opacity .6s ease; }
.ambient.on { opacity: 1; }
.screen { position: absolute; inset: 0; overflow: hidden; background: #0f1014; }
.screen.full { inset: 0; }
.screen.enter { z-index: 3; opacity: 0; }
.screen.enter.in { opacity: 1; transition: opacity .2s ease-out; }
.page { position: relative; padding: 74px 0 96px; transition: transform .2s ease-out; will-change: transform; }

h1 { font-size: 28px; font-weight: 700; letter-spacing: -.025em; margin: 6px 52px 16px; color: #f5f5f7; }
h2 { font-size: 19px; font-weight: 700; letter-spacing: -.02em; margin: 0 52px 6px; color: rgba(255,255,255,.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.shelf { margin-bottom: 22px; contain: layout style; }
.vp { overflow: hidden; padding: 14px 0 12px; }
.track { position: relative; display: flex; gap: 18px; padding: 0 52px; transition: transform .18s ease-out; }

.card { flex: none; width: var(--w, 140px); transition: transform .14s ease-out; contain: layout style; }
.card .art { position: relative; width: var(--w, 140px); height: var(--h, var(--w, 140px)); border-radius: 12px; overflow: hidden;
  background: #1c1c1e; border: 1px solid rgba(255,255,255,.08); }
.card .art img, .card .art .noart { width: 100%; height: 100%; object-fit: cover; }
.card.round .art { border-radius: 50%; }
.card .t1 { margin-top: 8px; font-size: 13px; font-weight: 600; color: rgba(255,255,255,.9); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card .t2 { margin-top: 2px; font-size: 11px; color: rgba(255,255,255,.52); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.card.focus { transform: scale(1.07); }
.card.focus .art { border-color: #fff; outline: 2px solid rgba(255,255,255,.9); outline-offset: 0; }
.card.focus .t1 { color: #fff; }
.card.focus .t2 { color: rgba(255,255,255,.78); }
.card .badge { position: absolute; left: 8px; top: 8px; font-size: 9px; font-weight: 700; letter-spacing: .6px; background: #fa233b; color: #fff; padding: 2px 6px; border-radius: 5px; }
.noart { background: #26262a; }

.btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 22px; border-radius: 12px; background: rgba(255,255,255,.13);
  border: 1px solid rgba(255,255,255,.08); font-size: 14px; font-weight: 600; color: #f5f5f7; transition: transform .14s ease-out; }
.btn .ic { font-size: 16px; }
.btn.red { background: #fa233b; border-color: rgba(255,255,255,.14); color: #fff; }
.btn.focus { transform: scale(1.06); background: #f5f5f7; color: #000; border-color: #fff; }
.btns { display: flex; gap: 14px; padding: 6px 0; }

.list .item { display: flex; align-items: center; gap: 14px; padding: 10px 14px; border-radius: 10px; font-size: 14px;
  border-bottom: 1px solid rgba(255,255,255,.05); }
.list .item:last-child { border-bottom-color: transparent; }
.list .item.focus { background: #f5f5f7; color: #000; border-bottom-color: transparent; }
.list .item.focus .b, .list .item.focus .d, .list .item.focus .n { color: rgba(0,0,0,.6); }
.item .ex { font-size: 10px; color: #8a8a8e; margin-left: 5px; vertical-align: -1px; }
.item .n { width: 24px; text-align: right; color: rgba(255,255,255,.42); font-size: 13px; flex: none; font-variant-numeric: tabular-nums; display: flex; justify-content: flex-end; align-items: center; }
.item .n .neq { display: none; gap: 2px; align-items: flex-end; height: 11px; }
.item .n .neq i { width: 2px; border-radius: 1px; background: #fa233b; }
.item .n .neq i:nth-child(1) { height: 60%; }
.item .n .neq i:nth-child(2) { height: 100%; }
.item .n .neq i:nth-child(3) { height: 45%; }
.item.now .n .num { display: none; }
.item.now .n .neq { display: flex; }
.item .th { width: 42px; height: 42px; border-radius: 7px; flex: none; object-fit: cover; }
.item .tx { flex: 1; min-width: 0; }
.item .a { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item .b { font-size: 11.5px; color: rgba(255,255,255,.52); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item .d { color: rgba(255,255,255,.48); font-size: 12px; flex: none; font-variant-numeric: tabular-nums; }
.item.now .a { color: #fa233b; font-weight: 600; }
.item.now.focus .a { color: #d70015; }

.msg { margin: 60px 52px; color: rgba(255,255,255,.55); font-size: 16px; }
.msg.err { color: #ff6961; }
.skel { display: flex; gap: 18px; padding: 14px 52px; }
.skel div { width: 140px; height: 140px; border-radius: 12px; background: rgba(255,255,255,.06); flex: none; }

.busy { position: absolute; left: 50%; top: 50%; width: 48px; height: 48px; margin: -24px 0 0 -24px; border-radius: 50%; z-index: 15;
  background: rgba(24,24,28,.86); border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 28px rgba(0,0,0,.5);
  display: none; align-items: center; justify-content: center; color: #fff; pointer-events: none; }
.busy.on { display: flex; }
.busy .sp { width: 24px; height: 24px; animation: amtvspin .75s linear infinite; }
.busy:not(.on) .sp { animation: none; }
.mspin { position: absolute; left: 50%; top: 50%; width: 38px; height: 38px; margin: -19px 0 0 -19px; border-radius: 50%;
  background: rgba(18,18,22,.74); border: 1px solid rgba(255,255,255,.12); display: flex; align-items: center; justify-content: center;
  color: #fff; z-index: 2; pointer-events: none; }
.mspin .sp { width: 20px; height: 20px; animation: amtvspin .75s linear infinite; will-change: transform; }
.sp .trk { stroke: currentColor; opacity: .22; }
.sp .arc { stroke: currentColor; }
.item .mspin { left: auto; right: 14px; top: 50%; width: 20px; height: 20px; margin: -10px 0 0 0; background: none; border: none; color: rgba(255,255,255,.85); }
.item.focus .mspin { color: #111; }
.item .mspin .sp { width: 18px; height: 18px; }
.item.loading .d { opacity: 0; }
.btn .mspin, .chip .mspin, .mi .mspin { width: 20px; height: 20px; margin: -10px 0 0 -10px; background: none; border: none; color: inherit; }
.btn .mspin .sp, .chip .mspin .sp, .mi .mspin .sp { width: 18px; height: 18px; }
.item, .btn, .chip, .mi { position: relative; }
.card.loading .art img, .card.loading .art .noart, .spot.loading .art img, .pick.loading .art img { opacity: .48; transition: opacity .2s; }
.item.loading > .tx { opacity: .72; transition: opacity .18s; }
.btn.loading > :not(.mspin), .chip.loading > :not(.mspin), .mi.loading > :not(.mspin) { opacity: .2; transition: opacity .18s; }
@keyframes amtvspin { to { transform: rotate(360deg); } }
.toast { position: absolute; left: 50%; bottom: 36px; transform: translate(-50%, 20px); opacity: 0; z-index: 20;
  background: rgba(44,44,48,.94); border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 28px rgba(0,0,0,.55);
  padding: 11px 22px; border-radius: 999px; font-size: 14px; font-weight: 500; transition: opacity .2s, transform .2s; max-width: 70%; }
.toast.on { opacity: 1; transform: translate(-50%, 0); }

.layer { position: absolute; inset: 0; z-index: 10; display: none; background: rgba(0,0,0,.64); align-items: center; justify-content: center; }
.layer.on { display: flex; }
.menu { width: 356px; max-height: 440px; overflow: hidden; background: rgba(34,34,38,.96); border: 1px solid rgba(255,255,255,.12);
  box-shadow: 0 24px 60px rgba(0,0,0,.75); border-radius: 18px; padding: 10px; }
.menu .hd { font-size: 13px; font-weight: 600; color: rgba(255,255,255,.55); padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,.09); margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.menu .mi { padding: 12px 14px; border-radius: 10px; font-size: 15px; font-weight: 500; color: #f5f5f7; transition: background-color .14s, color .14s; }
.menu .mi.focus { background: #f5f5f7; color: #000; font-weight: 600; }
.menu .mi.on { display: flex; align-items: center; justify-content: space-between; }
.menu .mi.on::after { content: ''; width: 6px; height: 12px; margin: -3px 6px 0 12px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg); }
`);

  // ---------------------------------------------------------------- focus

  let cur = null;
  T.cur = () => cur;
  T.inNav = () => inNav(cur);
  const rowOf = (el) => el && el.closest('.row');
  const screenOf = (el) => el && el.closest('.screen');
  const inNav = (el) => !!el && nav.contains(el);
  // Attached and not inside anything [hidden] — everything focusable is hidden that way here. No
  // offsetParent: it forced a layout per row and per card on every key press.
  const visible = (el) => !!el && el.isConnected && !el.closest('[hidden]');

  T.focus = function focus(el) {
    if (!el) return;
    if (cur && cur !== el) { cur.classList.remove('focus'); cur._onblur && cur._onblur(cur); }
    cur = el;
    el.classList.add('focus');
    if (nav.classList.contains('has-focus') !== inNav(el)) { nav.classList.toggle('has-focus', inNav(el)); eqStep(); }
    const row = rowOf(el);
    if (row) { row._mem = el; ensureX(row, el); }
    const s = active();
    if (s && s.el.contains(el)) { s.focusEl = el; ensureY(s, row || el); }
    el._onfocus && el._onfocus(el);
  };

  // Shelves slide sideways: keep the focused card inside, with the next one peeking.
  function ensureX(row, el) {
    const tr = row.querySelector('.track');
    if (!tr || !tr.contains(el)) return;
    const W = tr.parentNode.clientWidth, pad = 52, peek = 74;
    const last = tr.lastElementChild;
    const max = Math.max(0, last.offsetLeft + last.offsetWidth + pad - W);
    let x = tr._x || 0;
    if (el.offsetLeft - x < pad) x = el.offsetLeft - pad;
    else if (el.offsetLeft + el.offsetWidth - x > W - pad - peek) x = el.offsetLeft + el.offsetWidth - (W - pad - peek);
    x = Math.max(0, Math.min(x, max));
    if (x !== tr._x) { tr._x = x; tr.style.transform = 'translateX(' + (-x) + 'px)'; }
  }

  // Pages slide up: shelves snap under the floating nav bar, lists stay comfortably in view.
  function ensureY(s, target) {
    const page = s.page, H = s.el.clientHeight;
    let top = 0;
    for (let e = target; e && e !== page; e = e.offsetParent) top += e.offsetTop;
    const hgt = target.offsetHeight;
    let y = page._y || 0;
    if (target.classList.contains('shelf') || target.hasAttribute('data-snap')) y = top - 74;
    else if (top - y < 90) y = top - 90;
    else if (top + hgt - y > H - 64) y = top + hgt - H + 64;
    y = Math.max(0, Math.min(y, Math.max(0, page.offsetHeight - H)));
    if (y !== page._y) { page._y = y; page.style.transform = 'translateY(' + (-y) + 'px)'; }
  }
  T.scrollTop = (s) => { s.page._y = 0; s.page.style.transform = ''; };

  // A row is a .row holding .f items, or a single focusable that is its own row (.row.f).
  function focusables(scope) {
    const list = [...scope.querySelectorAll('.f')];
    if (scope.classList && scope.classList.contains('f')) list.unshift(scope);
    return list.filter(visible);
  }
  const rowsIn = (scope) => [...scope.querySelectorAll('.row')]
    .filter((r) => visible(r) && (r.classList.contains('f') || r.querySelector('.f')));

  // Entering a row: its remembered card (shelves), else whatever sits closest under/over us.
  function pickIn(row, from) {
    if (row.classList.contains('shelf') && row._mem && visible(row._mem)) return row._mem;
    const list = focusables(row);
    if (list.length <= 1) return list[0];
    const fr = from && from.getBoundingClientRect();
    const fx = fr ? (fr.left + fr.right) / 2 : 0;
    let best = null, bd = Infinity;
    for (const e of list) {
      const r = e.getBoundingClientRect();
      if (r.right < 0 || r.left > innerWidth) continue;
      const d = Math.abs((r.left + r.right) / 2 - fx);
      if (d < bd) { bd = d; best = e; }
    }
    return best || list[0];
  }

  function moveV(dir) {
    const s = active();
    if (inNav(cur)) {
      if (dir > 0 && s) T.focus(s.focusEl && visible(s.focusEl) ? s.focusEl : first(s));
      return;
    }
    const scope = layer.classList.contains('on') ? layer : s && s.el;
    if (!scope) return;
    const rows = rowsIn(scope);
    const i = rows.indexOf(rowOf(cur));
    for (let j = i + dir; j >= 0 && j < rows.length; j += dir) {
      const t = pickIn(rows[j], cur);
      if (t) return T.focus(t);
    }
    if (dir < 0 && scope !== layer) focusNav();
  }

  function moveH(dir) {
    const row = rowOf(cur);
    if (!row) return;
    const list = inNav(cur) ? [...nav.querySelectorAll('.f')].filter(visible) : focusables(row);
    const t = list[list.indexOf(cur) + dir];
    if (t) return T.focus(t);
    // Past either end of a row: the neighbouring top tab, straight into its content.
    // A row of one (a track in a list) is not a list to run off: it stays put.
    if (inNav(cur) || list.length < 2 || layer.classList.contains('on')) return;
    const ids = TABS.map((x) => x[0]).filter((id) => !tabEls[id].hidden), i = ids.indexOf(tab) + dir;
    if (i >= 0 && i < ids.length) T.tab(ids[i], true);
  }

  function first(s) {
    const rows = rowsIn(s.el);
    return rows.length ? pickIn(rows[0], null) : null;
  }
  T.first = first;

  // ---------------------------------------------------------------- tabs, screens, back

  // tvOS tab bar order: clean text tabs, equalizer on Now Playing, Search & Settings icons on right.
  const TABS = [['home', T.t('Главная')], ['browse', T.t('Обзор')], ['radio', T.t('Радио')],
    ['library', T.t('Медиатека')], ['now', T.t('Сейчас играет')], ['search', '', 'search'], ['settings', '', 'settings']];
  const pill = h('div', 'pill');
  nav.append(pill);
  const tabEls = {};
  // Tabs open as soon as focus rests on them (no OK needed); the short wait skips the ones passed over.
  let tabTimer = 0;
  for (const [id, label, icon] of TABS) {
    const t = h('div', { class: 'tab f' + (!label ? ' icon-only' : ''), onok: () => T.tab(id), onfocus: () => {
      clearTimeout(tabTimer);
      tabTimer = setTimeout(() => { if (cur === t && id !== tab) T.tab(id); }, 420);
    } },
      icon ? T.icon(icon) : null, id === 'now' ? h('span', 'eq', h('i'), h('i'), h('i')) : null,
      label ? h('span', { class: 'lb', 'data-t': label }, label) : null);
    tabEls[id] = t;
    pill.append(t);
  }

  const stacks = {};
  let tab = null, prevTab = 'home';
  const active = () => tab && stacks[tab] && stacks[tab][stacks[tab].length - 1];
  T.active = active;

  function make(name, params) {
    const s = { name, params, el: h('div', 'screen'), page: h('div', 'page'), off: [] };
    s.el.append(s.page);
    s.el.hidden = true;
    stage.append(s.el);
    // Builders fill s.page, possibly later (after loading), and call T.ready(s) when they have.
    try { T.screens[name](s, params || {}); }
    catch (e) { console.log('amtv screen ' + name, e); T.fail(s, e); }
    return s;
  }

  // Screens cross-fade: the new one comes up over the old (opacity only, 0.25 s), then the old hides.
  let shown = null, fadeT = 0;
  function show(s, focusIt) {
    const prev = shown && shown !== s && shown.el.isConnected && !shown.el.hidden ? shown : null;
    shown = s;
    clearTimeout(fadeT);
    for (const el of stage.children) {
      el.classList.remove('enter', 'in');
      if (el !== s.el && (!prev || el !== prev.el)) el.hidden = true;
    }
    s.el.hidden = false;
    if (prev) {
      s.el.classList.add('enter');
      void s.el.offsetWidth;
      s.el.classList.add('in');
      fadeT = setTimeout(() => { prev.el.hidden = true; s.el.classList.remove('enter', 'in'); }, 270);
    }
    if (s.ghostNav && !nav.classList.contains('ghost')) {
      nav.style.transition = 'none';
      nav.classList.add('ghost');
      void nav.offsetWidth;
      nav.style.transition = '';
    } else nav.classList.toggle('ghost', !!s.ghostNav);
    if (focusIt) T.focus(s.focusEl && visible(s.focusEl) ? s.focusEl : first(s) || tabEls[tab]);
    if (s.name === 'now' || s.el.classList.contains('detail')) T.ambient(null);
    s.onshow && s.onshow();
    eqStep();
  }

  // A builder finished rendering: take focus if this screen is up and focus is nowhere useful.
  let bootFocus = true;                                       // the very first screen starts in its content
  T.ready = function (s) {
    if (s === pendingOpen) return s.reveal();
    if (active() !== s) { s.readyEarly = true; return; }
    const wake = bootFocus && inNav(cur);
    if (wake || !cur || !cur.isConnected || !visible(cur) || (!inNav(cur) && !s.el.contains(cur))) {
      bootFocus = false;
      T.splashDone();
      const f = first(s);
      if (f) T.focus(f);
    }
  };

  T.tab = function (id, focusContent) {
    cancelOpen();
    if (id === 'now') tabEls.now.hidden = false;
    if (id !== tab) {
      if (tab && tab !== 'now' && tab !== 'settings') prevTab = tab;
      tab = id;
      if (!stacks[id]) stacks[id] = [make(id)];
      for (const k in tabEls) tabEls[k].classList.toggle('sel', k === id);
    }
    show(active(), focusContent || !inNav(cur));
  };

  // A detail page stays behind the card that opened it (spinner on the card) until it has its data,
  // then appears whole; 8 s at most. Another open, a tab switch or Back drops the waiting one.
  let pendingOpen = null;
  function cancelOpen() {
    const p = pendingOpen;
    if (!p) return false;
    pendingOpen = null;
    clearTimeout(p.revealT);
    if (p.from) T.busy(false, p.from);
    drop(p);
    return true;
  }
  T.open = function (name, params) {
    cancelOpen();
    const from = cur, home = tab;
    const s = make(name, params);
    const reveal = () => {
      if (pendingOpen === s) { pendingOpen = null; clearTimeout(s.revealT); if (from) T.busy(false, from); }
      if (tab !== home || s.shown) return;
      s.shown = true;
      stacks[tab].push(s);
      show(s, true);
    };
    if (s.readyEarly) { reveal(); return s; }
    pendingOpen = s;
    s.reveal = reveal;
    s.from = from;
    if (from) T.busy(true, from);
    s.revealT = setTimeout(reveal, 8000);
    return s;
  };

  function drop(s) {
    s.el.remove();
    for (const off of s.off) off();
    s.ondrop && s.ondrop();
  }

  function back() {
    if (layer.classList.contains('on')) { T.closeMenu(); return true; }
    if (cancelOpen()) return true;
    if (cur && cur._onkey && cur._onkey('back')) return true;
    const st = stacks[tab];
    if (st && st.length > 1) {
      const old = st.pop();
      show(active(), true);
      setTimeout(() => drop(old), 300);                         // after it has faded out
      return true;
    }
    if (inNav(cur) && tab === 'home') return false;         // home tab, at the bar: leave the app
    if (tab === 'now') { T.tab(prevTab, true); return true; }
    if (tab !== 'home') { T.tab('home', true); return true; }
    if (!inNav(cur)) { focusNav(); return true; }
    return false;
  }

  function focusNav() { T.focus(tabEls[tab] || tabEls.home); }

  T.key = function (k) {
    try {
      lastKey = Date.now();
      if (!eqLive) eqStep();
      if (!T.visible) return false;
      const s = active();
      if (s && s.onkey && s.onkey(k)) return true;            // e.g. Now Playing waking its controls
      if (k !== 'back' && cur && cur._onkey && cur._onkey(k)) return true;
      switch (k) {
        case 'up': moveV(-1); return true;
        case 'down': moveV(1); return true;
        case 'left': moveH(-1); return true;
        case 'right': moveH(1); return true;
        case 'ok': if (cur && cur._onok) cur._onok(cur); return true;
        case 'hold': if (cur && cur._onhold) cur._onhold(cur); else if (cur && cur._onok) cur._onok(cur); return true;
        case 'back': return back();
      }
    } catch (e) { console.log('amtv key', e); }
    return false;
  };

  // ---------------------------------------------------------------- toast, menus, errors

  let toastTimer = 0;
  T.toast = function (text) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2600);
  };

  let menuReturn = null, menuOpenedAt = 0;
  // items: [{label, run, on}] — a held OK opens these; its own release must not pick the first item.
  // In a list of options, `on` is the current one: ticked, and where the focus starts.
  T.menu = function (title, items) {
    menuReturn = cur;
    menuOpenedAt = Date.now();
    layer.replaceChildren(h('div', 'menu', title ? h('div', 'hd', title) : null,
      items.map((it) => h('div', { class: 'mi f row' + (it.on ? ' on' : ''), onok: () => {
        if (Date.now() - menuOpenedAt < 600) return;
        T.closeMenu();
        it.run();
      } }, it.label))));
    layer.classList.add('on');
    T.focus(layer.querySelector('.f.on') || layer.querySelector('.f'));
  };
  T.closeMenu = function () {
    layer.classList.remove('on');
    layer.replaceChildren();
    if (menuReturn && menuReturn.isConnected) T.focus(menuReturn);
    else { const s = active(); if (s) T.focus(first(s) || tabEls[tab]); }
  };

  T.loading = (s) => {
    s.page.replaceChildren(h('div', 'skel', [1, 2, 3, 4, 5, 6].map(() => h('div'))),
      h('div', 'skel', [1, 2, 3, 4, 5, 6].map(() => h('div'))));
  };
  T.fail = function (s, e, retry) {
    console.log('amtv fail ' + s.name, e);
    s.page.replaceChildren(...[
      h('div', 'msg err', T.t('Не удалось загрузить. ') + T.plain(e && (e.errorCode || e.message) || '')),
      retry ? h('div', { class: 'row', style: 'margin: 0 48px' }, h('div', { class: 'btn f', onok: retry }, T.t('Повторить'))) : null].filter(Boolean));
    T.ready(s);
  };
  T.empty = (s, text) => { s.page.append(h('div', 'msg', text)); };

  // ---------------------------------------------------------------- shared building blocks

  // A horizontal shelf of cards. items: API resources. opts: {w, h, round, wide}
  T.shelf = function (title, items, opts) {
    opts = opts || {};
    const w = opts.w || 140;
    const cards = items.map((x) => T.card(x, opts)).filter(Boolean);
    if (!cards.length) return null;
    return h('section', 'shelf row', title ? h('h2', null, title) : null,
      h('div', 'vp', h('div', { class: 'track', style: '--w:' + w + 'px' + (opts.h ? ';--h:' + opts.h + 'px' : '') }, cards)));
  };

  T.card = function (x, opts) {
    opts = opts || {};
    const a = x.attributes || {};
    const w = opts.w || 140, hh = opts.h || w;
    const artwork = (opts.wide && (a.editorialArtwork && (a.editorialArtwork.superHeroWide || a.editorialArtwork.subscriptionHero))) || a.artwork
      || (x.relationships && x.relationships.catalog && x.relationships.catalog.data[0] && x.relationships.catalog.data[0].attributes.artwork);
    const sub = opts.sub != null ? opts.sub : (a.artistName || a.curatorName || (x.type === 'stations' ? T.t('Станция') : ''));
    return h('div', { class: 'card f' + (opts.round || /artists/.test(x.type) ? ' round' : ''), style: '--w:' + w + 'px',
      onok: () => T.activate(x), onhold: () => T.itemMenu(x), onfocus: () => { T.ambient(artwork && artwork.bgColor); T.dwell(x); } },
      h('div', { class: 'art', style: 'background:' + T.color(artwork) },
        T.img(T.art(artwork, Math.round(w * 1.4), Math.round(hh * 1.4))), x.type === 'stations' && a.isLive ? h('span', 'badge', 'LIVE') : null),
      h('div', 't1', T.title(x)), sub ? h('div', 't2', sub) : null);
  };

  // Resting on a card for a moment fetches what its page needs, so OK opens it from the cache.
  let dwellT = 0;
  T.dwell = (x) => {
    clearTimeout(dwellT);
    dwellT = setTimeout(() => {
      try { if (x.type === 'stations') T.warmConnections(); else if (T.prefetch) T.prefetch(x); } catch (e) {}
    }, 350);
  };

  // What OK on a card does, by resource type.
  T.activate = function (x) {
    const t = x.type || '';
    if (/^(songs|library-songs)$/.test(t) || t === 'stations') return T.play(x);
    if (/albums/.test(t)) return T.open('album', { item: x });
    if (/playlists/.test(t)) return T.open('playlist', { item: x });
    if (/artists/.test(t)) return T.open('artist', { item: x });
    if (/rooms|groupings|multirooms|curators|editorial-elements/.test(t)) return T.open('room', { item: x });
    T.toast(T.t('Это пока не открывается: ') + t);
  };

  // ---------------------------------------------------------------- playback (official player only)

  const QUEUE_KEY = { albums: 'album', 'library-albums': 'album', playlists: 'playlist', 'library-playlists': 'playlist',
    songs: 'song', 'library-songs': 'song', stations: 'station', 'music-videos': 'musicVideo' };

  // x: a resource to play; opts: {startWith, shuffle, from} — startWith is a track index in an album/playlist.
  T.play = async function (x, opts) {
    opts = opts || {};
    const mk = T.mk();
    const key = QUEUE_KEY[x.type];
    if (!key) return T.toast(T.t('Не умею играть ') + x.type);
    const el = opts.el !== undefined ? opts.el : cur;
    T.busy(true, el);
    try {
      mk.shuffleMode = opts.shuffle ? 1 : 0;
      const q = { [key]: x.id, startPlaying: true };
      if (opts.startWith != null) q.startWith = opts.startWith;
      await mk.setQueue(q);
      if (mk.playbackState !== 2) await mk.play();
      T.onPlay && T.onPlay(x);
    } catch (e) {
      console.log('amtv play', e);
      diag({ ev: 'play-failed', code: String(e && (e.errorCode || e.message) || e).slice(0, 80) });
      T.toast(T.t('Не получилось включить: ') + T.plain(e && (e.errorCode || e.message) || e));
    } finally {
      T.busy(false, el);
    }
  };

  T.playNext = async (x, later) => {
    try {
      const key = QUEUE_KEY[x.type];
      await T.mk()[later ? 'playLater' : 'playNext']({ [key]: x.id });
      T.toast(later ? T.t('Добавлено в конец очереди') : T.t('Сыграет следующим'));
    } catch (e) { T.toast(T.t('Не получилось: ') + T.plain(e && e.message)); }
  };

  // A held OK on anything playable.
  T.itemMenu = function (x) {
    const items = [{ label: T.t('Слушать'), run: () => T.play(x) }];
    if (/albums|playlists/.test(x.type)) items.push({ label: T.t('Перемешать'), run: () => T.play(x, { shuffle: true }) });
    if (QUEUE_KEY[x.type] && x.type !== 'stations') {
      items.push({ label: T.t('Сыграть следующим'), run: () => T.playNext(x) });
      items.push({ label: T.t('В конец очереди'), run: () => T.playNext(x, true) });
    }
    if (/^(songs|albums|playlists)$/.test(x.type)) items.push({ label: T.t('Добавить в медиатеку'), run: () => T.addToLibrary(x) });
    if (/^songs$/.test(x.type)) items.push({ label: T.t('Станция по песне'), run: () => T.play({ type: 'stations', id: 'ra.' + x.id }) });
    T.menu(T.title(x), items);
  };

  // Writes, and reads that must be fresh, go straight to Apple's API with this page's own tokens,
  // the way the site does it: MusicKit's api.music() quietly turns every call into a cached GET
  // (our "add to favourites" was a GET that changed nothing, and re-reads came from its cache).
  T.send = async function (method, path, params) {
    const mk = T.mk();
    const url = new URL('https://amp-api.music.apple.com' + path.replace('{sf}', T.sf()));
    for (const k in params || {}) url.searchParams.set(k, params[k]);
    const r = await fetch(url, { method, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + mk.developerToken, 'Music-User-Token': mk.musicUserToken } });
    if (!r.ok) throw { errorCode: r.status, message: r.statusText };
    return r.status === 202 || r.status === 204 ? null : r.json().catch(() => null);
  };

  // Favourites as Apple's site keeps them: personalRating 1. Adding also puts the song in the library.
  T.isFavorite = (id) => T.send('GET', '/v1/catalog/{sf}/songs', { ids: id, 'fields[songs]': 'personalRating' })
    .then((j) => !!(j && j.data && j.data[0] && j.data[0].attributes.personalRating === 1)).catch(() => false);
  T.setFavorite = (id, on) => T.send(on ? 'POST' : 'DELETE', '/v1/me/favorites', { 'ids[songs]': id });

  T.addToLibrary = async function (x) {
    const el = cur;
    T.busy(true, el);
    try {
      await T.send('POST', '/v1/me/library', { ['ids[' + x.type + ']']: x.id });
      T.forget('/v1/me/library');
      T.toast(T.t('Добавлено в медиатеку'));
    } catch (e) { T.toast(T.t('Не получилось добавить: ') + T.plain(e && (e.errorCode || e.message))); }
    finally { T.busy(false, el); }
  };

  // The bars on the Now Playing tab: grey and still unless music plays; then pink, and moving while
  // anyone may be looking: eight steps a second, only while the top bar is on screen and a key was
  // pressed in the last minute (music can play for hours with nobody at the TV). Each bar is a paused
  // animation whose clock is set (see mover in tv_player.js): no restyle of the page per step.
  const EQ_REST = [.55, 1, .73], EQ_HZ = [[1.31, .47], [.97, 1.61], [1.73, .59]];
  const eqBars = [...tabEls.now.querySelectorAll('.eq i')].map((el) => {
    const an = el.animate([{ transform: 'scaleY(.2)' }, { transform: 'scaleY(1)' }], { duration: 1000, fill: 'both' });
    an.pause();
    return (v) => { an.currentTime = (v - .2) / .8 * 1000; };          // v: .2…1 of the full height
  });
  eqBars.forEach((set, i) => set(EQ_REST[i]));
  let eqTimer = 0, eqLive = false, lastKey = Date.now();
  function eqStep() {
    clearTimeout(eqTimer);
    const mk = T.mk();
    const live = !!mk && mk.playbackState === 2 && T.visible && !tabEls.now.hidden && document.visibilityState !== 'hidden'
      && (!nav.classList.contains('ghost') || nav.classList.contains('has-focus')) && Date.now() - lastKey < 60000;
    if (live) {
      const t = performance.now() / 1000;
      eqBars.forEach((set, i) => set(.6 + .2 * Math.sin(2 * Math.PI * EQ_HZ[i][0] * t + i * 2.1) + .2 * Math.sin(2 * Math.PI * EQ_HZ[i][1] * t + i)));
      eqTimer = setTimeout(eqStep, 125);
    } else if (eqLive) eqBars.forEach((set, i) => set(EQ_REST[i]));
    eqLive = live;
  }
  const onVisibility = () => eqStep();
  document.addEventListener('visibilitychange', onVisibility);
  listeners.push(() => { document.removeEventListener('visibilitychange', onVisibility); clearTimeout(eqTimer); });

  // Sync playback state and metadata to Android's native MediaSession (HDMI-CEC, Google TV remote, Now Playing card).
  let lastMsAt = 0, lastMsPos = -1, lastMsState = -1;
  function pushMedia(force) {
    if (!native.mediaState) return;
    const mk = T.mk();
    if (!mk) return;
    const st = mk.playbackState || 0, pos = Math.round((mk.currentPlaybackTime || 0) * 1000);
    const now = performance.now();
    if (!force && st === lastMsState && lastMsPos >= 0) {
      const est = lastMsPos + (st === 2 ? now - lastMsAt : 0);
      if (Math.abs(pos - est) < 2200) return;
    }
    lastMsAt = now; lastMsPos = pos; lastMsState = st;
    const np = mk.nowPlayingItem, a = (np && np.attributes) || {};
    native.mediaState(st, pos, Math.round((mk.currentPlaybackDuration || 0) * 1000),
      a.name || (np && np.title) || '', a.artistName || (np && np.artistName) || a.curatorName || '',
      a.albumName || (np && np.albumName) || '');
  }

  // Now-playing marker on the tab; the tab itself stays out of the bar until music first plays.
  let played = false, awake = null;
  function onState() {
    const mk = T.mk();
    tabEls.now.classList.toggle('playing', !!mk && (mk.playbackState === 2 || mk.playbackState === 1));
    // While music plays (or is loading/buffering) the TV's screensaver stays away; paused, it may come.
    const on = !!mk && [1, 2, 6, 8].includes(mk.playbackState);
    if (on !== awake) { awake = on; try { native.playing && native.playing(on); } catch (e) {} }
    if (!played && mk && mk.playbackState === 2) played = true;
    tabEls.now.hidden = !played && tab !== 'now';
    eqStep();
  }
  T.on = function (ev, fn, s) {
    const mk = T.mk();
    mk.addEventListener(ev, fn);
    const off = () => mk.removeEventListener(ev, fn);
    (s ? s.off : listeners).push(off);
  };

  // Started from outside (MainActivity got `--es play <id>`, e.g. from a voice command): MainActivity
  // leaves the id in window.__amtvPlay; it plays once we are booted and signed in.
  T.playId = function (id) {
    const type = /^ra\./.test(id) ? 'stations' : /^pl\./.test(id) ? 'playlists' : /^p\./.test(id) ? 'library-playlists'
      : /^l\./.test(id) ? 'library-albums' : /^i\./.test(id) ? 'library-songs' : 'albums';
    return T.play({ id, type });
  };
  T.flushPlay = async function () {
    const id = window.__amtvPlay, mk = T.mk();
    if (!id || !T.booted || !mk || !mk.isAuthorized) return;
    delete window.__amtvPlay;
    try { native.played && native.played(); } catch (e) {}
    if (T.launching) return;                                  // the same command, delivered again
    T.launching = true;
    // A launch keeps the splash up (Java shows it again if we were already running) until it plays.
    const said = (t) => T.status(t);
    const onItem = () => { const n = mk.nowPlayingItem, a = (n && n.attributes) || {}; if (a.name || (n && n.title)) said(T.t('Загружаю «%s»…', a.name || n.title)); };
    const onState = () => { if (mk.playbackState === 1 || mk.playbackState === 8) said(T.t('Буферизую звук…')); };
    mk.addEventListener('nowPlayingItemDidChange', onItem);
    mk.addEventListener('playbackStateDidChange', onState);
    try { await launch(id, mk, said); } finally {
      mk.removeEventListener('nowPlayingItemDidChange', onItem);
      mk.removeEventListener('playbackStateDidChange', onState);
      T.launching = false;
      splashUp = false;
      lift();
    }
  };
  async function launch(id, mk, said) {
    if (!T.visible) T.show();
    // Right after load the official player is still restoring its last session and swallows a new
    // queue: wait until it is configured, then make sure ours took (loading/playing/waiting), retry.
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const going = () => [1, 2, 6, 8].includes(mk.playbackState);          // loading, playing, seeking, waiting
    try { await mk._whenConfigured; } catch (e) {}
    for (let i = 0; i < 3; i++) {
      said(i ? T.t('Пробую ещё раз…') : T.t('Включаю станцию…'));
      if (i || performance.now() < 20000) await sleep(i ? 2500 : 800);   // only a fresh page is still restoring
      said(/^ra\./.test(id) ? T.t('Получаю треки станции…') : T.t('Получаю треки…'));
      await Promise.race([T.playId(id), sleep(5000)]);                     // its promise can lag the music
      for (let k = 0; k < 20 && !going(); k++) await sleep(500);         // a cold radio stream takes a while
      if (going()) { T.calmNext = true; T.tab('now', true); return; }
    }
    T.toast(T.t('Не получилось включить'));
  }

  // Remote commands (MainActivity got `--es cmd …`, e.g. from the voice remote): the player, wherever we are.
  T.command = function (c) {
    const mk = T.mk();
    if (!mk) return;
    if (c === 'next') mk.skipToNextItem();
    else if (c === 'prev') { if (mk.currentPlaybackTime > 8) mk.seekToTime(0); else mk.skipToPreviousItem(); }
    else if (c === 'pause') mk.pause();
    else if (c === 'play') mk.play();
    else if (c === 'toggle') { if (mk.playbackState === 2) mk.pause(); else mk.play(); }
    else if (c === 'favorite' || c === 'unfavorite') {
      // «Мне нравится» adds; «мне не нравится» removes, and only if it was a favourite (else nothing).
      const np = mk.nowPlayingItem, a = (np && np.attributes) || {};
      const id = np && (np.songId || (a.playParams && a.playParams.catalogId) || (/^\d+$/.test(np.id) ? np.id : ''));
      if (!id) return c === 'favorite' && T.toast(T.t('Нечего добавить в избранное'));
      const fail = (e) => T.toast(T.t('Не получилось: ') + T.plain(e && (e.errorCode || e.message)));
      if (c === 'favorite') {
        T.setFavorite(id, true).then(() => { T.toast(T.t('Добавлено в избранное: ') + (a.name || '')); T.onFavorite && T.onFavorite(id, true); }).catch(fail);
      } else {
        T.isFavorite(id).then((on) => on && T.setFavorite(id, false).then(() => {
          T.toast(T.t('Убрано из избранного: ') + (a.name || ''));
          T.onFavorite && T.onFavorite(id, false);
        })).catch(fail);
      }
    }
  };

  // Phone Remote API (called by MainActivity's LAN-only RemoteServer via JSON).
  let remFavId = '', remFavVal = false;
  function trackFavId(np) {
    if (!np) return '';
    const a = np.attributes || {};
    return np.songId || (a.playParams && a.playParams.catalogId) || (/^\d+$/.test(np.id) ? np.id : '');
  }
  function trackState() {
    const mk = T.mk();
    if (!mk) return { ok: true, signedIn: false, playing: false, queue: [] };
    const np = mk.nowPlayingItem;
    const a = (np && np.attributes) || {};
    const art = a.artwork || (np && np.artwork);
    const fid = trackFavId(np);
    if (fid && fid !== remFavId) {
      remFavId = fid;
      remFavVal = false;
      T.isFavorite(fid).then((on) => { if (remFavId === fid) remFavVal = !!on; });
    } else if (!fid) {
      remFavId = '';
      remFavVal = false;
    }
    const q = mk.queue || {};
    const items = q.items || [];
    const qpos = typeof q.position === 'number' ? q.position : -1;
    const queue = [];
    const start = Math.max(0, qpos);
    for (let i = start; i < items.length && queue.length < 25; i++) {
      const it = items[i], ia = (it && it.attributes) || {};
      queue.push({
        index: i,
        title: ia.name || (it && it.title) || '',
        artist: ia.artistName || (it && it.artistName) || '',
        art: T.art(ia.artwork || (it && it.artwork), 80),
      });
    }
    let lyr = false;
    try { lyr = T.lyricsOn ? !!T.lyricsOn() : localStorage.getItem('amtv.lyrics') === '1'; } catch (e) {}
    return {
      ok: true,
      signedIn: !!mk.isAuthorized,
      playing: mk.playbackState === 2,
      state: mk.playbackState || 0,
      hasItem: !!np,
      title: a.name || (np && np.title) || '',
      artist: a.artistName || (np && np.artistName) || a.curatorName || '',
      album: a.albumName || (np && np.albumName) || '',
      art: T.art(art, 480),
      bg: (art && art.bgColor) || '',
      live: !!(np && (np.isLiveRadioStation || (np.type === 'stations' && a.isLive) || np.playbackType === 4)),
      time: mk.currentPlaybackTime || 0,
      duration: mk.currentPlaybackDuration || 0,
      shuffle: !!mk.shuffleMode,
      repeat: mk.repeatMode || 0,
      hasFav: !!fid,
      favorite: !!remFavVal,
      lyrics: lyr,
      qpos,
      queue,
    };
  }
  T.remoteApi = async function (reqId, action, p) {
    const reply = (obj) => { try { native.remoteReply && native.remoteReply(reqId, JSON.stringify(obj)); } catch (e) {} };
    try {
      p = p || {};
      const mk = T.mk();
      if (action === 'state') return reply(trackState());
      if (!mk) return reply({ ok: false, err: 'not_ready' });
      if (action === 'cmd') {
        const c = p.cmd;
        if (c === 'play') await mk.play();
        else if (c === 'pause') await mk.pause();
        else if (c === 'toggle') await (mk.playbackState === 2 ? mk.pause() : mk.play());
        else if (c === 'next') await mk.skipToNextItem();
        else if (c === 'prev') await ((mk.currentPlaybackTime || 0) > 5 ? mk.seekToTime(0) : mk.skipToPreviousItem());
        else if (c === 'shuffle') {
          mk.shuffleMode = mk.shuffleMode ? 0 : 1;
          T.toast(mk.shuffleMode ? T.t('Перемешивание включено') : T.t('Перемешивание выключено'));
        } else if (c === 'repeat') {
          mk.repeatMode = ((mk.repeatMode || 0) + 1) % 3;
          T.toast([T.t('Повтор выключен'), T.t('Повтор песни'), T.t('Повтор всего')][mk.repeatMode]);
        } else if (c === 'favorite') {
          const fid = trackFavId(mk.nowPlayingItem);
          if (!fid) return reply({ ok: false, err: 'no_track' });
          const nextOn = !remFavVal;
          await T.setFavorite(fid, nextOn);
          remFavId = fid;
          remFavVal = nextOn;
          T.onFavorite && T.onFavorite(fid, nextOn);
          T.toast(nextOn ? T.t('Добавлено в избранное') : T.t('Убрано из избранного'));
        } else if (c === 'lyrics') {
          if (T.toggleLyrics) T.toggleLyrics();
          else {
            let on = false;
            try { on = localStorage.getItem('amtv.lyrics') !== '1'; localStorage.setItem('amtv.lyrics', on ? '1' : '0'); } catch (e) {}
          }
        }
        return reply(trackState());
      }
      if (action === 'seek') {
        const dur = mk.currentPlaybackDuration || 0;
        if (dur > 0) await mk.seekToTime(Math.max(0, Math.min(dur - 0.5, Number(p.time) || 0)));
        return reply(trackState());
      }
      if (action === 'playItem') {
        await T.play({ type: p.type, id: p.id }, { shuffle: !!p.shuffle, el: null });
        return reply(trackState());
      }
      if (action === 'playNext') {
        await T.playNext({ type: p.type, id: p.id }, !!p.later);
        return reply({ ok: true });
      }
      if (action === 'queueJump') {
        if (typeof mk.changeToMediaAtIndex === 'function') await mk.changeToMediaAtIndex(p.index);
        return reply(trackState());
      }
      if (action === 'library') {
        const sec = p.section || 'playlists';
        const cfg = sec === 'recent' ? ['/v1/me/library/recently-added', { limit: 25 }]
          : sec === 'albums' ? ['/v1/me/library/albums', { limit: 100 }]
          : ['/v1/me/library/playlists', { limit: 100, include: 'catalog' }];
        const r = await T.api(cfg[0], cfg[1], 60e3);
        const items = (r.data || []).filter((x) => QUEUE_KEY[x.type] && !/video/.test(x.type)).map((x) => {
          const a = x.attributes || {};
          const cat = x.relationships && x.relationships.catalog && x.relationships.catalog.data && x.relationships.catalog.data[0];
          const art = a.artwork || (cat && cat.attributes && cat.attributes.artwork);
          const sub = a.artistName || a.curatorName || (/playlist/.test(x.type) ? 'Playlist' : /album/.test(x.type) ? 'Album' : '');
          return { id: x.id, type: x.type, name: a.name || '', sub, art: T.art(art, 120) };
        });
        return reply({ ok: true, section: sec, items });
      }
      if (action === 'search') {
        const r = (await T.api('/v1/catalog/{sf}/search', { term: p.q, types: 'songs,albums,playlists,stations', limit: 10 })).results || {};
        const pick = (arr) => (arr || []).map((x) => {
          const a = x.attributes || {};
          return { id: x.id, type: x.type, name: a.name || '', sub: a.artistName || a.curatorName || (x.type === 'stations' ? 'Station' : ''), art: T.art(a.artwork, 100) };
        });
        return reply({
          ok: true,
          songs: pick(r.songs && r.songs.data),
          albums: pick(r.albums && r.albums.data),
          playlists: pick(r.playlists && r.playlists.data),
          stations: pick(r.stations && r.stations.data),
        });
      }
      if (action === 'key') {
        if (p.k === 'home') T.tab('home', true);
        else T.key(p.k);
        return reply({ ok: true });
      }
      return reply({ ok: false, err: 'unknown' });
    } catch (e) {
      return reply({ ok: false, err: String(e && (e.errorCode || e.message) || e).slice(0, 80) });
    }
  };

  // ---------------------------------------------------------------- show / hide / boot

  T.visible = false;
  T.show = function () {
    T.visible = true;
    tvMode(true);
    native.mode('tv');
    if (!tab) T.tab('home', true);
    else show(active(), !cur || !cur.isConnected);
  };
  T.hide = function () {
    T.visible = false;
    tvMode(false);
    native.mode('site');
    eqStep();
  };
  T.site = () => T.hide();                                  // the cursor + Apple's own page

  T.destroy = function () {
    for (const off of listeners) off();
    for (const k in stacks) for (const s of stacks[k]) drop(s);
    host.remove();
    hostCss.remove();
    modeCss.remove();
    tvMode(false);
    clearTimeout(toastTimer);
    clearTimeout(ambTimer);
    delete window.__tv;
  };

  // The app's splash stays up until there is something real to look at (or a launched station plays).
  let splashUp = true;
  T.status = (text) => { try { native.status && native.status(text); } catch (e) {} };
  // Built is not painted: on this box the first frame of the interface takes a while. Lift the
  // splash only after two frames went out, or the site's own page shows through for a moment.
  const lift = () => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => native.ready && native.ready(), 50)));
  T.splashDone = function () {
    if (!splashUp || window.__amtvPlay || T.launching) return;
    splashUp = false;
    lift();
  };

  // MusicKit restores the sign-in from cookies only after it is configured ("auth reflection"):
  // deciding before that showed the sign-in screen for a moment and then rebuilt everything.
  async function settled(mk) {
    try { await mk._whenConfigured; } catch (e) {}
    if (mk.isAuthorized) return;
    await new Promise((resolve) => {
      let t = 0;
      const done = () => {
        clearTimeout(t);
        mk.removeEventListener('authReflectionDidComplete', done);
        mk.removeEventListener('authorizationStatusDidChange', done);
        resolve();
      };
      mk.addEventListener('authReflectionDidComplete', done);
      mk.addEventListener('authorizationStatusDidChange', done);
      t = setTimeout(done, 5000);
    });
  }

  // The first play after launch also loads Apple's hls.js, starts the Widevine module and opens fresh
  // TLS connections to the playback hosts (each costly through the tunnel): do all that up front.
  // Idle connections close after a minute or two, so this also runs when focus rests on a station.
  let warmedAt = 0;
  T.warmConnections = function () {
    if (Date.now() - warmedAt < 30e3) return;
    warmedAt = Date.now();
    document.head.querySelectorAll('link[data-amtv-warm]').forEach((l) => l.remove());
    for (const host of ['https://amp-api.music.apple.com', 'https://play.music.apple.com', 'https://play.itunes.apple.com',
      'https://aod-ssl.itunes.apple.com', 'https://universal-activity-service.itunes.apple.com']) {
      document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: host, crossOrigin: 'anonymous' }));
      document.head.lastChild.setAttribute('data-amtv-warm', '');
    }
  };
  function warmUp() {
    T.warmConnections();
    fetch('/includes/js-cdn/hls.js/current/hls.js/hls.js', { credentials: 'same-origin' }).catch(() => {});
    if (navigator.requestMediaKeySystemAccess) {
      navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'],
        audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"', robustness: 'SW_SECURE_CRYPTO' }] }])
        .then((a) => a.createMediaKeys()).then(() => perf('widevine warm')).catch(() => {});
    }
  }

  // A small log of how long playback takes to start (read with tools/cdp.mjs: __tv.perf).
  T.perf = [];
  const perf = (m) => { T.perf.push(Math.round(performance.now()) + ' ' + m); if (T.perf.length > 120) T.perf.shift(); };
  function watchStarts(mk) {
    for (const ev of ['playbackStateDidChange', 'nowPlayingItemDidChange', 'mediaCanPlay']) {
      T.on(ev, () => perf(ev + (ev === 'playbackStateDidChange' ? ' ' + mk.playbackState : '')));
    }
    const sq = mk.setQueue.bind(mk);
    mk.setQueue = (q) => { perf('setQueue ' + JSON.stringify(q).slice(0, 60)); return sq(q).then((r) => { perf('setQueue done'); return r; }); };
  }

  // Sign-in events and Apple's sign-in service answers (page.js) go to a small log kept across reloads.
  const diag = (e) => { try { window.__amtv && __amtv.diag && __amtv.diag(e); } catch (x) {} };
  const mkState = (mk) => ({ signedIn: !!mk.isAuthorized, previewOnly: !!mk.previewOnly,
    site: mk.storefrontId, account: mk.storefrontCountryCode });

  // The site opens in a storefront picked from the browser's language (US on most TVs), but MusicKit
  // plays only in the account's own: an account from India gets CONTENT_EQUIVALENT for everything.
  // MusicKit switches storefronts in place, so the screens are just built again; the app remembers it
  // and opens that storefront from the next start on (reopening the site only if the switch fails).
  const SF_KEY = 'amtv.account.storefront';
  async function checkStorefront(mk) {
    if (!mk.isAuthorized) return;
    try {
      const r = await T.send('GET', '/v1/me/storefront');
      const sf = String((r && r.data && r.data[0] && r.data[0].id) || '').toLowerCase();
      if (!/^[a-z]{2}$/.test(sf)) return;
      try { localStorage.setItem(SF_KEY, sf); } catch (e) {}
      const was = String(mk.storefrontId || '').toLowerCase();
      if (sf !== was) {
        diag({ ev: 'storefront', from: was, to: sf });
        try { mk.storefrontId = sf; } catch (e) {}
        if (String(mk.storefrontId).toLowerCase() === sf) rebuildScreens();
      }
      if (native.storefront) native.storefront(sf, String(mk.storefrontId || '').toLowerCase());
    } catch (e) {
      console.log('amtv storefront', e);
    }
  }
  // Catalog ids and editorial are per storefront: every screen but Now Playing is built again.
  function rebuildScreens() {
    cache.clear();
    for (const k of Object.keys(stacks)) {
      if (k === 'now') continue;
      for (const s of stacks[k]) drop(s);
      delete stacks[k];
    }
    if (tab !== 'now') { tab = null; if (T.visible && !signinEl) T.show(); }
  }
  // Before playing a launch command, the storefront must be right; checked first unless already known.
  async function storefrontThenPlay(mk) {
    let known = null;
    try { known = localStorage.getItem(SF_KEY); } catch (e) {}
    if (mk.isAuthorized && known !== String(mk.storefrontId || '').toLowerCase()) await checkStorefront(mk);
    else checkStorefront(mk);
    T.flushPlay();
  }

  // Apple can end a session later (its sign-in service refused it): MusicKit then quietly plays
  // 90-second previews. Back to the sign-in screen instead, saying so; a moment's grace first.
  let signinEl = null, outTimer = 0;
  function signedOut(mk) {
    if (mk.isAuthorized || signinEl) return;
    if (mk.playbackState === 2) mk.pause();
    T.signin();
    T.toast(T.t('Вход в Apple Music слетел — войдите снова'));
  }
  T.boot = async function () {
    const mk = T.mk();
    if (!mk) return setTimeout(T.boot, 300);
    if (T.booting) return;
    T.booting = true;
    T.status(T.t('Проверяю вход в Apple ID…'));
    await settled(mk);
    diag(Object.assign({ ev: 'start', path: location.pathname }, mkState(mk)));
    T.status(mk.isAuthorized ? T.t('Собираю главную…') : T.t('Нужен вход в Apple ID'));
    T.on('playbackStateDidChange', () => { onState(); pushMedia(true); });
    T.on('nowPlayingItemDidChange', () => pushMedia(true));
    T.on('playbackTimeDidChange', () => pushMedia(false));
    onState();
    pushMedia(true);
    T.on('authorizationStatusDidChange', () => {
      diag(Object.assign({ ev: mk.isAuthorized ? 'signed-in' : 'signed-out' }, mkState(mk)));
      clearTimeout(outTimer);
      if (!mk.isAuthorized) { outTimer = setTimeout(() => signedOut(mk), 3000); return; }
      cache.clear();
      if (signinEl) { signinEl.remove(); signinEl = null; nav.hidden = false; T.toast(T.t('Вы вошли в Apple Music')); }
      T.show();
      storefrontThenPlay(mk);
    });
    T.on('authReflectionDidComplete', () => diag(Object.assign({ ev: 'session-cookies-done' }, mkState(mk))));
    T.booted = true;
    try { performance.setResourceTimingBufferSize(4000); } catch (e) {}   // for diagnosing slow starts
    watchStarts(mk);
    setTimeout(warmUp, 2500);
    if (mk.isAuthorized) T.show();
    else T.signin();
    storefrontThenPlay(mk);
  };

  // For a bug report, from DevTools: copy(__tv.diag()). What the app knows about the sign-in and the
  // storefront, the log above and Apple requests that failed. No tokens, cookie values or personal data.
  T.diag = function () {
    const mk = T.mk() || {};
    const ua = navigator.userAgentData;
    const failed = performance.getEntriesByType('resource')
      .filter((e) => e.responseStatus >= 400 && /\.apple\.com\//.test(e.name))
      .slice(-20).map((e) => e.responseStatus + ' ' + e.name.replace(/\?.*/, ''));
    const log = (window.__amtv && __amtv.diagLog && __amtv.diagLog()) || [];
    return [
      'AMTV ' + (window.__amtvVersion || '?') + ' · ' + location.pathname + ' · up ' + Math.round(performance.now() / 1000) + ' s',
      'browser: ' + navigator.userAgent,
      'client hints: ' + (ua ? ua.platform + ', mobile=' + ua.mobile + ', ' + ua.brands.map((b) => b.brand + ' ' + b.version).join(' / ') : 'none'),
      'languages: ' + (navigator.languages || []).join(', '),
      'musickit: ' + JSON.stringify(Object.assign(mkState(mk), { hasUserToken: !!mk.musicUserToken, playbackState: mk.playbackState })),
      'cookies (names only): ' + document.cookie.split(';').map((c) => c.trim().split('=')[0]).filter(Boolean).join(', '),
      'log:',
      ...log.map((e) => '  ' + JSON.stringify(e)),
      'failed Apple requests (this page): ' + (failed.length ? '' : 'none'),
      ...failed.map((f) => '  ' + f),
    ].join('\n');
  };

  // Not signed in: one big button that hands over to Apple's own sign-in on the site (cursor mode).
  T.signin = function () {
    T.visible = true;
    tvMode(true);
    native.mode('tv');
    const s = { name: 'signin', el: h('div', 'screen full'), page: h('div', 'page'), off: [] };
    s.el.append(s.page);
    for (const el of stage.children) el.hidden = true;
    stage.append(s.el);
    signinEl = s.el;
    nav.hidden = true;
    s.page.append(h('h1', { style: 'margin-top:150px;text-align:center' }, 'Apple Music'),
      h('div', { class: 'msg', style: 'text-align:center' }, T.t('Откроется вход Apple: ↑ ↓ — выбрать поле или кнопку, OK — ввести или нажать.')),
      h('div', { class: 'row', style: 'display:flex;justify-content:center' },
        h('div', { class: 'btn red f', onok: () => { T.hide(); T.mk().authorize().catch(() => {}); } }, T.t('Войти'))));
    T.focus(s.page.querySelector('.f'));
    T.splashDone();
  };

  // Started by tv_player.js, the last file: by then every screen builder is registered.
})();
