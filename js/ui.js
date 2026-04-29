'use strict';

const ui = {
  _map: null,
  _markers: {},
  _assignId: null,
  _picked: [],
  _openPanel: null,

  // ── Bootstrap ──────────────────────────────────────────────

  init() {
    this._initMap();

    document.getElementById('refresh-btn').addEventListener('click', () => {
      if (refreshRecruitPool()) this._renderRecruits();
    });

    document.getElementById('dispatch-btn').addEventListener('click', () => this._dispatch());
  },

  // ── Leaflet map ────────────────────────────────────────────

  _initMap() {
    this._map = L.map('map', {
      center: [45.5088, -73.5878],
      zoom: 12,
      zoomControl: false
    });

    // CartoDB Dark Matter — no API key, gothic aesthetic
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright" style="color:#9a7ab8">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions" style="color:#9a7ab8">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19
    }).addTo(this._map);

    L.control.zoom({ position: 'bottomleft' }).addTo(this._map);
  },

  _syncMarkers() {
    const live = new Set(
      state.missions
        .filter(m => ['active', 'in_progress'].includes(m.status))
        .map(m => m.id)
    );

    // Remove stale markers
    Object.keys(this._markers).forEach(id => {
      const mid = +id;
      if (!live.has(mid)) { this._markers[mid].remove(); delete this._markers[mid]; }
    });

    // Add / refresh changed markers
    state.missions
      .filter(m => live.has(m.id) && m.lat && m.lng)
      .forEach(m => {
        const existing = this._markers[m.id];
        if (existing && existing._st === m.status) return;
        if (existing) { existing.remove(); delete this._markers[m.id]; }

        const dotCls = m.status === 'active' ? 'm-active' : 'm-progress';
        const icon = L.divIcon({
          className: '',
          html: `<div class="m-dot ${dotCls}">${m.demonIcon}</div>`,
          iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -22]
        });

        const marker = L.marker([m.lat, m.lng], { icon }).addTo(this._map);
        marker._st = m.status;

        const threat = '★'.repeat(m.threatLevel) + '☆'.repeat(5 - m.threatLevel);
        const action = m.status === 'active'
          ? `<button class="pu-btn" data-pm="${m.id}">⚔ Assign Hunters</button>`
          : `<div style="color:#3498db;font-size:.7rem;margin-top:8px">⚔ Hunters en route…</div>`;

        marker.bindPopup(`
          <div class="pu-title">${m.demonIcon} ${m.demonTypeName}</div>
          <div class="pu-detail">📍 ${m.location}</div>
          <div class="pu-detail">⚡ Power required: ${m.requiredPower}</div>
          <div class="pu-detail">💎 Reward: ${m.rewardShards} shards</div>
          <div class="pu-detail">${threat}</div>
          ${action}
        `);

        marker.on('popupopen', () => {
          const btn = document.querySelector(`[data-pm="${m.id}"]`);
          if (btn) btn.addEventListener('click', () => {
            marker.closePopup();
            this.openSheet(m.id);
          });
        });

        this._markers[m.id] = marker;
      });
  },

  // ── Master render (called every tick) ──────────────────────

  render() {
    this._renderHUD();
    this._renderTray();
    this._syncMarkers();
    if (state.gameOver) this._showGameOver();
    // Keep open panels fresh
    if (this._openPanel === 'panel-hunters') this._renderHunters();
    if (this._openPanel === 'panel-log')     this._renderLog();
  },

  // ── HUD ────────────────────────────────────────────────────

  _renderHUD() {
    document.getElementById('h-shards').textContent = state.shards.toLocaleString();
    document.getElementById('h-day').textContent = state.day;

    const d = state.cityDefense;
    document.getElementById('h-defense').textContent = `${d}%`;
    document.getElementById('h-def-wrap').className =
      'hud-res' + (d < 30 ? ' danger' : d < 60 ? ' warn' : '');

    const fill = document.getElementById('def-bar-fill');
    fill.style.width = `${d}%`;
    fill.style.background = d < 30 ? '#cc2244' : d < 60 ? '#f39c12' : '#27ae60';
  },

  // ── Invasion tray ───────────────────────────────────────────

  _renderTray() {
    const now = Date.now();
    const missions = state.missions.filter(m =>
      ['active', 'in_progress', 'success', 'partial', 'failure', 'expired'].includes(m.status)
    );
    const pending = missions.filter(m => m.status === 'active').length;

    const cnt = document.getElementById('tray-count');
    cnt.textContent = pending;
    cnt.className = pending ? '' : 'count-zero';

    const cards = document.getElementById('tray-cards');
    if (!missions.length) { cards.innerHTML = ''; return; }

    cards.innerHTML = missions.map(m => this._invCardHTML(m, now)).join('');

    cards.querySelectorAll('[data-assign]').forEach(btn => {
      btn.addEventListener('click', () => this.openSheet(+btn.dataset.assign));
    });
  },

  _invCardHTML(m, now) {
    const isActive = m.status === 'active';
    const isIP     = m.status === 'in_progress';
    const threat   = '★'.repeat(m.threatLevel) + '☆'.repeat(5 - m.threatLevel);

    let timerHTML = '';
    if (isActive) {
      const s  = Math.max(0, Math.ceil((m.deadline - now) / 1000));
      const ts = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
      const tc = s < 30 ? 'tc-crit' : s < 60 ? 'tc-warn' : '';
      timerHTML = `<div class="inv-timer ${tc}">⏱ ${ts}</div>`;
    } else if (isIP) {
      const s   = Math.max(0, Math.ceil((m.completesAt - now) / 1000));
      const ts  = `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
      const pct = Math.min(100, Math.round((1 - (m.completesAt - now) / m.duration) * 100));
      timerHTML = `
        <div class="inv-timer" style="color:#3498db">⚔ ${ts}</div>
        <div class="inv-prog"><div class="inv-prog-fill" style="width:${pct}%"></div></div>`;
    }

    const outcomes = { success:'✅ Repelled', partial:'⚠️ Partial', failure:'❌ Overrun', expired:'💀 City Fell' };
    const cardCls  = isActive ? '' : isIP ? 'in-prog' : 'resolved';

    return `<div class="inv-card ${cardCls}">
  <div class="inv-top">
    <span class="inv-demon-icon">${m.demonIcon}</span>
    <div>
      <div class="inv-dname">${m.demonTypeName}</div>
      <div class="inv-loc">📍 ${m.location}</div>
    </div>
  </div>
  <div class="inv-threat">${threat} · Need ${m.requiredPower} power</div>
  ${timerHTML}
  ${outcomes[m.status] ? `<div class="inv-outcome">${outcomes[m.status]}${m.shardsGained ? ` · +${m.shardsGained}💎` : ''}</div>` : ''}
  ${isActive ? `<button class="btn-assign-card" data-assign="${m.id}">⚔ Assign Hunters</button>` : ''}
</div>`;
  },

  // ── Hunter panel ────────────────────────────────────────────

  _renderHunters() {
    const el = document.getElementById('list-hunters');
    if (!state.hunters.length) {
      el.innerHTML = '<div class="empty-msg">No hunters — recruit some!</div>';
      return;
    }
    el.innerHTML = state.hunters.map(h => this._hunterCardHTML(h)).join('');
  },

  _hunterCardHTML(h) {
    const stCls  = { available:'st-ok', on_mission:'st-msn', recovering:'st-rst', wounded:'st-wnd' }[h.status];
    const stLbl  = { available:'✓ Ready', on_mission:'⚔ Deployed', recovering:'💤 Resting', wounded:'🩹 Wounded' }[h.status];
    const thresh = CONFIG.xpThresholds;
    const xpMin  = thresh[h.level - 1] ?? 0;
    const xpNext = thresh[h.level] ?? 9999;
    const xpPct  = h.level >= 5 ? 100 : Math.round(((h.xp - xpMin) / (xpNext - xpMin)) * 100);
    const stars  = '★'.repeat(h.level) + '☆'.repeat(5 - h.level);

    return `<div class="hcard" style="--hc:${h.color}">
  <div class="hcard-top">
    <span class="hc-icon">${h.icon}</span>
    <div class="hc-meta">
      <div class="hc-name">${h.name}</div>
      <div class="hc-class">${h.className}</div>
    </div>
    <span class="hc-status ${stCls}">${stLbl}</span>
  </div>
  <div class="hc-ability">⚡ ${h.specialAbility}</div>
  ${this._statRows(h)}
  <div class="hc-level">
    <span class="hc-stars">${stars}</span>
    <div class="xp-bar"><div class="xp-fill" style="width:${xpPct}%"></div></div>
    <span class="hc-lv">Lv${h.level} · 🎯${h.missionsCompleted}</span>
  </div>
  <div class="bonus-row">
    <span class="bonus-lbl">vs:</span>
    ${h.bonusDemonTypes.map(t => `<span class="bonus-tag">${t}</span>`).join('')}
  </div>
</div>`;
  },

  _statRows(h) {
    const r = (lbl, val, cls) =>
      `<div class="stat-row"><span class="sl">${lbl}</span><div class="sb"><div class="sf ${cls}" style="width:${Math.min(100,val*10)}%"></div></div><span class="sn">${val}</span></div>`;
    return r('PWR', h.stats.power, 's-p') + r('SPD', h.stats.speed, 's-s') + r('END', h.stats.endurance, 's-e');
  },

  // ── Recruit panel ────────────────────────────────────────────

  _renderRecruits() {
    const el = document.getElementById('list-recruit');
    if (!state.recruitPool.length) {
      el.innerHTML = '<div class="empty-msg">No recruits available</div>';
      return;
    }
    el.innerHTML = state.recruitPool.map((r, i) => this._recruitCardHTML(r, i)).join('');
    el.querySelectorAll('[data-recruit]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (recruitHunter(+btn.dataset.recruit)) {
          this._renderRecruits();
          this._renderHunters();
        }
      });
    });
  },

  _recruitCardHTML(r, i) {
    const h   = r.hunter;
    const cls = HUNTER_CLASSES[h.classId];
    const can = state.shards >= r.cost;
    return `<div class="hcard" style="--hc:${h.color}">
  <div class="hcard-top">
    <span class="hc-icon">${h.icon}</span>
    <div class="hc-meta">
      <div class="hc-name">${h.name}</div>
      <div class="hc-class">${h.className}</div>
    </div>
    <span class="rc-cost ${can?'':'cant'}">💎${r.cost}</span>
  </div>
  <div class="hc-ability">⚡ ${h.specialAbility}</div>
  <div class="hc-desc">${cls.description}</div>
  ${this._statRows(h)}
  <div class="bonus-row">
    <span class="bonus-lbl">vs:</span>
    ${h.bonusDemonTypes.map(t => `<span class="bonus-tag">${t}</span>`).join('')}
  </div>
  <button class="btn-recruit ${can?'rcan':'rcant'}" ${can?`data-recruit="${i}"`:'disabled'}>
    ${can ? '+ Recruit' : 'Not enough shards'}
  </button>
</div>`;
  },

  // ── Log panel ────────────────────────────────────────────────

  _renderLog() {
    const el = document.getElementById('list-log');
    if (!state.log.length) { el.innerHTML = '<div class="empty-msg">No events yet</div>'; return; }
    el.innerHTML = state.log.map(e => `
<div class="log-e lt-${e.type}">
  <span class="log-time">${e.timestamp}</span>
  <div>${e.message}</div>
  ${e.detail ? `<div class="log-detail">${e.detail}</div>` : ''}
</div>`).join('');
  },

  // ── Panel management ─────────────────────────────────────────

  togglePanel(id) {
    if (this._openPanel === id) { this.closePanel(); return; }
    if (this._openPanel) document.getElementById(this._openPanel).classList.remove('open');

    this._openPanel = id;
    document.getElementById(id).classList.add('open');

    if (id === 'panel-hunters') this._renderHunters();
    if (id === 'panel-recruit') this._renderRecruits();
    if (id === 'panel-log')     this._renderLog();

    // Update FAB active state
    document.querySelectorAll('.fab').forEach(f => f.classList.remove('active'));
    const fabMap = { 'panel-hunters':'fab-hunters', 'panel-recruit':'fab-recruit', 'panel-log':'fab-log' };
    const fabEl = document.getElementById(fabMap[id]);
    if (fabEl) fabEl.classList.add('active');
  },

  closePanel() {
    if (!this._openPanel) return;
    document.getElementById(this._openPanel).classList.remove('open');
    document.querySelectorAll('.fab').forEach(f => f.classList.remove('active'));
    this._openPanel = null;
  },

  // ── Assignment sheet ─────────────────────────────────────────

  openSheet(missionId) {
    const mission = state.missions.find(m => m.id === missionId);
    if (!mission) return;
    this._assignId = missionId;
    this._picked   = [...mission.assignedHunterIds];
    this._renderSheet();
    document.getElementById('assign-sheet').classList.remove('hidden');
  },

  closeSheet() {
    document.getElementById('assign-sheet').classList.add('hidden');
    this._assignId = null;
    this._picked   = [];
  },

  _renderSheet() {
    const mission = state.missions.find(m => m.id === this._assignId);
    if (!mission) return;

    document.getElementById('sheet-title').textContent =
      `${mission.demonIcon} ${mission.demonTypeName} — ${mission.location}`;
    document.getElementById('sheet-sub').textContent =
      `Required Power: ${mission.requiredPower}  ·  Reward: 💎${mission.rewardShards}`;

    const available = state.hunters.filter(
      h => h.status === 'available' && !this._picked.includes(h.id)
    );
    const assigned = state.hunters.filter(h => this._picked.includes(h.id));

    document.getElementById('sheet-avail').innerHTML = available.length
      ? available.map(h => this._sheetRow(h, mission, false)).join('')
      : '<div class="empty-msg">No available hunters</div>';

    document.getElementById('sheet-assigned').innerHTML = assigned.length
      ? assigned.map(h => this._sheetRow(h, mission, true)).join('')
      : '<div class="empty-msg">None assigned</div>';

    document.getElementById('sheet-count').textContent = assigned.length;

    // Power meter
    const totalPow = assigned.reduce((s, h) => s + getEffectivePower(h, mission.demonTypeId), 0);
    const ratio    = mission.requiredPower > 0 ? totalPow / mission.requiredPower : 1;
    const pct      = Math.min(100, Math.round(ratio * 100));
    const color    = ratio >= 1.5 ? '#f0c840' : ratio >= 1 ? '#27ae60' : ratio >= .6 ? '#f39c12' : '#cc2244';

    document.getElementById('pm-val').textContent  = totalPow;
    document.getElementById('pm-req').textContent  = mission.requiredPower;
    const fill = document.getElementById('pm-fill');
    fill.style.width      = `${pct}%`;
    fill.style.background = color;

    document.getElementById('dispatch-btn').disabled = !assigned.length;

    // Toggle listeners
    document.querySelectorAll('[data-tog]').forEach(el => {
      el.addEventListener('click', () => {
        const hid = +el.dataset.tog;
        const idx = this._picked.indexOf(hid);
        if (idx >= 0) this._picked.splice(idx, 1);
        else this._picked.push(hid);
        this._renderSheet();
      });
    });
  },

  _sheetRow(h, mission, isPicked) {
    const ep       = getEffectivePower(h, mission.demonTypeId);
    const dType    = DEMON_TYPES[mission.demonTypeId];
    const hasBonus = h.bonusDemonTypes.some(bt => dType.types.includes(bt));
    return `<div class="sh-hunter ${isPicked?'picked':''} ${hasBonus?'type-bonus':''}" data-tog="${h.id}">
  <span class="sh-icon" style="color:${h.color}">${h.icon}</span>
  <div class="sh-info">
    <div>${h.name}</div>
    <div class="sh-sub">${h.className} Lv${h.level}</div>
  </div>
  <div class="sh-ep ${hasBonus?'bonus':''}">${ep}${hasBonus?' ★':''}</div>
</div>`;
  },

  _dispatch() {
    if (!this._picked.length) return;
    const mid  = this._assignId;
    const loc  = state.missions.find(m => m.id === mid)?.location ?? 'mission';
    assignMission(mid, this._picked);
    this.closeSheet();
    addEventLog(`⚔️ Hunters dispatched to ${loc}!`, 'info');
    this._renderTray();
    this._syncMarkers();
  },

  // ── Game over ─────────────────────────────────────────────────

  _showGameOver() {
    document.getElementById('go-stats').innerHTML = `
      <div>Days survived: <strong>${state.day}</strong></div>
      <div>Missions completed: <strong>${state.successfulMissions} / ${state.totalMissions}</strong></div>
      <div>Shards earned: <strong>${state.shardsEarned.toLocaleString()}</strong></div>
      <div>Hunters recruited: <strong>${state.hunters.length}</strong></div>`;
    document.getElementById('gameover').classList.remove('hidden');
  }
};
