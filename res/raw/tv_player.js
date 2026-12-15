// Now Playing: minimal Apple TV carousel & synced lyrics over a single-layer flowy album-art mesh.
// Tuned for 1 GB RAM / Mali-450 TVs: multi-tone color clouds and vignette are baked once per track
// into one 96x54 canvas that drifts smoothly at 10 Hz via paused Web Animations (zero 60 fps loops,
// zero mask FBOs, zero lyric overlap layer explosion).
(function () {
  'use strict';
  const T = window.__tv;
  if (!T) return;
  const h = T.h;
  const LEAD_MS = 200;                                        // lyrics a touch early read as in sync
  const CHROME_MS = 6500;
  const LYRICS_PREF = 'amtv.lyrics';

  T.css(`
.np { background: #09090d; overflow: hidden; }
.np .bg-wrap { position: absolute; inset: -8%; width: 116%; height: 116%; pointer-events: none; will-change: transform; }
.np .bg { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 1.1s ease; }
.np .bg.on { opacity: 1; }
.np .page { position: absolute; inset: 0; padding: 0; transition: none; }

/* ---- Carousel mode (lyrics off): pure minimal 3-cover Apple TV stage ---- */
.np .stage-art { position: absolute; left: 0; right: 0; top: 26px; bottom: 118px; display: flex; align-items: center; justify-content: center;
  gap: 36px; transition: transform .45s ease-out; }
.np.idle.nolyr .stage-art { transform: translateY(38px) scale(1.03); }
.np.noanim .stage-art, .np.noanim .dock { transition: none !important; }

.np .side-art { width: 204px; display: flex; flex-direction: column; align-items: center; opacity: .56; }
.np .side-art.off { visibility: hidden; }
.np .side-art .scov { width: 204px; height: 204px; border-radius: 12px; overflow: hidden; background: rgba(255,255,255,.07);
  border: 1px solid rgba(255,255,255,.08); }
.np .side-art .scov img { width: 100%; height: 100%; object-fit: cover; }
.np .side-art .st1 { margin-top: 11px; max-width: 198px; font-size: 13px; font-weight: 600; letter-spacing: -.01em; color: rgba(255,255,255,.82);
  text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.np .side-art .st2 { margin-top: 2px; max-width: 198px; font-size: 12px; font-weight: 400; color: rgba(255,255,255,.52);
  text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.np .hero-col { display: flex; flex-direction: column; align-items: center; }
.np .drift { display: flex; flex-direction: column; align-items: center; }
.np .float { will-change: transform; }
.np .cover { position: relative; width: 274px; height: 274px; border-radius: 14px; overflow: hidden; background: rgba(255,255,255,.08);
  border: 1px solid rgba(255,255,255,.12); box-shadow: 0 16px 36px rgba(0,0,0,.48); }
.np .cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: opacity .6s ease; }
.np .ti, .np .ar { transition: opacity .22s ease; }
.np .marq { text-overflow: clip; text-align: left !important; }
.np .marq > span { display: inline-block; will-change: transform; transition: opacity .3s; }
.np .swap { opacity: 0; }
.np .ti { margin-top: 16px; padding: 2px 10px 3px; font-size: 19px; font-weight: 700; letter-spacing: -.02em; text-align: center;
  max-width: 324px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.np .ar { margin-top: 2px; font-size: 14px; font-weight: 500; letter-spacing: -.01em; color: rgba(255,255,255,.68); text-align: center;
  max-width: 310px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 8px; }
.np .live { background: #fa233b; color: #fff; font-size: 10px; font-weight: 700; letter-spacing: 1.4px; padding: 3px 10px; border-radius: 999px; margin-bottom: 10px; }

/* ---- Lyrics mode: pure Apple TV left artwork + luminous right SF Pro lyrics ---- */
.np:not(.nolyr) .stage-art { left: 60px; right: auto; width: 266px; top: 28px; bottom: 118px; justify-content: flex-start; gap: 0; }
.np.idle:not(.nolyr) .stage-art { transform: translateY(36px); }
.np:not(.nolyr) .side-art { display: none; }
.np:not(.nolyr) .hero-col, .np:not(.nolyr) .drift { align-items: flex-start; width: 266px; }
.np:not(.nolyr) .cover { width: 262px; height: 262px; border-radius: 14px; }
.np:not(.nolyr) .ti { text-align: left; padding: 2px 0 2px; max-width: 266px; font-size: 17.5px; margin-top: 15px; }
.np:not(.nolyr) .ar { text-align: left; padding: 0; max-width: 266px; font-size: 14px; color: rgba(255,255,255,.66); }
.np.nolyr .right { display: none; }

.np .right { position: absolute; left: 382px; right: 56px; top: 24px; bottom: 118px; overflow: hidden; contain: strict; }
.np.idle:not(.nolyr) .right { bottom: 32px; }
.np .lyr { position: absolute; left: 0; right: 0; top: 0; padding: 24px 8px 48px 4px; transition: transform .52s cubic-bezier(.22,1,.36,1); will-change: transform; }
.np .ln { font-size: 32px; font-weight: 700; line-height: 1.32; letter-spacing: -.025em; margin: 0 0 24px; color: rgba(255,255,255,.92);
  opacity: .34; transform: scale(.94); transform-origin: 0 50%; transition: opacity .34s ease, transform .36s ease-out; }
.np .ln.past { opacity: .16; transform: scale(.92); }
.np .ln.edge { opacity: .12; }
.np .ln.far { opacity: 0 !important; pointer-events: none; }
.np .ln.act { opacity: 1 !important; transform: none; color: #fff; }
.np .ln.act.wline { color: rgba(255,255,255,.46); }
.np .ln.duet { text-align: right; transform-origin: 100% 50%; }
.np .ln.plain { opacity: .86; transform: none; color: #fff; }
.np .ln .w { white-space: pre; }
.np .ln.act .w.sung { color: #fff; }
.np .ln.act .w.cur { color: transparent; -webkit-background-clip: text; background-clip: text;
  background-image: linear-gradient(90deg, #fff 46%, rgba(255,255,255,.46) 56%); background-size: 220% 100%; background-position: 100% 0; }
.np .ln .bgv { display: block; font-size: 20px; font-weight: 600; letter-spacing: -.015em; color: rgba(255,255,255,.44); margin-top: 6px; }
.np .ln.act .bgv { color: rgba(255,255,255,.9); }

.np .interlude { display: none; gap: 10px; align-items: center; height: 24px; margin: 0 0 22px; }
.np .interlude.on { display: flex; }
.np .interlude i { width: 10px; height: 10px; border-radius: 50%; background: rgba(255,255,255,.78); }
.np .interlude.on i { animation: amtv-dot 1.4s ease-in-out infinite; }
.np .interlude.on i:nth-child(2) { animation-delay: .22s; }
.np .interlude.on i:nth-child(3) { animation-delay: .44s; }
@keyframes amtv-dot { 0%, 100% { opacity: .28; } 50% { opacity: 1; } }

.np .upn { position: absolute; left: 0; right: 0; top: 50%; transform: translateY(-50%); }
.np .upn h3 { font-size: 12.5px; color: rgba(255,255,255,.5); font-weight: 700; margin: 0 0 12px 14px; letter-spacing: .8px; text-transform: uppercase; }
.np .upn .item { font-size: 14.5px; }

/* ---- Minimal Apple TV bottom dock: symmetrical transport + toggles over sleek full-width scrubber ---- */
.np .dock { position: absolute; left: 60px; right: 60px; bottom: 20px; z-index: 4; transition: opacity .3s ease; }
.np.idle .dock { opacity: 0; pointer-events: none; transition: opacity .9s ease; }
.np .tr { display: flex; justify-content: center; align-items: center; gap: 12px; margin-bottom: 14px; }
.np .tr .gap { width: 10px; flex: none; }
.np .tb { position: relative; width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: rgba(255,255,255,.12); color: rgba(255,255,255,.86); transition: transform .14s ease-out; }
.np .tb.nav-btn { width: 42px; height: 42px; background: rgba(255,255,255,.15); color: rgba(255,255,255,.94); }
.np .tb.big { width: 48px; height: 48px; background: rgba(255,255,255,.22); color: #fff; }
.np .tb .ic { font-size: 16px; }
.np .tb.nav-btn .ic { font-size: 19px; }
.np .tb.big .ic { font-size: 22px; }
.np .tb .bspin { display: flex; align-items: center; justify-content: center; width: 22px; height: 22px; color: inherit; }
.np .tb .bspin .sp { width: 22px; height: 22px; animation: amtvspin .75s linear infinite; }
.np .tb.on { background: rgba(255,255,255,.28); color: #fff; }
.np .tb.on:not(.fav)::after { content: ''; position: absolute; bottom: -7px; width: 4px; height: 4px; border-radius: 50%; background: rgba(255,255,255,.9); }
.np .tb.fav.on { color: #ff375f; background: rgba(255,55,95,.2); }
.np .tb.focus { background: #fff; color: #000; transform: scale(1.12); }
.np .tb.fav.on.focus { color: #fa233b; background: #fff; }

.np .pr { padding: 4px 0 2px; }
.np .bar { position: relative; height: 4px; border-radius: 99px; background: rgba(255,255,255,.22); overflow: hidden; }
.np .pr.focus .bar { height: 8px; background: rgba(255,255,255,.32); }
.np .fill { height: 100%; background: rgba(255,255,255,.92); border-radius: 99px; transform-origin: 0 50%; transform: scaleX(0); }
.np .pr.focus .fill { background: #fff; }
.np .tm { display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; color: rgba(255,255,255,.7); margin-top: 7px; font-variant-numeric: tabular-nums; }
.np .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: rgba(255,255,255,.52); font-size: 18px; font-weight: 500; }
`);

  // ---------------------------------------------------------------- lyrics: Apple TTML → lines of words

  const ms = (v) => {
    if (!v) return NaN;
    const p = String(v).replace(/s$/, '').split(':').map(Number);
    return Math.round(1000 * p.reduce((acc, x) => acc * 60 + x, 0));
  };
  const isSpan = (n) => n.nodeType === 1 && /(^|:)span$/.test(n.nodeName);
  const isBg = (n) => /x-bg/.test(n.getAttribute('ttm:role') || n.getAttribute('role') || '');

  function leaves(node, out) {
    const kids = [...node.childNodes];
    kids.forEach((c, i) => {
      if (!isSpan(c) || isBg(c)) return;
      if ([...c.childNodes].some((k) => isSpan(k) && !isBg(k))) return leaves(c, out);
      let ends = /\s$/.test(c.textContent);
      for (let j = i + 1; j < kids.length && !ends; j++) {
        if (isSpan(kids[j])) break;
        if (kids[j].nodeType === 3 && /\s/.test(kids[j].textContent)) ends = true;
      }
      out.push({ s: ms(c.getAttribute('begin')), e: ms(c.getAttribute('end')), t: c.textContent, ends });
    });
    return out;
  }
  function merge(entries) {
    const out = [];
    for (let i = 0; i < entries.length; i++) {
      const w = Object.assign({}, entries[i]);
      while (!w.ends && i + 1 < entries.length) { const n = entries[++i]; w.t += n.t; w.e = n.e; w.ends = n.ends; }
      w.t = w.t.trim();
      if (w.t) out.push(w);
    }
    return out.length === 1 && entries.length > 3 ? entries.map((e) => Object.assign({}, e, { t: e.t.trim() })) : out;
  }

  function parseTTML(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const ps = [...doc.getElementsByTagName('p')];
    const lead = ps.length && ps[0].getAttribute('ttm:agent');
    return ps.map((p) => {
      const line = { s: ms(p.getAttribute('begin')), e: ms(p.getAttribute('end')), words: merge(leaves(p, [])), bg: null };
      if (isNaN(line.e)) line.e = line.s + 5000;
      const agent = p.getAttribute('ttm:agent');
      line.duet = !!(lead && agent && agent !== lead);
      const bg = [...p.getElementsByTagName('*')].find((n) => isSpan(n) && isBg(n));
      if (bg) {
        const bw = merge(leaves(bg, []));
        line.bg = { s: ms(bg.getAttribute('begin')) || (bw[0] && bw[0].s), e: ms(bg.getAttribute('end')) || (bw.length && bw[bw.length - 1].e),
          text: bw.length ? bw.map((w) => w.t).join(' ') : bg.textContent.trim() };
      }
      if (!line.words.length) line.text = p.textContent.replace(/\s+/g, ' ').trim();
      return line;
    }).filter((l) => l.words.length || l.text);
  }

  const lyricsCache = new Map();
  async function lyricsFor(id) {
    if (lyricsCache.has(id)) return lyricsCache.get(id);
    const p = (async () => {
      for (const kind of ['syllable-lyrics', 'lyrics']) {
        try {
          const r = await T.mk().api.music('/v1/catalog/' + T.sf() + '/songs/' + id + '/' + kind, {});
          const ttml = r.data && r.data.data && r.data.data[0] && r.data.data[0].attributes.ttml;
          if (ttml) { const lines = parseTTML(ttml); if (lines.length) return lines; }
        } catch (e) { /* 404 when a song has none */ }
      }
      return null;
    })();
    lyricsCache.set(id, p);
    if (lyricsCache.size > 30) lyricsCache.delete(lyricsCache.keys().next().value);
    return p;
  }

  // Offscreen scratch canvas reused once per song to bake radial color clouds into the single bg canvas.
  const orbScratch = document.createElement('canvas');
  orbScratch.width = orbScratch.height = 48;

  function deepColor(hex) {
    if (!hex || !/^[0-9a-f]{6}$/i.test(hex)) return '#0b0b12';
    const r = Math.round(parseInt(hex.slice(0, 2), 16) * 0.24);
    const g = Math.round(parseInt(hex.slice(2, 4), 16) * 0.24);
    const b = Math.round(parseInt(hex.slice(4, 6), 16) * 0.28);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function stampCloud(dst, img, rx, ry, rw, rh, dx, dy, dw, dh, alpha) {
    const oc = orbScratch.getContext('2d');
    oc.globalCompositeOperation = 'source-over';
    oc.clearRect(0, 0, 48, 48);
    oc.filter = 'blur(7px) saturate(2.3) brightness(.86)';
    oc.drawImage(img, img.width * rx, img.height * ry, img.width * rw, img.height * rh, -6, -6, 60, 60);
    oc.filter = 'none';
    oc.globalCompositeOperation = 'destination-in';
    const g = oc.createRadialGradient(24, 24, 2, 24, 24, 24);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,.62)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    oc.fillStyle = g;
    oc.fillRect(0, 0, 48, 48);
    oc.globalCompositeOperation = 'source-over';
    dst.save();
    dst.globalAlpha = alpha;
    dst.drawImage(orbScratch, dx, dy, dw, dh);
    dst.restore();
  }

  // Bake full colorful cover mesh + soft cinema vignette into one single 96x54 opaque canvas.
  function paintMesh(canvas, img, bgHex) {
    const w = canvas.width, hgt = canvas.height, c = canvas.getContext('2d');
    c.fillStyle = deepColor(bgHex);
    c.fillRect(0, 0, w, hgt);
    c.save();
    c.globalAlpha = 0.62;
    c.filter = 'blur(8px) saturate(1.9) brightness(.58)';
    c.drawImage(img, img.width * 0.08, img.height * 0.08, img.width * 0.84, img.height * 0.84, -10, -10, w + 20, hgt + 20);
    c.restore();
    stampCloud(c, img, 0.0, 0.0, 0.62, 0.62, -16, -14, 72, 72, 0.78);
    stampCloud(c, img, 0.38, 0.38, 0.62, 0.62, 36, -6, 72, 72, 0.76);
    stampCloud(c, img, 0.18, 0.1, 0.64, 0.64, 14, -16, 68, 68, 0.62);
    const rg = c.createRadialGradient(w * 0.45, hgt * 0.42, 8, w * 0.5, hgt * 0.5, w * 0.68);
    rg.addColorStop(0, 'rgba(0,0,0,.04)');
    rg.addColorStop(0.65, 'rgba(0,0,0,.28)');
    rg.addColorStop(1, 'rgba(0,0,0,.62)');
    c.fillStyle = rg;
    c.fillRect(0, 0, w, hgt);
    const vg = c.createLinearGradient(0, 0, 0, hgt);
    vg.addColorStop(0, 'rgba(0,0,0,.18)');
    vg.addColorStop(0.5, 'rgba(0,0,0,.02)');
    vg.addColorStop(1, 'rgba(0,0,0,.52)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, hgt);
  }

  // ---------------------------------------------------------------- the screen

  T.screens.now = function (s) {
    s.el.classList.add('full', 'np');
    s.ghostNav = true;
    const mk = T.mk();

    const bgA = h('canvas', { class: 'bg', width: 96, height: 54 });
    const bgB = h('canvas', { class: 'bg', width: 96, height: 54 });
    bgA.hidden = bgB.hidden = true;
    const bgWrap = h('div', 'bg-wrap', bgA, bgB);
    s.el.insertBefore(bgWrap, s.page);

    const makeSide = () => {
      const cov = h('div', 'scov'), st1 = h('div', 'st1'), st2 = h('div', 'st2');
      return { el: h('div', 'side-art off', cov, st1, st2), cov, st1, st2, key: '' };
    };
    const prevSide = makeSide(), nextSide = makeSide();

    const cover = h('div', 'cover'), ti = h('div', 'ti'), live = h('div', 'live', 'LIVE');
    const ar = h('div', 'ar');
    const drift = h('div', 'drift', live, cover, ti, ar);
    const heroCol = h('div', 'hero-col', drift);
    const stageArt = h('div', 'stage-art', prevSide.el, heroCol, nextSide.el);

    // Symmetrical Apple TV transport and toggles: favorite, shuffle, prev, play, next, repeat, lyrics
    const btn = (icon, cls, run) => h('div', { class: 'tb f ' + (cls || ''), onok: run }, T.icon(icon));
    const bPrev = btn('prev', 'nav-btn', () => (mk.currentPlaybackTime > 5 ? mk.seekToTime(0) : mk.skipToPreviousItem()));
    const bPlay = btn('pause', 'big', () => (mk.playbackState === 2 ? mk.pause() : mk.play()));
    const bNext = btn('next', 'nav-btn', () => mk.skipToNextItem());
    let favId = '';
    const bFav = btn('favorite', 'fav', async () => {
      if (!favId) return;
      const on = !bFav.classList.contains('on');
      try {
        await T.setFavorite(favId, on);
        bFav.classList.toggle('on', on);
        T.toast(on ? T.t('Добавлено в избранное') : T.t('Убрано из избранного'));
      } catch (e) { T.toast(T.t('Не получилось: ') + T.plain(e && (e.errorCode || e.message))); }
    });
    T.onFavorite = (id, on) => { if (id === favId) bFav.classList.toggle('on', on !== false); };
    const bShuffle = btn('shuffle', '', () => { mk.shuffleMode = mk.shuffleMode ? 0 : 1; sync(); T.toast(mk.shuffleMode ? T.t('Перемешивание включено') : T.t('Перемешивание выключено')); });
    const bRepeat = btn('repeat', '', () => { mk.repeatMode = (mk.repeatMode + 1) % 3; sync(); T.toast([T.t('Повтор выключен'), T.t('Повтор песни'), T.t('Повтор всего')][mk.repeatMode]); });
    let showLyr = false;
    try { showLyr = localStorage.getItem(LYRICS_PREF) === '1'; } catch (e) {}
    s.el.classList.toggle('nolyr', !showLyr);
    const bLyr = btn('lyrics', '', () => {
      showLyr = !showLyr;
      try { localStorage.setItem(LYRICS_PREF, showLyr ? '1' : '0'); } catch (e) {}
      s.el.classList.toggle('nolyr', !showLyr);
      bLyr.classList.toggle('on', showLyr);
      updateCaptions();
      loadLyrics();
    });
    bLyr.classList.toggle('on', showLyr);
    T.toggleLyrics = () => bLyr._onok();
    T.lyricsOn = () => showLyr;

    const fill = h('div', 'fill'), tNow = h('span', null, '0:00'), tRem = h('span', null, '');
    const fillAnim = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1000, fill: 'both' });
    fillAnim.pause();
    const setFill = (f) => { fillAnim.currentTime = Math.max(0, Math.min(1, f)) * 1000; };
    setFill(0);
    const pr = h('div', { class: 'pr f row', onok: () => bPlay._onok() }, h('div', 'bar', fill), h('div', 'tm', tNow, tRem));
    const dock = h('div', 'dock', h('div', 'tr row', bFav, bShuffle, h('span', 'gap'), bPrev, bPlay, bNext, h('span', 'gap'), bRepeat, bLyr), pr);
    const interlude = h('div', 'interlude', h('i'), h('i'), h('i'));
    const lyr = h('div', 'lyr'), right = h('div', 'right', lyr);
    const empty = h('div', 'empty', T.t('Сейчас ничего не играет'));
    s.page.append(stageArt, right, dock, empty);

    // ---- Scrubbing: 10 s per press, one real seek after 0.6 s
    let scrubTo = null, scrubTimer = 0, seekingTo = null, seekUntil = 0;
    pr._onkey = (k) => {
      if (k !== 'left' && k !== 'right') return false;
      const dur = mk.currentPlaybackDuration || 0;
      if (!dur) return true;
      const from = scrubTo != null ? scrubTo : seekingTo != null ? seekingTo : pos() / 1000;
      scrubTo = Math.max(0, Math.min(dur - 1, from + (k === 'right' ? 10 : -10)));
      setFill(scrubTo / dur);
      tNow.textContent = T.dur(scrubTo * 1000);
      tRem.textContent = '-' + T.dur(Math.max(0, (dur - scrubTo) * 1000));
      clearTimeout(scrubTimer);
      scrubTimer = setTimeout(() => {
        const t = scrubTo;
        scrubTo = null;
        seekingTo = t;
        seekUntil = performance.now() + 6000;
        jump(t * 1000);
        mk.seekToTime(t);
        progress();
      }, 600);
      return true;
    };

    // ---- idle chrome: dock fades out cleanly, left/right skips tracks directly while hidden
    let idleTimer = 0;
    const idle = () => s.el.classList.contains('idle');
    function goIdle() {
      s.el.classList.add('idle');
      if (s.el.contains(T.cur())) T.focus(bPlay);
      clipLines();
    }
    const wake = () => {
      s.el.classList.remove('idle');
      lastFill = -1;
      paintProgress();
      clipLines();
      clearTimeout(idleTimer);
      idleTimer = setTimeout(goIdle, T.cur() === pr ? 15000 : CHROME_MS);
    };
    s.onkey = (k) => {
      if (k === 'back') return false;
      if (idle()) {
        if (k === 'left' || k === 'right') {
          if (k === 'right') mk.skipToNextItem();
          else if (mk.currentPlaybackTime > 5) mk.seekToTime(0);
          else mk.skipToPreviousItem();
          return true;
        }
        wake();
        return k === 'ok' || k === 'hold';
      }
      wake();
      return false;
    };
    s.marquee = marquee;
    s.onshow = () => {
      marquee(ti);
      marquee(ar);
      driftStep();
      if (T.calmNext) {
        T.calmNext = false;
        clearTimeout(idleTimer);
        s.el.classList.add('noanim');
        goIdle();
        T.focus(bPlay);
        requestAnimationFrame(() => requestAnimationFrame(() => s.el.classList.remove('noanim')));
      } else wake();
      if (!s.el.contains(T.cur())) { if (T.inNav()) s.focusEl = bPlay; else T.focus(bPlay); }
      relayout();
    };

    // ---- playback clock: anchored to the player, interpolated between updates
    let anchorPos = 0, anchorWall = 0;
    const playing = () => mk.playbackState === 2;
    const pos = () => anchorPos + (playing() ? performance.now() - anchorWall : 0);
    function exactTime() {
      try {
        const mip = mk._mediaItemPlayback, p = mip && (mip._currentPlayer || (mip.getCurrentPlayer && mip.getCurrentPlayer()));
        const t = p && p._currentTime;
        if (typeof t === 'number' && isFinite(t) && Math.abs(t - (mk.currentPlaybackTime || 0)) <= 0.75) return t;
      } catch (e) {}
      return null;
    }
    const playerTime = () => { const t = exactTime(); return t != null ? t : mk.currentPlaybackTime || 0; };
    function anchor(ms) { anchorPos = ms != null ? ms : playerTime() * 1000; anchorWall = performance.now(); }
    function jump(ms) { anchor(ms); shownPos = -1; }

    let lastFill = -1, shownPos = -1;
    function shown() {
      const p = pos();
      if (seekingTo == null && shownPos >= 0 && p < shownPos && shownPos - p < 1500) return shownPos;
      shownPos = p;
      return p;
    }
    function paintProgress() {
      if (scrubTo != null || idle()) return;
      const dur = (mk.currentPlaybackDuration || 0) * 1000, at = shown();
      const f = dur ? Math.min(1, at / dur) : 0;
      if (Math.abs(f - lastFill) * 850 >= 0.4) {
        lastFill = f;
        setFill(f);
      }
      const now = T.dur(at);
      if (tNow.textContent !== now) tNow.textContent = now;
      const rem = dur ? '-' + T.dur(Math.max(0, dur - at)) : '';
      if (tRem.textContent !== rem) tRem.textContent = rem;
    }
    function progress() {
      if (scrubTo != null) return;
      lastFill = -1;
      paintProgress();
    }

    // ---- single-layer baked flowy background: hide inactive canvas after fade to free its GPU layer
    let frontBg = bgA, bgFor = '', bgHideT = 0;
    function paintBackground(art) {
      const url = T.art(art, 120);
      if (!url || url === bgFor) return;
      bgFor = url;
      const img = new Image();
      img.onload = () => {
        const back = frontBg === bgA ? bgB : bgA;
        paintMesh(back, img, art && art.bgColor);
        back.hidden = false;
        void back.offsetWidth;
        back.classList.add('on');
        const old = frontBg;
        old.classList.remove('on');
        clearTimeout(bgHideT);
        bgHideT = setTimeout(() => { if (!old.classList.contains('on')) old.hidden = true; }, 1200);
        frontBg = back;
      };
      img.src = url;
    }

    // ---- flanking carousel covers (previous & next queue tracks)
    function fillSide(slot, it) {
      if (!it) { slot.el.classList.add('off'); slot.key = ''; return; }
      slot.el.classList.remove('off');
      const a = it.attributes || {};
      const title = it.title || a.name || '';
      const artist = it.artistName || a.artistName || a.curatorName || '';
      const url = T.art(a.artwork || it.artwork, 280);
      const k = (it.id || title) + '|' + url;
      if (k === slot.key) return;
      slot.key = k;
      slot.cov.replaceChildren(url ? h('img', { src: url, alt: '', decoding: 'async' }) : h('div', 'noart'));
      slot.st1.textContent = title;
      slot.st2.textContent = artist;
    }
    function updateNeighbors() {
      const items = (mk.queue && mk.queue.items) || [], at = (mk.queue && mk.queue.position) || 0;
      const prev = at > 0 ? items[at - 1] : null;
      const next = at + 1 < items.length ? items[at + 1] : null;
      const none = !prev && !next;
      prevSide.el.style.display = none ? 'none' : '';
      nextSide.el.style.display = none ? 'none' : '';
      fillSide(prevSide, prev);
      fillSide(nextSide, next);
    }

    // ---- lyrics
    let lines = null, lineEls = [], active = -1, tickTimer = 0, lyricsId = '', scrollY = 0;
    function clipLines() {
      if (!lineEls.length || s.el.hidden || !showLyr) return;
      const H = right.clientHeight;
      if (!H) return;
      for (let i = 0; i < lineEls.length; i++) {
        const el = lineEls[i];
        const top = el.offsetTop - scrollY, bot = top + el.offsetHeight;
        const far = i !== active && (top < 6 || bot > H - 6);
        const edge = !far && i !== active && (top < 42 || bot > H - 54);
        el.classList.toggle('far', far);
        el.classList.toggle('edge', edge);
      }
    }
    function showLyrics(list) {
      lines = list;
      active = -1;
      scrollY = 0;
      lineEls = list.map((l) => {
        const el = h('div', 'ln' + (l.words.length ? ' wline' : '') + (l.duet ? ' duet' : '') + (l.s >= 0 ? '' : ' plain'));
        if (l.words.length) l.words.forEach((w, i) => { el.append(w.el = h('span', 'w', w.t)); if (i < l.words.length - 1) el.append(' '); });
        else el.append(l.text);
        if (l.bg) el.append(h('span', 'bgv', l.bg.text));
        return el;
      });
      interlude.classList.remove('on');
      lyr.replaceChildren(interlude, ...lineEls);
      scrollTo(0, false);
      tick();
    }

    function upNext() {
      lines = null;
      lineEls = [];
      const items = (mk.queue && mk.queue.items) || [], at = (mk.queue && mk.queue.position) || 0;
      const next = items.slice(at + 1, at + 7);
      lyr.style.transform = '';
      lyr.replaceChildren(next.length ? h('div', 'upn', h('h3', null, T.t('Далее')), h('div', 'list', next.map((it) => {
        const a = it.attributes || {};
        return h('div', 'item', T.img(T.art(a.artwork || it.artwork, 80), 'th'),
          h('div', 'tx', h('div', 'a', it.title || a.name || ''),
            h('div', 'b', it.artistName || a.artistName || '')));
      }))) : '');
    }

    function scrollTo(i, animate) {
      const el = lineEls[i];
      scrollY = Math.max(0, el ? el.offsetTop - right.clientHeight * 0.3 : 0);
      lyr.style.transition = animate === false ? 'none' : '';
      lyr.style.transform = 'translateY(' + (-scrollY) + 'px)';
      clipLines();
    }

    function tick() {
      clearTimeout(tickTimer);
      if (!lines || s.el.hidden) return;
      const t = pos() + LEAD_MS;
      let passed = -1;
      for (let i = 0; i < lines.length; i++) { if (lines[i].s >= 0 && lines[i].s <= t) passed = i; else if (lines[i].s > t) break; }
      const L = lines[passed];
      const now = L && t <= Math.max(L.e, L.bg ? L.bg.e || 0 : 0) + 250 ? passed : -1;
      const timed = lines.length > 0 && lines[0].s >= 0;
      const showDots = timed && now < 0 && passed < 0 && t < lines[0].s;
      if (interlude.classList.contains('on') !== showDots) {
        interlude.classList.toggle('on', showDots);
        clipLines();
      }
      if (now !== active) {
        if (active >= 0) {
          lineEls[active].classList.remove('act');
          lines[active].words.forEach((w) => { w.el.className = 'w'; w.el.style.transition = ''; w.el.style.backgroundPosition = ''; });
        }
        active = now;
        lineEls.forEach((el, i) => el.classList.toggle('past', i < passed && i !== active));
        if (active >= 0) lineEls[active].classList.add('act');
        if (passed >= 0) scrollTo(active >= 0 ? active : passed);
        else clipLines();
      }
      let next = Infinity;
      if (active >= 0) {
        for (const w of lines[active].words) {
          const st = t >= w.e ? 'sung' : t >= w.s ? 'cur' : '';
          if (w.state !== st) {
            w.state = st;
            w.el.className = 'w' + (st ? ' ' + st : '');
            if (st === 'cur' && playing()) {
              w.el.style.transition = 'none';
              w.el.style.backgroundPosition = '100% 0';
              void w.el.offsetWidth;
              w.el.style.transition = 'background-position ' + Math.max(50, w.e - t) + 'ms linear';
              w.el.style.backgroundPosition = '0 0';
            }
          }
          if (w.s > t) next = Math.min(next, w.s);
          else if (w.e > t) next = Math.min(next, w.e);
        }
        next = Math.min(next, Math.max(L.e, L.bg ? L.bg.e || 0 : 0) + 251);
      }
      const nl = lines.find((l) => l.s > t);
      if (nl) next = Math.min(next, nl.s);
      if (playing() && next < Infinity) tickTimer = setTimeout(tick, Math.max(20, next - t));
    }

    // ---- track changes flow
    function swapCover(url) {
      if (!url) return;
      const img = h('img', { src: url, alt: '', decoding: 'async' });
      img.style.opacity = '0';
      cover.append(img);
      const show = () => requestAnimationFrame(() => {
        img.style.opacity = '1';
        setTimeout(() => { while (cover.firstChild && cover.firstChild !== img) cover.firstChild.remove(); }, 700);
      });
      if (img.complete) show(); else img.onload = img.onerror = show;
    }
    function swapText(el, text) {
      if (el.textContent === text) return;
      if (!el.textContent) { el.textContent = text; marquee(el); return; }
      el.classList.add('swap');
      clearTimeout(el._swap);
      el._swap = setTimeout(() => { el.textContent = text; el.classList.remove('swap'); marquee(el); }, 220);
    }

    const MARQ_SPEED = 30, MARQ_REST = 3000, MARQ_FADE = 400;
    const marqs = new Map();
    function marquee(el) {
      const text = el.textContent;
      marqs.delete(el);
      el.classList.remove('marq');
      if (el.firstElementChild) el.textContent = text;
      if (!text || el.clientWidth === 0 || el.scrollWidth <= el.clientWidth + 1) return;
      const cs = getComputedStyle(el), span = h('span', null, text);
      el.replaceChildren(span);
      el.classList.add('marq');
      const d = Math.ceil(span.offsetWidth - (el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
      marqs.set(el, { span, d, move: mover(span, 'x', d), phase: 'rest', at: performance.now() });
      driftStep();
    }
    function marqStep(now) {
      let gliding = false;
      for (const m of marqs.values()) {
        const t = now - m.at;
        if (m.phase === 'rest' && t >= MARQ_REST) { m.phase = 'glide'; m.at = now; }
        else if (m.phase === 'glide') {
          const x = Math.min(m.d, MARQ_SPEED * t / 1000);
          m.move(-x);
          if (x >= m.d) { m.phase = 'end'; m.at = now; }
        } else if (m.phase === 'end' && t >= MARQ_REST) { m.phase = 'fade'; m.at = now; m.span.style.opacity = '0'; }
        else if (m.phase === 'fade' && t >= MARQ_FADE) {
          m.move(0);
          m.span.style.opacity = '1';
          m.phase = 'rest';
          m.at = now;
        }
        if (m.phase === 'glide') gliding = true;
      }
      return gliding;
    }

    // ---- what is playing
    let itemKey = '', curTitle = '', curArtist = '', curAlbum = '', lastPos = -1;
    function updateCaptions() {
      swapText(ti, curTitle);
      const sub = !showLyr && curAlbum && curAlbum !== curTitle
        ? curArtist + (curArtist ? ' — ' : '') + curAlbum : curArtist;
      swapText(ar, sub);
    }
    async function onItem() {
      const np = mk.nowPlayingItem;
      empty.hidden = !!np;
      stageArt.hidden = right.hidden = dock.hidden = !np;
      if (!np) return;
      const a = np.attributes || {};
      const key = np.id + '|' + (a.name || np.title);
      const art = a.artwork || np.artwork;
      const qpos = mk.queue ? mk.queue.position : -1;
      curTitle = a.name || np.title || '';
      curArtist = a.artistName || np.artistName || a.curatorName || '';
      curAlbum = a.albumName || np.albumName || '';
      updateCaptions();
      live.hidden = !(np.isLiveRadioStation || (np.type === 'stations' && a.isLive) || np.playbackType === 4);
      updateNeighbors();
      if (key === itemKey) { lastPos = qpos; return; }
      if (itemKey && !showLyr && !s.el.hidden && lastPos >= 0 && qpos >= 0 && qpos !== lastPos) {
        const dir = qpos > lastPos ? 1 : -1;
        stageArt.animate([{ opacity: .55, transform: 'translateX(' + (dir * 42) + 'px)' }, { opacity: 1, transform: 'none' }],
          { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
      lastPos = qpos;
      itemKey = key;
      swapCover(T.art(art, 380));
      favId = np.songId || (a.playParams && a.playParams.catalogId) || (/^\d+$/.test(np.id) ? np.id : '');
      bFav.classList.remove('on');
      bFav.hidden = !favId;
      if (favId) T.isFavorite(favId).then((on) => { if (favId === (np.songId || (a.playParams && a.playParams.catalogId) || np.id)) bFav.classList.toggle('on', on); });
      paintBackground(art);
      sync();
      return loadLyrics();
    }

    async function loadLyrics() {
      clearTimeout(tickTimer);
      lines = null;
      lyricsId = '';
      lyr.replaceChildren();
      const np = mk.nowPlayingItem;
      if (!showLyr || !np) return;
      const a = np.attributes || {};
      const id = np.songId || (a.playParams && a.playParams.catalogId) || (/^\d+$/.test(np.id) ? np.id : '');
      lyricsId = id;
      if (id && a.hasLyrics !== false) {
        const list = await lyricsFor(id);
        if (lyricsId !== id || !showLyr) return;
        if (list) return showLyrics(list);
      }
      upNext();
    }

    let playIconMode = '';
    function sync() {
      const mode = (mk.playbackState === 1 || mk.playbackState === 8) ? 'buf' : playing() ? 'pause' : 'play';
      if (mode !== playIconMode) {
        playIconMode = mode;
        bPlay.replaceChildren(mode === 'buf' && T.spinner ? T.spinner('bspin') : T.icon(mode === 'pause' ? 'pause' : 'play'));
      }
      bShuffle.classList.toggle('on', !!mk.shuffleMode);
      bRepeat.classList.toggle('on', !!mk.repeatMode);
      driftStep();
    }

    let lastAnchor = 0, lastSecond = -1;
    T.on('nowPlayingItemDidChange', () => { jump(); lastSecond = -1; onItem(); progress(); }, s);
    T.on('playbackStateDidChange', () => { if (seekingTo == null) anchor(); sync(); progress(); tick(); }, s);
    T.on('playbackTimeDidChange', () => {
      if (seekingTo != null) {
        if (Math.abs(playerTime() - seekingTo) < 2 || performance.now() > seekUntil) seekingTo = null;
        else return;
      }
      let at = exactTime(), near = 120;
      if (at == null) {
        const r = mk.currentPlaybackTime || 0, turned = r === lastSecond + 1;
        if (r === lastSecond) return;
        lastSecond = r;
        at = turned ? r - 0.375 : r;
        near = turned ? 200 : 650;
      }
      const off = Math.abs(pos() - at * 1000);
      if (off > near || performance.now() - lastAnchor > 5000) {
        anchor(at * 1000);
        lastAnchor = performance.now();
        if (off > 1000) { shownPos = -1; progress(); if (lines) { active = -1; lines.forEach((l) => l.words.forEach((w) => { w.state = null; })); } tick(); }
      }
    }, s);
    T.on('queueItemsDidChange', () => { updateNeighbors(); if (!lines) upNext(); }, s);

    function relayout() { anchor(); onItem().then(() => { progress(); tick(); }); }
    function mover(el, axis, reach) {
      reach = Math.max(1, reach);
      const at = (v) => axis === 'x' ? { translate: v + 'px 0' } : { transform: 'translateY(' + v + 'px)' };
      const an = el.animate([at(-reach), at(reach)], { duration: 1000, fill: 'both' });
      an.pause();
      const move = (v) => { an.currentTime = (v / reach + 1) * 500; };
      move(0);
      return move;
    }

    // Shared 10 Hz tick moves BOTH the single flowy background layer and the gentle burn-in drift.
    const FLOAT_X = 8, FLOAT_Y = 6, BG_X = 36, BG_Y = 22;
    drift.classList.add('float');
    const driftMove = { mx: mover(drift, 'x', FLOAT_X), my: mover(drift, 'y', FLOAT_Y) };
    const bgMove = { mx: mover(bgWrap, 'x', BG_X), my: mover(bgWrap, 'y', BG_Y) };
    const floatFrom = performance.now() - Math.random() * 3600e3;
    let driftTimer = 0;
    function driftStep() {
      clearTimeout(driftTimer);
      if (s.el.hidden || !s.el.isConnected) return;
      const livePlay = playing();
      if (livePlay) {
        const t = (performance.now() - floatFrom) / 1000;
        driftMove.mx(FLOAT_X * Math.sin(2 * Math.PI * t / 97));
        driftMove.my(FLOAT_Y * Math.sin(2 * Math.PI * t / 131 + 1.3));
        bgMove.mx(BG_X * Math.sin(2 * Math.PI * t / 29));
        bgMove.my(BG_Y * Math.sin(2 * Math.PI * t / 37 + 0.9));
        paintProgress();
      }
      const gliding = marqStep(performance.now());
      if (livePlay || marqs.size > 0) driftTimer = setTimeout(driftStep, gliding ? 50 : 120);
    }

    s.ondrop = () => { clearTimeout(idleTimer); clearTimeout(tickTimer); clearTimeout(driftTimer); clearTimeout(bgHideT); delete T.toggleLyrics; };
    relayout();
    s.focusEl = bPlay;
  };

  // Starting something from anywhere: go to Now Playing.
  T.onPlay = () => { T.calmNext = true; T.tab('now', true); };
})();
