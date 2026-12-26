import { clamp } from './math.js';

export const MODE_INFO = {
  clavier: {
    name: 'CLAVIER', short: 'ZQSD · Q/E · Espace',
    help: 'ZQSD / flèches : conduire · Q / E : tourelle · Espace : tirer · R maintenu : nanites · Maj : phase · Échap : pause · C : caméra.'
  },
  gamepad: {
    name: 'MANETTE', short: 'Sticks · RT · X · B',
    help: 'Stick gauche : conduire · Stick droit : tourelle · RT ou A : tirer · X maintenu : nanites · B : phase · Start : pause · Y : caméra.'
  },
  souris: {
    name: 'SOURIS', short: 'Curseur · clics',
    help: 'Le tank roule vers le curseur · Clic gauche : tirer · Clic droit maintenu : nanites · Clic molette : phase · C : caméra.'
  },
  tactile: {
    name: 'TACTILE', short: '2 joysticks + boutons',
    help: 'Joystick gauche : conduire · Joystick droit : viser et tirer automatiquement · NANITES : réparer · PHASE : bouclier · Bouton CAM : caméra.'
  }
};

export const ROLE_INFO = {
  pilote: {
    name: 'PILOTE', sub: 'IA : CANONNIER', short: 'Conduire · canonnier IA',
    help: {
      clavier: 'PILOTE — ZQSD / flèches : conduire · R maintenu : nanites · Maj : phase · C : caméra · Le canonnier IA vise et tire à votre place.',
      gamepad: 'PILOTE — Stick gauche : conduire · X maintenu : nanites · B : phase · Y : caméra · Le canonnier IA vise et tire à votre place.',
      souris: 'PILOTE — Le tank roule vers le curseur · Clic droit maintenu : nanites · Clic molette : phase · C : caméra · Le canonnier IA vise et tire à votre place.',
      tactile: 'PILOTE — Joystick gauche : conduire · NANITES : réparer · PHASE : bouclier · Le canonnier IA vise et tire à votre place.'
    }
  },
  canonnier: {
    name: 'CANONNIER', sub: 'IA : PILOTE', short: 'Viser et tirer · pilote IA',
    help: {
      clavier: 'CANONNIER — Q / E : tourelle · Espace ou Entrée : tirer · R maintenu : nanites · Maj : phase · C : caméra · Le pilote IA conduit le char.',
      gamepad: 'CANONNIER — Stick droit : tourelle · RT ou A : tirer · X maintenu : nanites · B : phase · Y : caméra · Le pilote IA conduit le char.',
      souris: 'CANONNIER — Curseur : viser · Clic gauche : tirer · Clic droit maintenu : nanites · Clic molette : phase · C : caméra · Le pilote IA conduit le char.',
      tactile: 'CANONNIER — Joystick droit : viser et tirer (auto) · NANITES : réparer · PHASE : bouclier · Le pilote IA conduit le char.'
    }
  },
  equipage: {
    name: 'ÉQUIPAGE', sub: 'PILOTE + CANONNIER', short: 'Conduire · viser · tirer',
    help: {
      clavier: 'ÉQUIPAGE — ZQSD / flèches : conduire · Q / E : tourelle · Espace ou Entrée : tirer · R maintenu : nanites · Maj : phase · C : caméra · La tourelle suit le char.',
      gamepad: 'ÉQUIPAGE — Stick gauche : conduire · Stick droit : tourelle · RT ou A : tirer · X maintenu : nanites · B : phase · Y : caméra · La tourelle suit le char.',
      souris: 'ÉQUIPAGE — Le tank roule vers le curseur · Curseur : viser · Clic gauche : tirer · Clic droit maintenu : nanites · Clic molette : phase · C : caméra · La tourelle suit le char.',
      tactile: 'ÉQUIPAGE — Joystick gauche : conduire · Joystick droit : viser et tirer (auto) · NANITES : réparer · PHASE : bouclier · La tourelle suit le char.'
    }
  },
  operateur: {
    name: 'OPÉRATEUR', sub: 'SOURIS : ORDRES', short: 'Souris uniquement · ordre · cible',
    help: {
      clavier: 'OPÉRATEUR — Souris uniquement : clic gauche au sol pour désigner la destination · clic droit sur un ennemi pour désigner la cible à tirer · Clic droit maintenu : nanites · Clic molette : phase.',
      gamepad: 'OPÉRATEUR — Souris uniquement : clic gauche au sol pour désigner la destination · clic droit sur un ennemi pour désigner la cible à tirer · Clic droit maintenu : nanites · Clic molette : phase.',
      souris: 'OPÉRATEUR — Souris uniquement : clic gauche au sol pour désigner la destination · clic droit sur un ennemi pour désigner la cible à tirer · Clic droit maintenu : nanites · Clic molette : phase.',
      tactile: 'OPÉRATEUR — Souris uniquement : clic gauche au sol pour désigner la destination · clic droit sur un ennemi pour désigner la cible à tirer · Clic droit maintenu : nanites · Clic molette : phase.'
    }
  }
};
export function roleHelp(mode, role) {
  return ROLE_INFO[role]?.help[mode] || ROLE_INFO.pilote.help[mode] || MODE_INFO[mode]?.help || '';
}

