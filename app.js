(function () {
  'use strict';

  // =========================================================
  // 0. Native Haptics + True-Mute Spatial Web Audio Engine
  // =========================================================
  var audioCtx = null, masterOut = null, echoSend = null, noiseBuffer = null;
  var muted = false;

  var btnMute = document.getElementById('btn-mute');
  var muteLabel = document.getElementById('mute-label');
  var btnBackDesk = document.getElementById('btn-back-desk');
  var btnPureMode = document.getElementById('btn-pure-mode');
  var pureExitZone = document.getElementById('pure-exit-zone');
  var toastPill = document.getElementById('toast-pill');
  var deskView = document.getElementById('desk-view');
  var focusStage = document.getElementById('focus-stage');
  var stagePanels = Array.prototype.slice.call(document.querySelectorAll('.stage-panel'));
  var activeObject = null;
  var toastTimer = null;

  function showToast(msg) {
    toastPill.textContent = msg;
    toastPill.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastPill.classList.remove('show'); }, 1800);
  }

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

  // Always keep AudioContext alive so sequencer visuals work even when muted!
  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      masterOut = audioCtx.createGain();
      masterOut.gain.value = muted ? 0.0001 : 0.88;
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
      echoSend.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(masterOut);

      var len = audioCtx.sampleRate * 1.5;
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playNoiseBurst(ctx, when, freq, q, dur, gainVal, filterType) {
    if (!ctx || !noiseBuffer) return;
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

  function playSoftTick() {
    var ctx = ensureAudio();
    if (ctx) playNoiseBurst(ctx, ctx.currentTime, 1600, 2.4, 0.014, 0.1);
  }

  btnMute.addEventListener('click', function () {
    muted = !muted;
    muteLabel.textContent = muted ? '已静音' : '声音开';
    btnMute.setAttribute('aria-pressed', String(muted));
    if (masterOut && audioCtx) {
      masterOut.gain.cancelScheduledValues(audioCtx.currentTime);
      masterOut.gain.setTargetAtTime(muted ? 0.0001 : 0.88, audioCtx.currentTime, 0.03);
    }
    triggerHaptic('light');
  });

  // Pure Screen-Recording Mode
  function setPureMode(on) {
    document.body.classList.toggle('pure-mode', on);
    pureExitZone.classList.toggle('hidden', !on);
    if (on) showToast('纯净录屏中 · 轻点顶部退出');
  }
  btnPureMode.addEventListener('click', function () { setPureMode(true); triggerHaptic('light'); });
  pureExitZone.addEventListener('click', function () { setPureMode(false); triggerHaptic('light'); });

  // Prevent contextmenu on long-press instruments
  focusStage.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // =========================================================
  // DESK <-> FULL-SCREEN FOCUS CONTROLLER
  // =========================================================
  function openObject(id) {
    if (activeObject) return;
    activeObject = id;
    playSoftTick();
    triggerHaptic('light');

    stagePanels.forEach(function (p) { p.classList.toggle('active', p.id === 'stage-' + id); });
    deskView.classList.add('receded');
    focusStage.classList.add('open');
    focusStage.setAttribute('aria-hidden', 'false');
    btnBackDesk.classList.remove('hidden');
    btnPureMode.classList.remove('hidden');

    if (id === 'sand') requestAnimationFrame(function () { requestAnimationFrame(initSand3D); });
    if (id === 'handpan' || id === 'kalimba') requestAnimationFrame(resizeRippleCanvas);
  }

  function closeToDesk() {
    if (!activeObject) return;
    setPureMode(false);
    playSoftTick();
    triggerHaptic('light');

    endRake();
    stopBowlRub();
    if (breezeInt) { clearInterval(breezeInt); breezeInt = null; breezeDot.classList.remove('on'); btnAutoBreeze.textContent = '自动微风：关'; btnAutoBreeze.classList.remove('on'); }
    if (fishAutoInt) { clearInterval(fishAutoInt); fishAutoInt = null; btnFishAuto.textContent = '自动轻敲：关'; btnFishAuto.classList.remove('on'); }
    if (seqPlaying) stopSeq();

    activeObject = null;
    focusStage.classList.remove('open');
    focusStage.setAttribute('aria-hidden', 'true');
    deskView.classList.remove('receded');
    btnBackDesk.classList.add('hidden');
    btnPureMode.classList.add('hidden');
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (btn) {
    btn.addEventListener('click', function () { openObject(btn.getAttribute('data-open')); });
  });
  btnBackDesk.addEventListener('click', closeToDesk);

  // =========================================================
  // 1. ZEN SAND GARDEN (DUAL-LAYER + MOVEABLE STONES + POSTCARD)
  // =========================================================
  var sandCanvas = document.getElementById('sand-canvas'), sandCtx = sandCanvas.getContext('2d');
  var propsCanvas = document.getElementById('sand-props-canvas'), propsCtx = propsCanvas.getContext('2d');
  var sandSweeper = document.getElementById('sand-sweeper');
  var sandInit = false, sw = 0, sh = 0, heightMap = null, grainMap = null, imgData = null;
  var rakeMode = '5', sunOrder = ['morning', 'dusk', 'moon'], sunIdx = 0, sunMode = 'morning';
  var raking = false, draggingStone = null, lastPt = null, stones = [], leaves = [], propHistory = [];
  var sandSrc = null, sandFilter = null, sandGain = null, sandSpeedDecayTimer = null;

  var sunPresets = {
    morning: { label: '☀ 晨光 ↻', title: '晨光 · 枯山水', baseR: 230, baseG: 220, baseB: 204, lx: -0.64, ly: -0.66, lz: 0.39, shX: 5, shY: 6, shCol: 'rgba(54,42,28,0.36)' },
    dusk:    { label: '🌇 暮色 ↻', title: '暮色 · 枯山水', baseR: 228, baseG: 196, baseB: 164, lx: 0.74,  ly: -0.46, lz: 0.28, shX: -7, shY: 5, shCol: 'rgba(72,38,20,0.4)' },
    moon:    { label: '🌙 月影 ↻', title: '月影 · 枯山水', baseR: 164, baseG: 174, baseB: 190, lx: -0.52, ly: -0.72, lz: 0.45, shX: 5, shY: 7, shCol: 'rgba(18,24,40,0.46)' }
  };

  function drawPropsLayer() {
    if (!sandInit) return;
    propsCtx.clearRect(0, 0, sw, sh);
    var sun = sunPresets[sunMode];

    leaves.forEach(function (l) {
      propsCtx.save();
      propsCtx.translate(l.x, l.y); propsCtx.rotate(l.rot); propsCtx.scale(l.scale, l.scale);
      propsCtx.save(); propsCtx.translate(sun.shX * 0.35, sun.shY * 0.35);
      propsCtx.fillStyle = sun.shCol; propsCtx.beginPath(); propsCtx.arc(0, 0, 6.5, 0, Math.PI * 2); propsCtx.fill(); propsCtx.restore();
      if (l.kind === 'sakura') {
        propsCtx.fillStyle = sunMode === 'moon' ? '#ceb8c6' : '#f7c8d6';
        propsCtx.beginPath(); propsCtx.moveTo(0, -8); propsCtx.bezierCurveTo(7, -6, 6, 4, 0, 8); propsCtx.bezierCurveTo(-6, 4, -7, -6, 0, -8); propsCtx.fill();
      } else {
        propsCtx.fillStyle = sunMode === 'moon' ? '#854d50' : l.color;
        propsCtx.beginPath();
        propsCtx.moveTo(0, 7); propsCtx.lineTo(-2, 2); propsCtx.lineTo(-9, 3); propsCtx.lineTo(-4, -1);
        propsCtx.lineTo(-7, -7); propsCtx.lineTo(-1, -4); propsCtx.lineTo(0, -10); propsCtx.lineTo(1, -4);
        propsCtx.lineTo(7, -7); propsCtx.lineTo(4, -1); propsCtx.lineTo(9, 3); propsCtx.lineTo(2, 2);
        propsCtx.closePath(); propsCtx.fill();
      }
      propsCtx.restore();
    });

    stones.forEach(function (s) {
      propsCtx.save(); propsCtx.translate(s.x, s.y); propsCtx.rotate(s.rot);
      propsCtx.beginPath(); propsCtx.ellipse(sun.shX, sun.shY, s.r * 1.08, s.r * 0.82, 0, 0, Math.PI * 2);
      propsCtx.fillStyle = sun.shCol; propsCtx.fill();
      propsCtx.beginPath();
      for (var i = 0; i <= 9; i++) {
        var a = (i / 9) * Math.PI * 2;
        var px = Math.cos(a) * s.r * (0.9 + 0.14 * Math.sin(a * 3 + s.seed));
        var py = Math.sin(a) * s.r * 0.76 * (0.92 + 0.12 * Math.cos(a * 2 + s.seed));
        if (i === 0) propsCtx.moveTo(px, py); else propsCtx.lineTo(px, py);
      }
      propsCtx.closePath();
      var gx = sun.lx < 0 ? -s.r * 0.3 : s.r * 0.3;
      var grad = propsCtx.createRadialGradient(gx, -s.r * 0.32, s.r * 0.08, 0, 0, s.r * 1.15);
      if (sunMode === 'moon') { grad.addColorStop(0, '#858e9e'); grad.addColorStop(0.55, '#4c5461'); grad.addColorStop(1, '#242933'); }
      else { grad.addColorStop(0, '#9c968c'); grad.addColorStop(0.52, '#625d55'); grad.addColorStop(1, '#34312d'); }
      propsCtx.fillStyle = grad; propsCtx.fill();
      propsCtx.beginPath(); propsCtx.ellipse(gx * 0.7, -s.r * 0.16, s.r * 0.34, s.r * 0.2, 0.3, 0, Math.PI * 2);
      propsCtx.fillStyle = sunMode === 'moon' ? 'rgba(78,108,82,0.42)' : 'rgba(98,126,76,0.52)';
      propsCtx.fill();
      propsCtx.restore();
    });
  }

  function renderHeightFieldRegion(x0, y0, x1, y1) {
    var minX = Math.max(1, Math.floor(x0)), minY = Math.max(1, Math.floor(y0));
    var maxX = Math.min(sw - 2, Math.ceil(x1)), maxY = Math.min(sh - 2, Math.ceil(y1));
    var d = imgData.data, sun = sunPresets[sunMode];
    for (var y = minY; y <= maxY; y++) {
      var row = y * sw;
      for (var x = minX; x <= maxX; x++) {
        var idx = row + x;
        var dx = (heightMap[idx + 1] - heightMap[idx - 1]) * 1.55;
        var dy = (heightMap[idx + sw] - heightMap[idx - sw]) * 1.55;
        var invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        var dot = (-dx * invLen) * sun.lx + (-dy * invLen) * sun.ly + invLen * sun.lz;
        var shade = 0.74 + Math.max(-0.44, Math.min(0.48, dot)) * 0.66;
        var grain = (grainMap[idx] - 0.5) * 16;
        var p = idx * 4;
        d[p] = Math.max(0, Math.min(255, sun.baseR * shade + grain));
        d[p + 1] = Math.max(0, Math.min(255, sun.baseG * shade + grain * 0.95));
        d[p + 2] = Math.max(0, Math.min(255, sun.baseB * shade + grain * 0.88));
        d[p + 3] = 255;
      }
    }
    sandCtx.putImageData(imgData, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
  }

  function carveStoneRipples(cx, cy, r) {
    var maxR = r + 34, minX = Math.max(2, Math.floor(cx - maxR)), maxX = Math.min(sw - 3, Math.ceil(cx + maxR));
    var minY = Math.max(2, Math.floor(cy - maxR)), maxY = Math.min(sh - 3, Math.ceil(cy + maxR));
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy) * 1.32);
        if (dist > r * 0.85 && dist < maxR) { heightMap[y * sw + x] = Math.sin((dist - r) * 0.74) * 1.5 * (1 - (dist - r * 0.85) / (maxR - r * 0.85)); }
      }
    }
    renderHeightFieldRegion(minX - 2, minY - 2, maxX + 2, maxY + 2);
  }

  function stampRakeSegment(p1, p2) {
    var dx = p2.x - p1.x, dy = p2.y - p1.y, dist = Math.sqrt(dx * dx + dy * dy); if (dist < 1) return 0;
    var nx = -dy / dist, ny = dx / dist;
    var tines = rakeMode === 'pen' ? 1 : rakeMode === '3' ? 3 : 5;
    var spacing = rakeMode === '3' ? 12 : 7.5, radius = rakeMode === 'pen' ? 4.8 : rakeMode === '3' ? 5.5 : 3.6;
    var half = ((tines - 1) * spacing) / 2, steps = Math.ceil(dist / 2);
    var bMinX = sw, bMinY = sh, bMaxX = 0, bMaxY = 0;
    for (var s = 0; s <= steps; s++) {
      var t = s / steps, cx = p1.x + dx * t, cy = p1.y + dy * t;
      for (var i = 0; i < tines; i++) {
        var off = i * spacing - half, tx = cx + nx * off, ty = cy + ny * off, radInt = Math.ceil(radius + 2);
        var xStart = Math.max(2, Math.floor(tx - radInt)), xEnd = Math.min(sw - 3, Math.ceil(tx + radInt));
        var yStart = Math.max(2, Math.floor(ty - radInt)), yEnd = Math.min(sh - 3, Math.ceil(ty + radInt));
        if (xStart < bMinX) bMinX = xStart; if (yStart < bMinY) bMinY = yStart; if (xEnd > bMaxX) bMaxX = xEnd; if (yEnd > bMaxY) bMaxY = yEnd;
        for (var y = yStart; y <= yEnd; y++) {
          var row = y * sw;
          for (var x = xStart; x <= xEnd; x++) {
            var d = Math.sqrt((x - tx) * (x - tx) + (y - ty) * (y - ty));
            if (d < radius + 1.8) {
              var u = d / radius, depth = rakeMode === 'pen' ? -1.95 : -1.68;
              var target = u < 0.72 ? depth * Math.cos(u * Math.PI * 0.69) : 1.05 * Math.sin(((u - 0.72) / 0.55) * Math.PI);
              heightMap[row + x] = heightMap[row + x] * 0.42 + target * 0.58;
            }
          }
        }
      }
    }
    renderHeightFieldRegion(bMinX - 2, bMinY - 2, bMaxX + 2, bMaxY + 2);
    return dist;
  }

  function updateSandVelocityAudio(speed) {
    var ctx = ensureAudio(); if (!ctx) return;
    if (!sandSrc) {
      sandSrc = ctx.createBufferSource(); sandSrc.buffer = noiseBuffer; sandSrc.loop = true;
      sandFilter = ctx.createBiquadFilter(); sandFilter.type = 'bandpass'; sandFilter.frequency.value = 2400; sandFilter.Q.value = 1.1;
      sandGain = ctx.createGain(); sandGain.gain.value = 0.0001;
      sandSrc.connect(sandFilter).connect(sandGain).connect(masterOut); sandSrc.start();
    }
    var norm = Math.min(1, speed / 18);
    sandGain.gain.setTargetAtTime(0.0001 + norm * 0.095, ctx.currentTime, 0.03);
    sandFilter.frequency.setTargetAtTime(1900 + norm * 1600, ctx.currentTime, 0.04);
    if (sandSpeedDecayTimer) clearTimeout(sandSpeedDecayTimer);
    sandSpeedDecayTimer = setTimeout(function () { if (sandGain && audioCtx) sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.055); }, 120);
  }

  function applyZenPresetScene() {
    if (!sandInit) return;
    stones = [
      { x: sw * 0.3, y: sh * 0.35, r: 23, rot: -0.22, seed: 1.4 },
      { x: sw * 0.7, y: sh * 0.66, r: 18, rot: 0.4, seed: 3.1 },
      { x: sw * 0.24, y: sh * 0.72, r: 13, rot: 0.15, seed: 5.2 }
    ];
    leaves = [
      { x: sw * 0.56, y: sh * 0.28, rot: 0.4, scale: 1.15, kind: 'maple', color: '#c44636' },
      { x: sw * 0.46, y: sh * 0.78, rot: -0.8, scale: 1.0, kind: 'maple', color: '#d86638' },
      { x: sw * 0.78, y: sh * 0.24, rot: 0.9, scale: 1.0, kind: 'sakura', color: '#f7c8d6' }
    ];
    propHistory = [];
    for (var y = 0; y < sh; y++) {
      for (var x = 0; x < sw; x++) {
        var curve = Math.sin(x * 0.018) * 14;
        heightMap[y * sw + x] = Math.sin((y + curve) * 0.44) * 0.85 + (grainMap[y * sw + x] - 0.5) * 0.22;
      }
    }
    renderHeightFieldRegion(0, 0, sw - 1, sh - 1);
    stones.forEach(function (s) { carveStoneRipples(s.x, s.y, s.r); });
    drawPropsLayer();
  }

  function initSand3D() {
    if (sandInit) return;
    sw = sandCanvas.offsetWidth; sh = sandCanvas.offsetHeight;
    if (!sw || !sh) return;
    sandCanvas.width = sw; sandCanvas.height = sh;
    propsCanvas.width = sw; propsCanvas.height = sh;
    heightMap = new Float32Array(sw * sh); grainMap = new Float32Array(sw * sh);
    for (var i = 0; i < sw * sh; i++) grainMap[i] = Math.random();
    imgData = sandCtx.createImageData(sw, sh);
    sandInit = true;
    applyZenPresetScene();
  }

  function sandPt(e) { var r = sandCanvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (sw / r.width), y: (e.clientY - r.top) * (sh / r.height) }; }
  function findStoneAt(pt) {
    for (var i = stones.length - 1; i >= 0; i--) {
      if (Math.hypot(pt.x - stones[i].x, pt.y - stones[i].y) <= stones[i].r + 10) return stones[i];
    }
    return null;
  }

  // All-mode stone dragging!
  sandCanvas.addEventListener('pointerdown', function (e) {
    e.preventDefault(); var pt = sandPt(e);
    var hitStone = findStoneAt(pt);
    if (hitStone && rakeMode !== 'leaf') {
      draggingStone = hitStone;
      if (sandCanvas.setPointerCapture) sandCanvas.setPointerCapture(e.pointerId);
      triggerHaptic('light');
      return;
    }
    if (rakeMode === 'leaf') {
      var l = {
        x: pt.x, y: pt.y, rot: (Math.random() - 0.5) * Math.PI * 2,
        scale: 0.95 + Math.random() * 0.35, kind: Math.random() < 0.42 ? 'sakura' : 'maple',
        color: Math.random() < 0.5 ? '#c44636' : '#d86638'
      };
      leaves.push(l); propHistory.push({ type: 'leaf' });
      drawPropsLayer();
      var ctx = ensureAudio(); if (ctx) playNoiseBurst(ctx, ctx.currentTime, 3800, 1.8, 0.025, 0.08);
      triggerHaptic('light'); return;
    }
    if (rakeMode === 'stone') {
      var s = { x: pt.x, y: pt.y, r: 15 + Math.random() * 11, rot: (Math.random() - 0.5) * 0.8, seed: Math.random() * 6 };
      stones.push(s); propHistory.push({ type: 'stone' });
      carveStoneRipples(s.x, s.y, s.r); drawPropsLayer();
      playKeyDown('pebble', true); triggerHaptic('medium'); return;
    }
    raking = true; lastPt = pt; if (sandCanvas.setPointerCapture) sandCanvas.setPointerCapture(e.pointerId); triggerHaptic('light');
  });

  sandCanvas.addEventListener('pointermove', function (e) {
    var pt = sandPt(e);
    if (draggingStone) {
      draggingStone.x = Math.max(18, Math.min(sw - 18, pt.x));
      draggingStone.y = Math.max(18, Math.min(sh - 18, pt.y));
      drawPropsLayer(); return;
    }
    if (!raking || !lastPt) return;
    var dist = stampRakeSegment(lastPt, pt);
    if (dist > 0) updateSandVelocityAudio(dist);
    lastPt = pt;
  });
  function endRake() {
    if (draggingStone) {
      carveStoneRipples(draggingStone.x, draggingStone.y, draggingStone.r);
      drawPropsLayer(); playKeyDown('pebble', true); triggerHaptic('medium');
      draggingStone = null;
    }
    raking = false; lastPt = null;
    if (sandGain && audioCtx) sandGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.05);
  }
  sandCanvas.addEventListener('pointerup', endRake); sandCanvas.addEventListener('pointercancel', endRake);

  Array.prototype.forEach.call(document.querySelectorAll('[data-rake]'), function (btn) {
    btn.addEventListener('click', function () {
      rakeMode = btn.getAttribute('data-rake');
      Array.prototype.forEach.call(document.querySelectorAll('[data-rake]'), function (b) { b.classList.toggle('active', b === btn); });
      playSoftTick(); triggerHaptic('light');
    });
  });

  var btnCycleSun = document.getElementById('btn-cycle-sun');
  btnCycleSun.addEventListener('click', function () {
    sunIdx = (sunIdx + 1) % sunOrder.length; sunMode = sunOrder[sunIdx];
    btnCycleSun.textContent = sunPresets[sunMode].label;
    if (sandInit) { renderHeightFieldRegion(0, 0, sw - 1, sh - 1); drawPropsLayer(); }
    playSoftTick(); triggerHaptic('light');
  });

  document.getElementById('btn-sand-undo').addEventListener('click', function () {
    if (propHistory.length === 0) { showToast('暂无可撤回的苔石或落枫'); return; }
    var last = propHistory.pop();
    if (last.type === 'leaf' && leaves.length) leaves.pop();
    if (last.type === 'stone' && stones.length) stones.pop();
    drawPropsLayer(); playSoftTick(); triggerHaptic('light');
  });

  document.getElementById('btn-zen-preset').addEventListener('click', function () {
    applyZenPresetScene();
    var ctx = ensureAudio(); if (ctx) playNoiseBurst(ctx, ctx.currentTime, 1800, 0.9, 0.25, 0.12);
    triggerHaptic('medium');
  });

  // 3:4 Xiaohongshu Postcard Generator
  var postcardModal = document.getElementById('postcard-modal');
  var postcardImg = document.getElementById('postcard-img');
  var btnDownloadPostcard = document.getElementById('btn-download-postcard');
  document.getElementById('btn-save-sand').addEventListener('click', function () {
    if (!sandInit) return;
    var out = document.createElement('canvas');
    out.width = 900; out.height = 1200;
    var c = out.getContext('2d');
    c.fillStyle = '#faf6ee'; c.fillRect(0, 0, 900, 1200);
    // Draw Hinoki border + sand + props centered cleanly
    var pad = 54, boxW = 900 - pad * 2, boxH = 920;
    c.fillStyle = '#8b6642'; c.fillRect(pad - 12, pad - 12, boxW + 24, boxH + 24);
    c.drawImage(sandCanvas, pad, pad, boxW, boxH);
    c.drawImage(propsCanvas, pad, pad, boxW, boxH);
    // Editorial caption + date + vermilion seal
    var sun = sunPresets[sunMode];
    var now = new Date();
    var dateStr = now.getFullYear() + '.' + String(now.getMonth() + 1).padStart(2, '0') + '.' + String(now.getDate()).padStart(2, '0');
    c.fillStyle = '#3a3128'; c.font = '600 34px "Songti SC", Georgia, serif';
    c.fillText(sun.title, pad, 1074);
    c.fillStyle = '#8a7a68'; c.font = '22px -apple-system, sans-serif';
    c.fillText('掌心静物台 · ' + dateStr, pad, 1122);
    // Vermilion seal
    c.fillStyle = '#c85242'; c.fillRect(900 - pad - 64, 1044, 64, 64);
    c.fillStyle = '#fff8f5'; c.font = '600 26px "Songti SC", serif';
    c.textAlign = 'center'; c.fillText('静心', 900 - pad - 32, 1086);

    var url = out.toDataURL('image/png');
    postcardImg.src = url;
    btnDownloadPostcard.href = url;
    postcardModal.classList.remove('hidden');
    postcardModal.setAttribute('aria-hidden', 'false');
    playSoftTick(); triggerHaptic('medium');
  });
  document.getElementById('btn-close-postcard').addEventListener('click', function () {
    postcardModal.classList.add('hidden'); postcardModal.setAttribute('aria-hidden', 'true');
  });

  var sweeping = false;
  document.getElementById('btn-smooth-sand').addEventListener('click', function () {
    if (sweeping || !sandInit) return;
    sweeping = true; stones = []; leaves = []; propHistory = []; drawPropsLayer(); triggerHaptic('medium');
    var ctx = ensureAudio(); if (ctx) playNoiseBurst(ctx, ctx.currentTime, 1500, 0.7, 0.45, 0.14);
    var sweepX = 0; sandSweeper.style.opacity = '1';
    function stepSweep() {
      var prevX = sweepX; sweepX = Math.min(sw, sweepX + Math.max(8, Math.ceil(sw / 22)));
      for (var y = 0; y < sh; y++) { var wave = Math.sin(y * 0.42) * 0.22; for (var x = prevX; x < sweepX; x++) heightMap[y * sw + x] = wave + (grainMap[y * sw + x] - 0.5) * 0.25; }
      renderHeightFieldRegion(Math.max(1, prevX - 2), 1, Math.min(sw - 2, sweepX + 2), sh - 2);
      sandSweeper.style.left = ((sweepX / sw) * 100) + '%';
      if (sweepX < sw) requestAnimationFrame(stepSweep);
      else { sandSweeper.style.opacity = '0'; sandSweeper.style.left = '-24px'; sweeping = false; }
    }
    requestAnimationFrame(stepSweep);
  });

  // =========================================================
  // 2. CREAM MECHANICAL KEYBOARD (TRUE MULTI-TOUCH)
  // =========================================================
  var switchOrder = ['mahjong', 'pebble', 'blue', 'rain'];
  var switchLabels = { mahjong: '麻将音 · 闷脆 ↻', pebble: '石子音 · 温润 ↻', blue: '青轴 · 清脆 ↻', rain: '雨滴音 · 轻柔 ↻' };
  var themeOrder = ['strawberry', 'matcha', 'seasalt', 'peach'];
  var kcThemes = {
    strawberry: {
      name: '奶油草莓 ↻', swatch: 'linear-gradient(135deg,#fffaf5 50%,#e8968a 50%)',
      chassis: 'linear-gradient(165deg, #fbf6ef, #ede2d4 55%, #e2d5c4)', well: '#dfd3c4',
      normal: { skirt: 'linear-gradient(180deg,#f0e6db,#d9cbbd)', dish: 'linear-gradient(180deg,#fffdf9,#faf4ec)', fg: '#59473b' },
      mod:    { skirt: 'linear-gradient(180deg,#efd2d5,#d9b4b8)', dish: 'linear-gradient(180deg,#fbe4e6,#f5d6d9)', fg: '#6b464b' },
      accent: { skirt: 'linear-gradient(180deg,#d98276,#bd675b)', dish: 'linear-gradient(180deg,#eb9b8f,#e28a7d)', fg: '#fffaf7' }
    },
    matcha: {
      name: '抹茶奶白 ↻', swatch: 'linear-gradient(135deg,#f6f8f2 50%,#7ca07e 50%)',
      chassis: 'linear-gradient(165deg, #eef2e8, #dde5d5 55%, #cfd9c6)', well: '#c5d1bc',
      normal: { skirt: 'linear-gradient(180deg,#e4eadc,#c7d1bd)', dish: 'linear-gradient(180deg,#fafcf7,#f1f5ec)', fg: '#394a3a' },
      mod:    { skirt: 'linear-gradient(180deg,#c8d8c4,#a9bda4)', dish: 'linear-gradient(180deg,#dde9da,#cfe0cb)', fg: '#324434' },
      accent: { skirt: 'linear-gradient(180deg,#6e9170,#557657)', dish: 'linear-gradient(180deg,#82a684,#749976)', fg: '#f7faf6' }
    },
    seasalt: {
      name: '海盐芝士 ↻', swatch: 'linear-gradient(135deg,#fdf7e2 50%,#8eb4cf 50%)',
      chassis: 'linear-gradient(165deg, #eef4f8, #dce7ef 55%, #cddce7)', well: '#c2d3e0',
      normal: { skirt: 'linear-gradient(180deg,#f2ead2,#dcd1b2)', dish: 'linear-gradient(180deg,#fffcf2,#fbf5e2)', fg: '#464d56' },
      mod:    { skirt: 'linear-gradient(180deg,#c4d9e8,#a3bfd4)', dish: 'linear-gradient(180deg,#d9e8f3,#cce0ee)', fg: '#384c5c' },
      accent: { skirt: 'linear-gradient(180deg,#7ba4c2,#6089a8)', dish: 'linear-gradient(180deg,#92bad6,#82adc9)', fg: '#f8fbfe' }
    },
    peach: {
      name: '落日蜜桃 ↻', swatch: 'linear-gradient(135deg,#fff6ee 50%,#f0a37e 50%)',
      chassis: 'linear-gradient(165deg, #fcf2e8, #f0dfd0 55%, #e6cfbc)', well: '#dbc3b0',
      normal: { skirt: 'linear-gradient(180deg,#f5e4d6,#dec7b4)', dish: 'linear-gradient(180deg,#fffaf5,#fcf1e7)', fg: '#5c4436' },
      mod:    { skirt: 'linear-gradient(180deg,#f5ccb8,#deb09a)', dish: 'linear-gradient(180deg,#fce0d2,#f7d3c1)', fg: '#6b4534' },
      accent: { skirt: 'linear-gradient(180deg,#df8f6b,#c47452)', dish: 'linear-gradient(180deg,#f2a682,#e89872)', fg: '#fffaf7' }
    }
  };
  var keyLayout = [
    { label: '发呆', sub: '♡', type: 'accent' }, { label: '咖啡', sub: '☕', type: 'normal' },
    { label: '摸鱼', sub: '☁', type: 'normal' }, { label: '放空', sub: '✦', type: 'mod' },
    { label: '暴富', sub: '✧', type: 'normal' }, { label: '好运', sub: '❀', type: 'normal' },
    { label: '下班', sub: '☾', type: 'normal' }, { label: '早睡', sub: '☆', type: 'mod' },
    { label: '开心', sub: '♡', type: 'normal' }, { label: '顺遂', sub: '✦', type: 'normal' },
    { label: '微风', sub: '☁', type: 'normal' }, { label: '晚安', sub: '☾', type: 'accent' },
    { label: 'SPACE · 烦恼退散', sub: '长按深呼吸', type: 'space' }
  ];
  var swIdx = 0, thIdx = 0, currentSwitch = 'mahjong', currentKcTheme = 'strawberry';

  function playKeyDown(type, isSpace) {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime, jitter = 0.94 + Math.random() * 0.12, sp = isSpace ? 0.78 : 1.0;
    if (type === 'mahjong') {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(168 * jitter * sp, now); o.frequency.exponentialRampToValueAtTime(62 * sp, now + 0.055);
      g.gain.setValueAtTime(0.52, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.085);
      playNoiseBurst(ctx, now, 680 * jitter * sp, 2.4, 0.026, 0.3);
      playNoiseBurst(ctx, now + 0.005, 1950 * jitter, 1.6, 0.014, 0.11);
    } else if (type === 'pebble') {
      [340, 650].forEach(function (f, idx) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f * jitter * sp, now); o.frequency.exponentialRampToValueAtTime(f * 0.52 * sp, now + 0.036);
        g.gain.setValueAtTime(idx === 0 ? 0.36 : 0.19, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
        o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.052);
      });
      playNoiseBurst(ctx, now, 1280 * jitter, 2.8, 0.022, 0.25);
    } else if (type === 'blue') {
      playNoiseBurst(ctx, now, 3600 * jitter, 2.8, 0.015, 0.38);
      var p = ctx.createOscillator(), pg = ctx.createGain();
      p.type = 'square'; p.frequency.setValueAtTime(2350 * jitter, now); p.frequency.exponentialRampToValueAtTime(920, now + 0.016);
      pg.gain.setValueAtTime(0.11, now); pg.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      p.connect(pg).connect(masterOut); p.start(now); p.stop(now + 0.02);
      playNoiseBurst(ctx, now + 0.011, 920 * sp, 1.7, 0.024, 0.22);
    } else {
      var ro = ctx.createOscillator(), rg = ctx.createGain();
      ro.type = 'sine'; ro.frequency.setValueAtTime(740 * jitter * sp, now); ro.frequency.exponentialRampToValueAtTime(1440 * jitter * sp, now + 0.03);
      rg.gain.setValueAtTime(0.24, now); rg.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      ro.connect(rg).connect(masterOut); ro.start(now); ro.stop(now + 0.058);
      playNoiseBurst(ctx, now, 1750 * jitter, 3.0, 0.016, 0.14);
    }
  }
  function playKeyUp(type, isSpace) {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime, sp = isSpace ? 0.85 : 1.0;
    playNoiseBurst(ctx, now, (type === 'blue' ? 2800 : 1900) * sp, 2.6, 0.014, 0.11);
    if (isSpace) playNoiseBurst(ctx, now + 0.004, 720, 2.0, 0.018, 0.09);
  }

  var keycapGrid = document.getElementById('keycap-grid'), kbChassis = document.getElementById('kb-chassis'), kbWell = document.getElementById('kb-well');
  var kbSwitchLabel = document.getElementById('kb-switch-label'), kbThemeLabel = document.getElementById('kb-theme-label'), kbThemeSwatch = document.getElementById('kb-theme-swatch');
  var kbPointers = {}; // pointerId -> btn (true multi-touch!)

  function pressKeyEl(btn) {
    if (!btn || btn.classList.contains('pressed')) return;
    var isSpace = btn.getAttribute('data-space') === '1';
    btn.classList.add('pressed'); btn.parentElement.classList.add('lit');
    playKeyDown(currentSwitch, isSpace);
    triggerHaptic(isSpace ? 'heavy' : currentSwitch === 'rain' ? 'light' : 'medium');
  }
  function releaseKeyEl(btn) {
    if (!btn || !btn.classList.contains('pressed')) return;
    var isSpace = btn.getAttribute('data-space') === '1';
    btn.classList.remove('pressed'); btn.parentElement.classList.remove('lit');
    playKeyUp(currentSwitch, isSpace);
  }
  function renderKeycaps() {
    var theme = kcThemes[currentKcTheme];
    kbChassis.style.background = theme.chassis; kbWell.style.background = theme.well;
    kbSwitchLabel.textContent = switchLabels[currentSwitch]; kbThemeLabel.textContent = theme.name;
    kbThemeSwatch.style.background = theme.swatch;
    keycapGrid.innerHTML = '';
    keyLayout.forEach(function (k) {
      var isSpace = k.type === 'space';
      var pal = k.type === 'accent' ? theme.accent : k.type === 'mod' ? theme.mod : theme.normal;
      var slot = document.createElement('div'); slot.className = 'key-slot' + (isSpace ? ' space-slot' : '');
      var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pbt-key';
      btn.setAttribute('data-space', isSpace ? '1' : '0'); btn.style.background = pal.skirt;
      var dish = document.createElement('div'); dish.className = 'pbt-dish'; dish.style.background = pal.dish; dish.style.color = pal.fg;
      dish.innerHTML = '<span class="k-main">' + k.label + '</span><span class="k-sub">' + k.sub + '</span>';
      btn.appendChild(dish); slot.appendChild(btn); keycapGrid.appendChild(slot);
    });
  }
  document.getElementById('btn-cycle-switch').addEventListener('click', function () {
    swIdx = (swIdx + 1) % switchOrder.length; currentSwitch = switchOrder[swIdx];
    kbSwitchLabel.textContent = switchLabels[currentSwitch];
    playKeyDown(currentSwitch, false);
    setTimeout(function () { playKeyUp(currentSwitch, false); }, 70);
    setTimeout(function () { playKeyDown(currentSwitch, false); }, 150);
    triggerHaptic('light');
  });
  document.getElementById('btn-cycle-theme').addEventListener('click', function () {
    thIdx = (thIdx + 1) % themeOrder.length; currentKcTheme = themeOrder[thIdx];
    renderKeycaps(); playSoftTick(); triggerHaptic('light');
  });
  keycapGrid.addEventListener('pointerdown', function (e) {
    var btn = e.target.closest ? e.target.closest('.pbt-key') : null; if (!btn) return;
    e.preventDefault(); kbPointers[e.pointerId] = btn; pressKeyEl(btn);
  });
  keycapGrid.addEventListener('pointermove', function (e) {
    if (!kbPointers[e.pointerId]) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var btn = el && el.closest ? el.closest('.pbt-key') : null;
    if (btn !== kbPointers[e.pointerId]) {
      releaseKeyEl(kbPointers[e.pointerId]);
      kbPointers[e.pointerId] = btn;
      if (btn) pressKeyEl(btn);
    }
  });
  function releaseKbPtr(e) {
    if (kbPointers[e.pointerId]) { releaseKeyEl(kbPointers[e.pointerId]); delete kbPointers[e.pointerId]; }
  }
  window.addEventListener('pointerup', releaseKbPtr); window.addEventListener('pointercancel', releaseKbPtr);
  renderKeycaps();

  // =========================================================
  // 3. BLOWN GLASS WIND CHIME (FULL-STAGE SWIPE + POETRY STRIP)
  // =========================================================
  var stageChime = document.getElementById('stage-chime');
  var chimeEl = document.getElementById('chime-pendulum'), chimeLowerEl = document.getElementById('chime-lower');
  var glassBell = document.getElementById('glass-bell'), breezeDot = document.getElementById('breeze-dot');
  var btnAutoBreeze = document.getElementById('btn-auto-breeze');
  var chimeFreqs = [1318.51, 1567.98, 1760.0, 2093.0, 2349.32];
  var bellAngle = 0, bellVel = 0, stripAngle = 0, stripVel = 0, breezeInt = null;

  var chimePoems = ['清风来', '顺颂时宜', '岁岁平安', '好运莲莲', '且听风吟'];
  var poemIdx = 0;
  document.getElementById('btn-chime-poem').addEventListener('click', function (e) {
    e.stopPropagation();
    poemIdx = (poemIdx + 1) % chimePoems.length;
    document.getElementById('chime-poem-text').textContent = chimePoems[poemIdx];
    ringGlassChime(); triggerHaptic('light');
  });

  var chimeColors = [
    { name: '铃色：樱花粉 ↻', bg: 'radial-gradient(ellipse 35% 48% at 28% 34%, rgba(255,255,255,0.95), transparent), linear-gradient(180deg, rgba(251,207,218,0.68), rgba(244,182,198,0.22))', bd: 'rgba(236,164,182,0.58)' },
    { name: '铃色：苏打蓝 ↻', bg: 'radial-gradient(ellipse 35% 48% at 28% 34%, rgba(255,255,255,0.95), transparent), linear-gradient(180deg, rgba(196,232,252,0.66), rgba(146,204,238,0.22))', bd: 'rgba(138,196,232,0.58)' },
    { name: '铃色：蜜桃珀 ↻', bg: 'radial-gradient(ellipse 35% 48% at 28% 34%, rgba(255,255,255,0.95), transparent), linear-gradient(180deg, rgba(254,220,188,0.68), rgba(242,188,144,0.22))', bd: 'rgba(234,178,132,0.58)' }
  ];
  var chimeColIdx = 0;
  document.getElementById('btn-chime-color').addEventListener('click', function (e) {
    e.stopPropagation();
    chimeColIdx = (chimeColIdx + 1) % chimeColors.length;
    var c = chimeColors[chimeColIdx];
    glassBell.style.background = c.bg; glassBell.style.borderColor = c.bd;
    this.textContent = c.name; ringGlassChime(); triggerHaptic('light');
  });

  function ringGlassChime(dir, power) {
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime, base = chimeFreqs[Math.floor(Math.random() * chimeFreqs.length)];
      playNoiseBurst(ctx, now, 5200, 3.0, 0.008, 0.08);
      [[1, 0.14, 2.1], [2.756, 0.055, 0.9], [5.4, 0.02, 0.45]].forEach(function (m) {
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(base * m[0], now);
        g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(m[1], now + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, now + m[2]);
        o.connect(g).connect(masterOut); g.connect(echoSend); o.start(now); o.stop(now + m[2] + 0.05);
      });
    }
    var sign = dir || (Math.random() > 0.5 ? 1 : -1), p = power || 1;
    bellVel += sign * (1.4 + Math.random() * 0.7) * p;
    stripVel += sign * (2.5 + Math.random() * 1.1) * p;
  }

  var chimeSwipeX = null, lastBlowTime = 0;
  stageChime.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    chimeSwipeX = e.clientX;
    ringGlassChime(); triggerHaptic('light');
  });
  stageChime.addEventListener('pointermove', function (e) {
    if (chimeSwipeX === null) return;
    var dx = e.clientX - chimeSwipeX;
    if (Math.abs(dx) > 26 && Date.now() - lastBlowTime > 160) {
      lastBlowTime = Date.now();
      chimeSwipeX = e.clientX;
      ringGlassChime(dx > 0 ? 1 : -1, Math.min(1.6, Math.abs(dx) / 36));
      triggerHaptic('light');
    }
  });
  window.addEventListener('pointerup', function () { chimeSwipeX = null; });

  btnAutoBreeze.addEventListener('click', function () {
    if (breezeInt) {
      clearInterval(breezeInt); breezeInt = null; breezeDot.classList.remove('on');
      btnAutoBreeze.textContent = '自动微风：关'; btnAutoBreeze.classList.remove('on');
    } else {
      ringGlassChime(1); breezeInt = setInterval(function () { ringGlassChime(); }, 2500);
      breezeDot.classList.add('on'); btnAutoBreeze.textContent = '自动微风：开'; btnAutoBreeze.classList.add('on');
    }
    triggerHaptic('light');
  });

  // =========================================================
  // 4. HEALING WOODEN FISH + DAILY FORTUNE SLIP
  // =========================================================
  var meritWords = ['烦恼 -1', '暴富 +1', '好运 +1', '上岸 +1', '水逆退散', '心静 +1'];
  var meritIdx = 0;
  var meritCount = Number(localStorage.getItem('xhs_merit_count') || 0);
  var meritEl = document.getElementById('merit-count'); meritEl.textContent = String(meritCount);
  var fishStage = document.getElementById('fish-stage'), fishBtn = document.getElementById('btn-wooden-fish'), fishMallet = document.getElementById('fish-mallet');
  var btnFishWord = document.getElementById('btn-fish-word'), btnFishAuto = document.getElementById('btn-fish-auto');
  var fishAutoInt = null;

  var fortunes = [
    { rank: '上上签', title: '万事顺遂', poem: '风来花自开，所念皆如愿。<br>今日宜放空、宜喝一杯喜欢的温饮。' },
    { rank: '大吉签', title: '好事将近', poem: '所有温柔的坚持都在悄悄发芽。<br>这周会有意想不到的小惊喜。' },
    { rank: '财运签', title: '喜气盈门', poem: '烦恼清零，钱包渐鼓。<br>今日宜奖励自己一份甜甜的下午茶。' },
    { rank: '心静签', title: '岁岁安澜', poem: '慢一点也没关系，云朵从不赶路。<br>今晚一定会睡一个很香的觉。' }
  ];
  var fortuneModal = document.getElementById('fortune-modal');
  function openFortuneSlip() {
    var f = fortunes[Math.floor(Math.random() * fortunes.length)];
    document.getElementById('fortune-rank').textContent = f.rank;
    document.getElementById('fortune-title').textContent = f.title;
    document.getElementById('fortune-poem').innerHTML = f.poem;
    var now = new Date();
    document.getElementById('fortune-date').textContent = now.getFullYear() + '.' + String(now.getMonth() + 1).padStart(2, '0') + '.' + String(now.getDate()).padStart(2, '0');
    fortuneModal.classList.remove('hidden'); fortuneModal.setAttribute('aria-hidden', 'false');
    ringGlassChime(1, 0.8); triggerHaptic('medium');
  }
  document.getElementById('btn-draw-fortune').addEventListener('click', openFortuneSlip);
  document.getElementById('btn-close-fortune').addEventListener('click', function () {
    fortuneModal.classList.add('hidden'); fortuneModal.setAttribute('aria-hidden', 'true');
  });

  function knockFish() {
    fishMallet.classList.add('striking'); fishBtn.classList.add('struck');
    setTimeout(function () { fishMallet.classList.remove('striking'); fishBtn.classList.remove('struck'); }, 95);
    triggerHaptic('medium');
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime; playNoiseBurst(ctx, now, 1350, 3.2, 0.012, 0.32);
      [[435, 0.42, 0.11], [1160, 0.18, 0.048]].forEach(function (cfg) {
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(cfg[0] * (0.98 + Math.random() * 0.04), now); o.frequency.exponentialRampToValueAtTime(cfg[0] * 0.68, now + cfg[2]);
        g.gain.setValueAtTime(cfg[1], now); g.gain.exponentialRampToValueAtTime(0.001, now + cfg[2]);
        o.connect(g).connect(masterOut); o.start(now); o.stop(now + cfg[2] + 0.02);
      });
    }
    meritCount += 1; meritEl.textContent = String(meritCount);
    try { localStorage.setItem('xhs_merit_count', String(meritCount)); } catch (e) {}
    var sp = document.createElement('span'); sp.className = 'float-word';
    sp.textContent = meritWords[meritIdx];
    fishStage.appendChild(sp); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 940);
    if (meritCount > 0 && meritCount % 18 === 0) setTimeout(openFortuneSlip, 320);
  }
  fishStage.addEventListener('pointerdown', function (e) { e.preventDefault(); knockFish(); });
  btnFishWord.addEventListener('click', function () {
    meritIdx = (meritIdx + 1) % meritWords.length;
    btnFishWord.textContent = meritWords[meritIdx] + ' ↻';
    playSoftTick(); triggerHaptic('light');
  });
  btnFishAuto.addEventListener('click', function () {
    if (fishAutoInt) {
      clearInterval(fishAutoInt); fishAutoInt = null;
      btnFishAuto.textContent = '自动轻敲：关'; btnFishAuto.classList.remove('on');
    } else {
      knockFish(); fishAutoInt = setInterval(knockFish, 1100);
      btnFishAuto.textContent = '自动轻敲：开'; btnFishAuto.classList.add('on');
    }
    triggerHaptic('light');
  });

  // =========================================================
  // 5. BRASS SINGING BOWL (VISUAL ORBITING MALLET + RUB)
  // =========================================================
  var btnBowl = document.getElementById('btn-singing-bowl'), bowlAura = document.getElementById('bowl-aura');
  var bowlMallet = document.getElementById('bowl-mallet'), bowlOrbit = document.getElementById('bowl-mallet-orbit'), bowlRubRing = document.getElementById('bowl-rub-ring');
  var rubOscs = null, rubGain = null, rubTimer = null, rubHapticInt = null;

  function strikeBowl() {
    bowlMallet.classList.add('striking'); btnBowl.classList.add('struck');
    setTimeout(function () { bowlMallet.classList.remove('striking'); btnBowl.classList.remove('struck'); }, 110);
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime; playNoiseBurst(ctx, now, 280, 1.5, 0.025, 0.16);
      [[216, 0.22, 4.8], [217.6, 0.16, 4.4], [432, 0.12, 3.6], [434.2, 0.09, 3.2], [595.5, 0.05, 2.2]].forEach(function (cfg) {
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(cfg[0], now);
        g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(cfg[1], now + 0.045); g.gain.exponentialRampToValueAtTime(0.0006, now + cfg[2]);
        o.connect(g).connect(masterOut); g.connect(echoSend); o.start(now); o.stop(now + cfg[2] + 0.1);
      });
    }
    if (bowlAura.animate) bowlAura.animate([{ opacity: 0.85, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 1650, easing: 'cubic-bezier(0.22,1,0.36,1)' });
  }
  function startBowlRub() {
    var ctx = ensureAudio(); if (!ctx || rubOscs) return;
    bowlOrbit.classList.add('rubbing'); bowlRubRing.classList.add('rubbing');
    var now = ctx.currentTime; rubGain = ctx.createGain(); rubGain.gain.setValueAtTime(0.001, now); rubGain.gain.linearRampToValueAtTime(0.18, now + 0.9);
    rubGain.connect(masterOut); rubGain.connect(echoSend);
    rubOscs = [432, 434.5, 648].map(function (fr) { var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(fr, now); o.connect(rubGain); o.start(now); return o; });
    rubHapticInt = setInterval(function () { triggerHaptic('light'); }, 450);
  }
  function stopBowlRub() {
    if (rubTimer) { clearTimeout(rubTimer); rubTimer = null; }
    if (rubHapticInt) { clearInterval(rubHapticInt); rubHapticInt = null; }
    bowlOrbit.classList.remove('rubbing'); bowlRubRing.classList.remove('rubbing');
    if (rubGain && audioCtx) {
      var now = audioCtx.currentTime; rubGain.gain.cancelScheduledValues(now); rubGain.gain.setTargetAtTime(0.0001, now, 0.35);
      var old = rubOscs; setTimeout(function () { if (old) old.forEach(function (o) { try { o.stop(); } catch (e) {} }); }, 1400);
      rubOscs = null; rubGain = null;
    }
  }
  btnBowl.addEventListener('pointerdown', function (e) {
    e.preventDefault(); if (rubTimer) clearTimeout(rubTimer);
    strikeBowl(); triggerHaptic('medium');
    rubTimer = setTimeout(startBowlRub, 260);
  });
  window.addEventListener('pointerup', stopBowlRub); window.addEventListener('pointercancel', stopBowlRub);

  // =========================================================
  // 6 & 7. KALIMBA (MULTI-TOUCH) & PEARL HANDPAN (GLIDE + GLAZE)
  // =========================================================
  var scaleOrder = ['major', 'sakura', 'deep'], scaleNames = { major: '晴日治愈', sakura: '樱吹雪', deep: '深海晚安' };
  var scales = {
    major: [{ j: '1', n: 'D3', freq: 146.83 }, { j: '5', n: 'A3', freq: 220 }, { j: '6', n: 'B3', freq: 246.94 }, { j: '1·', n: 'D4', freq: 293.66 }, { j: '2·', n: 'E4', freq: 329.63 }, { j: '3·', n: 'F#4', freq: 369.99 }, { j: '5·', n: 'A4', freq: 440 }, { j: '6·', n: 'B4', freq: 493.88 }, { j: '1:', n: 'D5', freq: 587.33 }],
    sakura: [{ j: '1', n: 'D3', freq: 146.83 }, { j: '5', n: 'A3', freq: 220 }, { j: '6♭', n: 'Bb3', freq: 233.08 }, { j: '1·', n: 'D4', freq: 293.66 }, { j: '2·', n: 'E4', freq: 329.63 }, { j: '3♭', n: 'F4', freq: 349.23 }, { j: '5·', n: 'A4', freq: 440 }, { j: '6♭', n: 'Bb4', freq: 466.16 }, { j: '1:', n: 'D5', freq: 587.33 }],
    deep: [{ j: '1', n: 'C3', freq: 130.81 }, { j: '5', n: 'G3', freq: 196 }, { j: '7♭', n: 'Bb3', freq: 233.08 }, { j: '1·', n: 'C4', freq: 261.63 }, { j: '2·', n: 'D4', freq: 293.66 }, { j: '3♭', n: 'Eb4', freq: 311.13 }, { j: '5·', n: 'G4', freq: 392 }, { j: '7♭', n: 'Bb4', freq: 466.16 }, { j: '1:', n: 'C5', freq: 523.25 }]
  };
  var scaleIdx = 0, currentScale = 'major';

  function playHandpanNote(freq) {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime; playNoiseBurst(ctx, now, 320, 1.4, 0.018, 0.22);
    var out = ctx.createGain(); out.gain.setValueAtTime(0.001, now); out.gain.linearRampToValueAtTime(0.38, now + 0.016); out.gain.exponentialRampToValueAtTime(0.0008, now + 2.7);
    out.connect(masterOut); out.connect(echoSend);
    [[1, 0.65, 2.6], [1.003, 0.18, 2.2], [2.0, 0.24, 1.4], [2.995, 0.09, 0.9]].forEach(function (cfg) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(freq * cfg[0], now);
      g.gain.setValueAtTime(cfg[1], now); g.gain.exponentialRampToValueAtTime(0.0005, now + cfg[2]);
      o.connect(g).connect(out); o.start(now); o.stop(now + cfg[2] + 0.05);
    });
  }
  function playKalimbaNote(freq) {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime, f = freq * 2; playNoiseBurst(ctx, now, 4400, 2.4, 0.01, 0.14);
    var out = ctx.createGain(); out.gain.setValueAtTime(0.001, now); out.gain.linearRampToValueAtTime(0.36, now + 0.004); out.gain.exponentialRampToValueAtTime(0.0008, now + 1.7);
    out.connect(masterOut); out.connect(echoSend);
    var o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(f, now);
    var o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2.86, now);
    var g2 = ctx.createGain(); g2.gain.setValueAtTime(0.15, now); g2.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);
    var oBox = ctx.createOscillator(); oBox.type = 'sine'; oBox.frequency.setValueAtTime(f * 0.5, now);
    var gBox = ctx.createGain(); gBox.gain.setValueAtTime(0.09, now); gBox.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);
    o1.connect(out); o2.connect(g2).connect(out); oBox.connect(gBox).connect(out);
    o1.start(now); o2.start(now); oBox.start(now); o1.stop(now + 1.75); o2.stop(now + 0.15); oBox.stop(now + 0.32);
  }

  var rippleCanvas = document.getElementById('melody-ripple-canvas'), rippleCtx = rippleCanvas.getContext('2d'), ripples = [];
  function resizeRippleCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    rippleCanvas.width = Math.floor(window.innerWidth * dpr);
    rippleCanvas.height = Math.floor(window.innerHeight * dpr);
    rippleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeRippleCanvas);

  var handpanRing = document.getElementById('handpan-ring'), kalimbaTinesEl = document.getElementById('kalimba-tines');
  function buildMelody() {
    var notes = scales[currentScale];
    document.querySelector('#stage-handpan [data-note-idx="0"] .note-label').textContent = notes[0].j;
    handpanRing.innerHTML = '';
    for (var i = 1; i <= 8; i++) {
      var angle = ((i - 1) / 8) * Math.PI * 2 - Math.PI / 2;
      var pad = document.createElement('button'); pad.type = 'button'; pad.setAttribute('data-note-idx', String(i)); pad.setAttribute('data-inst', 'handpan'); pad.className = 'tone-field ring-pad';
      pad.style.left = (50 + Math.cos(angle) * 35.5) + '%'; pad.style.top = (50 + Math.sin(angle) * 35.5) + '%';
      pad.innerHTML = '<span class="note-label">' + notes[i].j + '</span>'; handpanRing.appendChild(pad);
    }
    var order = [7, 5, 3, 1, 0, 2, 4, 6, 8]; kalimbaTinesEl.innerHTML = '';
    order.forEach(function (nIdx, pos) {
      var tine = document.createElement('button'); tine.type = 'button'; tine.setAttribute('data-note-idx', String(nIdx)); tine.setAttribute('data-inst', 'kalimba'); tine.className = 'spring-tine';
      tine.style.height = (182 - Math.abs(pos - 4) * 14) + 'px';
      tine.innerHTML = '<span>' + notes[nIdx].j + '</span><span class="tine-sub">' + notes[nIdx].n + '</span>';
      kalimbaTinesEl.appendChild(tine);
    });
  }

  var melodyPointers = {}; // pointerId -> last pad/tine (multi-touch + glide!)
  function pluckPad(pad, cx, cy) {
    if (!pad) return;
    var note = scales[currentScale][Number(pad.getAttribute('data-note-idx'))]; if (!note) return;
    var inst = pad.getAttribute('data-inst') || activeObject;
    triggerHaptic('light');
    if (inst === 'handpan') { playHandpanNote(note.freq); pad.classList.add('hit'); setTimeout(function () { pad.classList.remove('hit'); }, 150); }
    else { playKalimbaNote(note.freq); pad.classList.remove('vibrating'); void pad.offsetWidth; pad.classList.add('vibrating'); }
    ripples.push({ x: cx || window.innerWidth / 2, y: cy || window.innerHeight / 2, rad: 18, alpha: 0.45 });
  }

  ['stage-handpan', 'stage-kalimba'].forEach(function (stageId) {
    var st = document.getElementById(stageId);
    st.addEventListener('pointerdown', function (e) {
      var pad = e.target.closest ? e.target.closest('[data-note-idx]') : null; if (!pad) return;
      e.preventDefault(); melodyPointers[e.pointerId] = pad; pluckPad(pad, e.clientX, e.clientY);
    });
    st.addEventListener('pointermove', function (e) {
      if (!melodyPointers[e.pointerId]) return;
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var pad = el && el.closest ? el.closest('[data-note-idx]') : null;
      if (pad && pad !== melodyPointers[e.pointerId]) { melodyPointers[e.pointerId] = pad; pluckPad(pad, e.clientX, e.clientY); }
    });
  });
  function clearMelodyPtr(e) { delete melodyPointers[e.pointerId]; }
  window.addEventListener('pointerup', clearMelodyPtr); window.addEventListener('pointercancel', clearMelodyPtr);

  var btnScaleHandpan = document.getElementById('btn-scale-handpan'), btnScaleKalimba = document.getElementById('btn-scale-kalimba');
  function cycleScale(isKalimba) {
    scaleIdx = (scaleIdx + 1) % scaleOrder.length; currentScale = scaleOrder[scaleIdx];
    var txt = '曲风：' + scaleNames[currentScale] + ' ↻';
    btnScaleHandpan.textContent = txt; btnScaleKalimba.textContent = txt;
    buildMelody(); triggerHaptic('light');
    // Auto 4-note ascending arpeggio preview!
    [0, 3, 5, 6].forEach(function (ni, k) {
      setTimeout(function () {
        var f = scales[currentScale][ni].freq;
        if (isKalimba) playKalimbaNote(f); else playHandpanNote(f);
      }, k * 110);
    });
  }
  btnScaleHandpan.addEventListener('click', function () { cycleScale(false); });
  btnScaleKalimba.addEventListener('click', function () { cycleScale(true); });

  var panGlazes = [
    { name: '釉色：雾霾蓝 ↻', bg: 'radial-gradient(circle at 34% 26%, #c6d8e3, #7c95a8 52%, #52687a 100%)' },
    { name: '釉色：香槟金 ↻', bg: 'radial-gradient(circle at 34% 26%, #f0dfc4, #c2a67d 52%, #8a704c 100%)' },
    { name: '釉色：晚霞铜 ↻', bg: 'radial-gradient(circle at 34% 26%, #e3c2be, #a87b78 52%, #6d4b4a 100%)' }
  ];
  var glazeIdx = 0;
  document.getElementById('btn-pan-glaze').addEventListener('click', function () {
    glazeIdx = (glazeIdx + 1) % panGlazes.length;
    document.getElementById('handpan-shell').style.background = panGlazes[glazeIdx].bg;
    this.textContent = panGlazes[glazeIdx].name; playSoftTick(); triggerHaptic('light');
  });
  buildMelody();

  // =========================================================
  // 8. IRIDESCENT BUBBLE WRAP (GAP-START SWIPE + LUCKY BUBBLES)
  // =========================================================
  var bubbleGrid = document.getElementById('bubble-grid'), bubbleSheetBox = document.getElementById('bubble-sheet-box');
  var bubbleLeftEl = document.getElementById('bubble-left'), bubbleDragging = false;
  var bubbleThemes = [
    { name: '膜色：草莓虹彩 ↻', bg: 'linear-gradient(135deg, rgba(255,234,242,0.78), rgba(226,242,255,0.46))' },
    { name: '膜色：海盐冰蓝 ↻', bg: 'linear-gradient(135deg, rgba(220,242,255,0.78), rgba(236,248,255,0.46))' },
    { name: '膜色：蜜桃极光 ↻', bg: 'linear-gradient(135deg, rgba(255,238,224,0.78), rgba(248,226,244,0.48))' }
  ];
  var bubbleThemeIdx = 0;

  function popBubbleEl(b) {
    if (!b || b.classList.contains('popped')) return;
    b.classList.add('popped');
    var ring = document.createElement('span'); ring.className = 'pop-burst'; b.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 280);
    var ctx = ensureAudio();
    if (ctx) {
      var now = ctx.currentTime, base = 220 + Math.random() * 190;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base, now); o.frequency.exponentialRampToValueAtTime(base * 3.1, now + 0.018);
      g.gain.setValueAtTime(0.38, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.028);
      playNoiseBurst(ctx, now + 0.004, 2400 + Math.random() * 600, 1.5, 0.016, 0.24);
    }
    if (b.classList.contains('lucky')) {
      showToast('✨ 捏到星光彩蛋泡 · 今日烦恼 -1');
      ringGlassChime(1, 0.5);
    }
    triggerHaptic('medium');
    var left = bubbleGrid.querySelectorAll('.real-bubble:not(.popped)').length;
    bubbleLeftEl.textContent = String(left);
    if (left === 0) { showToast('全部捏爆啦 ✨ 正在铺新膜'); setTimeout(buildBubbles, 700); }
  }
  function buildBubbles() {
    bubbleGrid.innerHTML = '';
    var lucky1 = Math.floor(Math.random() * 15), lucky2 = 15 + Math.floor(Math.random() * 15);
    for (var i = 0; i < 30; i++) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'real-bubble' + (i === lucky1 || i === lucky2 ? ' lucky' : '');
      b.setAttribute('aria-label', '气泡'); bubbleGrid.appendChild(b);
    }
    bubbleLeftEl.textContent = '30';
  }
  // Start dragging even from gaps between bubbles!
  bubbleGrid.addEventListener('pointerdown', function (e) {
    e.preventDefault(); bubbleDragging = true;
    var b = e.target.closest ? e.target.closest('.real-bubble') : null;
    if (b) popBubbleEl(b);
  });
  bubbleGrid.addEventListener('pointermove', function (e) {
    if (!bubbleDragging) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var b = el && el.closest ? el.closest('.real-bubble') : null;
    if (b) popBubbleEl(b);
  });
  function endBubbleDrag() { bubbleDragging = false; }
  window.addEventListener('pointerup', endBubbleDrag); window.addEventListener('pointercancel', endBubbleDrag);
  document.getElementById('btn-refill-bubbles').addEventListener('click', function () {
    buildBubbles(); var ctx = ensureAudio(); if (ctx) playNoiseBurst(ctx, ctx.currentTime, 2200, 1.0, 0.2, 0.12); triggerHaptic('light');
  });
  document.getElementById('btn-bubble-theme').addEventListener('click', function () {
    bubbleThemeIdx = (bubbleThemeIdx + 1) % bubbleThemes.length;
    bubbleSheetBox.style.background = bubbleThemes[bubbleThemeIdx].bg;
    this.textContent = bubbleThemes[bubbleThemeIdx].name; playSoftTick(); triggerHaptic('light');
  });
  buildBubbles();

  // =========================================================
  // 9. RETRO CREAM SWITCH CONSOLE (SAFE RESET + TAP DIAL)
  // =========================================================
  function playToggleSnap(isOn) {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime;
    playNoiseBurst(ctx, now, isOn ? 2900 : 2100, 3.6, 0.012, 0.34);
    playNoiseBurst(ctx, now + 0.019, isOn ? 1250 : 880, 2.2, 0.024, 0.34);
    var thump = ctx.createOscillator(), tg = ctx.createGain();
    thump.type = 'triangle'; thump.frequency.setValueAtTime(isOn ? 210 : 165, now + 0.019); thump.frequency.exponentialRampToValueAtTime(70, now + 0.052);
    tg.gain.setValueAtTime(0.24, now + 0.019); tg.gain.exponentialRampToValueAtTime(0.001, now + 0.056);
    thump.connect(tg).connect(masterOut); thump.start(now + 0.019); thump.stop(now + 0.06);
  }
  Array.prototype.forEach.call(document.querySelectorAll('.chrome-toggle'), function (sw) {
    var startY = 0, toggled = false;
    function setToggle(val) {
      if ((sw.getAttribute('data-on') === 'true') === val) return;
      sw.setAttribute('data-on', String(val));
      sw.parentElement.querySelector('.jewel-led').classList.toggle('on', val);
      playToggleSnap(val); triggerHaptic('heavy');
    }
    sw.addEventListener('pointerdown', function (e) { e.preventDefault(); startY = e.clientY; toggled = false; if (sw.setPointerCapture) sw.setPointerCapture(e.pointerId); });
    sw.addEventListener('pointermove', function (e) {
      var dy = e.clientY - startY;
      if (dy < -14) { setToggle(true); startY = e.clientY; toggled = true; }
      else if (dy > 14) { setToggle(false); startY = e.clientY; toggled = true; }
    });
    sw.addEventListener('pointerup', function () { if (!toggled) setToggle(sw.getAttribute('data-on') !== 'true'); });
  });

  var dialTicksEl = document.getElementById('dial-ticks');
  for (var tIdx = 0; tIdx < 24; tIdx++) {
    var tk = document.createElement('span'); tk.className = 'dial-tick' + (tIdx % 6 === 0 ? ' major' : '');
    tk.style.transform = 'rotate(' + (tIdx * 15) + 'deg)'; dialTicksEl.appendChild(tk);
  }
  var rotaryKnob = document.getElementById('rotary-knob'), rotaryIndicator = document.getElementById('rotary-indicator'), dialStepEl = document.getElementById('dial-step');
  var dialTargetDeg = 0, dialCurrentDeg = 0, dialStep = 0, draggingDial = false, dialMoved = false, lastDialX = 0, lastDialY = 0;

  function playDetentClick() {
    var ctx = ensureAudio(); if (!ctx) return;
    var now = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(3600 + Math.random() * 280, now); o.frequency.exponentialRampToValueAtTime(1400, now + 0.008);
    g.gain.setValueAtTime(0.16, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.011);
    o.connect(g).connect(masterOut); o.start(now); o.stop(now + 0.012);
    playNoiseBurst(ctx, now, 2800, 4.5, 0.007, 0.22);
  }
  function advanceDial(deltaDeg) {
    dialTargetDeg += deltaDeg;
    var newStep = Math.round(dialTargetDeg / 15);
    if (newStep !== dialStep) {
      dialStep = newStep;
      var display = ((dialStep % 24) + 24) % 24;
      dialStepEl.textContent = '档位 ' + (display < 10 ? '0' : '') + display;
      playDetentClick(); triggerHaptic('light');
    }
  }
  rotaryKnob.addEventListener('pointerdown', function (e) { e.preventDefault(); draggingDial = true; dialMoved = false; lastDialX = e.clientX; lastDialY = e.clientY; if (rotaryKnob.setPointerCapture) rotaryKnob.setPointerCapture(e.pointerId); });
  rotaryKnob.addEventListener('pointermove', function (e) {
    if (!draggingDial) return;
    var dx = e.clientX - lastDialX, dy = e.clientY - lastDialY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dialMoved = true;
    lastDialX = e.clientX; lastDialY = e.clientY;
    advanceDial((dx - dy) * 1.25);
  });
  function releaseDial() {
    if (!draggingDial) return;
    draggingDial = false;
    if (!dialMoved) advanceDial(15); // single tap advances 1 detent!
    dialTargetDeg = Math.round(dialTargetDeg / 15) * 15;
  }
  rotaryKnob.addEventListener('pointerup', releaseDial); rotaryKnob.addEventListener('pointercancel', releaseDial);

  var expCount = 0, shutterCountEl = document.getElementById('shutter-count'), brassResetTimer = null;
  function updateShutterTxt() { var s = String(expCount); while (s.length < 3) s = '0' + s; shutterCountEl.textContent = '已拍 ' + s; }
  function bindShutter(btn, isRed) {
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); btn.classList.add('pressed');
      if (isRed) { expCount += 1; updateShutterTxt(); }
      else {
        brassResetTimer = setTimeout(function () { expCount = 0; updateShutterTxt(); showToast('快门计数已归零'); triggerHaptic('heavy'); }, 800);
      }
      var ctx = ensureAudio();
      if (ctx) { var now = ctx.currentTime; playNoiseBurst(ctx, now, isRed ? 3000 : 1900, 2.5, 0.014, 0.34); playNoiseBurst(ctx, now + 0.026, isRed ? 1350 : 920, 1.7, 0.028, 0.36); }
      triggerHaptic(isRed ? 'heavy' : 'medium');
    });
    function rel() {
      if (brassResetTimer) { clearTimeout(brassResetTimer); brassResetTimer = null; }
      if (!btn.classList.contains('pressed')) return;
      btn.classList.remove('pressed');
      var ctx = ensureAudio(); if (ctx) playNoiseBurst(ctx, ctx.currentTime, 2400, 3.0, 0.012, 0.12);
    }
    btn.addEventListener('pointerup', rel); btn.addEventListener('pointerleave', rel); btn.addEventListener('pointercancel', rel);
  }
  bindShutter(document.getElementById('btn-shutter-red'), true);
  bindShutter(document.getElementById('btn-shutter-brass'), false);

  // =========================================================
  // 10. POCKET MOOD BEAT BOX (8-STEP ONE-SCREEN MORANDI MATRIX)
  // =========================================================
  var tracks = [
    { id: 'chord', name: '和弦', lit: '#f2cf88', glow: 'rgba(242,207,136,0.65)' },
    { id: 'hat',   name: '沙锤', lit: '#9bc0d9', glow: 'rgba(155,192,217,0.65)' },
    { id: 'snare', name: '军鼓', lit: '#eba498', glow: 'rgba(235,164,152,0.65)' },
    { id: 'kick',  name: '鼓点', lit: '#9fc4a8', glow: 'rgba(159,196,168,0.65)' }
  ];
  var presetOrder = ['lofi', 'citypop', 'rain'];
  var presets = {
    lofi:    { name: '午后咖啡馆', bpm: 86,  grid: [[1,0,0,0,1,0,0,0],[1,1,1,0,1,1,1,0],[0,0,1,0,0,0,1,0],[1,0,0,1,0,1,0,0]] },
    citypop: { name: '落日微醺',   bpm: 106, grid: [[1,0,0,1,0,0,1,0],[1,1,1,1,1,1,1,1],[0,0,1,0,0,0,1,0],[1,0,0,0,1,0,0,1]] },
    rain:    { name: '午夜失眠雨', bpm: 76,  grid: [[1,0,0,0,0,0,1,0],[0,1,0,1,0,1,0,1],[0,0,1,0,0,0,1,0],[1,0,0,0,0,1,0,0]] }
  };
  var bpmChoices = [76, 86, 106], bpmLabels = { 76: '深夜 76', 86: '慢板 86', 106: '轻快 106' };
  function cloneGrid(g) { return g.map(function (r) { return r.slice(); }); }
  var presetIdx = 0, seqGrid = cloneGrid(presets.lofi.grid), seqPlaying = false, seqStep = 0, seqBpm = 86, nextNoteTime = 0, schedulerTimer = null;
  var chordVoicings = [[261.63,329.63,392,493.88],[220,261.63,329.63,392],[174.61,220,261.63,329.63],[196,246.94,293.66,392]];

  function playDrumAt(id, step, when) {
    var ctx = ensureAudio(); if (!ctx) return;
    var t = when || ctx.currentTime;
    if (id === 'kick') {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(144, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.65, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g).connect(masterOut); o.start(t); o.stop(t + 0.26);
    } else if (id === 'snare') {
      playNoiseBurst(ctx, t, 1950, 1.1, 0.14, 0.3, 'bandpass');
      var b = ctx.createOscillator(), bg = ctx.createGain(); b.type = 'triangle'; b.frequency.setValueAtTime(205, t); b.frequency.exponentialRampToValueAtTime(115, t + 0.06);
      bg.gain.setValueAtTime(0.22, t); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.085); b.connect(bg).connect(masterOut); b.start(t); b.stop(t + 0.09);
    } else if (id === 'hat') {
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
      var hg = ctx.createGain(); hg.gain.setValueAtTime(0.1, t); hg.gain.exponentialRampToValueAtTime(0.0008, t + 0.05); hp.connect(hg).connect(masterOut);
      [263, 400, 421, 474, 587, 845].forEach(function (fr) { var so = ctx.createOscillator(); so.type = 'square'; so.frequency.setValueAtTime(fr * 1.4, t); so.connect(hp); so.start(t); so.stop(t + 0.055); });
    } else if (id === 'chord') {
      var v = chordVoicings[Math.floor(step / 2) % 4], cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t); cg.gain.linearRampToValueAtTime(0.15, t + 0.015); cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1650; cg.connect(lp).connect(masterOut); lp.connect(echoSend);
      v.forEach(function (fr) { var osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(fr, t); osc.connect(cg); osc.start(t); osc.stop(t + 0.76); });
    }
  }

  var stepLedsEl = document.getElementById('step-leds'), seqTracksEl = document.getElementById('seq-tracks'), padMatrixEls = [];
  var seqPainting = false, seqPaintVal = 1;

  function setPadState(rIdx, cIdx, val) {
    var tr = tracks[rIdx], pad = padMatrixEls[rIdx][cIdx];
    seqGrid[rIdx][cIdx] = val;
    pad.style.background = val ? tr.lit : (cIdx % 2 === 0 ? '#ede4d5' : '#e4dac9');
    pad.style.boxShadow = val ? '0 2px 0 rgba(92,72,54,0.22), 0 0 10px ' + tr.glow : '';
  }

  function renderSeq() {
    stepLedsEl.innerHTML = ''; for (var s = 0; s < 8; s++) { var led = document.createElement('div'); led.className = 'step-led'; led.setAttribute('data-led', String(s)); stepLedsEl.appendChild(led); }
    seqTracksEl.innerHTML = ''; padMatrixEls = [];
    tracks.forEach(function (tr, r) {
      padMatrixEls[r] = [];
      var row = document.createElement('div'); row.className = 'seq-row';
      var lbl = document.createElement('span'); lbl.className = 'track-label'; lbl.textContent = tr.name;
      var grid = document.createElement('div'); grid.className = 'step-grid-8';
      for (var c = 0; c < 8; c++) {
        var pad = document.createElement('button'); pad.type = 'button'; pad.className = 'silicone-pad';
        pad.setAttribute('data-r', String(r)); pad.setAttribute('data-c', String(c));
        padMatrixEls[r][c] = pad; setPadState(r, c, seqGrid[r][c]); grid.appendChild(pad);
      }
      row.appendChild(lbl); row.appendChild(grid); seqTracksEl.appendChild(row);
    });
  }

  seqTracksEl.addEventListener('pointerdown', function (e) {
    var pad = e.target.closest ? e.target.closest('.silicone-pad') : null; if (!pad) return;
    e.preventDefault();
    var r = Number(pad.getAttribute('data-r')), c = Number(pad.getAttribute('data-c'));
    seqPainting = true; seqPaintVal = seqGrid[r][c] ? 0 : 1;
    setPadState(r, c, seqPaintVal); triggerHaptic('light');
    if (seqPaintVal) playDrumAt(tracks[r].id, c);
  });
  seqTracksEl.addEventListener('pointermove', function (e) {
    if (!seqPainting) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    var pad = el && el.closest ? el.closest('.silicone-pad') : null; if (!pad) return;
    var r = Number(pad.getAttribute('data-r')), c = Number(pad.getAttribute('data-c'));
    if (seqGrid[r][c] !== seqPaintVal) {
      setPadState(r, c, seqPaintVal); triggerHaptic('light');
      if (seqPaintVal) playDrumAt(tracks[r].id, c);
    }
  });
  window.addEventListener('pointerup', function () { seqPainting = false; });

  function scheduleSeq() {
    var ctx = ensureAudio(); if (!ctx) return;
    while (nextNoteTime < ctx.currentTime + 0.1) {
      var s = seqStep, stepDur = 60 / seqBpm / 2, fireTime = nextNoteTime + ((s % 2 === 1) ? stepDur * 0.12 : 0);
      tracks.forEach(function (tr, r) { if (seqGrid[r][s] === 1) playDrumAt(tr.id, s, fireTime); });
      (function (st, delayMs) {
        setTimeout(function () {
          if (!seqPlaying) return;
          Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) { el.classList.toggle('cur', Number(el.getAttribute('data-led')) === st); });
          tracks.forEach(function (tr, r) { var p = padMatrixEls[r] && padMatrixEls[r][st]; if (p && seqGrid[r][st] === 1) { p.classList.add('pulse'); setTimeout(function () { p.classList.remove('pulse'); }, 110); } });
        }, Math.max(0, delayMs));
      })(s, (fireTime - ctx.currentTime) * 1000);
      nextNoteTime += stepDur; seqStep = (seqStep + 1) % 8;
    }
  }
  function startSeq() { var ctx = ensureAudio(); if (!ctx) return; if (schedulerTimer) clearInterval(schedulerTimer); seqPlaying = true; seqStep = 0; nextNoteTime = ctx.currentTime + 0.03; document.getElementById('btn-seq-play').textContent = '■'; schedulerTimer = setInterval(scheduleSeq, 25); }
  function stopSeq() { if (schedulerTimer) clearInterval(schedulerTimer); schedulerTimer = null; seqPlaying = false; seqStep = 0; document.getElementById('btn-seq-play').textContent = '▶'; Array.prototype.forEach.call(document.querySelectorAll('[data-led]'), function (el) { el.classList.remove('cur'); }); }

  document.getElementById('btn-seq-play').addEventListener('click', function () { triggerHaptic('medium'); if (seqPlaying) stopSeq(); else startSeq(); });
  document.getElementById('btn-seq-clear').addEventListener('click', function () { seqGrid = tracks.map(function () { return [0,0,0,0,0,0,0,0]; }); renderSeq(); playSoftTick(); });
  document.getElementById('btn-seq-random').addEventListener('click', function () {
    seqGrid = [
      Array.apply(null, Array(8)).map(function (_, i) { return (i % 4 === 0 || Math.random() < 0.22) ? 1 : 0; }),
      Array.apply(null, Array(8)).map(function () { return Math.random() < 0.6 ? 1 : 0; }),
      Array.apply(null, Array(8)).map(function (_, i) { return (i === 2 || i === 6) ? 1 : 0; }),
      Array.apply(null, Array(8)).map(function (_, i) { return (i === 0 || Math.random() < 0.3) ? 1 : 0; })
    ];
    document.getElementById('seq-preset-name').textContent = '随心即兴'; renderSeq(); if (!seqPlaying) startSeq();
  });
  document.getElementById('btn-cycle-preset').addEventListener('click', function () {
    presetIdx = (presetIdx + 1) % presetOrder.length; var p = presets[presetOrder[presetIdx]];
    seqGrid = cloneGrid(p.grid); seqBpm = p.bpm;
    document.getElementById('seq-bpm-val').textContent = bpmLabels[seqBpm] || ('节拍 ' + seqBpm);
    document.getElementById('seq-preset-name').textContent = p.name;
    renderSeq(); startSeq(); triggerHaptic('light');
  });
  document.getElementById('btn-cycle-bpm').addEventListener('click', function () {
    var idx = (bpmChoices.indexOf(seqBpm) + 1) % bpmChoices.length;
    seqBpm = bpmChoices[idx];
    document.getElementById('seq-bpm-val').textContent = bpmLabels[seqBpm];
    playSoftTick(); triggerHaptic('light');
  });
  renderSeq();

  // =========================================================
  // Unified 60fps Physics Loop
  // =========================================================
  function frameLoop() {
    if (Math.abs(dialTargetDeg - dialCurrentDeg) > 0.05) {
      dialCurrentDeg += (dialTargetDeg - dialCurrentDeg) * 0.24;
      rotaryIndicator.style.transform = 'rotate(' + dialCurrentDeg.toFixed(2) + 'deg)';
    }
    if (Math.abs(bellAngle) > 0.02 || Math.abs(bellVel) > 0.02 || Math.abs(stripAngle) > 0.02 || Math.abs(stripVel) > 0.02) {
      bellVel = (bellVel - 0.055 * bellAngle) * 0.955; bellAngle += bellVel;
      stripVel = (stripVel - 0.038 * stripAngle - 0.06 * bellVel) * 0.945; stripAngle += stripVel;
      chimeEl.style.transform = 'rotate(' + bellAngle.toFixed(2) + 'deg)';
      chimeLowerEl.style.transform = 'rotate(' + stripAngle.toFixed(2) + 'deg)';
    }
    if (ripples.length > 0 && (activeObject === 'handpan' || activeObject === 'kalimba')) {
      rippleCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ripples = ripples.filter(function (p) { return p.alpha > 0.01; });
      ripples.forEach(function (p) {
        p.rad += 2.6; p.alpha *= 0.96;
        rippleCtx.beginPath(); rippleCtx.arc(p.x, p.y, p.rad, 0, Math.PI * 2);
        rippleCtx.strokeStyle = 'rgba(218, 160, 128, 0.85)'; rippleCtx.globalAlpha = p.alpha; rippleCtx.lineWidth = 1.6; rippleCtx.stroke();
      });
      rippleCtx.globalAlpha = 1;
    }
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
})();
