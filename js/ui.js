'use strict';

const ui = {
  currentTab: 'hunters',
  assignModalMissionId: null,
  pendingAssignedIds: [],
  _map: null,
  _mapMarkers: {},

  // ── Init ──────────────────────────────────────────────────────────────

  init() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    document.getElementById('modal-close-btn').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-backdrop').addEventListener('click', () => this.closeModal());
    document.getElementById('modal-dispatch-btn').addEventListener('click', () => this.dispatchHunters());
    document.getElementById('refresh-recruits-btn').addEventListener('click', () => {
      if (refreshRecruitPool()) this.renderRecruits();
    });
    document.getElementById('clear-log-btn').addEventListener('click', () => {
      state.log = [];
      this.renderLog();
    });
    document.getElementById('restart-btn').addEventListener('click', () => {
      document.getElementById('endgame-modal').classList.add('hidden');
      startGame();
    });
  },

  // ── Tab routing ───────────────────────────────────────────────────────

  switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.nav-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.tab === tab)
    );
    document.querySelectorAll('.tab-content').forEach(el =>
      el.classList.toggle('active', el.id === `tab-${tab}`)
    );
    this.renderActiveTab();
  },

  // ── Master render (called every tick) ─────────────────────────────────

  render() {
    this.renderResources();
    this.renderActiveTab();
    this.updateMissionAlert();
    // Keep map markers in sync when not already on map tab (renderActiveTab handles map tab)
    if (this._map && this.currentTab !== 'map') this._syncMapMarkers();
    if (state.gameOver) this.showGameOver();
  },

  renderActiveTab() {
    switch (this.currentTab) {
      case 'hunters':  this.renderHunters();  break;
      case 'missions': this.renderMissions(); break;
      case 'recruit':  this.renderRecruits(); break;
      case 'map':      this.renderMap();      break;
      case 'log':      this.renderLog();      break;
    }
  },

  // ── Resources header ──────────────────────────────────────────────────

  renderResources() {
    document.getElementById('res-shards').textContent = state.shards.toLocaleString();
    document.getElementById('res-day').textContent = state.day;

    const defEl = document.getElementById('res-defense');
    defEl.textContent = `${state.cityDefense}%`;
    defEl.className = 'res-value' +
      (state.cityDefense < 30 ? ' danger' : state.cityDefense < 60 ? ' warning' : '');

    const bar = document.getElementById('defense-bar-fill');
    bar.style.width = `${state.cityDefense}%`;
    bar.style.background = state.cityDefense < 30 ? '#cc2244'
      : state.cityDefense < 60 ? '#f39c12' : '#27ae60';
  },

  updateMissionAlert() {
    const pending = state.missions.filter(m => m.status === 'active').length;
    const btn = document.querySelector('[data-tab="missions"]');
    const badge = document.getElementById('mission-alert');
    if (pending > 0) {
      btn.classList.add('has-alert');
      badge.textContent = pending;
      badge.classList.remove('hidden');
    } else {
      btn.classList.remove('has-alert');
      badge.classList.add('hidden');
    }
  },

  // ── Hunters tab ───────────────────────────────────────────────────────

  renderHunters() {
    const grid = document.getElementById('hunter-grid');
    document.getElementById('hunter-count').textContent = `${state.hunters.length} hunters`;

    if (!state.hunters.length) {
      grid.innerHTML = '<div class="empty-state">No hunters. Recruit some in the Recruit tab.</div>';
      return;
    }
    grid.innerHTML = state.hunters.map(h => this.hunterCardHTML(h)).join('');
  },

  hunterCardHTML(h) {
    const statusLabel = { available: '✓ Available', on_mission: '⚔ On Mission', recovering: '💤 Recovering', wounded: '🩹 Wounded' }[h.status];
    const statusCls = { available: 'status-ok', on_mission: 'status-mission', recovering: 'status-rest', wounded: 'status-wounded' }[h.status];
    const thresholds = CONFIG.xpThresholds;
    const curMin = thresholds[h.level - 1] ?? 0;
    const nxtMin = thresholds[h.level] ?? 9999;
    const xpPct = h.level >= 5 ? 100 : Math.round(((h.xp - curMin) / (nxtMin - curMin)) * 100);
    const stars = '★'.repeat(h.level) + '☆'.repeat(5 - h.level);

    return `
<div class="card hunter-card" style="--hc:${h.color}">
  <div class="card-header">
    <span class="hunter-icon">${h.icon}</span>
    <div class="hunter-title">
      <div class="hunter-name">${h.name}</div>
      <div class="hunter-class">${h.className}</div>
    </div>
    <span class="status-badge ${statusCls}">${statusLabel}</span>
  </div>
  <div class="ability-badge">⚡ ${h.specialAbility}</div>
  <div class="stats-grid">
    ${this.statBar('PWR', h.stats.power, 'stat-pwr')}
    ${this.statBar('SPD', h.stats.speed, 'stat-spd')}
    ${this.statBar('END', h.stats.endurance, 'stat-end')}
  </div>
  <div class="card-footer">
    <div class="level-row">
      <span class="stars">${stars}</span>
      <div class="xp-bar"><div class="xp-fill" style="width:${xpPct}%"></div></div>
      <span class="lv-label">Lv ${h.level}</span>
    </div>
    <span class="missions-done" title="Missions completed">🎯 ${h.missionsCompleted}</span>
  </div>
  <div class="bonus-row">
    <span class="bonus-label">Bonus vs:</span>
    ${h.bonusDemonTypes.map(t => `<span class="bonus-tag">${t}</span>`).join('')}
  </div>
</div>`;
  },

  statBar(label, val, cls) {
    return `
<div class="stat-row">
  <span class="stat-lbl">${label}</span>
  <div class="stat-bar"><div class="stat-fill ${cls}" style="width:${Math.min(100, val * 10)}%"></div></div>
  <span class="stat-num">${val}</span>
</div>`;
  },

  // ── Missions tab ──────────────────────────────────────────────────────

  renderMissions() {
    const list = document.getElementById('mission-list');
    const active = state.missions.filter(m => ['active', 'in_progress'].includes(m.status));
    const done = state.missions.filter(m => ['success', 'partial', 'failure', 'expired'].includes(m.status));

    if (!active.length && !done.length) {
      list.innerHTML = '<div class="empty-state">No active invasions. Remain vigilant…</div>';
      return;
    }

    list.innerHTML = [...active, ...done].map(m => this.missionCardHTML(m)).join('');

    list.querySelectorAll('[data-assign]').forEach(btn => {
      btn.addEventListener('click', () => this.openAssignModal(+btn.dataset.assign));
    });
  },

  missionCardHTML(m) {
    const now = Date.now();
    const isActive = m.status === 'active';
    const isInProgress = m.status === 'in_progress';
    const threat = '★'.repeat(m.threatLevel) + '☆'.repeat(5 - m.threatLevel);

    let timerHTML = '';
    if (isActive) {
      const secs = Math.max(0, Math.ceil((m.deadline - now) / 1000));
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      const cls = secs < 30 ? 'timer-crit' : secs < 60 ? 'timer-warn' : '';
      timerHTML = `<div class="mission-timer ${cls}">⏱ ${mm}:${ss}</div>`;
    } else if (isInProgress) {
      const secs = Math.max(0, Math.ceil((m.completesAt - now) / 1000));
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      const pct = Math.round((1 - (m.completesAt - now) / m.duration) * 100);
      timerHTML = `
<div class="mission-timer">⚔ ${mm}:${ss}</div>
<div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100,pct)}%"></div></div>`;
    }

    const outcomeLabel = { success: '✅ Repelled', partial: '⚠️ Partial Win', failure: '❌ Overrun', expired: '💀 City Fell' };
    const outcomeCls = { success: 'outcome-success', partial: 'outcome-partial', failure: 'outcome-fail', expired: 'outcome-expired' };
    const assigned = state.hunters.filter(h => m.assignedHunterIds.includes(h.id));

    return `
<div class="card mission-card mission-${m.status}">
  <div class="card-header">
    <div class="mission-demon">
      <span class="demon-icon">${m.demonIcon}</span>
      <div>
        <div class="mission-name">${m.demonTypeName}</div>
        <div class="mission-loc">📍 ${m.location}</div>
      </div>
    </div>
    <div class="mission-right">
      <div class="threat-stars">${threat}</div>
      ${timerHTML}
      ${outcomeLabel[m.status] ? `<div class="${outcomeCls[m.status]}">${outcomeLabel[m.status]}</div>` : ''}
    </div>
  </div>
  <div class="mission-desc">${m.description}</div>
  <div class="mission-stats">
    <span>Required Power: <strong>${m.requiredPower}</strong></span>
    <span class="reward-shards">💎 ${m.rewardShards} shards</span>
  </div>
  ${assigned.length ? `
  <div class="assigned-row">
    ${assigned.map(h => `<span class="assigned-badge" style="color:${h.color}">${h.icon} ${h.name}</span>`).join('')}
  </div>` : ''}
  ${isActive ? `<button class="btn-assign" data-assign="${m.id}">
    ⚔ ${m.assignedHunterIds.length ? 'Modify Assignment' : 'Assign Hunters'}
  </button>` : ''}
</div>`;
  },

  // ── Assign modal ──────────────────────────────────────────────────────

  openAssignModal(missionId) {
    const mission = state.missions.find(m => m.id === missionId);
    if (!mission) return;
    this.assignModalMissionId = missionId;
    this.pendingAssignedIds = [...mission.assignedHunterIds];
    this.renderModalContent();
    document.getElementById('assign-modal').classList.remove('hidden');
  },

  closeModal() {
    document.getElementById('assign-modal').classList.add('hidden');
    this.assignModalMissionId = null;
    this.pendingAssignedIds = [];
  },

  renderModalContent() {
    const mission = state.missions.find(m => m.id === this.assignModalMissionId);
    if (!mission) return;

    document.getElementById('modal-mission-title').textContent =
      `${mission.demonIcon} ${mission.demonTypeName} — ${mission.location}`;
    document.getElementById('modal-mission-req').textContent = mission.requiredPower;
    document.getElementById('modal-mission-reward').textContent = mission.rewardShards;

    const assigned = this.pendingAssignedIds;
    const available = state.hunters.filter(
      h => h.status === 'available' && !assigned.includes(h.id)
    );

    document.getElementById('modal-available').innerHTML = available.length
      ? available.map(h => this.modalHunterRow(h, mission, false)).join('')
      : '<div class="modal-empty">No available hunters</div>';

    document.getElementById('modal-assigned').innerHTML = assigned.length
      ? state.hunters.filter(h => assigned.includes(h.id))
          .map(h => this.modalHunterRow(h, mission, true)).join('')
      : '<div class="modal-empty">None assigned</div>';

    document.getElementById('modal-assigned-count').textContent = assigned.length;

    // Power meter
    const totalPower = state.hunters
      .filter(h => assigned.includes(h.id))
      .reduce((s, h) => s + getEffectivePower(h, mission.demonTypeId), 0);
    const ratio = mission.requiredPower > 0 ? totalPower / mission.requiredPower : 1;
    const pct = Math.min(100, Math.round(ratio * 100));
    const color = ratio >= 1.5 ? '#f0c840' : ratio >= 1.0 ? '#27ae60' : ratio >= 0.6 ? '#f39c12' : '#cc2244';

    document.getElementById('modal-power-val').textContent = totalPower;
    document.getElementById('modal-power-req').textContent = mission.requiredPower;
    const fill = document.getElementById('modal-power-fill');
    fill.style.width = `${pct}%`;
    fill.style.background = color;

    document.getElementById('modal-dispatch-btn').disabled = !assigned.length;

    // Attach click handlers
    document.getElementById('assign-modal').querySelectorAll('[data-toggle-hunter]').forEach(el => {
      el.addEventListener('click', () => {
        const hid = +el.dataset.toggleHunter;
        const idx = this.pendingAssignedIds.indexOf(hid);
        if (idx >= 0) this.pendingAssignedIds.splice(idx, 1);
        else this.pendingAssignedIds.push(hid);
        this.renderModalContent();
      });
    });
  },

  modalHunterRow(h, mission, isAssigned) {
    const ep = getEffectivePower(h, mission.demonTypeId);
    const demonType = DEMON_TYPES[mission.demonTypeId];
    const hasBonus = h.bonusDemonTypes.some(bt => demonType.types.includes(bt));
    return `
<div class="modal-hunter ${isAssigned ? 'is-assigned' : ''} ${hasBonus ? 'has-bonus' : ''}"
     data-toggle-hunter="${h.id}" title="${isAssigned ? 'Click to unassign' : 'Click to assign'}">
  <span class="modal-hunter-icon" style="color:${h.color}">${h.icon}</span>
  <div class="modal-hunter-info">
    <div>${h.name}</div>
    <div class="modal-hunter-sub">${h.className} · Lv ${h.level}</div>
  </div>
  <div class="modal-ep ${hasBonus ? 'ep-bonus' : ''}">
    ${ep}${hasBonus ? ' ★' : ''}
  </div>
</div>`;
  },

  dispatchHunters() {
    if (!this.pendingAssignedIds.length) return;
    const missionId = this.assignModalMissionId;
    const mission = state.missions.find(m => m.id === missionId);
    const loc = mission ? mission.location : 'mission';
    assignMission(missionId, this.pendingAssignedIds);
    this.closeModal();
    addEventLog(`⚔️ Hunters dispatched to ${loc}!`, 'info');
    this.renderMissions();
  },

  // ── Recruit tab ───────────────────────────────────────────────────────

  renderRecruits() {
    document.getElementById('refresh-cost').textContent = CONFIG.recruitRefreshCost;
    const grid = document.getElementById('recruit-grid');

    if (!state.recruitPool.length) {
      grid.innerHTML = '<div class="empty-state">No recruits available — click Refresh!</div>';
      return;
    }

    grid.innerHTML = state.recruitPool.map((r, i) => this.recruitCardHTML(r, i)).join('');

    grid.querySelectorAll('[data-recruit-index]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (recruitHunter(+btn.dataset.recruitIndex)) {
          this.renderRecruits();
          this.renderHunters();
        }
      });
    });
  },

  recruitCardHTML(r, index) {
    const h = r.hunter;
    const cls = HUNTER_CLASSES[h.classId];
    const canAfford = state.shards >= r.cost;

    return `
<div class="card hunter-card ${canAfford ? '' : 'unaffordable'}" style="--hc:${h.color}">
  <div class="card-header">
    <span class="hunter-icon">${h.icon}</span>
    <div class="hunter-title">
      <div class="hunter-name">${h.name}</div>
      <div class="hunter-class">${h.className}</div>
    </div>
    <span class="recruit-cost ${canAfford ? '' : 'too-costly'}">💎 ${r.cost}</span>
  </div>
  <div class="ability-badge">⚡ ${h.specialAbility}</div>
  <div class="class-desc">${cls.description}</div>
  <div class="stats-grid">
    ${this.statBar('PWR', h.stats.power, 'stat-pwr')}
    ${this.statBar('SPD', h.stats.speed, 'stat-spd')}
    ${this.statBar('END', h.stats.endurance, 'stat-end')}
  </div>
  <div class="bonus-row">
    <span class="bonus-label">Bonus vs:</span>
    ${h.bonusDemonTypes.map(t => `<span class="bonus-tag">${t}</span>`).join('')}
  </div>
  <button class="btn-recruit ${canAfford ? 'btn-primary' : 'btn-disabled'}"
    ${canAfford ? `data-recruit-index="${index}"` : 'disabled'}>
    ${canAfford ? '+ Recruit' : 'Need more shards'}
  </button>
</div>`;
  },

  // ── Log tab ───────────────────────────────────────────────────────────

  renderLog() {
    const list = document.getElementById('log-list');
    if (!state.log.length) {
      list.innerHTML = '<div class="empty-state">No events yet…</div>';
      return;
    }
    list.innerHTML = state.log.map(e => `
<div class="log-entry log-${e.type}">
  <span class="log-time">${e.timestamp}</span>
  <div class="log-msg">${e.message}</div>
  ${e.detail ? `<div class="log-detail">${e.detail}</div>` : ''}
</div>`).join('');
  },

  // ── Montreal Map ──────────────────────────────────────────────────────

  _initMap() {
    if (this._map) return;
    this._map = L.map('game-map', { zoomControl: true }).setView([45.5088, -73.5878], 12);

    // CartoDB Dark Matter tiles — perfect for the gothic theme
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 18
    }).addTo(this._map);
  },

  renderMap() {
    this._initMap();
    // Allow Leaflet to recalculate container size after tab becomes visible
    setTimeout(() => this._map && this._map.invalidateSize(), 60);
    this._syncMapMarkers();
  },

  _syncMapMarkers() {
    const activeMissions = state.missions.filter(
      m => ['active', 'in_progress'].includes(m.status) && m.lat && m.lng
    );
    const activeIds = new Set(activeMissions.map(m => m.id));

    // Remove stale markers
    Object.keys(this._mapMarkers).forEach(id => {
      const mid = +id;
      if (!activeIds.has(mid)) {
        this._mapMarkers[mid].remove();
        delete this._mapMarkers[mid];
      }
    });

    // Add new markers / refresh if status changed (active ↔ in_progress)
    activeMissions.forEach(m => {
      const existing = this._mapMarkers[m.id];
      if (existing && existing._demoStatus === m.status) return;
      if (existing) { existing.remove(); delete this._mapMarkers[m.id]; }

      const markerCls = m.status === 'active' ? 'map-marker-active' : 'map-marker-progress';
      const icon = L.divIcon({
        className: '',
        html: `<div class="map-marker-div ${markerCls}">${m.demonIcon}</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -20]
      });

      const marker = L.marker([m.lat, m.lng], { icon }).addTo(this._map);
      marker._demoStatus = m.status;

      const threat = '★'.repeat(m.threatLevel) + '☆'.repeat(5 - m.threatLevel);
      const assignBlock = m.status === 'active'
        ? `<button class="popup-assign-btn" data-popup-assign="${m.id}">⚔ Assign Hunters</button>`
        : `<div style="color:#3498db;font-size:0.75rem;margin-top:6px">⚔ Hunters en route…</div>`;

      marker.bindPopup(`
        <div class="map-popup">
          <strong>${m.demonIcon} ${m.demonTypeName}</strong>
          <div class="map-popup-detail">📍 ${m.location}</div>
          <div class="map-popup-detail">⚡ Required Power: ${m.requiredPower}</div>
          <div class="map-popup-detail">💎 Reward: ${m.rewardShards} shards</div>
          <div class="map-popup-detail">${threat}</div>
          ${assignBlock}
        </div>
      `);

      marker.on('popupopen', () => {
        const btn = document.querySelector(`[data-popup-assign="${m.id}"]`);
        if (btn) {
          btn.addEventListener('click', () => {
            marker.closePopup();
            this.openAssignModal(m.id);
          });
        }
      });

      this._mapMarkers[m.id] = marker;
    });
  },

  // ── Game over screen ──────────────────────────────────────────────────

  showGameOver() {
    document.getElementById('endgame-title').textContent = '💀 EARTH HAS FALLEN';
    document.getElementById('endgame-message').textContent =
      'The demons have shattered humanity's last defenses. The age of darkness begins.';
    document.getElementById('endgame-stats').innerHTML = `
<div class="endgame-stats">
  <div>Days survived: <strong>${state.day}</strong></div>
  <div>Missions: <strong>${state.successfulMissions} / ${state.totalMissions}</strong></div>
  <div>Shards earned: <strong>${state.shardsEarned.toLocaleString()}</strong></div>
  <div>Hunters recruited: <strong>${state.hunters.length}</strong></div>
</div>`;
    document.getElementById('endgame-modal').classList.remove('hidden');
  }
};