export class Input {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas; this.callbacks = callbacks; this.mode = 'clavier';
    this.keys = new Set(); this.mouse = { x: innerWidth / 2, y: innerHeight * 0.5, active: false };
    this.mouseButtons = new Set(); this.just = { keyShield: false, mouseShield: false, touchShield: false, padShield: false, mouseClick: false, mouseRightClick: false };
    this.touchStickMove = { active: false, x: 0, y: 0 }; this.touchStickAim = { active: false, x: 0, y: 0 };
    this.touchRepairHeld = false; this.touchRepairPid = null;
    this.gamepadConnected = false; this.gamepadId = ''; this.padIndex = -1; this.prevPadButtons = [];
    this._bindKeyboard(); this._bindMouse(); this._bindTouch();
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = e.gamepad.index; this.gamepadId = e.gamepad.id || 'Manette'; if (!this.gamepadConnected) { this.gamepadConnected = true; this.callbacks.onGamepadChange?.(true); } });
    window.addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === this.padIndex) { this.padIndex = -1; this.prevPadButtons = []; } if (this.gamepadConnected) { this.gamepadConnected = false; this.callbacks.onGamepadChange?.(false); } });
    window.addEventListener('blur', () => this.clearHeld());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clearHeld(); });
  }
  _interact() { this.callbacks.onInteract?.(); }
  setMode(mode) { if (!MODE_INFO[mode]) return; this.mode = mode; this.clearHeld(); this.centerPointer(); }
  centerPointer() { this.mouse.x = innerWidth / 2; this.mouse.y = innerHeight * 0.52; this.mouse.active = false; }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) { e.preventDefault(); this.callbacks.togglePause?.(); }
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) { this.callbacks.toggleMute?.(); }
      if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { this.callbacks.cycleCamera?.(); return; }
      if (this.mode === 'clavier' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (this.mode === 'clavier' && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) { if (!e.repeat) { this.just.keyShield = true; this._interact(); } e.preventDefault(); }
      this.keys.add(e.code);
      if (this.mode === 'clavier') this._interact();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }
  _isGameKey(code) { return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR', 'KeyC', 'Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(code); }
  _bindMouse() {
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.mode === 'souris') this.mouse.active = true;
    });
    document.addEventListener('mouseleave', () => { this.mouse.active = false; });
    this.canvas.addEventListener('mousedown', (e) => {
      this._interact();
      if (this.mode !== 'souris') return;
      e.preventDefault();
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.active = true;
      if (e.button === 0) this.just.mouseClick = true;
      if (e.button === 2) this.just.mouseRightClick = true;
      if (e.button === 1) { this.just.mouseShield = true; return; }
      this.mouseButtons.add(e.button);
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.callbacks.onZoom?.(e.deltaY < 0 ? 1 : -1); }, { passive: false });
    window.addEventListener('mouseup', (e) => this.mouseButtons.delete(e.button));
  }
  _bindStick(el, knob, which) {
    if (!el) return; let pid = null, cx = 0, cy = 0, radius = 1;
    const stick = which === 'move' ? this.touchStickMove : this.touchStickAim;
    const update = (e) => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const len = Math.hypot(dx, dy);
      if (len > radius) { dx *= radius / len; dy *= radius / len; }
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      stick.active = true; stick.x = clamp(dx / radius, -1, 1); stick.y = clamp(dy / radius, -1, 1);
    };
    el.addEventListener('pointerdown', (e) => {
      if (pid !== null) return; pid = e.pointerId; try { el.setPointerCapture(pid); } catch (_) {}
      const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; radius = r.width * 0.33;
      el.classList.add('active'); this._interact(); update(e); e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; update(e); e.preventDefault(); });
    const end = (e) => {
      if (e.pointerId !== pid) return; pid = null; el.classList.remove('active');
      knob.style.transform = 'translate(0px, 0px)'; stick.active = false; stick.x = 0; stick.y = 0;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  }
  _bindTouch() {
    this.sticks = [];
    this._bindStick(document.getElementById('stick-move'), document.getElementById('knob-move'), 'move');
    this._bindStick(document.getElementById('stick-aim'), document.getElementById('knob-aim'), 'aim');
    const repair = document.getElementById('touch-repair'), shield = document.getElementById('touch-shield');
    if (repair) {
      repair.addEventListener('pointerdown', (e) => {
        if (this.touchRepairPid !== null) return; this.touchRepairPid = e.pointerId; try { repair.setPointerCapture(e.pointerId); } catch (_) {}
        this.touchRepairHeld = true; repair.classList.add('pressed'); this._interact(); e.preventDefault();
      });
      const endRepair = (e) => {
        if (e && e.pointerId !== undefined && e.pointerId !== this.touchRepairPid) return;
        this.touchRepairPid = null; this.touchRepairHeld = false; repair.classList.remove('pressed');
      };
      repair.addEventListener('pointerup', endRepair); repair.addEventListener('pointercancel', endRepair); repair.addEventListener('lostpointercapture', endRepair);
    }
    if (shield) {
      shield.addEventListener('pointerdown', (e) => {
        this.just.touchShield = true; shield.classList.add('pressed'); setTimeout(() => shield.classList.remove('pressed'), 160); this._interact(); e.preventDefault();
      });
    }
  }
  clearHeld() {
    this.keys.clear(); this.mouseButtons.clear();
    for (const [stick, knobId] of [[this.touchStickMove, 'knob-move'], [this.touchStickAim, 'knob-aim']]) {
      stick.active = false; stick.x = 0; stick.y = 0;
      const k = document.getElementById(knobId); if (k) k.style.transform = 'translate(0px, 0px)';
      const el = k && k.parentElement; if (el) el.classList.remove('active');
    }
    this.touchRepairPid = null; this.touchRepairHeld = false;
    const rb = document.getElementById('touch-repair'); if (rb) rb.classList.remove('pressed');
  }
  _pollGamepad() {
    if (!navigator.getGamepads) { this.gamepadConnected = false; return null; }
    const pads = navigator.getGamepads(); let pad = null;
    for (const p of pads) { if (p && p.connected) { if (pad === null || p.index === this.padIndex) pad = p; if (p.index === this.padIndex) break; } }
    const wasConnected = this.gamepadConnected;
    this.gamepadConnected = !!pad;
    if (!pad) { this.prevPadButtons = []; if (wasConnected) { this.padIndex = -1; this.callbacks.onGamepadChange?.(false); } return null; }
    this.padIndex = pad.index; this.gamepadId = pad.id || 'Manette';
    if (!wasConnected) this.callbacks.onGamepadChange?.(true);
    const buttons = pad.buttons.map(b => b.pressed || b.value > 0.5), prev = this.prevPadButtons;
    const edge = (i) => !!buttons[i] && !prev[i];
    if (edge(9)) this.callbacks.togglePause?.();
    if (edge(1)) this.just.padShield = true;
    if (edge(3)) this.callbacks.cycleCamera?.();
    this.prevPadButtons = buttons;
    const dz = 0.18, adj = (v) => { v = v || 0; return Math.abs(v) < dz ? 0 : (v - Math.sign(v) * dz) / (1 - dz); };
    return { lx: adj(pad.axes[0]), ly: adj(pad.axes[1]), rx: adj(pad.axes[2]), fire: buttons[7] || buttons[0], repair: buttons[2] };
  }
  sample() {
    const gp = this._pollGamepad(), m = this.mode;
    const s = { move: 0, turn: 0, turret: 0, fire: false, repairHeld: false, shield: false, aim: null, click: false, rightClick: false, gamepadConnected: this.gamepadConnected };
    if (m === 'clavier') {
      const k = this.keys;
      s.move = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      s.turn = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
      s.turret = (k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0);
      s.fire = k.has('Space') || k.has('Enter'); s.repairHeld = k.has('KeyR'); s.shield = this.just.keyShield;
    } else if (m === 'gamepad') {
      if (gp) { s.move = -gp.ly; s.turn = -gp.lx; s.turret = -gp.rx; s.fire = gp.fire; s.repairHeld = gp.repair; s.shield = this.just.padShield; }
    } else if (m === 'souris') {
      s.fire = this.mouseButtons.has(0); s.repairHeld = this.mouseButtons.has(2); s.shield = this.just.mouseShield; s.click = this.just.mouseClick; s.rightClick = this.just.mouseRightClick;
      if (this.mouse.active) s.aim = { x: this.mouse.x, y: this.mouse.y };
    } else {
      s.move = -this.touchStickMove.y; s.turn = this.touchStickMove.x;
      if (this.touchStickAim.active) { s.turret = clamp(this.touchStickAim.x * 1.6, -1, 1); s.fire = Math.hypot(this.touchStickAim.x, this.touchStickAim.y) > 0.48; }
      s.repairHeld = this.touchRepairHeld; s.shield = this.just.touchShield;
    }
    return s;
  }
  endFrame() { this.just.keyShield = false; this.just.mouseShield = false; this.just.touchShield = false; this.just.padShield = false; this.just.mouseClick = false; this.just.mouseRightClick = false; }
  rumble(weak = 0.35, strong = 0, ms = 70) {
    if (this.mode !== 'gamepad' || !navigator.getGamepads) return;
    try {
      const pad = Array.from(navigator.getGamepads()).find(p => p && p.connected && p.index === this.padIndex);
      pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
    } catch (_) {}
  }
}
