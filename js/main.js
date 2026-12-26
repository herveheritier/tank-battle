import { Renderer } from './renderer.js';
import { Input, MODE_INFO, ROLE_INFO, roleHelp } from './input.js';
import { AudioEngine } from './audio.js';
import { HUD } from './hud.js';
import { Game, CAMERA_MODES, CAMERA_INFO } from './game.js';
import { MISSIONS, MISSION_BY_ID } from './missions.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
};

function boot() {
  const canvas = $('gl'), menu = $('menu'), pauseEl = $('pause'), endEl = $('end'), settingsEl = $('settings'), hudEl = $('hud'), touchEl = $('touch-controls');
  let renderer;
  try { renderer = new Renderer(canvas); }
  catch (err) {
    const t = $('toast'); if (t) { t.textContent = 'Impossible de démarrer le jeu : ' + err.message; t.classList.remove('hidden'); t.classList.add('fatal'); }
    const b = $('btn-deploy'); if (b) { b.disabled = true; b.querySelector('span').textContent = 'WEBGL 2 REQUIS'; }
    return;
  }

  const audio = new AudioEngine(), hud = new HUD();
  let mode = store.get('na-mode', matchMedia('(pointer: coarse)').matches ? 'tactile' : 'clavier');
  if (!MODE_INFO[mode]) mode = 'clavier';
  let role = store.get('na-role', 'pilote'); if (!ROLE_INFO[role]) role = 'pilote';
  let muted = store.get('na-muted', '0') === '1';
  let volume = Math.max(0, Math.min(1, parseFloat(store.get('na-volume', '0.7')) || 0.7));
  let selected = store.get('na-mission', 'escarmouche'); if (!MISSION_BY_ID[selected]) selected = 'escarmouche';
  let camMode = store.get('na-cam', 'poursuite'); if (!CAMERA_INFO[camMode]) camMode = 'poursuite';
  let last = performance.now(), uiKey = '', resumeOnRestore = false;
  audio.volume = volume; audio.muted = muted;

  const input = new Input(canvas, {
    onInteract: () => onInteract(),
    togglePause: () => togglePause(),
    toggleMute: () => setMuted(!muted),
    cycleCamera: () => cycleCamera(),
    onGamepadChange: (connected) => { updateGamepadUI(connected); if (connected) showToast('Manette connectée'); }
  });
  const game = new Game(renderer, input, audio, hud);
  hud.game = game;

  function onInteract() { audio.ensure(); audio.setVolume(volume); audio.setMuted(muted); }
  function clickSound() { onInteract(); audio.uiClick(); }
  function showToast(text, ms = 2400) { hud.toast(text, ms); }

  /* ---------- Réglages audio ---------- */
  function updateMuteUI() {
    const btn = $('btn-mute'), ab = $('btn-audio-menu');
    btn.textContent = muted ? '×' : '♪'; btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son'); btn.title = muted ? 'Son coupé (M)' : 'Son activé (M)';
    ab.textContent = muted ? 'SON : COUPÉ' : 'SON : ACTIVÉ'; ab.setAttribute('aria-pressed', String(!muted)); ab.classList.toggle('off', muted);
  }
  function setMuted(m) {
    muted = !!m; store.set('na-muted', muted ? '1' : '0'); audio.ensure(); audio.setMuted(muted); updateMuteUI();
    if (!muted) audio.uiClick();
    showToast(muted ? 'Son coupé' : 'Son activé', 1300);
  }

  /* ---------- Aide selon le mode ---------- */
  function fillHelp(target, suffix = '') {
    target.innerHTML = ''; const p = document.createElement('p'); p.textContent = roleHelp(mode, role) + (suffix ? ' ' + suffix : ''); target.appendChild(p);
    if (mode === 'gamepad') {
      const s = document.createElement('p'); s.className = 'help-status ' + (input.gamepadConnected ? 'ok' : 'warn');
      s.textContent = input.gamepadConnected ? 'Manette détectée : ' + (input.gamepadId || 'manette standard').slice(0, 46) : 'Aucune manette détectée. Branchez une manette puis appuyez sur un bouton.';
      target.appendChild(s);
    } else if (mode === 'tactile') {
      const s = document.createElement('p'); s.className = 'help-status'; s.textContent = 'Astuce : sur ordinateur, les joysticks virtuels se manipulent aussi à la souris.'; target.appendChild(s);
    }
  }
  function updateControlHelp() { fillHelp($('control-help')); if (game.state === 'paused') fillHelp($('pause-help'), 'La simulation est figée et le son est en pause.'); }
  function updateSettingsSummary() {
    const el = $('settings-summary'); if (!el) return;
    el.textContent = (MODE_INFO[mode]?.name || mode) + ' · ' + (CAMERA_INFO[camMode]?.name || camMode);
  }
  function openSettings() { settingsEl.classList.remove('hidden'); clickSound(); }
  function updateGamepadUI() { updateControlHelp(); }

  /* ---------- Missions & modes ---------- */
  function renderMissionCards() {
    const host = $('mission-list');
    host.innerHTML = MISSIONS.map(m => `<button type="button" class="mission-card" role="radio" aria-checked="false" data-id="${m.id}" style="--accent:${m.accent}">
      <span class="mc-index">${m.order}</span>
      <span class="mc-body">
        <span class="mc-top"><strong>${m.name}</strong><em>${m.kind}</em></span>
        <span class="mc-desc">${m.description}</span>
        <span class="mc-meta"><b class="mc-diff" aria-label="Difficulté ${m.difficulty} sur 3">${'◆'.repeat(m.difficulty)}${'◇'.repeat(3 - m.difficulty)}</b><span>${m.objective}</span></span>
      </span>
      <span class="mc-mark" aria-hidden="true">◆</span>
    </button>`).join('');
  }
  function selectMission(id, quiet = false) {
    if (!MISSION_BY_ID[id]) return;
    selected = id; store.set('na-mission', id);
    const m = MISSION_BY_ID[id];
    document.querySelectorAll('.mission-card').forEach(c => { const on = c.dataset.id === id; c.classList.toggle('selected', on); c.setAttribute('aria-checked', String(on)); });
    $('deploy-sub').textContent = m.name;
    document.documentElement.style.setProperty('--mission-accent', m.accent);
    if (!quiet) clickSound();
  }
  function setMode(m, quiet = false) {
    if (role === 'operateur') m = 'souris';
    if (!MODE_INFO[m]) return; mode = m; store.set('na-mode', m); input.setMode(m);
    document.querySelectorAll('.mode-btn[data-mode]').forEach(b => { const on = b.dataset.mode === m; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
    hud.setMode(m); updateControlHelp(); updateSettingsSummary(); syncUi(true);
    if (!quiet) clickSound();
  }

  /* ---------- Rôle dans le tank ---------- */
  function renderRoleChoices() {
    const host = $('role-list'); if (!host) return;
    host.innerHTML = Object.entries(ROLE_INFO).map(([id, r]) => `<button type="button" class="mode-btn role-opt" role="radio" aria-checked="false" data-role="${id}"><b>${r.name}</b><small>${r.short}</small></button>`).join('');
  }
  function updateRoleUI() {
    document.querySelectorAll('.role-opt').forEach(b => { const on = b.dataset.role === role; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
    document.body.dataset.role = role;
  }
  function setRole(r, quiet = false) {
    if (!ROLE_INFO[r]) return;
    role = r; store.set('na-role', r);
    if (r === 'operateur' && mode !== 'souris') setMode('souris', true);
    game.setRole(r); hud.setRole(r); updateRoleUI(); updateControlHelp(); syncUi(true);
    if (!quiet) clickSound();
  }

  /* ---------- Caméras ---------- */
  function renderCamChoices() {
    const host = $('cam-list'); if (!host) return;
    host.innerHTML = CAMERA_MODES.map(c => `<button type="button" class="mode-btn cam-opt" role="radio" aria-checked="false" data-cam="${c.id}" title="${c.help}"><b>${c.name}</b><small>${c.short}</small></button>`).join('');
  }
  function updateCamUI() {
    const info = CAMERA_INFO[camMode] || CAMERA_INFO.poursuite;
    document.querySelectorAll('.cam-opt').forEach(b => { const on = b.dataset.cam === camMode; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
    const el = $('hud-cam'); if (el) el.textContent = info.name;
    const btn = $('btn-cam'); if (btn) btn.title = 'Caméra : ' + info.name + ' (C)';
  }
  function setCamera(id, quiet = false) {
    if (!CAMERA_INFO[id]) return;
    camMode = id; store.set('na-cam', id); game.setCamera(id); updateCamUI(); updateSettingsSummary();
    if (!quiet) { clickSound(); showToast('Caméra : ' + CAMERA_INFO[id].name, 1500); }
  }
  function cycleCamera() {
    const i = CAMERA_MODES.findIndex(c => c.id === camMode);
    setCamera(CAMERA_MODES[(i + 1) % CAMERA_MODES.length].id);
  }

  /* ---------- Navigation entre écrans ---------- */
  function syncUi(force = false) {
    const ending = !!game.ending, screen = ending ? 'ending' : game.state, key = screen + '|' + mode + '|' + role + '|' + (game.missionId || '') + '|' + (game.player.alive ? 1 : 0) + '|' + (input.gamepadConnected ? 1 : 0);
    if (!force && key === uiKey) return; uiKey = key;
    document.body.dataset.screen = screen; document.body.dataset.mode = mode; document.body.dataset.role = role;
    const showHud = ['playing', 'ending', 'paused'].includes(screen) && !!game.mission;
    hudEl.classList.toggle('hidden', !showHud);
    touchEl.classList.toggle('hidden', !(screen === 'playing' && mode === 'tactile' && game.player.alive));
    if (screen !== 'playing' || ending) $('reticle').classList.add('hidden');
    if (screen === 'menu') { menu.classList.remove('hidden'); pauseEl.classList.add('hidden'); }
  }
  function startSelected(id) {
    if (!MISSION_BY_ID[id]) id = 'escarmouche';
    selectMission(id, true);
    onInteract(); audio.uiClick();
    menu.classList.add('hidden'); pauseEl.classList.add('hidden'); endEl.classList.add('hidden'); settingsEl.classList.add('hidden'); hud.hideEnd();
    hud.resetTransient(); input.setMode(mode); input.clearHeld(); input.centerPointer();
    game.setRole(role);
    game.startMission(id);
    hud.prepareMission(game); hud.setRole(role); hud.setMode(mode);
    last = performance.now(); syncUi(true);
  }
  function pauseGame() {
    if (game.state !== 'playing' || game.ending) return;
    game.state = 'paused'; input.clearHeld(); audio.setPaused(true);
    fillHelp($('pause-help'), 'La simulation est figée et le son est en pause.');
    pauseEl.classList.remove('hidden'); syncUi(true);
  }
  function resumeGame() {
    if (game.state !== 'paused') return;
    game.state = 'playing'; onInteract(); audio.setPaused(false); pauseEl.classList.add('hidden');
    input.clearHeld(); input.centerPointer(); last = performance.now(); syncUi(true);
  }
  function togglePause() { if (!settingsEl.classList.contains('hidden')) { closeSettings(); return; } if (game.state === 'playing' && !game.ending) pauseGame(); else if (game.state === 'paused') resumeGame(); }
  function restartMission() { startSelected(game.missionId || selected); }
  function toMenu() {
    pauseEl.classList.add('hidden'); endEl.classList.add('hidden'); hud.hideEnd(); hud.resetTransient();
    game.resetPreview(); input.clearHeld(); audio.ensure(); audio.setPaused(false);
    menu.classList.remove('hidden'); selectMission(selected, true); last = performance.now(); syncUi(true);
  }
  function nextMission() {
    const next = hud.el.btnNext.dataset.next; if (next && MISSION_BY_ID[next]) startSelected(next);
  }

  /* ---------- Événements ---------- */
  renderMissionCards(); renderRoleChoices(); renderCamChoices(); updateRoleUI();
  $('mission-list').addEventListener('click', (e) => { const c = e.target.closest('.mission-card'); if (c) selectMission(c.dataset.id); });
  document.querySelectorAll('.mode-btn[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('role-list').addEventListener('click', (e) => { const b = e.target.closest('.role-opt'); if (b) setRole(b.dataset.role); });
  $('cam-list').addEventListener('click', (e) => { const b = e.target.closest('.cam-opt'); if (b) setCamera(b.dataset.cam); });
  $('btn-cam').addEventListener('click', () => cycleCamera());
  $('btn-order-move')?.addEventListener('click', () => { clickSound(); game.setCommand('move'); });
  $('btn-order-target')?.addEventListener('click', () => { clickSound(); game.setCommand('target'); });
  $('btn-deploy').addEventListener('click', () => startSelected(selected));
  $('btn-settings').addEventListener('click', openSettings);
  function closeSettings() { settingsEl.classList.add('hidden'); clickSound(); }
  $('btn-settings-close').addEventListener('click', closeSettings);
  settingsEl.addEventListener('click', (e) => { if (e.target === settingsEl) closeSettings(); });
  $('btn-mute').addEventListener('click', () => setMuted(!muted));
  $('btn-audio-menu').addEventListener('click', () => setMuted(!muted));
  $('btn-pause').addEventListener('click', () => { clickSound(); pauseGame(); });
  $('btn-resume').addEventListener('click', () => { clickSound(); resumeGame(); });
  $('btn-restart-pause').addEventListener('click', () => restartMission());
  $('btn-menu-pause').addEventListener('click', () => { clickSound(); toMenu(); });
  $('btn-replay').addEventListener('click', () => restartMission());
  $('btn-next').addEventListener('click', () => nextMission());
  $('btn-menu-end').addEventListener('click', () => { clickSound(); toMenu(); });
  $('volume').addEventListener('input', (e) => { volume = Math.max(0, Math.min(1, parseInt(e.target.value, 10) / 100)); store.set('na-volume', String(volume)); if (audio.ctx) audio.setVolume(volume); });
  $('volume').addEventListener('change', () => { onInteract(); audio.uiClick(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing') pauseGame(); });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    resumeOnRestore = game.state === 'playing' && !game.ending;
    if (game.state === 'playing') pauseGame();
    showToast('Connexion graphique interrompue. Récupération en cours… Rechargez la page si le jeu ne revient pas.', 60000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.recover(); game.rebuildGraphics(); resize();
    if (resumeOnRestore && game.state === 'paused') resumeGame();
    resumeOnRestore = false;
    showToast('Rendu graphique rétabli en mode compatibilité.', 3200);
  });

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.resize(w, h, window.devicePixelRatio || 1); game.resize(w, h);
    if (game.state === 'paused') { game.render(renderer); hud.update(game); }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 120));

  /* ---------- Boucle principale ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000)); last = now;
    const ctrl = input.sample();
    if (game.state === 'paused') { input.endFrame(); return; }
    game.update(dt, ctrl); input.endFrame();
    game.render(renderer); hud.update(game); syncUi();
  }

  /* ---------- Initialisation ---------- */
  $('volume').value = String(Math.round(volume * 100));
  game.setCamera(camMode); updateCamUI(); updateSettingsSummary();
  updateMuteUI(); setModeQuiet();
  function setModeQuiet() {
    input.mode = mode; input.centerPointer();
    document.querySelectorAll('.mode-btn[data-mode]').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
    game.setRole(role); hud.setRole(role); hud.setMode(mode); selectMission(selected, true); updateControlHelp(); syncUi(true);
  }
  resize(); selectMission(selected, true);
  requestAnimationFrame(frame);
  window.__NEON_ARMOR__ = { game, renderer, input, audio, hud, startSelected, selectMission, setMode, setCamera, cycleCamera, pauseGame, resumeGame, toMenu, resize };
}

boot();
