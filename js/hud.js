import { MODE_INFO, ROLE_INFO, roleHelp } from './input.js';
import { PICKUP_COLORS } from './mesh.js';
import { clamp } from './math.js';

const $ = (id) => document.getElementById(id);
const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtScore = (n) => Math.round(n).toLocaleString('fr-FR');

export class HUD {
  constructor() {
    this.game = null; this.mode = 'clavier'; this.role = 'pilote'; this._missionId = null; this.tags = new Map(); this._pips = {};
    this.el = {
      hud: $('hud'), worldUi: $('world-ui'), reticle: $('reticle'), missionIndex: $('hud-mission-index'), missionKind: $('hud-mission-kind'),
      missionName: $('hud-mission-name'), objective: $('hud-objective'), bar: $('hud-bar'), progressText: $('hud-progress-text'),
      subrow: $('hud-subrow'), subLabel: $('hud-sub-label'), subFill: $('hud-sub-fill'), subText: $('hud-sub-text'), score: $('hud-score'),
      hpText: $('hud-hp-text'), hpFill: $('hud-hp-fill'), hpPct: $('hud-hp-pct'), shield: $('ability-shield'), shieldFill: $('ability-shield-fill'),
      shieldText: $('ability-shield-text'), repair: $('ability-repair'), repairFill: $('ability-repair-fill'), repairText: $('ability-repair-text'),
      hint: $('hud-hint'), minimap: $('minimap'), feed: $('event-feed'), banner: $('banner'), toast: $('toast'), status: $('status-panel'),
      touchRepair: $('touch-repair'), touchRepairSub: $('touch-repair-sub'), touchShield: $('touch-shield'), touchShieldSub: $('touch-shield-sub'),
      end: $('end'), endCard: $('end-card'), endKicker: $('end-kicker'), endTitle: $('end-title'), endReason: $('end-reason'),
      statScore: $('stat-score'), statKills: $('stat-kills'), statTime: $('stat-time'), statDamage: $('stat-damage'), statTaken: $('stat-taken'), statPickups: $('stat-pickups'), btnNext: $('btn-next'),
      btnMute: $('btn-mute'), role: $('hud-role'), roleSub: $('hud-role-sub'),
      opMove: $('btn-order-move'), opTarget: $('btn-order-target')
    };
    // Canevas logiciel : évite le bug Chromium 158 de perte du processus GPU
    // lors du dessin de chemins 2D accélérés (Skia/Ganesh).
    this.ctx = this.el.minimap.getContext('2d', { willReadFrequently: true });
    for (const k of ['cannon', 'armor', 'motor']) {
      const host = $('pips-' + k); host.innerHTML = ''; const arr = [];
      for (let i = 0; i < 3; i++) { const s = document.createElement('span'); s.className = 'pip'; host.appendChild(s); arr.push(s); }
      this._pips[k] = arr;
    }
    this._toastTimer = 0; this._bannerTimer = 0;
  }
  setMode(mode) { this.mode = mode; this._refreshHint(); }
  setRole(role) {
    if (!ROLE_INFO[role]) return; this.role = role;
    if (this.el.role) this.el.role.textContent = ROLE_INFO[role].name;
    if (this.el.roleSub) this.el.roleSub.textContent = ROLE_INFO[role].sub;
    this._refreshHint();
  }
  _refreshHint() { this.el.hint.textContent = roleHelp(this.mode, this.role); }

