(function () {
  'use strict';

  // =========================================================
  // 0. Native Haptics + Spatial Web Audio Engine
  // =========================================================
  var audioCtx = null;
  var masterOut = null;
  var echoSend = null;
  var noiseBuffer = null;
  var muted = false;
  var totalInteractions = 0;

  var globalCounterEl = document.getElementById('global-counter');
  var btnMute = document.getElementById('btn-mute');

  function triggerHaptic(type) {
    var level = type || 'light';
    var miniTool = window.xhs && window.xhs.miniTool;
    if (miniTool && typeof miniTool.vibrateShort === 'function') {
      try { miniTool.vibrateShort({ type: level }); return; } catch (e) {}
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(level === 'heavy' ? 18 : level === 'medium' ? 11 : 6); } catch (e2) {}
    }
  }

  function bumpCounter(hapticType) {
    totalInteractions += 1;
    globalCounterEl.textContent = String(totalInteractions);
    triggerHaptic(hapticType || 'light');
  }

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      masterOut = audioCtx.createGain();
      masterOut.gain.value = 0.88;
      masterOut.connect(audioCtx.destination);

      echoSend = audioCtx.createGain();
      echoSend.gain.value = 0.34;
      var delay = audioCtx.createDelay(1.0);
      delay.delayTime.value = 0.31;
      var fb = audioCtx.createGain();
      fb.gain.value = 0.38;
      var lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2300;
      echoSend.connect(delay);
      delay.connect(lp);
      lp.connect(fb);
      fb.connect(delay);
      lp.connect(masterOut);

      var len = audioCtx.sampleRate * 1.5;
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  btnMute.addEventListener('click', function () {
    muted = !muted;
    btnMute.textContent = muted ? '音效关' : '音效开';
    btnMute.setAttribute('aria-pressed', String(muted));
    if (muted && sandGain && audioCtx) {
      sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.04);
    }
  });

  function playNoiseBurst(ctx, when, freq, q, dur, gainVal, filterType) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(freq, when);
    filter.Q.setValueAtTime(q, when);
    var g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gainVal), when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter).connect(g).connect(masterOut);
    src.start(when, Math.random() * 0.5, dur + 0.02);
  }

  // =========================================================
  // Silky Sliding Tab Indicator & Panel Switcher
  // =========================================================
  var tabItems = Array.prototype.slice.call(document.querySelectorAll('.tab-item'));
  var tabIndicator = document.getElementById('tab-indicator');
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var currentTab = 'keyboard';

  function moveTabIndicator(activeBtn) {
    if (!activeBtn || !tabIndicator) return;
    tabIndicator.style.width = activeBtn.offsetWidth + 'px';
    tabIndicator.style.transform = 'translateX(' + activeBtn.offsetLeft + 'px)';
  }

  tabItems.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-tab');
      if (target === currentTab) return;
      currentTab = target;
      triggerHaptic('light');

      tabItems.forEach(function (b) {
        var isAct = b === btn;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', String(isAct));
      });
      moveTabIndicator(btn);
      if (btn.scrollIntoView) {
        try { btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) {}
      }

      panels.forEach(function (p) {
        p.classList.toggle('active', p.id === 'panel-' + target);
      });

      if (target === 'sand') requestAnimationFrame(initSand3D);
      if (target === 'melody') requestAnimationFrame(resizeRippleCanvas);
    });
  });

  window.addEventListener('resize', function () {
    moveTabIndicator(document.querySelector('.tab-item.active'));
    resizeRippleCanvas();
  });
  requestAnimationFrame(function () {
    moveTabIndicator(document.querySelector('.tab-item.active'));
  });

  // =========================================================
  // 1. CNC MECHANICAL KEYBOARD (DOWNSTROKE + UPSTROKE + GLIDE)
  // =========================================================
  var currentSwitch = 'mahjong';
  var currentKcTheme = 'retro';
  var switchMeta = {
    mahjong: 'CNC-12 · 麻将音 (触底+回弹)',
    pebble: 'CNC-12 · 石子音 (闷脆双段)',
    blue: 'CNC-12 · 青轴 (清脆段落)',
    rain: 'CNC-12 · 雨滴音 (清透石膏)'
  };
  var kcThemes = {
    retro: {
      chassis: 'linear-gradient(165deg, #d6d3cb 0%, #bab6ac 55%, #a29e94 100%)',
      badge: '#2b2926',
      normal: { skirt: 'linear-gradient(180deg, #dcd7cc, #b5afa2)', dish: 'linear-gradient(180deg, #ede9e0, #f7f5ef)', fg: '#2d2b28' },
      mod: { skirt: 'linear-gradient(180deg, #c6c1b6, #9b968a)', dish: 'linear-gradient(180deg, #d7d2c8, #e4e0d7)', fg: '#33312e' },
      accent: { skirt: 'linear-gradient(180deg, #b84a2a, #863118)', dish: 'linear-gradient(180deg, #cf5835, #de6844)', fg: '#fff6f0' }
    },
    carbon: {
      chassis: 'linear-gradient(165deg, #32363e 0%, #202329 55%, #16181c 100%)',
      badge: '#e2e0da',
      normal: { skirt: 'linear-gradient(180deg, #2b2e36, #17191e)', dish: 'linear-gradient(180deg, #363a44, #414652)', fg: '#e5e7eb' },
      mod: { skirt: 'linear-gradient(180deg, #21242b, #121418)', dish: 'linear-gradient(180deg, #292d36, #323742)', fg: '#cbd5e1' },
      accent: { skirt: 'linear-gradient(180deg, #b5701d, #7c490d)', dish: 'linear-gradient(180deg, #d1862a, #e3983b)', fg: '#1a140c' }
    },
    matcha: {
      chassis: 'linear-gradient(165deg, #d7ddd1 0%, #bcc5b5 55%, #a3ad9c 100%)',
      badge: '#232f24',
      normal: { skirt: 'linear-gradient(180deg, #dce1d6, #b5beac)', dish: 'linear-gradient(180deg, #edf1e8, #f6f8f2)', fg: '#263327' },
      mod: { skirt: 'linear-gradient(180deg, #bac7b3, #8e9e86)', dish: 'linear-gradient(180deg, #cdd8c6, #dae4d4)', fg: '#223023' },
      accent: { skirt: 'linear-gradient(180deg, #436045, #2c422e)', dish: 'linear-gradient(180deg, #527354, #618563)', fg: '#f2f7f1' }
    },
    brass: {
      chassis: 'linear-gradient(165deg, #4b4034 0%, #342b22 55%, #241e18 100%)',
      badge: '#e5d8c2',
      normal: { skirt: 'linear-gradient(180deg, #383028, #201b16)', dish: 'linear-gradient(180deg, #463c32, #52473c)', fg: '#ebdcb9' },
      mod: { skirt: 'linear-gradient(180deg, #2d2620, #181410)', dish: 'linear-gradient(180deg, #372f27, #423930)', fg: '#d4c2a1' },
      accent: { skirt: 'linear-gradient(180deg, #9c7a46, #6d5229)', dish: 'linear-gradient(180deg, #bc975c, #cfa96d)', fg: '#1f180e' }
    }
  };
  var keyLayout = [
    { label: 'ESC', sub: 'Q', type: 'accent' }, { label: '01', sub: 'W', type: 'normal' },
    { label: '02', sub: 'E', type: 'normal' }, { label: 'DEL', sub: 'R', type: 'mod' },
    { label: '03', sub: 'A', type: 'normal' }, { label: '04', sub: 'S', type: 'normal' },
    { label: '05', sub: 'D', type: 'normal' }, { label: 'TAB', sub: 'F', type: 'mod' },
    { label: '06', sub: 'Z', type: 'normal' }, { label: '07', sub: 'X', type: 'normal' },
    { label: '08', sub: 'C', type: 'normal' }, { label: 'RET', sub: 'V', type: 'accent' },
    { label: 'SPACE · 6.25U', sub: '卫星轴', type: 'space' }
  ];

  // Authentic two-phase mechanical switch synthesis (downstroke + topping-out upstroke)
  function playKeyDown(type, isSpace) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var jitter = 0.94 + Math.random() * 0.12;
    var sp = isSpace ? 0.78 : 1.0;

    if (type === 'mahjong') {
      // Woody PCB cavity thock + PBT cap transient
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(168 * jitter * sp, now);
      o.frequency.exponentialRampToValueAtTime(62 * sp, now + 0.055);
      g.gain.setValueAtTime(0.52, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.085);
      playNoiseBurst(ctx, now, 680 * jitter * sp, 2.4, 0.026, 0.3);
      playNoiseBurst(ctx, now + 0.005, 1950 * jitter, 1.6, 0.014, 0.11);
    } else if (type === 'pebble') {
      [340, 650].forEach(function (f, idx) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f * jitter * sp, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.52 * sp, now + 0.036);
        g.gain.setValueAtTime(idx === 0 ? 0.36 : 0.19, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
        o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.052);
      });
      playNoiseBurst(ctx, now, 1280 * jitter, 2.8, 0.022, 0.25);
    } else if (type === 'blue') {
      // Tactile click jacket snap + bottom-out 11ms later
      playNoiseBurst(ctx, now, 3600 * jitter, 2.8, 0.015, 0.38);
      var p = ctx.createOscillator(), pg = ctx.createGain();
      p.type = 'square'; p.frequency.setValueAtTime(2350 * jitter, now); p.frequency.exponentialRampToValueAtTime(920, now + 0.016);
      pg.gain.setValueAtTime(0.11, now); pg.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      p.connect(pg).connect(masterOut); p.start(now); p.stop(now + 0.02);
      playNoiseBurst(ctx, now + 0.011, 920 * sp, 1.7, 0.024, 0.22);
    } else {
      var ro = ctx.createOscillator(), rg = ctx.createGain();
      ro.type = 'sine';
      ro.frequency.setValueAtTime(740 * jitter * sp, now);
      ro.frequency.exponentialRampToValueAtTime(1440 * jitter * sp, now + 0.03);
      rg.gain.setValueAtTime(0.24, now); rg.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      ro.connect(rg).connect(masterOut); ro.start(now); ro.stop(now + 0.058);
      playNoiseBurst(ctx, now, 1750 * jitter, 3.0, 0.016, 0.14);
    }
  }

  function playKeyUp(type, isSpace) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var sp = isSpace ? 0.85 : 1.0;
    // Soft higher-pitched stem top-out click
    playNoiseBurst(ctx, now, (type === 'blue' ? 2800 : 1900) * sp, 2.6, 0.014, 0.11);
    if (isSpace) {
      playNoiseBurst(ctx, now + 0.004, 720, 2.0, 0.018, 0.09);
    }
  }

  var keycapGrid = document.getElementById('keycap-grid');
  var kbChassis = document.getElementById('kb-chassis');
  var kbBadge = document.getElementById('kb-badge');
  var kbLastKey = document.getElementById('kb-last-key');
  var kbSliding = false;
  var activeSlideKey = null;

  function pressKeyEl(btn) {
    if (!btn || btn.classList.contains('pressed')) return;
    var isSpace = btn.getAttribute('data-space') === '1';
    btn.classList.add('pressed');
    btn.parentElement.classList.add('lit');
    playKeyDown(currentSwitch, isSpace);
    bumpCounter(isSpace ? 'heavy' : currentSwitch === 'rain' ? 'light' : 'medium');
    kbLastKey.textContent = '触发: ' + btn.getAttribute('data-label');
  }

  function releaseKeyEl(btn) {
    if (!btn || !btn.classList.contains('pressed')) return;
    var isSpace = btn.getAttribute('data-space') === '1';
    btn.classList.remove('pressed');
    btn.parentElement.classList.remove('lit');
    playKeyUp(currentSwitch, isSpace);
  }

  function renderKeycaps() {
    var theme = kcThemes[currentKcTheme];
    kbChassis.style.background = theme.chassis;
    kbBadge.style.color = theme.badge;
    kbLastKey.style.color = theme.badge;
    kbBadge.textContent = switchMeta[currentSwitch];

    keycapGrid.innerHTML = '';
    keyLayout.forEach(function (k) {
      var isSpace = k.type === 'space';
      var pal = k.type === 'accent' ? theme.accent : k.type === 'mod' ? theme.mod : theme.normal;
      var slot = document.createElement('div');
      slot.className = 'key-slot' + (isSpace ? ' space-slot' : '');

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pbt-key';
      btn.setAttribute('data-space', isSpace ? '1' : '0');
      btn.setAttribute('data-label', k.label);
      btn.style.background = pal.skirt;

      var dish = document.createElement('div');
      dish.className = 'pbt-dish';
      dish.style.background = pal.dish;
      dish.style.color = pal.fg;
      dish.innerHTML = '<span class="k-main">' + k.label + '</span><span class="k-sub">' + k.sub + '</span>';
      btn.appendChild(dish);
      slot.appendChild(btn);
      keycapGrid.appendChild(slot);
    });
  }

  keycapGrid.addEventListener('pointerdown', function (e) {
    var btn = e.target.closest ? e.target.closest('.pbt-key') : null;
    if (!btn) return;
    e.preventDefault();
    kbSliding = true;
    activeSlideKey = btn;
    pressKeyEl(btn);
  });
  keycapGrid.addEventListener('pointermove', function (e) {
    if (!kbSliding) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var btn = el && el.closest ? el.closest('.pbt-key') : null;
    if (btn !== activeSlideKey) {
      if (activeSlideKey) releaseKeyEl(activeSlideKey);
      activeSlideKey = btn;
      if (btn) pressKeyEl(btn);
    }
  });
  function stopKbSlide() {
    kbSliding = false;
    if (activeSlideKey) { releaseKeyEl(activeSlideKey); activeSlideKey = null; }
  }
  window.addEventListener('pointerup', stopKbSlide);
  window.addEventListener('pointercancel', stopKbSlide);

  Array.prototype.forEach.call(document.querySelectorAll('.sw-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentSwitch = btn.getAttribute('data-switch');
      Array.prototype.forEach.call(document.querySelectorAll('.sw-btn'), function (b) { b.classList.toggle('active', b === btn); });
      kbBadge.textContent = switchMeta[currentSwitch];
      playKeyDown(currentSwitch, false);
      setTimeout(function () { playKeyUp(currentSwitch, false); }, 90);
      triggerHaptic('light');
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.kc-theme-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentKcTheme = btn.getAttribute('data-theme');
      Array.prototype.forEach.call(document.querySelectorAll('.kc-theme-btn'), function (b) { b.classList.toggle('active', b === btn); });
      renderKeycaps();
      triggerHaptic('light');
    });
  });
  renderKeycaps();

  // =========================================================
  // 2. INDUSTRIAL METAL FIDGET DECK
  // =========================================================
  function playToggleSnap(isOn) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    // Stage 1: metallic spring load click
    playNoiseBurst(ctx, now, isOn ? 2900 : 2100, 3.6, 0.012, 0.34);
    // Stage 2: heavy mechanical snap-over + panel thump
    playNoiseBurst(ctx, now + 0.019, isOn ? 1250 : 880, 2.2, 0.024, 0.34);
    var thump = ctx.createOscillator(), tg = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(isOn ? 210 : 165, now + 0.019);
    thump.frequency.exponentialRampToValueAtTime(70, now + 0.052);
    tg.gain.setValueAtTime(0.24, now + 0.019);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
    thump.connect(tg).connect(masterOut);
    thump.start(now + 0.019); thump.stop(now + 0.06);
  }

  var chromeToggles = Array.prototype.slice.call(document.querySelectorAll('.chrome-toggle'));
  var toggleCountLabel = document.getElementById('toggle-count-label');
  chromeToggles.forEach(function (sw) {
    var startY = 0;
    var toggledThisGesture = false;
    function setToggle(val) {
      if ((sw.getAttribute('data-on') === 'true') === val) return;
      sw.setAttribute('data-on', String(val));
      sw.parentElement.querySelector('.jewel-led').classList.toggle('on', val);
      var count = chromeToggles.filter(function (el) { return el.getAttribute('data-on') === 'true'; }).length;
      toggleCountLabel.textContent = count + ' / 4 ON';
      playToggleSnap(val);
      bumpCounter('heavy');
    }
    sw.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      startY = e.clientY;
      toggledThisGesture = false;
      if (sw.setPointerCapture) sw.setPointerCapture(e.pointerId);
    });
    sw.addEventListener('pointermove', function (e) {
      if (toggledThisGesture) return;
      var dy = e.clientY - startY;
      if (dy < -12) { setToggle(true); toggledThisGesture = true; }
      else if (dy > 12) { setToggle(false); toggledThisGesture = true; }
    });
    sw.addEventListener('pointerup', function () {
      if (!toggledThisGesture) setToggle(sw.getAttribute('data-on') !== 'true');
    });
  });

  // Build 24 radial bezel ticks for Rotary Encoder
  var dialTicksEl = document.getElementById('dial-ticks');
  for (var tIdx = 0; tIdx < 24; tIdx++) {
    var tk = document.createElement('span');
    tk.className = 'dial-tick' + (tIdx % 6 === 0 ? ' major' : '');
    tk.style.transform = 'rotate(' + (tIdx * 15) + 'deg)';
    dialTicksEl.appendChild(tk);
  }

  // Dual-mode Inertial Rotary Encoder (supports circular turn AND vertical thumb-drag)
  var rotaryKnob = document.getElementById('rotary-knob');
  var rotaryIndicator = document.getElementById('rotary-indicator');
  var dialStepEl = document.getElementById('dial-step');
  var dialTargetDeg = 0, dialCurrentDeg = 0, dialStep = 0;
  var draggingDial = false, lastDialX = 0, lastDialY = 0;

  function playDetentClick() {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    // Crisp steel ball-bearing detent ping + subtle body tick
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(3600 + Math.random() * 280, now);
    o.frequency.exponentialRampToValueAtTime(1400, now + 0.008);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.011);
    o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.012);
    playNoiseBurst(ctx, now, 2800, 4.5, 0.007, 0.22);
  }

  function advanceDial(deltaDeg) {
    dialTargetDeg += deltaDeg;
    var newStep = Math.round(dialTargetDeg / 15);
    if (newStep !== dialStep) {
      dialStep = newStep;
      var display = ((dialStep % 24) + 24) % 24;
      dialStepEl.textContent = (display < 10 ? '0' : '') + display;
      playDetentClick();
      bumpCounter('light');
    }
  }

  rotaryKnob.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    draggingDial = true;
    lastDialX = e.clientX;
    lastDialY = e.clientY;
    if (rotaryKnob.setPointerCapture) rotaryKnob.setPointerCapture(e.pointerId);
  });
  rotaryKnob.addEventListener('pointermove', function (e) {
    if (!draggingDial) return;
    var r = rotaryKnob.getBoundingClientRect();
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    var dist = Math.sqrt((e.clientX - cx) * (e.clientX - cx) + (e.clientY - cy) * (e.clientY - cy));
    var dx = e.clientX - lastDialX;
    var dy = e.clientY - lastDialY;
    lastDialX = e.clientX;
    lastDialY = e.clientY;
    // Far from center: circular twist; near center: smooth vertical/horizontal drag
    if (dist > 24) {
      var prevA = Math.atan2((e.clientY - dy) - cy, (e.clientX - dx) - cx) * (180 / Math.PI);
      var currA = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
      var diff = currA - prevA;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      advanceDial(diff);
    } else {
      advanceDial((dx - dy) * 1.4);
    }
  });
  function releaseDial() {
    if (!draggingDial) return;
    draggingDial = false;
    dialTargetDeg = Math.round(dialTargetDeg / 15) * 15;
  }
  rotaryKnob.addEventListener('pointerup', releaseDial);
  rotaryKnob.addEventListener('pointercancel', releaseDial);
  rotaryKnob.addEventListener('wheel', function (e) {
    e.preventDefault();
    advanceDial(e.deltaY > 0 ? 15 : -15);
  }, { passive: false });

  // Two-stage Mechanical Camera Shutter (Down = Curtain Snap, Up = Spring Return)
  var expCount = 0;
  var shutterCountEl = document.getElementById('shutter-count');
  function bindShutter(btn, isRed) {
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      btn.classList.add('pressed');
      if (isRed) {
        expCount += 1;
        var s = String(expCount);
        while (s.length < 3) s = '0' + s;
        shutterCountEl.textContent = s;
      } else {
        expCount = 0;
        shutterCountEl.textContent = '000';
      }
      var ctx = ensureAudio();
      if (ctx) {
        var now = ctx.currentTime;
        // Curtain 1 + Mirror slap + Curtain 2
        playNoiseBurst(ctx, now, isRed ? 3000 : 1900, 2.5, 0.014, 0.34);
        playNoiseBurst(ctx, now + 0.026, isRed ? 1350 : 920, 1.7, 0.028, 0.36);
      }
      bumpCounter(isRed ? 'heavy' : 'medium');
    });
    function releaseShutter() {
      if (!btn.classList.contains('pressed')) return;
      btn.classList.remove('pressed');
      var ctx = ensureAudio();
      if (ctx) playNoiseBurst(ctx, ctx.currentTime, 2400, 3.0, 0.012, 0.12);
    }
    btn.addEventListener('pointerup', releaseShutter);
    btn.addEventListener('pointerleave', releaseShutter);
    btn.addEventListener('pointercancel', releaseShutter);
  }
  bindShutter(document.getElementById('btn-shutter-red'), true);
  bindShutter(document.getElementById('btn-shutter-brass'), false);

  // Swipe-to-Pop Realistic LDPE Bubble Wrap
  var bubbleGrid = document.getElementById('bubble-grid');
  var bubbleDragging = false;

  function popBubbleEl(b) {
    if (!b || b.classList.contains('popped')) return;
    b.classList.add('popped');
    var ring = document.createElement('span');
    ring.className = 'pop-burst';
    b.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 280);

    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      var base = 220 + Math.random() * 190;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(base, now);
      o.frequency.exponentialRampToValueAtTime(base * 3.1, now + 0.018);
      g.gain.setValueAtTime(0.38, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.028);
      playNoiseBurst(ctx, now + 0.004, 2400 + Math.random() * 600, 1.5, 0.016, 0.24);
    }
    bumpCounter('medium');
    if (!bubbleGrid.querySelector('.real-bubble:not(.popped)')) {
      setTimeout(buildBubbles, 650);
    }
  }

  function buildBubbles() {
    bubbleGrid.innerHTML = '';
    for (var i = 0; i < 18; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'real-bubble';
      b.setAttribute('aria-label', '气泡');
      bubbleGrid.appendChild(b);
    }
  }
  bubbleGrid.addEventListener('pointerdown', function (e) {
    var b = e.target.closest ? e.target.closest('.real-bubble') : null;
    if (!b) return;
    e.preventDefault();
    bubbleDragging = true;
    popBubbleEl(b);
  });
  bubbleGrid.addEventListener('pointermove', function (e) {
    if (!bubbleDragging) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var b = el && el.closest ? el.closest('.real-bubble') : null;
    if (b) popBubbleEl(b);
  });
  window.addEventListener('pointerup', function () { bubbleDragging = false; });
  document.getElementById('btn-refill-bubbles').addEventListener('click', buildBubbles);
  buildBubbles();

  // =========================================================
  // 3. 3D HEIGHTFIELD ZEN SAND (VELOCITY AUDIO + SWEEP RESET)
  // =========================================================
  var sandCanvas = document.getElementById('sand-canvas');
  var sandCtx = sandCanvas.getContext('2d');
  var sandSweeper = document.getElementById('sand-sweeper');
  var sandInit = false;
  var sw = 0, sh = 0;
  var heightMap = null, grainMap = null, imgData = null;
  var rakeMode = '5', raking = false, lastPt = null, stones = [];
  var sandSrc = null, sandFilter = null, sandGain = null;
  var sandSpeedDecayTimer = null;

  function resetHeightField() {
    for (var y = 0; y < sh; y++) {
      var wave = Math.sin(y * 0.42) * 0.22;
      for (var x = 0; x < sw; x++) {
        var idx = y * sw + x;
        heightMap[idx] = wave + (grainMap[idx] - 0.5) * 0.25;
      }
    }
    renderHeightFieldRegion(0, 0, sw - 1, sh - 1);
  }

  function renderHeightFieldRegion(x0, y0, x1, y1) {
    var minX = Math.max(1, Math.floor(x0));
    var minY = Math.max(1, Math.floor(y0));
    var maxX = Math.min(sw - 2, Math.ceil(x1));
    var maxY = Math.min(sh - 2, Math.ceil(y1));
    var d = imgData.data;
    var baseR = 224, baseG = 214, baseB = 196;
    var lx = -0.62, ly = -0.68, lz = 0.39;

    for (var y = minY; y <= maxY; y++) {
      var row = y * sw;
      for (var x = minX; x <= maxX; x++) {
        var idx = row + x;
        var dx = (heightMap[idx + 1] - heightMap[idx - 1]) * 1.5;
        var dy = (heightMap[idx + sw] - heightMap[idx - sw]) * 1.5;
        var invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        var dot = (-dx * invLen) * lx + (-dy * invLen) * ly + invLen * lz;
        var shade = 0.74 + Math.max(-0.42, Math.min(0.46, dot)) * 0.64;
        var grain = (grainMap[idx] - 0.5) * 18;
        var p = idx * 4;
        d[p] = Math.max(0, Math.min(255, baseR * shade + grain));
        d[p + 1] = Math.max(0, Math.min(255, baseG * shade + grain * 0.95));
        d[p + 2] = Math.max(0, Math.min(255, baseB * shade + grain * 0.85));
        d[p + 3] = 255;
      }
    }
    sandCtx.putImageData(imgData, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
    drawAllStones();
  }

  function drawAllStones() {
    stones.forEach(function (s) {
      sandCtx.save();
      sandCtx.translate(s.x, s.y);
      sandCtx.rotate(s.rot);

      // Grounded directional shadow
      sandCtx.beginPath();
      sandCtx.ellipse(5, 6, s.r * 1.08, s.r * 0.82, 0, 0, Math.PI * 2);
      sandCtx.fillStyle = 'rgba(42, 34, 24, 0.42)';
      sandCtx.fill();

      // Organic faceted granite contour
      sandCtx.beginPath();
      var pts = 9;
      for (var i = 0; i <= pts; i++) {
        var a = (i / pts) * Math.PI * 2;
        var radX = s.r * (0.9 + 0.14 * Math.sin(a * 3 + s.seed));
        var radY = s.r * 0.76 * (0.92 + 0.12 * Math.cos(a * 2 + s.seed));
        var px = Math.cos(a) * radX;
        var py = Math.sin(a) * radY;
        if (i === 0) sandCtx.moveTo(px, py); else sandCtx.lineTo(px, py);
      }
      sandCtx.closePath();
      var grad = sandCtx.createRadialGradient(-s.r * 0.3, -s.r * 0.32, s.r * 0.08, 0, 0, s.r * 1.15);
      grad.addColorStop(0, '#938e84');
      grad.addColorStop(0.52, '#5c5851');
      grad.addColorStop(1, '#2f2d2a');
      sandCtx.fillStyle = grad;
      sandCtx.fill();

      // Moss cushion on sunlit side
      sandCtx.beginPath();
      sandCtx.ellipse(-s.r * 0.22, -s.r * 0.16, s.r * 0.34, s.r * 0.2, 0.3, 0, Math.PI * 2);
      sandCtx.fillStyle = 'rgba(92, 118, 70, 0.5)';
      sandCtx.fill();
      sandCtx.restore();
    });
  }

  function carveStoneRipples(cx, cy, r) {
    var maxR = r + 32;
    var minX = Math.max(2, Math.floor(cx - maxR));
    var maxX = Math.min(sw - 3, Math.ceil(cx + maxR));
    var minY = Math.max(2, Math.floor(cy - maxR));
    var maxY = Math.min(sh - 3, Math.ceil(cy + maxR));
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) * 1.32);
        if (dist > r * 0.85 && dist < maxR) {
          var fade = 1 - (dist - r * 0.85) / (maxR - r * 0.85);
          heightMap[y * sw + x] = Math.sin((dist - r) * 0.74) * 1.5 * fade;
        }
      }
    }
    renderHeightFieldRegion(minX - 2, minY - 2, maxX + 2, maxY + 2);
  }

  function stampRakeSegment(p1, p2) {
    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return 0;
    var nx = -dy / dist;
    var ny = dx / dist;
    var tines = rakeMode === '3' ? 3 : 5;
    var spacing = rakeMode === '3' ? 12 : 7.5;
    var radius = rakeMode === '3' ? 5.5 : 3.6;
    var half = ((tines - 1) * spacing) / 2;
    var steps = Math.ceil(dist / 2);
    var bMinX = sw, bMinY = sh, bMaxX = 0, bMaxY = 0;

    for (var s = 0; s <= steps; s++) {
      var t = s / steps;
      var cx = p1.x + dx * t;
      var cy = p1.y + dy * t;
      for (var i = 0; i < tines; i++) {
        var off = i * spacing - half;
        var tx = cx + nx * off;
        var ty = cy + ny * off;
        var radInt = Math.ceil(radius + 2);
        var xStart = Math.max(2, Math.floor(tx - radInt));
        var xEnd = Math.min(sw - 3, Math.ceil(tx + radInt));
        var yStart = Math.max(2, Math.floor(ty - radInt));
        var yEnd = Math.min(sh - 3, Math.ceil(ty + radInt));
        if (xStart < bMinX) bMinX = xStart;
        if (yStart < bMinY) bMinY = yStart;
        if (xEnd > bMaxX) bMaxX = xEnd;
        if (yEnd > bMaxY) bMaxY = yEnd;

        for (var y = yStart; y <= yEnd; y++) {
          var row = y * sw;
          for (var x = xStart; x <= xEnd; x++) {
            var d = Math.sqrt((x - tx) * (x - tx) + (y - ty) * (y - ty));
            if (d < radius + 1.8) {
              var u = d / radius;
              var target = u < 0.72
                ? -1.68 * Math.cos(u * Math.PI * 0.69)
                : 0.98 * Math.sin(((u - 0.72) / 0.55) * Math.PI);
              var idx = row + x;
              heightMap[idx] = heightMap[idx] * 0.42 + target * 0.58;
            }
          }
        }
      }
    }
    renderHeightFieldRegion(bMinX - 2, bMinY - 2, bMaxX + 2, bMaxY + 2);
    return dist;
  }

  // Velocity-reactive granular sand rustle (silent when finger stops!)
  function updateSandVelocityAudio(speed) {
    var ctx = ensureAudio();
    if (!ctx) return;
    if (!sandSrc) {
      sandSrc = ctx.createBufferSource();
      sandSrc.buffer = noiseBuffer;
      sandSrc.loop = true;
      sandFilter = ctx.createBiquadFilter();
      sandFilter.type = 'bandpass';
      sandFilter.frequency.value = 2400;
      sandFilter.Q.value = 1.1;
      sandGain = ctx.createGain();
      sandGain.gain.value = 0.0001;
      sandSrc.connect(sandFilter).connect(sandGain).connect(masterOut);
      sandSrc.start();
    }
    var norm = Math.min(1, speed / 18);
    sandGain.gain.setTargetAtTime(0.0001 + norm * 0.095, ctx.currentTime, 0.025);
    sandFilter.frequency.setTargetAtTime(1900 + norm * 1700, ctx.currentTime, 0.03);

    if (sandSpeedDecayTimer) clearTimeout(sandSpeedDecayTimer);
    sandSpeedDecayTimer = setTimeout(function () {
      if (sandGain && audioCtx) sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.035);
    }, 55);
  }

  function initSand3D() {
    if (sandInit) return;
    sw = sandCanvas.offsetWidth;
    sh = sandCanvas.offsetHeight;
    if (!sw || !sh) return;
    sandCanvas.width = sw;
    sandCanvas.height = sh;
    heightMap = new Float32Array(sw * sh);
    grainMap = new Float32Array(sw * sh);
    for (var i = 0; i < sw * sh; i++) grainMap[i] = Math.random();
    imgData = sandCtx.createImageData(sw, sh);
    stones = [
      { x: sw * 0.32, y: sh * 0.44, r: 21, rot: -0.2, seed: 1.2 },
      { x: sw * 0.68, y: sh * 0.62, r: 16, rot: 0.35, seed: 3.4 }
    ];
    sandInit = true;
    resetHeightField();
    stones.forEach(function (s) { carveStoneRipples(s.x, s.y, s.r); });
  }

  function sandPt(e) {
    var r = sandCanvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (sw / r.width), y: (e.clientY - r.top) * (sh / r.height) };
  }

  sandCanvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var pt = sandPt(e);
    if (rakeMode === 'stone') {
      var s = { x: pt.x, y: pt.y, r: 15 + Math.random() * 11, rot: (Math.random() - 0.5) * 0.8, seed: Math.random() * 6 };
      stones.push(s);
      carveStoneRipples(s.x, s.y, s.r);
      playKeyDown('pebble', true);
      bumpCounter('medium');
      return;
    }
    raking = true;
    lastPt = pt;
    if (sandCanvas.setPointerCapture) sandCanvas.setPointerCapture(e.pointerId);
    bumpCounter('light');
  });
  sandCanvas.addEventListener('pointermove', function (e) {
    if (!raking || !lastPt) return;
    var pt = sandPt(e);
    var dist = stampRakeSegment(lastPt, pt);
    if (dist > 0) updateSandVelocityAudio(dist);
    lastPt = pt;
  });
  function endRake() {
    raking = false; lastPt = null;
    if (sandGain && audioCtx) sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.035);
  }
  sandCanvas.addEventListener('pointerup', endRake);
  sandCanvas.addEventListener('pointercancel', endRake);

  Array.prototype.forEach.call(document.querySelectorAll('.rake-btn'), function (btn) {
    btn.addEventListener('click', function () {
      rakeMode = btn.getAttribute('data-rake');
      Array.prototype.forEach.call(document.querySelectorAll('.rake-btn'), function (b) { b.classList.toggle('active', b === btn); });
      triggerHaptic('light');
    });
  });

  // Animated Wooden Board Sweep Reset
  var sweeping = false;
  document.getElementById('btn-smooth-sand').addEventListener('click', function () {
    if (sweeping || !sandInit) return;
    sweeping = true;
    stones = [];
    triggerHaptic('medium');
    var ctx = ensureAudio();
    if (ctx) playNoiseBurst(ctx, ctx.currentTime, 1500, 0.7, 0.45, 0.14);

    var sweepX = 0;
    sandSweeper.style.opacity = '1';
    function stepSweep() {
      var prevX = sweepX;
      sweepX = Math.min(sw, sweepX + Math.max(8, Math.ceil(sw / 22)));
      for (var y = 0; y < sh; y++) {
        var wave = Math.sin(y * 0.42) * 0.22;
        for (var x = prevX; x < sweepX; x++) {
          var idx = y * sw + x;
          heightMap[idx] = wave + (grainMap[idx] - 0.5) * 0.25;
        }
      }
      renderHeightFieldRegion(Math.max(1, prevX - 2), 1, Math.min(sw - 2, sweepX + 2), sh - 2);
      sandSweeper.style.left = ((sweepX / sw) * 100) + '%';
      if (sweepX < sw) {
        requestAnimationFrame(stepSweep);
      } else {
        sandSweeper.style.opacity = '0';
        sandSweeper.style.left = '-24px';
        sweeping = false;
      }
    }
    requestAnimationFrame(stepSweep);
  });

  // =========================================================
  // 4. HANDPAN (FELT SLAP + SHIMMER) & KALIMBA (THUMB GLISSANDO)
  // =========================================================
  var scales = {
    major: [
      { name: 'D3', freq: 146.83 }, { name: 'A3', freq: 220.0 }, { name: 'B3', freq: 246.94 },
      { name: 'D4', freq: 293.66 }, { name: 'E4', freq: 329.63 }, { name: 'F#4', freq: 369.99 },
      { name: 'A4', freq: 440.0 }, { name: 'B4', freq: 493.88 }, { name: 'D5', freq: 587.33 }
    ],
    sakura: [
      { name: 'D3', freq: 146.83 }, { name: 'A3', freq: 220.0 }, { name: 'Bb3', freq: 233.08 },
      { name: 'D4', freq: 293.66 }, { name: 'E4', freq: 329.63 }, { name: 'F4', freq: 349.23 },
      { name: 'A4', freq: 440.0 }, { name: 'Bb4', freq: 466.16 }, { name: 'D5', freq: 587.33 }
    ],
    deep: [
      { name: 'C3', freq: 130.81 }, { name: 'G3', freq: 196.0 }, { name: 'Bb3', freq: 233.08 },
      { name: 'C4', freq: 261.63 }, { name: 'D4', freq: 293.66 }, { name: 'Eb4', freq: 311.13 },
      { name: 'G4', freq: 392.0 }, { name: 'Bb4', freq: 466.16 }, { name: 'C5', freq: 523.25 }
    ]
  };
  var currentInst = 'handpan', currentScale = 'major';

  function playHandpanNote(freq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    // Soft fingertip skin slap transient
    playNoiseBurst(ctx, now, 320, 1.4, 0.018, 0.22);

    var out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.38, now + 0.016);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 2.7);
    out.connect(masterOut); out.connect(echoSend);

    // Steel pan harmonic partials with natural slight detuned shimmer
    [[1, 0.65, 2.6], [1.003, 0.18, 2.2], [2.0, 0.24, 1.4], [2.995, 0.09, 0.9]].forEach(function (cfg) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq * cfg[0], now);
      g.gain.setValueAtTime(cfg[1], now); g.gain.exponentialRampToValueAtTime(0.0005, now + cfg[2]);
      o.connect(g).connect(out); o.start(now); o.stop(now + cfg[2] + 0.05);
    });
  }

  function playKalimbaNote(freq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var f = freq * 2;
    // Crisp thumbnail metallic pluck transient
    playNoiseBurst(ctx, now, 4400, 2.4, 0.01, 0.14);

    var out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.36, now + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 1.7);
    out.connect(masterOut); out.connect(echoSend);

    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(f, now);
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2.86, now);
    var g2 = ctx.createGain(); g2.gain.setValueAtTime(0.15, now); g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    // Warm walnut box resonance sub-harmonic
    var oBox = ctx.createOscillator(); oBox.type = 'sine'; oBox.frequency.setValueAtTime(f * 0.5, now);
    var gBox = ctx.createGain(); gBox.gain.setValueAtTime(0.09, now); gBox.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);

    o1.connect(out); o2.connect(g2).connect(out); oBox.connect(gBox).connect(out);
    o1.start(now); o2.start(now); oBox.start(now);
    o1.stop(now + 1.75); o2.stop(now + 0.15); oBox.stop(now + 0.32);
  }

  var rippleCanvas = document.getElementById('melody-ripple-canvas');
  var rippleCtx = rippleCanvas.getContext('2d');
  var ripples = [];

  function resizeRippleCanvas() {
    var r = rippleCanvas.getBoundingClientRect();
    if (r.width === 0) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    rippleCanvas.width = Math.floor(r.width * dpr);
    rippleCanvas.height = Math.floor(r.height * dpr);
    rippleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function spawnRipple(cx, cy) {
    var r = rippleCanvas.getBoundingClientRect();
    ripples.push({ x: cx ? cx - r.left : r.width / 2, y: cy ? cy - r.top : r.height / 2, rad: 16, alpha: 0.45 });
  }

  var handpanRing = document.getElementById('handpan-ring');
  var kalimbaTinesEl = document.getElementById('kalimba-tines');

  function buildMelody() {
    var notes = scales[currentScale];
    document.querySelector('#view-handpan [data-note-idx="0"] .note-label').textContent = notes[0].name;
    handpanRing.innerHTML = '';
    for (var i = 1; i <= 8; i++) {
      var angle = ((i - 1) / 8) * Math.PI * 2 - Math.PI / 2;
      var pad = document.createElement('button');
      pad.type = 'button';
      pad.setAttribute('data-note-idx', String(i));
      pad.className = 'tone-field ring-pad';
      pad.style.left = (50 + Math.cos(angle) * 35.5) + '%';
      pad.style.top = (50 + Math.sin(angle) * 35.5) + '%';
      pad.innerHTML = '<span class="note-label">' + notes[i].name + '</span>';
      handpanRing.appendChild(pad);
    }
    var order = [7, 5, 3, 1, 0, 2, 4, 6, 8];
    kalimbaTinesEl.innerHTML = '';
    order.forEach(function (nIdx, pos) {
      var dist = Math.abs(pos - 4);
      var tine = document.createElement('button');
      tine.type = 'button';
      tine.setAttribute('data-note-idx', String(nIdx));
      tine.className = 'spring-tine';
      tine.style.height = (172 - dist * 14) + 'px';
      tine.textContent = notes[nIdx].name;
      kalimbaTinesEl.appendChild(tine);
    });
  }

  var kalimbaSliding = false, lastTineEl = null;
  function pluckPad(pad, cx, cy) {
    if (!pad) return;
    var idx = Number(pad.getAttribute('data-note-idx'));
    var note = scales[currentScale][idx];
    if (!note) return;
    bumpCounter('light');
    if (currentInst === 'handpan') {
      playHandpanNote(note.freq);
      pad.classList.add('hit');
      setTimeout(function () { pad.classList.remove('hit'); }, 150);
    } else {
      playKalimbaNote(note.freq);
      pad.classList.remove('vibrating');
      void pad.offsetWidth;
      pad.classList.add('vibrating');
    }
    spawnRipple(cx, cy);
  }

  document.getElementById('panel-melody').addEventListener('pointerdown', function (e) {
    var pad = e.target.closest ? e.target.closest('[data-note-idx]') : null;
    if (!pad) return;
    e.preventDefault();
    if (currentInst === 'kalimba') { kalimbaSliding = true; lastTineEl = pad; }
    pluckPad(pad, e.clientX, e.clientY);
  });
  kalimbaTinesEl.addEventListener('pointermove', function (e) {
    if (!kalimbaSliding) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var tine = el && el.closest ? el.closest('.spring-tine') : null;
    if (tine && tine !== lastTineEl) {
      lastTineEl = tine;
      pluckPad(tine, e.clientX, e.clientY);
    }
  });
  window.addEventListener('pointerup', function () { kalimbaSliding = false; lastTineEl = null; });

  Array.prototype.forEach.call(document.querySelectorAll('.inst-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentInst = btn.getAttribute('data-inst');
      Array.prototype.forEach.call(document.querySelectorAll('.inst-btn'), function (b) { b.classList.toggle('active', b === btn); });
      document.getElementById('view-handpan').classList.toggle('active', currentInst === 'handpan');
      document.getElementById('view-kalimba').classList.toggle('active', currentInst === 'kalimba');
      triggerHaptic('light');
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.scale-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentScale = btn.getAttribute('data-scale');
      Array.prototype.forEach.call(document.querySelectorAll('.scale-btn'), function (b) { b.classList.toggle('active', b === btn); });
      buildMelody(); triggerHaptic('light');
    });
  });
  buildMelody();

  // =========================================================
  // 5. PRECISION LOOKAHEAD SEQUENCER + METALLIC 808 HAT + SWING
  // =========================================================
  var tracks = [
    { id: 'chord', name: 'CHORD', lit: '#f59e0b', glow: 'rgba(245,158,11,0.55)' },
    { id: 'hat', name: 'HI-HAT', lit: '#38bdf8', glow: 'rgba(56,189,248,0.5)' },
    { id: 'snare', name: 'SNARE', lit: '#ef4444', glow: 'rgba(239,68,68,0.55)' },
    { id: 'kick', name: 'KICK', lit: '#22c55e', glow: 'rgba(34,197,94,0.5)' }
  ];
  var presets = {
    lofi: { name: 'LO-FI CAFE', bpm: 86, grid: [[1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0],[1,0,1,0,1,0,1,0,1,0,1,1,1,0,1,0],[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1],[1,0,0,0,0,0,0,1,1,0,1,0,0,0,0,0]] },
    citypop: { name: 'CITYPOP 84', bpm: 112, grid: [[1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,0],[1,1,1,0,1,1,1,0,1,1,1,0,1,1,1,1],[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0],[1,0,0,0,0,0,1,0,1,0,0,0,0,0,1,0]] },
    rain: { name: 'MIDNIGHT', bpm: 78, grid: [[1,0,0,0,0,0,0,0,1,0,0,0,0,0,1,0],[0,0,1,0,0,0,1,0,0,0,1,0,0,1,0,0],[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0],[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0]] }
  };

  function cloneGrid(g) { return g.map(function (r) { return r.slice(); }); }
  var seqGrid = cloneGrid(presets.lofi.grid);
  var seqPlaying = false, seqStep = 0, seqBpm = 86;
  var nextNoteTime = 0, schedulerTimer = null;
  var chordVoicings = [[261.63,329.63,392,493.88],[220,261.63,329.63,392],[174.61,220,261.63,329.63],[196,246.94,293.66,392]];

  function playDrumAt(id, step, when) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var t = when || ctx.currentTime;
    if (id === 'kick') {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(148, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.68, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(masterOut); o.start(t); o.stop(t + 0.26);
      playNoiseBurst(ctx, t, 1800, 1.5, 0.009, 0.14);
    } else if (id === 'snare') {
      playNoiseBurst(ctx, t, 1950, 1.1, 0.14, 0.34, 'bandpass');
      var b = ctx.createOscillator(), bg = ctx.createGain();
      b.type = 'triangle'; b.frequency.setValueAtTime(205, t); b.frequency.exponentialRampToValueAtTime(115, t + 0.06);
      bg.gain.setValueAtTime(0.24, t); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      b.connect(bg).connect(masterOut); b.start(t); b.stop(t + 0.09);
    } else if (id === 'hat') {
      // Authentic metallic TR-808 style hi-hat (inharmonic square partials + highpass)
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
      var hg = ctx.createGain(); hg.gain.setValueAtTime(0.11, t); hg.gain.exponentialRampToValueAtTime(0.0008, t + 0.05);
      hp.connect(hg).connect(masterOut);
      [263, 400, 421, 474, 587, 845].forEach(function (fr) {
        var so = ctx.createOscillator(); so.type = 'square'; so.frequency.setValueAtTime(fr * 1.4, t);
        so.connect(hp); so.start(t); so.stop(t + 0.055);
      });
    } else if (id === 'chord') {
      var v = chordVoicings[Math.floor(step / 4) % 4];
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t); cg.gain.linearRampToValueAtTime(0.15, t + 0.015); cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1650;
      cg.connect(lp).connect(masterOut); lp.connect(echoSend);
      v.forEach(function (fr) {
        var osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(fr, t);
        osc.connect(cg); osc.start(t); osc.stop(t + 0.76);
      });
    }
  }

  var stepLedsEl = document.getElementById('step-leds');
  var seqTracksEl = document.getElementById('seq-tracks');
  var padMatrixEls = [];

  function renderSeq() {
    stepLedsEl.innerHTML = '';
    for (var s = 0; s < 16; s++) {
      var led = document.createElement('div');
      led.className = 'step-led';
      led.setAttribute('data-led', String(s));
      stepLedsEl.appendChild(led);
    }
    seqTracksEl.innerHTML = '';
    padMatrixEls = [];
    tracks.forEach(function (tr, r) {
      padMatrixEls[r] = [];
      var row = document.createElement('div'); row.className = 'seq-row';
      var lbl = document.createElement('span'); lbl.className = 'track-label'; lbl.textContent = tr.name;
      var grid = document.createElement('div'); grid.className = 'step-grid';

      for (var c = 0; c < 16; c++) {
        (function (rIdx, cIdx) {
          var pad = document.createElement('button');
          pad.type = 'button'; pad.className = 'silicone-pad';
          var on = seqGrid[rIdx][cIdx] === 1;
          var beatHead = cIdx % 4 === 0;
          pad.style.background = on ? tr.lit : beatHead ? '#d7d4cc' : '#c9c5bc';
          pad.style.boxShadow = on ? '0 2px 0 rgba(0,0,0,0.3), 0 0 10px ' + tr.glow : '';
          pad.addEventListener('pointerdown', function (e) {
            e.preventDefault();
            seqGrid[rIdx][cIdx] = seqGrid[rIdx][cIdx] ? 0 : 1;
            var isOn = seqGrid[rIdx][cIdx] === 1;
            pad.style.background = isOn ? tr.lit : beatHead ? '#d7d4cc' : '#c9c5bc';
            pad.style.boxShadow = isOn ? '0 2px 0 rgba(0,0,0,0.3), 0 0 10px ' + tr.glow : '';
            bumpCounter('light');
            if (isOn) playDrumAt(tr.id, cIdx);
          });
          padMatrixEls[rIdx][cIdx] = pad;
          grid.appendChild(pad);
        })(r, c);
      }
      row.appendChild(lbl); row.appendChild(grid);
      seqTracksEl.appendChild(row);
    });
  }

  function scheduleSeq() {
    var ctx = ensureAudio();
    if (!ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.1) {
      var stepToPlay = seqStep;
      var stepDur = 60 / seqBpm / 4;
      // Subtle Lo-fi swing on odd 16th steps
      var swingOffset = (stepToPlay % 2 === 1) ? stepDur * 0.14 : 0;
      var fireTime = nextNoteTime + swingOffset;

      tracks.forEach(function (tr, r) {
        if (seqGrid[r][stepToPlay] === 1) playDrumAt(tr.id, stepToPlay, fireTime);
      });

      (function (s, delayMs) {
        setTimeout(function () {
          if (!seqPlaying) return;
          Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) {
            el.classList.toggle('cur', Number(el.getAttribute('data-led')) === s);
          });
          tracks.forEach(function (tr, r) {
            var p = padMatrixEls[r] && padMatrixEls[r][s];
            if (p && seqGrid[r][s] === 1) {
              p.classList.add('pulse');
              setTimeout(function () { p.classList.remove('pulse'); }, 110);
            }
          });
        }, Math.max(0, delayMs));
      })(stepToPlay, (fireTime - ctx.currentTime) * 1000);

      nextNoteTime += stepDur;
      seqStep = (seqStep + 1) % 16;
    }
  }

  function startSeq() {
    var ctx = ensureAudio();
    if (!ctx) return;
    if (schedulerTimer) clearInterval(schedulerTimer);
    seqPlaying = true;
    seqStep = 0;
    nextNoteTime = ctx.currentTime + 0.03;
    document.getElementById('btn-seq-play').textContent = '■ 停止';
    schedulerTimer = setInterval(scheduleSeq, 25);
  }
  function stopSeq() {
    if (schedulerTimer) clearInterval(schedulerTimer);
    schedulerTimer = null; seqPlaying = false; seqStep = 0;
    document.getElementById('btn-seq-play').textContent = '▶ 播放';
    Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) { el.classList.remove('cur'); });
  }

  document.getElementById('btn-seq-play').addEventListener('click', function () { triggerHaptic('medium'); if (seqPlaying) stopSeq(); else startSeq(); });
  document.getElementById('btn-seq-clear').addEventListener('click', function () { seqGrid = tracks.map(function () { return [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]; }); renderSeq(); });
  document.getElementById('btn-seq-random').addEventListener('click', function () {
    seqGrid = [
      Array.apply(null, Array(16)).map(function (_, i) { return (i % 4 === 0 || Math.random() < 0.16) ? 1 : 0; }),
      Array.apply(null, Array(16)).map(function () { return Math.random() < 0.55 ? 1 : 0; }),
      Array.apply(null, Array(16)).map(function (_, i) { return (i === 4 || i === 12 || Math.random() < 0.08) ? 1 : 0; }),
      Array.apply(null, Array(16)).map(function (_, i) { return (i === 0 || Math.random() < 0.22) ? 1 : 0; })
    ];
    document.getElementById('seq-preset-name').textContent = 'RANDOM JAM';
    renderSeq();
    if (!seqPlaying) startSeq();
  });
  var bpmSlider = document.getElementById('seq-bpm');
  var bpmValEl = document.getElementById('seq-bpm-val');
  bpmSlider.addEventListener('input', function (e) { seqBpm = Number(e.target.value); bpmValEl.textContent = seqBpm + ' BPM'; });
  Array.prototype.forEach.call(document.querySelectorAll('.preset-beat'), function (btn) {
    btn.addEventListener('click', function () {
      var p = presets[btn.getAttribute('data-preset')];
      Array.prototype.forEach.call(document.querySelectorAll('.preset-beat'), function (b) { b.classList.toggle('active', b === btn); });
      seqGrid = cloneGrid(p.grid); seqBpm = p.bpm; bpmSlider.value = String(seqBpm);
      bpmValEl.textContent = seqBpm + ' BPM'; document.getElementById('seq-preset-name').textContent = p.name;
      renderSeq(); startSeq();
    });
  });
  renderSeq();

  // =========================================================
  // 6. COUPLED GLASS CHIME · SINGING BOWL (HOLD RUB) · CAMPHOR FISH
  // =========================================================
  var chimeEl = document.getElementById('chime-pendulum');
  var chimeLowerEl = document.getElementById('chime-lower');
  var chimeFreqs = [1318.51, 1567.98, 1760.0, 2093.0, 2349.32];
  var bellAngle = 0, bellVel = 0, stripAngle = 0, stripVel = 0;
  var breezeInt = null;

  function ringGlassChime(dir) {
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      // Glass clapper tick + inharmonic glass bell partials (1.0, 2.756, 5.4)
      var base = chimeFreqs[Math.floor(Math.random() * chimeFreqs.length)];
      playNoiseBurst(ctx, now, 5200, 3.0, 0.008, 0.08);
      [[1, 0.14, 2.1], [2.756, 0.055, 0.9], [5.4, 0.02, 0.45]].forEach(function (m) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(base * m[0], now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(m[1], now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0005, now + m[2]);
        o.connect(g).connect(masterOut); g.connect(echoSend);
        o.start(now); o.stop(now + m[2] + 0.05);
      });
    }
    var sign = dir || (Math.random() > 0.5 ? 1 : -1);
    bellVel += sign * (1.5 + Math.random() * 0.8);
    stripVel += sign * (2.6 + Math.random() * 1.2);
  }

  chimeEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    ringGlassChime();
    bumpCounter('light');
  });
  var btnBreeze = document.getElementById('btn-auto-breeze');
  btnBreeze.addEventListener('click', function () {
    if (breezeInt) { clearInterval(breezeInt); breezeInt = null; btnBreeze.textContent = '微风：关'; }
    else { ringGlassChime(1); breezeInt = setInterval(function () { ringGlassChime(); }, 2500); btnBreeze.textContent = '微风：开'; }
  });

  // Singing Bowl with Physical Mallet + Dual-Detuned Beating + Long-Press Rub Sustain
  var btnBowl = document.getElementById('btn-singing-bowl');
  var bowlAura = document.getElementById('bowl-aura');
  var bowlMallet = document.getElementById('bowl-mallet');
  var rubOscs = null, rubGain = null, rubTimer = null;

  function strikeBowl() {
    bowlMallet.classList.add('striking');
    btnBowl.classList.add('struck');
    setTimeout(function () {
      bowlMallet.classList.remove('striking');
      btnBowl.classList.remove('struck');
    }, 110);

    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      // Suede mallet thump
      playNoiseBurst(ctx, now, 280, 1.5, 0.025, 0.16);
      // Dual-detuned Tibetan singing bowl harmonics (authentic slow acoustic beating)
      [[216, 0.22, 4.8], [217.6, 0.16, 4.4], [432, 0.12, 3.6], [434.2, 0.09, 3.2], [595.5, 0.05, 2.2]].forEach(function (cfg) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(cfg[0], now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(cfg[1], now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0006, now + cfg[2]);
        o.connect(g).connect(masterOut); g.connect(echoSend);
        o.start(now); o.stop(now + cfg[2] + 0.1);
      });
    }
    if (bowlAura.animate) {
      bowlAura.animate(
        [{ opacity: 0.85, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.6)' }],
        { duration: 1650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  }

  function startBowlRub() {
    var ctx = ensureAudio();
    if (!ctx || rubOscs) return;
    var now = ctx.currentTime;
    rubGain = ctx.createGain();
    rubGain.gain.setValueAtTime(0.001, now);
    rubGain.gain.linearRampToValueAtTime(0.18, now + 0.9);
    rubGain.connect(masterOut); rubGain.connect(echoSend);
    rubOscs = [432, 434.5, 648].map(function (fr) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(fr, now);
      o.connect(rubGain); o.start(now); return o;
    });
  }
  function stopBowlRub() {
    if (rubTimer) { clearTimeout(rubTimer); rubTimer = null; }
    if (rubGain && audioCtx) {
      var now = audioCtx.currentTime;
      rubGain.gain.cancelScheduledValues(now);
      rubGain.gain.setTargetAtTime(0.0001, now, 0.35);
      var oldOscs = rubOscs;
      setTimeout(function () { if (oldOscs) oldOscs.forEach(function (o) { try { o.stop(); } catch (e) {} }); }, 1400);
      rubOscs = null; rubGain = null;
    }
  }

  btnBowl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    strikeBowl();
    bumpCounter('medium');
    rubTimer = setTimeout(startBowlRub, 260);
  });
  window.addEventListener('pointerup', stopBowlRub);
  window.addEventListener('pointercancel', stopBowlRub);

  // Camphor Wooden Fish with Striker Mallet + Dual Hollow Cavity Resonance
  var meritCount = 0, meritWord = '心静 +1';
  var meritEl = document.getElementById('merit-count');
  var fishStage = document.getElementById('fish-stage');
  var fishBtn = document.getElementById('btn-wooden-fish');
  var fishMallet = document.getElementById('fish-mallet');

  fishBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    fishMallet.classList.add('striking');
    fishBtn.classList.add('struck');
    setTimeout(function () {
      fishMallet.classList.remove('striking');
      fishBtn.classList.remove('struck');
    }, 95);

    bumpCounter('medium');
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      // 1) Crisp hardwood mallet tap
      playNoiseBurst(ctx, now, 1350, 3.2, 0.012, 0.32);
      // 2) Hollow camphor wood chamber resonance (dual-mode woody knock)
      [[435, 0.42, 0.11], [1160, 0.18, 0.048]].forEach(function (cfg) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(cfg[0] * (0.98 + Math.random() * 0.04), now);
        o.frequency.exponentialRampToValueAtTime(cfg[0] * 0.68, now + cfg[2]);
        g.gain.setValueAtTime(cfg[1], now);
        g.gain.exponentialRampToValueAtTime(0.001, now + cfg[2]);
        o.connect(g).connect(masterOut); o.start(now); o.stop(now + cfg[2] + 0.02);
      });
    }

    meritCount += 1;
    meritEl.textContent = String(meritCount);
    var sp = document.createElement('span');
    sp.className = 'float-word';
    sp.textContent = meritWord;
    fishStage.appendChild(sp);
    setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 940);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.word-btn'), function (btn) {
    btn.addEventListener('click', function () {
      meritWord = btn.getAttribute('data-word');
      Array.prototype.forEach.call(document.querySelectorAll('.word-btn'), function (b) { b.classList.toggle('active', b === btn); });
      triggerHaptic('light');
    });
  });

  // =========================================================
  // Unified 60fps Physics Loop (Dial + Coupled Chime + Ripples)
  // =========================================================
  function frameLoop() {
    // 1. Inertial Rotary Dial
    if (Math.abs(dialTargetDeg - dialCurrentDeg) > 0.05) {
      dialCurrentDeg += (dialTargetDeg - dialCurrentDeg) * 0.24;
      rotaryIndicator.style.transform = 'rotate(' + dialCurrentDeg.toFixed(2) + 'deg)';
    }

    // 2. 2-Segment Coupled Pendulum Wind Chime
    if (Math.abs(bellAngle) > 0.02 || Math.abs(bellVel) > 0.02 || Math.abs(stripAngle) > 0.02 || Math.abs(stripVel) > 0.02) {
      bellVel = (bellVel - 0.055 * bellAngle) * 0.955;
      bellAngle += bellVel;
      // Paper strip lags & couples to the bell's angular acceleration
      stripVel = (stripVel - 0.038 * stripAngle - 0.06 * bellVel) * 0.945;
      stripAngle += stripVel;
      chimeEl.style.transform = 'rotate(' + bellAngle.toFixed(2) + 'deg)';
      chimeLowerEl.style.transform = 'rotate(' + stripAngle.toFixed(2) + 'deg)';
    }

    // 3. Handpan / Kalimba Acoustic Ripples
    if (ripples.length > 0 && currentTab === 'melody') {
      var rect = rippleCanvas.getBoundingClientRect();
      if (rect.width > 0) {
        rippleCtx.clearRect(0, 0, rect.width, rect.height);
        ripples = ripples.filter(function (p) { return p.alpha > 0.01; });
        ripples.forEach(function (p) {
          p.rad += 2.3;
          p.alpha *= 0.96;
          rippleCtx.beginPath();
          rippleCtx.arc(p.x, p.y, p.rad, 0, Math.PI * 2);
          rippleCtx.strokeStyle = 'rgba(217, 155, 82, 0.9)';
          rippleCtx.globalAlpha = p.alpha;
          rippleCtx.lineWidth = 1.4;
          rippleCtx.stroke();
        });
        rippleCtx.globalAlpha = 1;
      }
    }

    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
})();
