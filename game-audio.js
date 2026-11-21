/* Original synthesized music and effects for Bomb Disposal. */
(() => {
  'use strict';
  const prefsKey = 'defuse-audio-v1';
  let prefs = { music: true, effects: true };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(prefsKey) || '{}') }; } catch (_) {}
  let ctx, master, musicBus, fxBus, timer, nextBeat = 0, beat = 0, lastPage = '', lastWarning = -1;
  const AC = window.AudioContext || window.webkitAudioContext;
  const music = new Audio('bomb_music_02.mp3');
  music.loop = true; music.preload = 'auto'; music.volume = 0.95;
  function playMusic() {
    if (prefs.music && !document.hidden && music.paused) {
      const result = music.play(); if (result && result.catch) result.catch(() => {});
    }
  }
  const style = document.createElement('style');
  style.textContent = '.audio-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.audio-controls button{border:1px solid #52758b;background:#203b50;color:#e3f8ff;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;min-height:36px}.audio-controls button[aria-pressed="false"]{opacity:.65}';
  document.head.appendChild(style);
  const controls = document.createElement('div');
  controls.className = 'audio-controls';
  controls.setAttribute('aria-label', '声音设置');
  controls.innerHTML = '<button type="button" data-audio="music"></button><button type="button" data-audio="effects"></button>';
  (document.querySelector('header') || document.body).appendChild(controls);
  function updateButtons() {
    controls.querySelectorAll('button').forEach(button => {
      const kind = button.dataset.audio, enabled = !!prefs[kind];
      button.setAttribute('aria-pressed', String(enabled));
      button.textContent = (kind === 'music' ? '音乐' : '音效') + (enabled ? '：开' : '：关');
    });
  }
  function init() {
    playMusic();
    if (!AC) return false;
    try {
      if (!ctx) {
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
        musicBus = ctx.createGain(); musicBus.gain.value = .55; musicBus.connect(master);
        fxBus = ctx.createGain(); fxBus.gain.value = 1; fxBus.connect(master);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    } catch (_) { return false; }
  }
  function tone(freq, start, duration, type, volume, bus, endFreq) {
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), start + .015);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    osc.connect(gain); gain.connect(bus); osc.start(start); osc.stop(start + duration + .03);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextBeat < ctx.currentTime - .2) nextBeat = ctx.currentTime + .04;
    const notes = [220, 277.18, 329.63, 415.30, 246.94, 329.63, 369.99, 493.88, 196, 246.94, 293.66, 392, 207.65, 261.63, 311.13, 392];
    while (nextBeat < ctx.currentTime + .24) {
      if (prefs.music && !document.hidden) {
        const index = beat % 32, bar = Math.floor(index / 8), step = index % 8;
        const seq = [0, 2, 1, 3, 2, 1, 3, 2];
        tone(notes[bar * 4 + seq[step]], nextBeat, .18, 'triangle', .12, musicBus);
        if (step === 0 || step === 4) tone(notes[bar * 4] / 2, nextBeat, .35, 'sine', .17, musicBus);
        if (step === 2 || step === 6) tone(notes[bar * 4 + 2] * 2, nextBeat, .10, 'sine', .045, musicBus);
      }
      beat++; nextBeat += .27;
    }
  }
  function effect(kind) {
    if (!prefs.effects || !ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + .005;
    if (kind === 'click') tone(620,t,.065,'sine',.15,fxBus,820);
    if (kind === 'error') { tone(230,t,.17,'triangle',.23,fxBus,150); tone(175,t+.10,.18,'sine',.12,fxBus,120); }
    if (kind === 'step') { [440,554,659].forEach((n,i)=>tone(n,t+i*.09,.25,'triangle',.17,fxBus)); }
    if (kind === 'win') { [392,494,587,784].forEach((n,i)=>tone(n,t+i*.12,.4,'triangle',.20,fxBus)); }
    if (kind === 'lose') { [370,294,220,165].forEach((n,i)=>tone(n,t+i*.16,.38,'triangle',.20,fxBus)); }
    if (kind === 'tick') tone(880,t,.075,'sine',.12,fxBus);
  }
  updateButtons();
  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-audio]'); if (!button) return;
    const kind = button.dataset.audio; prefs[kind] = !prefs[kind];
    try { localStorage.setItem(prefsKey, JSON.stringify(prefs)); } catch (_) {}
    if (kind === 'music' && !prefs.music) music.pause();
    init(); updateButtons(); if (kind === 'effects' && prefs.effects) effect('click');
  });
  // Some mobile browsers only unlock audio on the completed click or touch gesture.
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.audio-controls')) init();
  }, { capture: true, passive: true });
  document.addEventListener('click', event => {
    if (event.target.closest('.audio-controls')) return;
    if (!init()) return;
    if (event.target.closest('button,[data-action],[data-nav]')) {
      if (ctx.state === 'running') effect('click');
      else ctx.resume().then(() => effect('click')).catch(() => {});
    }
  }, { capture: true });
  document.addEventListener('touchend', () => { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }, { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('.audio-controls')) {
      if (init() && event.target.closest('button,[data-action],[data-nav]')) effect('click');
    }
  }, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { music.pause(); if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else { playMusic(); if (ctx && (prefs.music || prefs.effects)) ctx.resume().catch(() => {}); }
  });
  if (typeof render === 'function') {
    const originalRender = render;
    render = function (...args) {
      const result = originalRender.apply(this, args);
      const page = s.page;
      if (page !== lastPage) {
        if (page === 'clear') effect('step');
        else if (page === 'win' || page === 'trainingDone') effect('win');
        else if (page === 'lose') effect('lose');
        lastPage = page;
      }
      return result;
    };
    lastPage = s.page;
  }
  if (typeof playerPenalty === 'function') {
    const originalPenalty = playerPenalty;
    playerPenalty = function (...args) { effect('error'); return originalPenalty.apply(this, args); };
  }
  setInterval(() => {
    if (typeof s === 'undefined' || !s.active || s.mode !== 'timed') { lastWarning = -1; return; }
    const left = secondsLeft();
    if (left > 0 && left <= 10 && left !== lastWarning) { lastWarning = left; effect('tick'); }
  }, 200);
})();