  resetTransient() {
    this.clearTags(); this.el.worldUi.innerHTML = ''; this.el.feed.innerHTML = ''; this.el.banner.classList.add('hidden'); this._missionId = null;
  }
  clearTags() { for (const el of this.tags.values()) el.remove(); this.tags.clear(); }
  prepareMission(game) {
    if (this._missionId === game.missionId) return;
    this._missionId = game.missionId; const m = game.mission;
    this.el.missionIndex.textContent = m.order; this.el.missionKind.textContent = m.kind; this.el.missionName.textContent = m.name; this.el.objective.textContent = m.objective;
    this.clearTags();
  }
  toast(text, ms = 2600) {
    const t = this.el.toast; t.textContent = text; t.classList.remove('hidden'); clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
  banner(text, tone = 'info', duration = 2100) {
    const el = this.el.banner; clearTimeout(this._bannerTimer);
    el.textContent = text; el.className = 'banner tone-' + tone; void el.offsetWidth; el.classList.add('show');
    this._bannerTimer = setTimeout(() => { el.classList.remove('show'); }, duration);
  }
  feed(text, tone = 'info') {
    const item = document.createElement('div'); item.className = 'feed-item tone-' + tone; item.textContent = text;
    this.el.feed.appendChild(item); while (this.el.feed.children.length > 4) this.el.feed.firstElementChild.remove();
    setTimeout(() => { item.classList.add('out'); setTimeout(() => item.remove(), 350); }, 2700);
  }
  addFloat(x, y, z, text, tone = 'hit') {
    if (!this.game) return; const pr = this.game.project(x, y, z); if (!pr.visible) return;
    const el = document.createElement('div'); el.className = 'float-text tone-' + tone; el.textContent = text;
    el.style.left = pr.x.toFixed(1) + 'px'; el.style.top = pr.y.toFixed(1) + 'px';
    this.el.worldUi.appendChild(el); setTimeout(() => el.remove(), 950);
  }

  update(game) {
    const st = game.state;
    if (st === 'menu' || st === 'ended' || !game.mission) { this.clearTags(); this.el.reticle.classList.add('hidden'); return; }
    this.prepareMission(game);
    const p = game.player, m = game.mission, ms = game.ms, pips = this._pips, u = p.upgrades;
    // Objective panel
    let mainFrac = 0, mainText = '', sub = null;
    if (m.type === 'eliminate') {
      mainFrac = game.stats.kills / m.target; mainText = `${game.stats.kills} / ${m.target}`;
    } else if (m.type === 'defend') {
      mainFrac = ms.timeLeft / m.duration; mainText = 'TENIR ' + fmtTime(ms.timeLeft);
      if (game.relay) sub = { label: 'RÉACTEUR', frac: game.relay.hp / game.relay.maxHp, text: `${Math.ceil(game.relay.hp)} / ${game.relay.maxHp}` };
    } else if (game.fortress) {
      const alive = game.fortress.pylons.filter(x => x.alive).length, total = game.fortress.pylons.length, c = game.fortress.core;
      mainFrac = (total - alive) / total; mainText = `PYLÔNES ${total - alive} / ${total}`;
      const locked = alive > 0;
      sub = { label: locked ? 'CŒUR · BOUCLIER' : 'CŒUR EXPOSÉ', frac: locked ? 1 : c.hp / c.maxHp, text: locked ? 'VERROUILLÉ' : `${Math.ceil(c.hp)} / ${c.maxHp}`, locked };
    }
    this.el.bar.style.width = clamp(mainFrac * 100, 0, 100) + '%'; this.el.progressText.textContent = mainText;
    if (sub) { this.el.subrow.classList.remove('hidden'); this.el.subLabel.textContent = sub.label; this.el.subFill.style.width = clamp(sub.frac * 100, 0, 100) + '%'; this.el.subText.textContent = sub.text; this.el.subrow.classList.toggle('locked', !!sub.locked); }
    else this.el.subrow.classList.add('hidden');
    // Status
    const hpFrac = p.hp / p.maxHp;
    this.el.hpFill.style.width = clamp(hpFrac * 100, 0, 100) + '%';
    this.el.status.classList.toggle('low', hpFrac < 0.3); this.el.status.classList.toggle('mid', hpFrac >= 0.3 && hpFrac < 0.6);
    this.el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`; this.el.hpPct.textContent = Math.round(hpFrac * 100) + '%';
    this.el.score.textContent = String(Math.round(game.stats.score)).padStart(6, '0');
    for (const k of ['cannon', 'armor', 'motor']) for (let i = 0; i < 3; i++) pips[k][i].classList.toggle('on', i < u[k]);
    // Shield ability
    const sh = this.el.shield; sh.classList.remove('ready', 'active', 'cooldown');
    if (p.shieldTime > 0) { sh.classList.add('active'); this.el.shieldFill.style.width = clamp(p.shieldTime / p.shieldDuration * 100, 0, 100) + '%'; this.el.shieldText.textContent = 'ACTIF ' + p.shieldTime.toFixed(1) + ' s'; }
    else if (p.shieldCooldown > 0) { sh.classList.add('cooldown'); this.el.shieldFill.style.width = clamp((1 - p.shieldCooldown / p.shieldMaxCooldown) * 100, 0, 100) + '%'; this.el.shieldText.textContent = p.shieldCooldown.toFixed(1) + ' s'; }
    else { sh.classList.add('ready'); this.el.shieldFill.style.width = '100%'; this.el.shieldText.textContent = 'PRÊT'; }
    // Repair ability
    const rp = this.el.repair; rp.classList.toggle('active', p.repairing); rp.classList.toggle('ready', p.repairKits > 0 && !p.repairing);
    if (p.repairing) { this.el.repairFill.style.width = clamp(p.repairRemaining / 40 * 100, 0, 100) + '%'; this.el.repairText.textContent = `SOIN ${Math.ceil(p.hp)} / ${p.maxHp}`; }
    else if (p.repairRemaining > 0) { this.el.repairFill.style.width = clamp(p.repairRemaining / 40 * 100, 0, 100) + '%'; this.el.repairText.textContent = `KIT · ${Math.ceil(p.repairRemaining)} PV`; }
    else { this.el.repairFill.style.width = '0%'; this.el.repairText.textContent = `${p.repairKits} KIT${p.repairKits > 1 ? 'S' : ''}`; }
    // Touch buttons
    if (this.el.touchRepairSub) this.el.touchRepairSub.textContent = p.repairing ? 'SOIN…' : `${p.repairKits} KIT${p.repairKits > 1 ? 'S' : ''}`;
    if (this.el.touchRepair) { this.el.touchRepair.classList.toggle('unavailable', p.repairKits <= 0 && p.repairRemaining <= 0); this.el.touchRepair.classList.toggle('active', p.repairing); }
    if (this.el.touchShield) { this.el.touchShield.classList.toggle('cooldown', p.shieldCooldown > 0 && p.shieldTime <= 0); this.el.touchShield.classList.toggle('active', p.shieldTime > 0); }
    if (this.el.touchShieldSub) this.el.touchShieldSub.textContent = p.shieldTime > 0 ? p.shieldTime.toFixed(1) + ' s' : p.shieldCooldown > 0 ? p.shieldCooldown.toFixed(1) + ' s' : 'PRÊT';
    if (this.el.opMove) this.el.opMove.classList.toggle('active', game.commandMode === 'move');
    if (this.el.opTarget) this.el.opTarget.classList.toggle('active', game.commandMode === 'target');
    this._updateTags(game); this._updateReticle(game); this._drawMinimap(game);
  }

  _updateTags(game) {
    const p = game.player, desired = [];
    if (game.relay && game.relay.alive) desired.push({ key: game.relay, label: 'RÉACTEUR', tone: 'relay', x: game.relay.x, y: 5.6, z: game.relay.z, hp: game.relay.hp, max: game.relay.maxHp });
    if (game.fortress) {
      game.fortress.pylons.forEach((py, i) => { if (py.alive) desired.push({ key: py, label: 'PYLÔNE ' + 'ABC'[i], tone: 'pylon', x: py.x, y: 8.0, z: py.z, hp: py.hp, max: py.maxHp }); });
      const c = game.fortress.core, locked = game.fortress.pylons.some(py => py.alive);
      if (c.alive) desired.push({ key: c, label: locked ? 'CŒUR · BOUCLIER' : 'CŒUR', tone: 'core', x: c.x, y: c.y + 3.1, z: c.z, hp: locked ? c.maxHp : c.hp, max: c.maxHp, locked });
    }
    for (const e of game.enemies) {
      if (!e.alive) continue;
      desired.push({ key: e, label: e.name, tone: e.isTurret ? 'turret' : e.kind, x: e.x, y: e.isTurret ? e.y + 3.5 : e.y + 3.3 * e.scale + 0.5, z: e.z, hp: e.hp, max: e.maxHp });
    }
    const seen = new Set();
    for (const d of desired) {
      let el = this.tags.get(d.key);
      if (!el) {
        el = document.createElement('div'); el.innerHTML = '<span class="tag-name"></span><div class="tag-bar"><i></i></div>';
        this.el.worldUi.appendChild(el); this.tags.set(d.key, el); el._name = el.querySelector('.tag-name'); el._fill = el.querySelector('i');
      }
      seen.add(d.key); const isTgt = !!(p.target && p.target.ref === d.key);
      const cls = 'tag tone-' + d.tone + (d.locked ? ' locked' : '') + (isTgt ? ' targeted' : ''); if (el.className !== cls) el.className = cls;
      if (el._name.textContent !== d.label) el._name.textContent = d.label;
      const w = clamp(d.hp / d.max * 100, 0, 100) + '%'; if (el._fill.style.width !== w) el._fill.style.width = w;
      const pr = game.project(d.x, d.y, d.z), dist = Math.hypot(d.x - p.x, d.z - p.z), show = pr.visible && dist < 95;
      if (show) el.style.transform = `translate3d(${pr.x.toFixed(1)}px, ${pr.y.toFixed(1)}px, 0)`;
      el.style.display = show ? 'flex' : 'none';
    }
    for (const [key, el] of this.tags) if (!seen.has(key)) { el.remove(); this.tags.delete(key); }
  }
  _updateReticle(game) {
    const r = this.el.reticle, p = game.player, input = game.input;
    if (game.state !== 'playing' || game.ending || !p.alive) { r.classList.add('hidden'); return; }
    r.classList.remove('hidden');
    r.classList.toggle('targeting', game.role === 'operateur' && !!game.commandMode);
    if (input.mode === 'souris') { r.style.left = input.mouse.x.toFixed(1) + 'px'; r.style.top = input.mouse.y.toFixed(1) + 'px'; return; }
    const a = p.yaw + p.turretYaw, pr = game.project(p.x + Math.sin(a) * 23, p.y + 2.1, p.z + Math.cos(a) * 23);
    if (pr.visible) { r.style.left = pr.x.toFixed(1) + 'px'; r.style.top = pr.y.toFixed(1) + 'px'; } else r.style.left = (game.viewW / 2) + 'px';
  }
  _drawMinimap(game) {
    const c = this.el.minimap, ctx = this.ctx, W = c.width, H = c.height, m = game.mission, half = m.half, pad = 9, sc = (W - pad * 2) / (2 * half);
    const X = x => W / 2 + x * sc, Y = z => H / 2 - z * sc;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(80,170,255,0.22)';
    for (let i = -half + 15; i < half; i += 15) { ctx.beginPath(); ctx.moveTo(X(i), Y(-half)); ctx.lineTo(X(i), Y(half)); ctx.moveTo(X(-half), Y(i)); ctx.lineTo(X(half), Y(i)); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(120,210,255,0.55)'; ctx.strokeRect(X(-half), Y(half), half * 2 * sc, half * 2 * sc);
    // Static geometry footprints
    ctx.fillStyle = 'rgba(105,95,210,0.34)'; ctx.strokeStyle = 'rgba(160,150,255,0.55)';
    for (const col of game.baseColliders) {
      const x = X(col.x - col.hx), y = Y(col.z + col.hz), w = col.hx * 2 * sc, h = col.hz * 2 * sc;
      ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
    }
    // Relay
    if (game.relay && game.relay.alive) {
      const x = X(game.relay.x), y = Y(game.relay.z);
      ctx.strokeStyle = 'rgba(40,255,190,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#2dffbe'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    // Fortress
    if (game.fortress) {
      game.fortress.pylons.forEach(py => { if (!py.alive) return; const x = X(py.x), y = Y(py.z); ctx.fillStyle = '#ff2bd6'; ctx.strokeStyle = '#ff9df0'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 4.5); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y + 4.5); ctx.lineTo(x - 4.5, y); ctx.closePath(); ctx.fill(); ctx.stroke(); });
      const co = game.fortress.core; if (co.alive) { const x = X(co.x), y = Y(co.z), locked = game.fortress.pylons.some(py => py.alive); ctx.strokeStyle = locked ? '#5ee9ff' : '#ff4ce0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, locked ? 6.5 : 5.5, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = locked ? 'rgba(90,230,255,0.35)' : '#ff4ce0'; ctx.beginPath(); ctx.arc(x, y, locked ? 2.5 : 3.5, 0, Math.PI * 2); ctx.fill(); }
    }
    // Pickups
    for (const pk of game.pickups) {
      const C = PICKUP_COLORS[pk.type], x = X(pk.x), y = Y(pk.z);
      ctx.fillStyle = `rgb(${Math.round(C[0] * 255)},${Math.round(C[1] * 255)},${Math.round(C[2] * 255)})`;
      ctx.beginPath(); ctx.moveTo(x, y - 3.2); ctx.lineTo(x + 3.2, y); ctx.lineTo(x, y + 3.2); ctx.lineTo(x - 3.2, y); ctx.closePath(); ctx.fill();
    }
    // Enemies
    for (const e of game.enemies) {
      if (!e.alive) continue; const x = X(e.x), y = Y(e.z), C = e.color;
      ctx.fillStyle = `rgb(${Math.round(C[0] * 255)},${Math.round(C[1] * 255)},${Math.round(C[2] * 255)})`;
      if (e.isTurret) { ctx.fillRect(x - 3, y - 3, 6, 6); ctx.strokeRect(x - 4.5, y - 4.5, 9, 9); }
      else { const r = e.kind === 'heavy' ? 4.5 : e.kind === 'drone' ? 2.6 : 3.4; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
    // Player arrow + turret line
    const p = game.player; if (p.alive) {
      const x = X(p.x), y = Y(p.z), tw = p.yaw + p.turretYaw;
      ctx.strokeStyle = 'rgba(80,240,255,0.85)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(tw) * 12, y - Math.cos(tw) * 12); ctx.stroke();
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.yaw);
      ctx.fillStyle = '#5ff5ff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.lineTo(-5, 5.2); ctx.lineTo(0, 2.6); ctx.lineTo(5, 5.2); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  showEnd(data) {
    const w = data.outcome === 'victory', m = data.mission;
    this.el.endCard.classList.toggle('win', w); this.el.endCard.classList.toggle('lose', !w);
    this.el.endKicker.textContent = w ? 'MISSION ACCOMPLIE' : 'MISSION ÉCHOUÉE';
    this.el.endTitle.textContent = w ? (m.type === 'assault' ? 'FORTERESSE NEUTRALISÉE' : m.type === 'defend' ? 'SECTEUR TENU' : 'ZONE NETTOYÉE') : 'SIGNAL PERDU';
    this.el.endReason.textContent = data.reason + (w ? ' · +500 points de mission' : '');
    this.el.statScore.textContent = fmtScore(data.stats.score); this.el.statKills.textContent = data.stats.kills;
    this.el.statTime.textContent = fmtTime(data.stats.time); this.el.statDamage.textContent = fmtScore(data.stats.damageDealt);
    this.el.statTaken.textContent = fmtScore(data.stats.damageTaken); this.el.statPickups.textContent = data.stats.pickups;
    this.el.btnNext.classList.toggle('hidden', !(w && data.next)); this.el.btnNext.dataset.next = data.next || '';
    this.el.end.classList.remove('hidden');
  }
  hideEnd() { this.el.end.classList.add('hidden'); }
}
