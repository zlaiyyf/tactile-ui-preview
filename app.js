(function () {
  'use strict';

  // =========================================================
  // 0. Xiaohongshu Native Haptics + Web Audio Spatial Engine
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
      try {
        miniTool.vibrateShort({ type: level });
        return;
      } catch (e) {}
    }
    if (navigator.vibrate) {
      try {
        navigator.vibrate(level === 'heavy' ? 18 : level === 'medium' ? 12 : 7);
      } catch (e2) {}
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
      masterOut.gain.value = 0.85;
      masterOut.connect(audioCtx.destination);

      echoSend = audioCtx.createGain();
      echoSend.gain.value = 0.34;
      var delay = audioCtx.createDelay(1.0);
      delay.delayTime.value = 0.32;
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

      var len = audioCtx.sampleRate * 1.4;
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  btnMute.addEventListener('click', function () {
    muted = !muted;
    btnMute.textContent = muted ? '音效关' : '音效开';
    btnMute.setAttribute('aria-pressed', String(muted));
    if (muted && sandGain && audioCtx) {
      sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
    }
  });

  function playNoiseBurst(ctx, now, freq, q, dur, gainVal, filterType) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter).connect(g).connect(masterOut);
    src.start(now, Math.random() * 0.5, dur + 0.02);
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
        try {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } catch (e) {}
      }

      panels.forEach(function (p) {
        p.classList.toggle('active', p.id === 'panel-' + target);
      });

      if (target === 'sand') {
        requestAnimationFrame(initSand3D);
      } else if (target === 'melody') {
        requestAnimationFrame(resizeRippleCanvas);
      }
    });
  });

  window.addEventListener('resize', function () {
    var active = document.querySelector('.tab-item.active');
    moveTabIndicator(active);
    resizeRippleCanvas();
  });
  requestAnimationFrame(function () {
    moveTabIndicator(document.querySelector('.tab-item.active'));
  });

  // =========================================================
  // 1. CNC ALUMINUM PBT KEYBOARD
  // =========================================================
  var currentSwitch = 'mahjong';
  var currentKcTheme = 'retro';

  var switchMeta = {
    mahjong: 'CNC-12 · 麻将音 (45g)',
    pebble: 'CNC-12 · 石子音 (42g)',
    blue: 'CNC-12 · 青轴 (55g)',
    rain: 'CNC-12 · 雨滴音 (38g)'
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
    { label: 'ESC', sub: 'Q', type: 'accent' },
    { label: '01', sub: 'W', type: 'normal' },
    { label: '02', sub: 'E', type: 'normal' },
    { label: 'DEL', sub: 'R', type: 'mod' },
    { label: '03', sub: 'A', type: 'normal' },
    { label: '04', sub: 'S', type: 'normal' },
    { label: '05', sub: 'D', type: 'normal' },
    { label: 'TAB', sub: 'F', type: 'mod' },
    { label: '06', sub: 'Z', type: 'normal' },
    { label: '07', sub: 'X', type: 'normal' },
    { label: '08', sub: 'C', type: 'normal' },
    { label: 'RET', sub: 'V', type: 'accent' },
    { label: 'SPACE · 6.25U', sub: '卫星轴', type: 'space' }
  ];

  function playKeySound(type, isSpace) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var jitter = 0.94 + Math.random() * 0.12;
    var sp = isSpace ? 0.8 : 1.0;

    if (type === 'mahjong') {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160 * jitter * sp, now);
      osc.frequency.exponentialRampToValueAtTime(64 * sp, now + 0.055);
      g.gain.setValueAtTime(0.48, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g).connect(masterOut);
      osc.start(now);
      osc.stop(now + 0.08);
      playNoiseBurst(ctx, now, 700 * jitter, 2.3, 0.028, 0.28);
      playNoiseBurst(ctx, now + 0.006, 2000 * jitter, 1.4, 0.015, 0.1);
    } else if (type === 'pebble') {
      [350, 660].forEach(function (f, idx) {
        var o = ctx.createOscillator();
        var gg = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f * jitter * sp, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.54 * sp, now + 0.036);
        gg.gain.setValueAtTime(idx === 0 ? 0.35 : 0.18, now);
        gg.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
        o.connect(gg).connect(masterOut);
        o.start(now);
        o.stop(now + 0.052);
      });
      playNoiseBurst(ctx, now, 1300 * jitter, 2.8, 0.022, 0.24);
    } else if (type === 'blue') {
      playNoiseBurst(ctx, now, 3400 * jitter, 2.6, 0.018, 0.36);
      var ping = ctx.createOscillator();
      var pg = ctx.createGain();
      ping.type = 'square';
      ping.frequency.setValueAtTime(2200 * jitter, now);
      ping.frequency.exponentialRampToValueAtTime(880, now + 0.018);
      pg.gain.setValueAtTime(0.11, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
      ping.connect(pg).connect(masterOut);
      ping.start(now);
      ping.stop(now + 0.022);
      playNoiseBurst(ctx, now + 0.012, 950 * sp, 1.5, 0.025, 0.18);
    } else {
      var ro = ctx.createOscillator();
      var rg = ctx.createGain();
      ro.type = 'sine';
      ro.frequency.setValueAtTime(760 * jitter * sp, now);
      ro.frequency.exponentialRampToValueAtTime(1420 * jitter * sp, now + 0.032);
      rg.gain.setValueAtTime(0.22, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      ro.connect(rg).connect(masterOut);
      ro.start(now);
      ro.stop(now + 0.06);
      playNoiseBurst(ctx, now, 1800 * jitter, 3.0, 0.016, 0.14);
    }
  }

  var keycapGrid = document.getElementById('keycap-grid');
  var kbChassis = document.getElementById('kb-chassis');
  var kbBadge = document.getElementById('kb-badge');
  var kbLastKey = document.getElementById('kb-last-key');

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
      btn.style.background = pal.skirt;

      var dish = document.createElement('div');
      dish.className = 'pbt-dish';
      dish.style.background = pal.dish;
      dish.style.color = pal.fg;

      var spanMain = document.createElement('span');
      spanMain.className = 'k-main';
      spanMain.textContent = k.label;
      var spanSub = document.createElement('span');
      spanSub.className = 'k-sub';
      spanSub.textContent = k.sub;
      dish.appendChild(spanMain);
      dish.appendChild(spanSub);
      btn.appendChild(dish);

      function pressDown(e) {
        if (e && e.cancelable) e.preventDefault();
        if (btn.classList.contains('pressed')) return;
        btn.classList.add('pressed');
        slot.classList.add('lit');
        playKeySound(currentSwitch, isSpace);
        bumpCounter(isSpace ? 'heavy' : currentSwitch === 'rain' ? 'light' : 'medium');
        kbLastKey.textContent = '触发: ' + k.label;
      }
      function pressUp() {
        btn.classList.remove('pressed');
        slot.classList.remove('lit');
      }

      btn.addEventListener('pointerdown', pressDown);
      btn.addEventListener('pointerup', pressUp);
      btn.addEventListener('pointerleave', pressUp);
      btn.addEventListener('pointercancel', pressUp);

      slot.appendChild(btn);
      keycapGrid.appendChild(slot);
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.sw-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentSwitch = btn.getAttribute('data-switch');
      Array.prototype.forEach.call(document.querySelectorAll('.sw-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      kbBadge.textContent = switchMeta[currentSwitch];
      playKeySound(currentSwitch, false);
      triggerHaptic('light');
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.kc-theme-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentKcTheme = btn.getAttribute('data-theme');
      Array.prototype.forEach.call(document.querySelectorAll('.kc-theme-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      renderKeycaps();
      triggerHaptic('light');
    });
  });

  renderKeycaps();

  // =========================================================
  // 2. INDUSTRIAL METAL FIDGET DECK (INERTIAL DIAL + TOGGLES)
  // =========================================================
  function playToggleSnap(isOn) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    playNoiseBurst(ctx, now, isOn ? 2600 : 1950, 3.2, 0.014, 0.38);
    playNoiseBurst(ctx, now + 0.017, isOn ? 1150 : 860, 2.4, 0.022, 0.3);
  }

  var chromeToggles = Array.prototype.slice.call(document.querySelectorAll('.chrome-toggle'));
  var toggleCountLabel = document.getElementById('toggle-count-label');
  chromeToggles.forEach(function (sw) {
    sw.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var next = sw.getAttribute('data-on') !== 'true';
      sw.setAttribute('data-on', String(next));
      sw.parentElement.querySelector('.jewel-led').classList.toggle('on', next);
      var count = chromeToggles.filter(function (el) { return el.getAttribute('data-on') === 'true'; }).length;
      toggleCountLabel.textContent = count + ' / 4 ON';
      playToggleSnap(next);
      bumpCounter('heavy');
    });
  });

  // Silky Spring-Damped Inertial Rotary Encoder
  var rotaryKnob = document.getElementById('rotary-knob');
  var rotaryIndicator = document.getElementById('rotary-indicator');
  var dialStepEl = document.getElementById('dial-step');
  var dialTargetDeg = 0;
  var dialCurrentDeg = 0;
  var dialStep = 0;
  var draggingDial = false;
  var lastPtrAngle = 0;

  function ptrAngle(e) {
    var r = rotaryKnob.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * (180 / Math.PI);
  }

  rotaryKnob.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    draggingDial = true;
    if (rotaryKnob.setPointerCapture) rotaryKnob.setPointerCapture(e.pointerId);
    lastPtrAngle = ptrAngle(e);
  });

  rotaryKnob.addEventListener('pointermove', function (e) {
    if (!draggingDial) return;
    var ang = ptrAngle(e);
    var diff = ang - lastPtrAngle;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    lastPtrAngle = ang;
    dialTargetDeg += diff;

    var newStep = Math.round(dialTargetDeg / 15);
    if (newStep !== dialStep) {
      dialStep = newStep;
      var display = ((dialStep % 24) + 24) % 24;
      dialStepEl.textContent = (display < 10 ? '0' : '') + display;
      var ctx = ensureAudio();
      if (ctx) playNoiseBurst(ctx, ctx.currentTime, 2900 + Math.random() * 260, 4.2, 0.008, 0.24);
      bumpCounter('light');
    }
  });

  function releaseDial() {
    if (!draggingDial) return;
    draggingDial = false;
    // Snap cleanly to nearest 15-degree detent with silky spring
    dialTargetDeg = Math.round(dialTargetDeg / 15) * 15;
  }
  rotaryKnob.addEventListener('pointerup', releaseDial);
  rotaryKnob.addEventListener('pointercancel', releaseDial);

  // Bubble Wrap
  var bubbleGrid = document.getElementById('bubble-grid');
  function buildBubbles() {
    bubbleGrid.innerHTML = '';
    for (var i = 0; i < 18; i++) {
      (function () {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'real-bubble';
        b.setAttribute('aria-label', '气泡');
        b.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (b.classList.contains('popped')) return;
          b.classList.add('popped');
          var ctx = ensureAudio();
          if (ctx) {
            var now = ctx.currentTime;
            var base = 240 + Math.random() * 170;
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(base, now);
            osc.frequency.exponentialRampToValueAtTime(base * 2.7, now + 0.022);
            g.gain.setValueAtTime(0.34, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
            osc.connect(g).connect(masterOut);
            osc.start(now);
            osc.stop(now + 0.035);
            playNoiseBurst(ctx, now + 0.006, 2000, 1.8, 0.014, 0.18);
          }
          bumpCounter('medium');
          if (!bubbleGrid.querySelector('.real-bubble:not(.popped)')) {
            setTimeout(buildBubbles, 650);
          }
        });
        bubbleGrid.appendChild(b);
      })();
    }
  }
  document.getElementById('btn-refill-bubbles').addEventListener('click', buildBubbles);
  buildBubbles();

  // Shutters
  var expCount = 0;
  var shutterCountEl = document.getElementById('shutter-count');
  function playShutter(heavy) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    playNoiseBurst(ctx, now, heavy ? 2800 : 1700, 2.2, 0.015, 0.34);
    playNoiseBurst(ctx, now + 0.03, heavy ? 1350 : 920, 1.6, 0.03, 0.36);
  }
  document.getElementById('btn-shutter-red').addEventListener('pointerdown', function () {
    expCount += 1;
    var s = String(expCount);
    while (s.length < 3) s = '0' + s;
    shutterCountEl.textContent = s;
    playShutter(true);
    bumpCounter('heavy');
  });
  document.getElementById('btn-shutter-brass').addEventListener('pointerdown', function () {
    expCount = 0;
    shutterCountEl.textContent = '000';
    playShutter(false);
    bumpCounter('medium');
  });

  // =========================================================
  // 3. 3D HEIGHTFIELD NORMAL-LIT ZEN SAND GARDEN
  // =========================================================
  var sandCanvas = document.getElementById('sand-canvas');
  var sandCtx = sandCanvas.getContext('2d');
  var sandInit = false;
  var sw = 0, sh = 0;
  var heightMap = null;
  var grainMap = null;
  var imgData = null;
  var rakeMode = '5';
  var raking = false;
  var lastPt = null;
  var stones = [];
  var sandSrc = null;
  var sandGain = null;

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
        var dx = (heightMap[idx + 1] - heightMap[idx - 1]) * 1.45;
        var dy = (heightMap[idx + sw] - heightMap[idx - sw]) * 1.45;
        var invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        var dot = (-dx * invLen) * lx + (-dy * invLen) * ly + invLen * lz;
        var shade = 0.74 + Math.max(-0.42, Math.min(0.45, dot)) * 0.62;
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
      sandCtx.beginPath();
      sandCtx.ellipse(s.x + 5, s.y + 6, s.r * 1.06, s.r * 0.82, s.rot, 0, Math.PI * 2);
      sandCtx.fillStyle = 'rgba(42, 34, 24, 0.38)';
      sandCtx.fill();

      var grad = sandCtx.createRadialGradient(s.x - s.r * 0.32, s.y - s.r * 0.34, s.r * 0.1, s.x, s.y, s.r * 1.15);
      grad.addColorStop(0, '#8d8980');
      grad.addColorStop(0.55, '#595650');
      grad.addColorStop(1, '#33312e');
      sandCtx.beginPath();
      sandCtx.ellipse(s.x, s.y, s.r, s.r * 0.78, s.rot, 0, Math.PI * 2);
      sandCtx.fillStyle = grad;
      sandCtx.fill();

      sandCtx.beginPath();
      sandCtx.ellipse(s.x - s.r * 0.22, s.y - s.r * 0.16, s.r * 0.35, s.r * 0.22, s.rot + 0.4, 0, Math.PI * 2);
      sandCtx.fillStyle = 'rgba(92, 114, 72, 0.48)';
      sandCtx.fill();
      sandCtx.restore();
    });
  }

  function carveStoneRipples(cx, cy, r) {
    var maxR = r + 30;
    var minX = Math.max(2, Math.floor(cx - maxR));
    var maxX = Math.min(sw - 3, Math.ceil(cx + maxR));
    var minY = Math.max(2, Math.floor(cy - maxR));
    var maxY = Math.min(sh - 3, Math.ceil(cy + maxR));
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) * 1.32);
        if (dist > r * 0.85 && dist < maxR) {
          var fade = 1 - (dist - r * 0.85) / (maxR - r * 0.85);
          heightMap[y * sw + x] = Math.sin((dist - r) * 0.72) * 1.45 * fade;
        }
      }
    }
    renderHeightFieldRegion(minX - 2, minY - 2, maxX + 2, maxY + 2);
  }

  function stampRakeSegment(p1, p2) {
    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;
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
                ? -1.65 * Math.cos(u * Math.PI * 0.69)
                : 0.95 * Math.sin(((u - 0.72) / 0.55) * Math.PI);
              var idx = row + x;
              heightMap[idx] = heightMap[idx] * 0.45 + target * 0.55;
            }
          }
        }
      }
    }
    renderHeightFieldRegion(bMinX - 2, bMinY - 2, bMaxX + 2, bMaxY + 2);
  }

  function setSandRustle(active) {
    if (!active) {
      if (sandGain && audioCtx) sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
      return;
    }
    var ctx = ensureAudio();
    if (!ctx) return;
    if (!sandSrc) {
      sandSrc = ctx.createBufferSource();
      sandSrc.buffer = noiseBuffer;
      sandSrc.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2800;
      filter.Q.value = 1.1;
      sandGain = ctx.createGain();
      sandGain.gain.value = 0.0001;
      sandSrc.connect(filter).connect(sandGain).connect(masterOut);
      sandSrc.start();
    }
    sandGain.gain.setTargetAtTime(0.075, ctx.currentTime, 0.04);
  }

  function initSand3D() {
    if (sandInit) return;
    var rect = sandCanvas.getBoundingClientRect();
    if (rect.width === 0) return;
    sw = Math.floor(rect.width);
    sh = Math.floor(rect.height);
    sandCanvas.width = sw;
    sandCanvas.height = sh;
    heightMap = new Float32Array(sw * sh);
    grainMap = new Float32Array(sw * sh);
    for (var i = 0; i < sw * sh; i++) grainMap[i] = Math.random();
    imgData = sandCtx.createImageData(sw, sh);
    stones = [
      { x: sw * 0.32, y: sh * 0.44, r: 20, rot: -0.2 },
      { x: sw * 0.68, y: sh * 0.62, r: 15, rot: 0.35 }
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
      var s = { x: pt.x, y: pt.y, r: 14 + Math.random() * 11, rot: (Math.random() - 0.5) * 0.8 };
      stones.push(s);
      carveStoneRipples(s.x, s.y, s.r);
      playKeySound('pebble', true);
      bumpCounter('medium');
      return;
    }
    raking = true;
    lastPt = pt;
    if (sandCanvas.setPointerCapture) sandCanvas.setPointerCapture(e.pointerId);
    setSandRustle(true);
    bumpCounter('light');
  });
  sandCanvas.addEventListener('pointermove', function (e) {
    if (!raking || !lastPt) return;
    var pt = sandPt(e);
    stampRakeSegment(lastPt, pt);
    lastPt = pt;
  });
  function endRake() { raking = false; lastPt = null; setSandRustle(false); }
  sandCanvas.addEventListener('pointerup', endRake);
  sandCanvas.addEventListener('pointercancel', endRake);

  Array.prototype.forEach.call(document.querySelectorAll('.rake-btn'), function (btn) {
    btn.addEventListener('click', function () {
      rakeMode = btn.getAttribute('data-rake');
      Array.prototype.forEach.call(document.querySelectorAll('.rake-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      triggerHaptic('light');
    });
  });

  document.getElementById('btn-smooth-sand').addEventListener('click', function () {
    stones = [];
    resetHeightField();
    var ctx = ensureAudio();
    if (ctx) playNoiseBurst(ctx, ctx.currentTime, 1600, 0.8, 0.28, 0.14);
    triggerHaptic('medium');
  });

  // =========================================================
  // 4. HANDPAN & WALNUT KALIMBA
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
  var currentInst = 'handpan';
  var currentScale = 'major';

  function playHandpanNote(freq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.38, now + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
    out.connect(masterOut);
    out.connect(echoSend);
    [1, 2, 2.99].forEach(function (m, idx) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq * m, now);
      var g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.72 : idx === 1 ? 0.22 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + (idx === 0 ? 2.3 : 1.1));
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + 2.5);
    });
  }

  function playKalimbaNote(freq) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    var f = freq * 2;
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.35, now + 0.005);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);
    out.connect(masterOut);
    out.connect(echoSend);
    var o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(f, now);
    var o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(f * 2.75, now);
    var g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.14, now);
    g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
    o1.connect(out);
    o2.connect(g2).connect(out);
    o1.start(now); o2.start(now);
    o1.stop(now + 1.6); o2.stop(now + 0.2);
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
      var x = 50 + Math.cos(angle) * 35.5;
      var y = 50 + Math.sin(angle) * 35.5;
      var pad = document.createElement('button');
      pad.type = 'button';
      pad.setAttribute('data-note-idx', String(i));
      pad.className = 'tone-field ring-pad';
      pad.style.left = x + '%';
      pad.style.top = y + '%';
      var lbl = document.createElement('span');
      lbl.className = 'note-label';
      lbl.textContent = notes[i].name;
      pad.appendChild(lbl);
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

  document.getElementById('panel-melody').addEventListener('pointerdown', function (e) {
    var pad = e.target.closest ? e.target.closest('[data-note-idx]') : null;
    if (!pad) return;
    e.preventDefault();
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
    spawnRipple(e.clientX, e.clientY);
  });

  Array.prototype.forEach.call(document.querySelectorAll('.inst-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentInst = btn.getAttribute('data-inst');
      Array.prototype.forEach.call(document.querySelectorAll('.inst-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      document.getElementById('view-handpan').classList.toggle('active', currentInst === 'handpan');
      document.getElementById('view-kalimba').classList.toggle('active', currentInst === 'kalimba');
      triggerHaptic('light');
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('.scale-btn'), function (btn) {
    btn.addEventListener('click', function () {
      currentScale = btn.getAttribute('data-scale');
      Array.prototype.forEach.call(document.querySelectorAll('.scale-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      buildMelody();
      triggerHaptic('light');
    });
  });
  buildMelody();

  // =========================================================
  // 5. POCKET HARDWARE SEQUENCER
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
  var seqPlaying = false, seqStep = 0, seqTimer = null, seqBpm = 86;
  var chordVoicings = [[261.63,329.63,392,493.88],[220,261.63,329.63,392],[174.61,220,261.63,329.63],[196,246.94,293.66,392]];

  function playDrum(id, step) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var now = ctx.currentTime;
    if (id === 'kick') {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, now); o.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      g.gain.setValueAtTime(0.65, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.25);
    } else if (id === 'snare') {
      playNoiseBurst(ctx, now, 1800, 1.2, 0.13, 0.32, 'bandpass');
    } else if (id === 'hat') {
      playNoiseBurst(ctx, now, 6800, 0.7, 0.045, 0.16, 'highpass');
    } else if (id === 'chord') {
      var v = chordVoicings[Math.floor(step / 4) % 4];
      var cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.14, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1500;
      cg.connect(lp).connect(masterOut);
      lp.connect(echoSend);
      v.forEach(function (fr) {
        var osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(fr, now);
        osc.connect(cg);
        osc.start(now);
        osc.stop(now + 0.7);
      });
    }
  }

  var stepLedsEl = document.getElementById('step-leds');
  var seqTracksEl = document.getElementById('seq-tracks');

  function renderSeq() {
    stepLedsEl.innerHTML = '';
    for (var s = 0; s < 16; s++) {
      var led = document.createElement('div');
      led.className = 'step-led';
      led.setAttribute('data-led', String(s));
      stepLedsEl.appendChild(led);
    }
    seqTracksEl.innerHTML = '';
    tracks.forEach(function (tr, r) {
      var row = document.createElement('div');
      row.className = 'seq-row';
      var lbl = document.createElement('span');
      lbl.className = 'track-label';
      lbl.textContent = tr.name;
      var grid = document.createElement('div');
      grid.className = 'step-grid';

      for (var c = 0; c < 16; c++) {
        (function (rIdx, cIdx) {
          var pad = document.createElement('button');
          pad.type = 'button';
          pad.className = 'silicone-pad';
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
            if (isOn) playDrum(tr.id, cIdx);
          });
          grid.appendChild(pad);
        })(r, c);
      }
      row.appendChild(lbl);
      row.appendChild(grid);
      seqTracksEl.appendChild(row);
    });
  }

  function tickSeq() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) {
      el.classList.toggle('cur', Number(el.getAttribute('data-led')) === seqStep);
    });
    tracks.forEach(function (tr, r) {
      if (seqGrid[r][seqStep] === 1) playDrum(tr.id, seqStep);
    });
    seqStep = (seqStep + 1) % 16;
  }

  function startSeq() {
    if (seqTimer) clearInterval(seqTimer);
    seqPlaying = true;
    document.getElementById('btn-seq-play').textContent = '■ 停止';
    tickSeq();
    seqTimer = setInterval(tickSeq, (60 / seqBpm / 4) * 1000);
  }
  function stopSeq() {
    if (seqTimer) clearInterval(seqTimer);
    seqTimer = null;
    seqPlaying = false;
    seqStep = 0;
    document.getElementById('btn-seq-play').textContent = '▶ 播放';
    Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) { el.classList.remove('cur'); });
  }

  document.getElementById('btn-seq-play').addEventListener('click', function () {
    triggerHaptic('medium');
    if (seqPlaying) stopSeq(); else startSeq();
  });
  document.getElementById('btn-seq-clear').addEventListener('click', function () {
    seqGrid = tracks.map(function () { return [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]; });
    renderSeq();
  });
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
  bpmSlider.addEventListener('input', function (e) {
    seqBpm = Number(e.target.value);
    bpmValEl.textContent = seqBpm + ' BPM';
    if (seqPlaying) startSeq();
  });
  Array.prototype.forEach.call(document.querySelectorAll('.preset-beat'), function (btn) {
    btn.addEventListener('click', function () {
      var p = presets[btn.getAttribute('data-preset')];
      Array.prototype.forEach.call(document.querySelectorAll('.preset-beat'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      seqGrid = cloneGrid(p.grid);
      seqBpm = p.bpm;
      bpmSlider.value = String(seqBpm);
      bpmValEl.textContent = seqBpm + ' BPM';
      document.getElementById('seq-preset-name').textContent = p.name;
      renderSeq();
      startSeq();
    });
  });
  renderSeq();

  // =========================================================
  // 6. PHYSICAL PENDULUM CHIME · SINGING BOWL · WOODEN FISH
  // =========================================================
  var chimeEl = document.getElementById('chime-pendulum');
  var chimeFreqs = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
  var chimeAngle = 0;
  var chimeVel = 0;
  var breezeInt = null;

  function ringChime() {
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      var count = 2 + Math.floor(Math.random() * 2);
      for (var i = 0; i < count; i++) {
        var t = now + i * (0.06 + Math.random() * 0.08);
        var f = chimeFreqs[Math.floor(Math.random() * chimeFreqs.length)];
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0006, t + 1.9);
        o.connect(g).connect(masterOut);
        g.connect(echoSend);
        o.start(t);
        o.stop(t + 1.95);
      }
    }
    chimeVel += (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 1.1);
  }

  chimeEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    ringChime();
    bumpCounter('light');
  });

  var btnBreeze = document.getElementById('btn-auto-breeze');
  btnBreeze.addEventListener('click', function () {
    if (breezeInt) {
      clearInterval(breezeInt);
      breezeInt = null;
      btnBreeze.textContent = '微风：关';
    } else {
      ringChime();
      breezeInt = setInterval(ringChime, 2600);
      btnBreeze.textContent = '微风：开';
    }
  });

  // Singing Bowl
  var bowlAura = document.getElementById('bowl-aura');
  document.getElementById('btn-singing-bowl').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    bumpCounter('medium');
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      [1, 2, 2.756, 4.02].forEach(function (m, idx) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(216 * m, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.26 : idx === 1 ? 0.14 : 0.05, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0006, now + (idx === 0 ? 4.3 : 2.8));
        o.connect(g).connect(masterOut);
        g.connect(echoSend);
        o.start(now);
        o.stop(now + 4.5);
      });
    }
    if (bowlAura.animate) {
      bowlAura.animate(
        [{ opacity: 0.85, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.58)' }],
        { duration: 1500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
  });

  // Wooden Fish
  var meritCount = 0;
  var meritWord = '心静 +1';
  var meritEl = document.getElementById('merit-count');
  var fishStage = document.getElementById('fish-stage');

  document.getElementById('btn-wooden-fish').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    bumpCounter('medium');
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(510, now);
      o.frequency.exponentialRampToValueAtTime(270, now + 0.065);
      g.gain.setValueAtTime(0.46, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      o.connect(g).connect(masterOut);
      o.start(now);
      o.stop(now + 0.12);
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
      Array.prototype.forEach.call(document.querySelectorAll('.word-btn'), function (b) {
        b.classList.toggle('active', b === btn);
      });
      triggerHaptic('light');
    });
  });

  // =========================================================
  // Unified 60fps Physics & Visual Animation Loop
  // =========================================================
  function frameLoop() {
    // 1. Silky inertial rotary dial interpolation
    if (Math.abs(dialTargetDeg - dialCurrentDeg) > 0.05) {
      dialCurrentDeg += (dialTargetDeg - dialCurrentDeg) * 0.24;
      rotaryIndicator.style.transform = 'rotate(' + dialCurrentDeg.toFixed(2) + 'deg)';
    }

    // 2. Damped harmonic pendulum physics for glass wind chime
    if (Math.abs(chimeAngle) > 0.02 || Math.abs(chimeVel) > 0.02) {
      var accel = -0.048 * chimeAngle;
      chimeVel = (chimeVel + accel) * 0.962;
      chimeAngle += chimeVel;
      chimeEl.style.transform = 'rotate(' + chimeAngle.toFixed(2) + 'deg)';
    }

    // 3. Handpan / Kalimba acoustic ripples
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
