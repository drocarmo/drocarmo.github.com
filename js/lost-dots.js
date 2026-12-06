// 404 page: the dots got lost. "404" is drawn as a halftone of dots on the home page's hex grid,
// and a moment after it forms a few of its dots wander off. The visitor drags (or flicks, or
// taps) them back; each one clicks into place a note higher than the last. When the last one
// lands, the dots melt into the home page's portrait and the visitor is taken there, where the
// same portrait is waiting. Same pops, sound button and feel as the home page's cover
// (js/intro-cover.js).
(() => {
  const canvas = document.querySelector('.lost__canvas');
  const numeral = document.querySelector('.lost__numeral');
  if (!canvas || !numeral) return;
  const ctx = canvas.getContext('2d');
  const main = document.querySelector('.lost');
  const status = document.querySelector('.lost__status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const REACH = 80;       // px around the pointer that dots flee
  const FORCE = 3.2;      // push at the pointer's centre
  const SPRING = .055;    // pull back home
  const DAMP = .84;       // velocity kept each frame
  const STREAK = 12;      // longest tail a moving dot draws, in px
  const TOUCH = 18;       // px from the pointer that counts as touching a dot
  const POP_GAP = 45;     // ms between pops, so a sweep patters instead of buzzing
  const BUZZ_GAP = 70;    // ms between vibration ticks on phones that support them
  const STRAYS = 7;       // dots that wander off
  const GRAB = { mouse: 30, pen: 30, touch: 46 };  // px from a stray that still picks it up
  const SNAP = 46;        // px from an empty spot that a dropped stray clicks into
  const NOTES = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245];  // a major pentatonic run, a step up per dot home
  const INTRO_FOR = 900;  // ms each dot of the 404 takes to settle on load
  const LEAVE_AT = 1400;  // ms after load that the first stray wanders off
  const LEAVE_GAP = 150;  // ms between strays setting off
  const LEAVE_FOR = 1100; // ms a stray takes to drift out to its spot
  const PARTY_FOR = 1000; // ms the 404 ripples once every dot is home
  const MORPH_FOR = 900;  // ms a dot takes to travel from the 404 into the portrait

  let w = 0, h = 0, dpr = 1, gap = 8, rMax = 3;
  let dots = [], strays = [], held = null, pointer = { x: -1e4, y: -1e4 };
  let state = 'intro', start = 0, partyStart = 0, morphStart = 0, homed = 0, released = false;
  let numeralTop = 0, suppressClickUntil = 0;

  // ---- Sound: the cover's pop and opening chime, behind the same truthful "Sound on/off" button
  const audio = window.AudioContext && new AudioContext();
  const soundBtn = document.querySelector('.sound-toggle');
  let pop = null, chime = null, lastPop = 0, lastBuzz = 0, muted = false;
  const load = url => fetch(url).then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b));
  const canPlay = () => audio && !muted && audio.state === 'running';
  const play = (buf, volume, rate = 1) => {
    if (!buf || !canPlay()) return;
    const src = audio.createBufferSource(), gain = audio.createGain();
    src.buffer = buf; src.playbackRate.value = rate; gain.gain.value = volume;
    src.connect(gain).connect(audio.destination);
    src.start();
  };
  const buzz = pattern => { if (navigator.vibrate) navigator.vibrate(pattern); };
  if (audio) {
    load('/assets/audio/dot-pop.mp3').then(buf => { pop = buf; }).catch(() => {});
    load('/assets/audio/open-sound.mp3').then(buf => { chime = buf; }).catch(() => {});
    const unlock = () => { if (!muted && audio.state === 'suspended') audio.resume(); };
    ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(type => addEventListener(type, unlock, { passive: true }));
    const isOn = () => !muted && audio.state === 'running';
    const label = () => {
      soundBtn.setAttribute('aria-pressed', isOn());
      soundBtn.textContent = isOn() ? 'Sound on' : 'Sound off';
    };
    audio.addEventListener('statechange', label);
    label();
    // read the state as the tap starts, before the page-wide wake-up above changes it
    let wasOn = false;
    const noteState = () => { wasOn = isOn(); };
    soundBtn.addEventListener('pointerdown', noteState);
    soundBtn.addEventListener('keydown', noteState);
    soundBtn.addEventListener('click', () => {
      muted = wasOn;
      if (!muted) audio.resume();
      label();
    });
  } else if (soundBtn) {
    soundBtn.hidden = true;
  }

  function patter(t, touched, touch) {
    if (!touched || t - lastPop < POP_GAP) return;
    lastPop = t;
    play(pop, Math.min(.5, .18 + touched * .04), .85 + Math.random() * .45);
    if (touch && t - lastBuzz > BUZZ_GAP) { lastBuzz = t; buzz(10); }
  }

  // ---- The 404, as dots
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const ease = p => 1 - Math.pow(1 - p, 3);
  const easeInOut = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

  function buildNumeral(assemble) {
    const box = numeral.getBoundingClientRect();
    const W = Math.max(1, Math.round(box.width)), H = Math.max(1, Math.round(box.height));
    numeralTop = box.top;
    gap = Math.min(9, Math.max(5.5, W / 72));
    rMax = gap * .42;
    const rowH = gap * Math.sqrt(3) / 2;

    // Draw "404" in the page's serif, as large as the box allows, softened a little so the dots
    // along its edges come out smaller, like a halftone
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const o = off.getContext('2d', { willReadFrequently: true });
    const font = s => `700 ${s}px "Shippori Mincho B1", serif`;
    let size = H;
    o.font = font(size);
    let m = o.measureText('404');
    size *= Math.min(W * .98 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), H * .94 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
    o.font = font(size);
    m = o.measureText('404');
    const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    o.filter = `blur(${gap * .3}px)`;
    o.fillStyle = '#fff';
    o.fillText('404', (W - tw) / 2 + m.actualBoundingBoxLeft, (H - th) / 2 + m.actualBoundingBoxAscent);
    const data = o.getImageData(0, 0, W, H).data;
    const cover = (x, y) => data[(Math.min(W - 1, Math.round(x)) + Math.min(H - 1, Math.round(y)) * W) * 4 + 3] / 255;

    const list = [];
    for (let row = 0, y = gap / 2; y < H; row++, y += rowH) {
      for (let x = gap / 2 + (row % 2 ? gap / 2 : 0); x < W; x += gap) {
        const c = cover(x, y);
        if (c < .12) continue;
        const r = rMax * (.25 + .75 * Math.pow(c, .9));
        const d = { hx: box.left + x, hy: box.top + y, x: box.left + x, y: box.top + y, vx: 0, vy: 0, r, size: r, solid: c > .95 };
        if (assemble) {  // each dot grows in a few px from home, a beat after its neighbours
          const a = Math.random() * Math.PI * 2, k = 4 + Math.random() * 8;
          Object.assign(d, { ix: Math.cos(a) * k, iy: Math.sin(a) * k, delay: Math.random() * 500, r: 0 });
        }
        list.push(d);
      }
    }
    return list;
  }

  // Empty spots, spread out across the three digits
  function pickHoles(n) {
    const solid = dots.filter(d => d.solid && !d.lost);
    const spread = numeral.getBoundingClientRect().width / 9;
    const picked = [];
    for (let tries = 0; picked.length < n && tries < 3000 && solid.length; tries++) {
      const d = solid[Math.floor(Math.random() * solid.length)];
      const need = tries > 1500 ? spread * .3 : spread;
      if (picked.every(p => Math.hypot(p.hx - d.hx, p.hy - d.hy) > need)) picked.push(d);
    }
    picked.forEach(d => { d.lost = true; dimple(d, 1); });
    return picked;
  }

  // The dots around an empty spot shrink back, so the gap reads as a little dimple in the digit
  function dimple(hole, k) {
    for (const n of dots) {
      if (n !== hole && Math.hypot(n.hx - hole.hx, n.hy - hole.hy) < gap * 1.7) n.near = (n.near || 0) + k;
    }
  }

  // Somewhere for a stray to hang about: off the text if there's room, never on the 404 itself,
  // and clear of the sound button and the other strays
  function spot(others) {
    const m = 28, text = main.getBoundingClientRect(), num = numeral.getBoundingClientRect();
    const inside = (x, y, r, pad) => x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
    const ok = (x, y, avoid) => !inside(x, y, avoid, 24) && !(y < 70 && Math.abs(x - w / 2) < 80) && !(y > h - 80 && Math.abs(x - w / 2) < 90)
      && others.every(s => Math.hypot(s.ax - x, s.ay - y) > 64);
    for (const avoid of [text, num]) {
      for (let i = 0; i < 80; i++) {
        const x = m + Math.random() * (w - 2 * m), y = m + Math.random() * (h - 2 * m);
        if (ok(x, y, avoid)) return { x, y };
      }
    }
    return { x: m + Math.random() * (w - 2 * m), y: m + 60 + Math.random() * 60 };
  }

  function release() {
    released = true;
    const holes = pickHoles(STRAYS), t = performance.now(), big = rMax * 1.5;
    holes.forEach((d, i) => {
      const to = spot(strays);
      // bow each path a little to one side so they curve out rather than run straight
      const mx = (d.hx + to.x) / 2, my = (d.hy + to.y) / 2, len = Math.hypot(to.x - d.hx, to.y - d.hy) || 1;
      const bow = (Math.random() - .5) * len * .6;
      strays.push({
        x: d.hx, y: d.hy, vx: 0, vy: 0, r: d.size, big, ax: to.x, ay: to.y,
        fx: d.hx, fy: d.hy, cx: mx + (to.y - d.hy) / len * bow, cy: my - (to.x - d.hx) / len * bow,
        mode: 'leaving', at: t + i * LEAVE_GAP, phase: Math.random() * Math.PI * 2,
      });
    });
    setTimeout(say, STRAYS * LEAVE_GAP + 300);
  }

  function say() {
    const left = strays.length;
    let text = '';
    if (state === 'party' || state === 'morph') text = 'All home. Walking you there…';
    else if (!released) text = '';
    else if (homed === 0) text = `${left} dots wandered off. Drag them back?`;
    else if (left === 1) text = 'One more!';
    else text = `${left} to go`;
    if (status.textContent !== text) status.textContent = text;
  }

  // ---- Catching strays
  function nearestStray(x, y, within) {
    let best = null, bestDist = within;
    for (const s of strays) {
      if (s.mode !== 'free' && s.mode !== 'leaving') continue;
      const dist = Math.hypot(s.x - x, s.y - y);
      if (dist < bestDist) { best = s; bestDist = dist; }
    }
    return best;
  }

  function nearestHole(x, y) {
    let best = null, bestDist = Infinity;
    for (const d of dots) {
      if (!d.lost || d.claimed) continue;
      const dist = Math.hypot(d.hx - x, d.hy - y);
      if (dist < bestDist) { best = d; bestDist = dist; }
    }
    return best && { d: best, dist: bestDist };
  }

  function sendHome(s, d) {
    Object.assign(s, { mode: 'homing', hole: d, fx: s.x, fy: s.y, fr: s.r, at: performance.now() });
    d.claimed = true;
  }

  function land(s) {
    const d = s.hole;
    d.lost = d.claimed = false;
    dimple(d, -1);
    d.x = d.hx; d.y = d.hy; d.vx = d.vy = 0;
    strays = strays.filter(other => other !== s);
    play(pop, .5, NOTES[Math.min(homed, NOTES.length - 1)]);
    buzz([12, 40, 12]);
    homed++;
    // the dots around it shuffle over to let it in
    const reach = gap * 6;
    for (const n of dots) {
      const dx = n.x - d.hx, dy = n.y - d.hy, dist = Math.hypot(dx, dy);
      if (dist > .01 && dist < reach) { const k = 2.4 * (1 - dist / reach); n.vx += dx / dist * k; n.vy += dy / dist * k; }
    }
    if (!strays.length) { state = 'party'; partyStart = performance.now(); setTimeout(goHome, PARTY_FOR); }
    say();
  }

  const cursor = value => { document.documentElement.style.cursor = value; };

  addEventListener('touchstart', e => {
    // a finger on a stray picks it up instead of scrolling the page
    const t = e.touches[0];
    if (state === 'play' && t && nearestStray(t.clientX, t.clientY, GRAB.touch)) e.preventDefault();
  }, { passive: false });

  addEventListener('pointerdown', e => {
    if (state !== 'play' || held) return;
    const s = nearestStray(e.clientX, e.clientY, GRAB[e.pointerType] || 30);
    if (!s) return;
    e.preventDefault();
    const t = performance.now();
    held = { s, id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: t, lx: e.clientX, ly: e.clientY, lt: t, vx: 0, vy: 0, moved: 0, dx: s.x - e.clientX, dy: s.y - e.clientY };
    s.mode = 'held';
    play(pop, .3, 1.5);
    buzz(8);
    cursor('grabbing');
  });

  addEventListener('pointermove', e => {
    pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    if (held && e.pointerId === held.id) {
      const t = performance.now(), dt = Math.max(1, t - held.lt);
      // velocity in px per frame, smoothed so a flick reads the last few moves rather than one
      held.vx = held.vx * .5 + (e.clientX - held.lx) / dt * 16 * .5;
      held.vy = held.vy * .5 + (e.clientY - held.ly) / dt * 16 * .5;
      held.lx = e.clientX; held.ly = e.clientY; held.lt = t;
      held.moved = Math.max(held.moved, Math.hypot(e.clientX - held.x0, e.clientY - held.y0));
      // the dot slides under the finger rather than keeping its offset
      held.dx *= .8; held.dy *= .8;
      held.s.x = e.clientX + held.dx; held.s.y = e.clientY + held.dy;
    } else if (state === 'play' && e.pointerType === 'mouse') {
      cursor(nearestStray(e.clientX, e.clientY, GRAB.mouse) ? 'grab' : '');
    }
  });

  const drop = e => {
    if (!held || e.pointerId !== held.id) return;
    const { s, moved, t0, vx, vy } = held, t = performance.now();
    held = null;
    cursor('');
    suppressClickUntil = t + 400;  // letting go over a link shouldn't follow it
    const hole = nearestHole(s.x, s.y);
    if (hole && hole.dist < SNAP) return sendHome(s, hole.d);
    s.mode = 'free';
    s.flungAt = t;
    if (moved < 6 && t - t0 < 350 && hole) {
      // a tap nudges it part of the way home
      s.ax = s.x + (hole.d.hx - s.x) * .45; s.ay = s.y + (hole.d.hy - s.y) * .45;
      s.vx = (s.ax - s.x) * .12; s.vy = (s.ay - s.y) * .12;
    } else {
      // a flick carries on in the direction it was thrown, and settles where it slows down
      const speed = Math.hypot(vx, vy), cap = Math.min(1, 40 / (speed || 1));
      s.vx = vx * cap; s.vy = vy * cap;
      s.ax = Math.min(w - 24, Math.max(24, s.x + s.vx * 9)); s.ay = Math.min(h - 24, Math.max(24, s.y + s.vy * 9));
    }
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  const away = () => { pointer = { x: -1e4, y: -1e4 }; };
  document.documentElement.addEventListener('pointerleave', away);
  addEventListener('blur', away);
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') away(); });
  addEventListener('click', e => {
    if (performance.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ---- Going home: the dots melt into the portrait the home page opens on
  const img = new Image();
  img.src = '/assets/images/avatar-particles.jpg';

  // The home cover's portrait, worked out exactly as js/intro-cover.js does, so the dots end where
  // that page's start
  function portraitDots() {
    if (!img.complete || !img.naturalWidth) return null;
    const s = Math.min(.72 * Math.min(w, h), 440), cx = w / 2, cy = h / 2;
    const g = s / 56, rowH = g * Math.sqrt(3) / 2, rm = g * .36, n = Math.ceil(s / g) + 2;
    const sample = document.createElement('canvas');
    sample.width = sample.height = n;
    const sctx = sample.getContext('2d', { willReadFrequently: true });
    const crop = img.naturalWidth / 512;
    sctx.drawImage(img, 96 * crop, 8 * crop, 416 * crop, 416 * crop, 0, 0, n, n);
    const px = sctx.getImageData(0, 0, n, n).data;
    sctx.filter = 'blur(3px)';
    sctx.drawImage(sample, 0, 0);
    const soft = sctx.getImageData(0, 0, n, n).data;
    const at = (data, x, y) => {
      const i = (Math.min(n - 1, Math.max(0, Math.round(x))) + Math.min(n - 1, Math.max(0, Math.round(y))) * n) * 4;
      return (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]) / 255;
    };
    const lum = (x, y) => { const v = at(px, x, y); return v + 1.4 * (v - at(soft, x, y)); };
    const rad = s * .18;
    const inFrame = (x, y) => {
      const dx = Math.max(Math.abs(x - cx) - (s / 2 - rad), 0), dy = Math.max(Math.abs(y - cy) - (s / 2 - rad), 0);
      return Math.abs(x - cx) <= s / 2 && Math.abs(y - cy) <= s / 2 && dx * dx + dy * dy <= rad * rad;
    };
    const cells = [];
    for (let row = 0, y = cy - s / 2 + g / 2; y < cy + s / 2; row++, y += rowH) {
      for (let x = cx - s / 2 + g / 2 + (row % 2 ? g / 2 : 0); x < cx + s / 2; x += g) {
        if (inFrame(x, y)) cells.push({ x, y, l: lum((x - cx + s / 2) / g, (y - cy + s / 2) / g) });
      }
    }
    const ranked = cells.map(c => c.l).sort((a, b) => a - b);
    const rank = l => { let lo = 0, hi = ranked.length; while (lo < hi) { const m = (lo + hi) >> 1; ranked[m] < l ? lo = m + 1 : hi = m; } return lo / ranked.length; };
    return cells.map(c => ({ ...c, l: Math.pow(rank(c.l), .8) })).filter(c => c.l >= .05).map(c => ({ x: c.x, y: c.y, r: rm * (.18 + .82 * c.l) }));
  }

  function goHome() {
    if (state === 'morph') return;
    if (reduce) { location.href = '/'; return; }
    const portrait = portraitDots();
    state = 'morph';
    say();
    main.classList.add('leaving');
    cursor('');
    if (audio && !muted) { audio.resume(); play(chime, .3); }
    if (!portrait) { setTimeout(() => { location.href = '/'; }, 500); return; }

    // Every dot still showing, strays included, flies to a spot in the portrait; left to right
    // maps to left to right, so the 404 pours into the face instead of crossing over itself.
    // The portrait has more dots than the 404, so the rest grow in where they stand.
    const from = dots.filter(d => !d.lost).concat(strays.map(s => ({ x: s.x, y: s.y, r: s.r, size: s.r, vx: 0, vy: 0 })));
    from.sort((a, b) => a.x - b.x);
    const to = portrait.slice().sort((a, b) => a.x - b.x);
    const used = new Set(), next = [];
    from.forEach((d, i) => {
      const j = Math.min(to.length - 1, Math.floor((i + Math.random() * .9) * to.length / from.length));
      used.add(j);
      const t = to[j];
      const mx = (d.x + t.x) / 2, my = (d.y + t.y) / 2, len = Math.hypot(t.x - d.x, t.y - d.y) || 1;
      const bow = (Math.random() - .5) * len * .3;
      next.push({
        x: d.x, y: d.y, vx: 0, vy: 0, r: d.r, fx: d.x, fy: d.y, fr: d.r, tx: t.x, ty: t.y, tr: t.r,
        cx: mx + (t.y - d.y) / len * bow, cy: my - (t.x - d.x) / len * bow,
        delay: Math.random() * 250, dur: MORPH_FOR * (.8 + Math.random() * .4),
      });
    });
    to.forEach((t, j) => {
      if (used.has(j)) return;
      next.push({ x: t.x, y: t.y, vx: 0, vy: 0, r: 0, grow: true, tr: t.r, delay: MORPH_FOR * (.4 + Math.random() * .7), dur: MORPH_FOR * .45 });
    });
    dots = next;
    strays = [];
    morphStart = performance.now();
    setTimeout(() => { location.href = '/'; }, 250 + MORPH_FOR * 1.2 + 250);
  }

  // the link at the foot of the page plays the same melt into the portrait on its way home
  document.querySelectorAll('[data-home]').forEach(link => link.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goHome();
  }));
  document.querySelectorAll('[data-home]').forEach(link => link.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse') play(pop, .3, .9 + Math.random() * .3);
  }));

  // ---- Each frame
  function step() {
    const t = performance.now();
    if (state === 'morph') {
      const el = t - morphStart;
      for (const d of dots) {
        const p = clamp01((el - d.delay) / d.dur);
        if (d.grow) { d.r = d.tr * ease(p); continue; }
        const e = easeInOut(p), u = 1 - e;
        const x = u * u * d.fx + 2 * u * e * d.cx + e * e * d.tx, y = u * u * d.fy + 2 * u * e * d.cy + e * e * d.ty;
        d.vx = x - d.x; d.vy = y - d.y; d.x = x; d.y = y;
        d.r = d.fr + (d.tr - d.fr) * e;
      }
    } else {
      if (state === 'intro') {
        let done = true;
        for (const d of dots) {
          const p = clamp01((t - start - d.delay) / INTRO_FOR), e = ease(p);
          d.x = d.hx + d.ix * (1 - e); d.y = d.hy + d.iy * (1 - e); d.r = d.size * e;
          if (p < 1) done = false;
        }
        if (done) state = 'play';
      } else {
        // the 404's dots scatter from the pointer and spring home, popping as they're brushed
        let touched = 0;
        const flee = !held && !reduce;
        for (const d of dots) {
          const dx = d.x - pointer.x, dy = d.y - pointer.y, dist = Math.hypot(dx, dy);
          if (flee && dist < TOUCH && !(t - d.touched < 600) && !d.lost) { d.touched = t; touched++; }
          if (flee && dist < REACH && dist > .01) {
            const f = (1 - dist / REACH) * FORCE;
            d.vx += dx / dist * f; d.vy += dy / dist * f;
          }
          d.vx = (d.vx + (d.hx - d.x) * SPRING) * DAMP;
          d.vy = (d.vy + (d.hy - d.y) * SPRING) * DAMP;
          d.x += d.vx; d.y += d.vy;
          d.r += (d.size * (d.near ? .4 : 1) - d.r) * .15;
        }
        patter(t, touched, pointer.touch);
        if (state === 'party') {
          // a wave of swelling dots runs across the 404, left to right, twice
          const box = numeral.getBoundingClientRect(), el = t - partyStart;
          for (const d of dots) {
            const at = (d.hx - box.left) / box.width * 420;
            const wave = Math.exp(-Math.pow(el - at - 60, 2) / 4000) + .6 * Math.exp(-Math.pow(el - at - 520, 2) / 4000);
            d.r = d.size * (1 + .9 * wave);
          }
        }
      }
      if (!released && !reduce && t - start > LEAVE_AT) release();
      for (const s of strays) moveStray(s, t);
    }
    draw(t);
    requestAnimationFrame(step);
  }

  function moveStray(s, t) {
    if (s.mode === 'leaving') {
      const p = clamp01((t - s.at) / LEAVE_FOR);
      if (p > 0 && !s.popped) { s.popped = true; play(pop, .35, 1.7 + Math.random() * .2); }
      const e = ease(p), u = 1 - e;
      const x = u * u * s.fx + 2 * u * e * s.cx + e * e * s.ax, y = u * u * s.fy + 2 * u * e * s.cy + e * e * s.ay;
      s.vx = x - s.x; s.vy = y - s.y; s.x = x; s.y = y;
      s.r = s.r + (s.big - s.r) * .08;
      if (p >= 1) s.mode = 'free';
    } else if (s.mode === 'free') {
      // drift lazily around its spot, like it's looking for something
      const tx = s.ax + Math.sin(t * .0007 + s.phase) * 16, ty = s.ay + Math.cos(t * .0009 + s.phase * 1.3) * 12;
      s.vx = (s.vx + (tx - s.x) * .012) * .92;
      s.vy = (s.vy + (ty - s.y) * .012) * .92;
      s.x += s.vx; s.y += s.vy;
      if (s.x < s.r || s.x > w - s.r) { s.vx *= -.6; s.x = Math.min(w - s.r, Math.max(s.r, s.x)); }
      if (s.y < s.r || s.y > h - s.r) { s.vy *= -.6; s.y = Math.min(h - s.r, Math.max(s.r, s.y)); }
      s.r += (s.big - s.r) * .1;
      // a flick that passes close to an empty spot drops in on its own
      if (t - s.flungAt < 1000) {
        const hole = nearestHole(s.x, s.y);
        if (hole && hole.dist < SNAP * .7) sendHome(s, hole.d);
      }
    } else if (s.mode === 'held') {
      s.r += (s.big * 1.25 - s.r) * .2;
    } else if (s.mode === 'homing') {
      const p = clamp01((t - s.at) / 180), e = ease(p);
      s.x = s.fx + (s.hole.hx - s.fx) * e; s.y = s.fy + (s.hole.hy - s.fy) * e;
      s.r = s.fr + (s.hole.size - s.fr) * e;
      if (p >= 1) land(s);
    }
  }

  // Still dots are discs; moving ones stretch into short streaks along their path
  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.globalAlpha = .92;
    ctx.beginPath();
    for (const d of dots) {
      if (d.lost || d.r < .1 || Math.abs(d.vx) + Math.abs(d.vy) >= .6) continue;
      ctx.moveTo(d.x + d.r, d.y); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    }
    ctx.fill();
    for (const d of dots) {
      const speed = Math.abs(d.vx) + Math.abs(d.vy);
      if (d.lost || d.r < .1 || speed < .6) continue;
      const k = Math.min(2.2, STREAK / speed);
      ctx.beginPath();
      ctx.lineWidth = d.r * 1.7;
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.vx * k, d.y - d.vy * k);
      ctx.stroke();
    }

    // The empty spots, as faint rings; the one a held dot would drop into lights up
    let target = null;
    if (held) { const hole = nearestHole(held.s.x, held.s.y); if (hole && hole.dist < SNAP * 1.8) target = hole.d; }
    ctx.lineWidth = .75;
    for (const d of dots) {
      if (!d.lost) continue;
      const hot = d === target || d.claimed;
      ctx.globalAlpha = hot ? .6 : .16 + .06 * Math.sin(t / 320 + d.hx);
      ctx.beginPath();
      ctx.arc(d.x, d.y, gap * .6 + (hot ? 2 + Math.sin(t / 90) : 0), 0, Math.PI * 2);
      ctx.stroke();
    }

    // The strays, each with a soft halo so they're easy to spot and to catch
    for (const s of strays) {
      if (s.mode === 'leaving' && t < s.at) {
        ctx.globalAlpha = .92;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      ctx.globalAlpha = s.mode === 'held' ? .16 : .08 + .04 * Math.sin(t / 400 + s.phase);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = .97;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- Size, scroll and start
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  let resizeTimer;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state === 'morph') return;
      size();
      // finish any dot on its way in, then lay the 404 out again with the same number of gaps
      strays.filter(s => s.mode === 'homing').forEach(land);
      if (state === 'morph') return;
      dots = buildNumeral(false);
      if (state === 'intro') state = 'play';
      if (released) pickHoles(strays.length);
      for (const s of strays) {
        const to = spot(strays.filter(o => o !== s));
        Object.assign(s, { ax: to.x, ay: to.y, x: Math.min(w - 20, Math.max(20, s.x)), y: Math.min(h - 20, Math.max(20, s.y)) });
        if (s.mode === 'leaving') s.mode = 'free';
      }
    }, 120);
  });

  // On a short screen the page can scroll; the 404's dots move with it (the strays float free)
  addEventListener('scroll', () => {
    const top = numeral.getBoundingClientRect().top, dy = top - numeralTop;
    if (!dy || state === 'morph') return;
    numeralTop = top;
    for (const d of dots) { d.hy += dy; d.y += dy; }
  }, { passive: true });

  const begin = () => {
    size();
    dots = buildNumeral(!reduce);
    state = reduce ? 'play' : 'intro';
    start = performance.now();
    requestAnimationFrame(step);
  };
  // the digits are set in Shippori, so wait for it (but not forever)
  const fontReady = document.fonts ? document.fonts.load('700 100px "Shippori Mincho B1"', '404') : Promise.resolve();
  Promise.race([fontReady, new Promise(r => setTimeout(r, 1500))]).then(begin, begin);
})();
