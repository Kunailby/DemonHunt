'use strict';

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateHunterName() {
  return `${randomChoice(HUNTER_NAMES.first)} ${randomChoice(HUNTER_NAMES.last)}`;
}

function createHunter(classId) {
  const cls = HUNTER_CLASSES[classId];
  const stats = {
    power: Math.max(1, cls.baseStats.power + randomInt(-1, 1)),
    speed: Math.max(1, cls.baseStats.speed + randomInt(-1, 1)),
    endurance: Math.max(1, cls.baseStats.endurance + randomInt(-1, 1))
  };

  return {
    id: state.nextHunterId++,
    name: generateHunterName(),
    classId,
    className: cls.name,
    icon: cls.icon,
    color: cls.color,
    stats,
    level: 1,
    xp: 0,
    status: 'available',  // 'available' | 'on_mission' | 'recovering' | 'wounded'
    recoveryEnds: 0,
    woundedUntil: 0,
    specialAbility: cls.specialAbility,
    bonusDemonTypes: cls.bonusDemonTypes,
    bonusMultiplier: cls.bonusMultiplier,
    recruitCost: cls.recruitCost,
    missionsCompleted: 0
  };
}

function getEffectivePower(hunter, demonTypeId) {
  const demonType = DEMON_TYPES[demonTypeId];
  const levelBonus = 1 + (hunter.level - 1) * 0.2;
  const statPower = hunter.stats.power + hunter.stats.speed * 0.3 + hunter.stats.endurance * 0.2;

  let typeBonus = 1.0;
  if (demonType) {
    const hasBonus = hunter.bonusDemonTypes.some(bt => demonType.types.includes(bt));
    if (hasBonus) typeBonus = hunter.bonusMultiplier;
  }

  const woundPenalty = hunter.status === 'wounded' ? 0.6 : 1.0;
  return Math.max(1, Math.round(statPower * levelBonus * typeBonus * woundPenalty));
}

function generateMission() {
  const availableTypes = Object.values(DEMON_TYPES).filter(dt => dt.minDay <= state.day);
  // Weight earlier (weaker) demon types more often in early game
  const weights = availableTypes.map(dt => Math.max(1, 4 - availableTypes.indexOf(dt)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * totalWeight;
  let demonType = availableTypes[0];
  for (let i = 0; i < availableTypes.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { demonType = availableTypes[i]; break; }
  }

  const maxThreat = Math.min(5, Math.ceil(state.day / 2.5));
  const threatLevel = randomInt(1, Math.max(1, maxThreat));
  const requiredPower = Math.round(threatLevel * CONFIG.baseThreatPower * demonType.threatMultiplier);
  const rewardShards = Math.round(100 * threatLevel * demonType.rewardMultiplier);
  const rewardXP = CONFIG.xpOnSuccess * threatLevel;
  const deadline = Date.now() + CONFIG.invasionDeadline;
  const duration = CONFIG.missionDurationBase + Math.random() * CONFIG.missionDurationVar;

  const district = randomChoice(MONTREAL_DISTRICTS);

  return {
    id: state.nextMissionId++,
    demonTypeId: demonType.id,
    demonTypeName: demonType.name,
    demonIcon: demonType.icon,
    demonTypes: demonType.types,
    location: district.name,
    lat: district.lat,
    lng: district.lng,
    threatLevel,
    requiredPower,
    rewardShards,
    rewardXP,
    deadline,
    duration,
    status: 'active',  // 'active' | 'in_progress' | 'success' | 'partial' | 'failure' | 'expired'
    assignedHunterIds: [],
    startedAt: null,
    completesAt: null,
    resolvedAt: null,
    outcome: null,
    shardsGained: 0,
    description: demonType.description
  };
}

function assignMission(missionId, hunterIds) {
  const mission = state.missions.find(m => m.id === missionId);
  if (!mission || mission.status !== 'active') return false;

  mission.assignedHunterIds = [...hunterIds];
  mission.status = 'in_progress';
  mission.startedAt = Date.now();
  mission.completesAt = Date.now() + mission.duration;

  hunterIds.forEach(hid => {
    const hunter = state.hunters.find(h => h.id === hid);
    if (hunter) hunter.status = 'on_mission';
  });

  return true;
}

function resolveMission(mission) {
  const now = Date.now();
  const assigned = state.hunters.filter(h => mission.assignedHunterIds.includes(h.id));
  const totalPower = assigned.reduce((sum, h) => sum + getEffectivePower(h, mission.demonTypeId), 0);
  const ratio = mission.requiredPower > 0 ? totalPower / mission.requiredPower : 1;

  let outcome, shardsGained, xpGain, defenseChange = 0;

  if (ratio >= 1.5) {
    outcome = 'critical';
    shardsGained = Math.round(mission.rewardShards * 1.5);
    xpGain = mission.rewardXP * 2;
    defenseChange = 3;
  } else if (ratio >= 1.0) {
    outcome = 'success';
    shardsGained = mission.rewardShards;
    xpGain = mission.rewardXP;
  } else if (ratio >= 0.6) {
    outcome = 'partial';
    shardsGained = Math.round(mission.rewardShards * 0.4);
    xpGain = Math.round(mission.rewardXP * 0.5);
    // chance a random hunter gets wounded
    if (assigned.length > 0 && Math.random() < 0.35) {
      const unlucky = randomChoice(assigned);
      if (unlucky.status !== 'wounded') {
        unlucky.status = 'wounded';
        unlucky.woundedUntil = now + CONFIG.woundedRecoveryTime;
      }
    }
  } else {
    outcome = 'failure';
    shardsGained = 0;
    xpGain = CONFIG.xpOnFailure;
    defenseChange = -CONFIG.defenseOnFail;
    assigned.forEach(h => {
      if (Math.random() < 0.5) {
        h.status = 'wounded';
        h.woundedUntil = now + CONFIG.woundedRecoveryTime * 1.5;
      }
    });
  }

  state.shards = Math.max(0, state.shards + shardsGained);
  state.shardsEarned += shardsGained;
  state.cityDefense = Math.min(100, Math.max(0, state.cityDefense + defenseChange));
  state.totalMissions++;
  if (outcome === 'success' || outcome === 'critical') state.successfulMissions++;

  assigned.forEach(h => {
    if (h.status !== 'wounded') {
      h.status = 'recovering';
      h.recoveryEnds = now + CONFIG.hunterRecoveryTime;
    }
    h.xp += xpGain;
    h.missionsCompleted++;
    levelUpCheck(h);
  });

  mission.outcome = outcome;
  mission.status = outcome === 'critical' ? 'success' : outcome;
  mission.shardsGained = shardsGained;
  mission.resolvedAt = now;

  addMissionLog(mission, outcome, shardsGained, xpGain);

  if (state.cityDefense <= 0) {
    state.gameOver = true;
  }
}

function levelUpCheck(hunter) {
  const thresholds = CONFIG.xpThresholds;
  let newLevel = 1;
  for (let i = thresholds.length - 1; i >= 0; i--) {
    if (hunter.xp >= thresholds[i]) { newLevel = i + 1; break; }
  }
  newLevel = Math.min(5, newLevel);

  if (newLevel > hunter.level) {
    const gained = newLevel - hunter.level;
    hunter.level = newLevel;
    hunter.stats.power += gained;
    hunter.stats.speed += gained;
    hunter.stats.endurance += gained;
    addEventLog(`⬆️ ${hunter.name} reached Level ${hunter.level}!`, 'levelup');
  }
}

function addMissionLog(mission, outcome, shards, xp) {
  const icons = { critical: '⭐', success: '✅', partial: '⚠️', failure: '❌' };
  const labels = { critical: 'Critical Success', success: 'Success', partial: 'Partial Win', failure: 'Failure' };
  state.log.unshift({
    id: Date.now() + Math.random(),
    timestamp: new Date().toLocaleTimeString(),
    type: outcome,
    message: `${icons[outcome]} ${labels[outcome]} — ${mission.demonIcon} ${mission.demonTypeName} at ${mission.location}`,
    detail: formatReward(shards, xp)
  });
  trimLog();
}

function formatReward(shards, xp) {
  const parts = [];
  if (shards > 0) parts.push(`+${shards} shards`);
  if (xp > 0) parts.push(`+${xp} XP/hunter`);
  return parts.join(' · ');
}

function addEventLog(message, type = 'info') {
  const icons = { levelup: '⬆️', danger: '🚨', recruit: '⚔️', info: 'ℹ️', day: '📅' };
  state.log.unshift({
    id: Date.now() + Math.random(),
    timestamp: new Date().toLocaleTimeString(),
    type,
    message,
    detail: ''
  });
  trimLog();
}

function trimLog() {
  if (state.log.length > 60) state.log.length = 60;
}

function generateRecruitPool() {
  const classIds = Object.keys(HUNTER_CLASSES);
  state.recruitPool = Array.from({ length: CONFIG.recruitPoolSize }, () => {
    const classId = randomChoice(classIds);
    const cls = HUNTER_CLASSES[classId];
    return {
      hunter: createHunter(classId),
      cost: cls.recruitCost + randomInt(-50, 100)
    };
  });
}

function recruitHunter(index) {
  const recruit = state.recruitPool[index];
  if (!recruit || state.shards < recruit.cost) return false;
  state.shards -= recruit.cost;
  state.hunters.push(recruit.hunter);
  state.recruitPool.splice(index, 1);
  addEventLog(`⚔️ ${recruit.hunter.name} (${recruit.hunter.className}) joined the roster!`, 'recruit');
  return true;
}

function refreshRecruitPool() {
  if (state.shards < CONFIG.recruitRefreshCost) return false;
  state.shards -= CONFIG.recruitRefreshCost;
  generateRecruitPool();
  return true;
}

function gameTick() {
  if (state.gameOver) return;

  const now = Date.now();

  // Update hunter recovery/wound timers
  state.hunters.forEach(h => {
    if (h.status === 'recovering' && now >= h.recoveryEnds) {
      h.status = 'available';
    }
    if (h.status === 'wounded' && now >= h.woundedUntil) {
      h.status = 'recovering';
      h.recoveryEnds = now + 5000;
    }
  });

  // Resolve completed missions
  state.missions
    .filter(m => m.status === 'in_progress' && now >= m.completesAt)
    .forEach(m => resolveMission(m));

  // Expire overdue unassigned invasions
  state.missions
    .filter(m => m.status === 'active' && now >= m.deadline)
    .forEach(m => {
      m.status = 'expired';
      m.resolvedAt = now;
      state.cityDefense = Math.max(0, state.cityDefense - CONFIG.defenseOnFail);
      addEventLog(
        `🚨 ${m.demonIcon} ${m.demonTypeName} ravaged ${m.location}! Defense −${CONFIG.defenseOnFail}%`,
        'danger'
      );
      if (state.cityDefense <= 0) state.gameOver = true;
    });

  // Remove resolved missions after 5 seconds display time
  state.missions = state.missions.filter(m => {
    if (['success', 'partial', 'failure', 'expired'].includes(m.status)) {
      return now - m.resolvedAt < 5000;
    }
    return true;
  });

  // Day advancement
  state.dayTimer += 1000;
  if (state.dayTimer >= CONFIG.dayDuration) {
    state.dayTimer = 0;
    state.day++;
    state.cityDefense = Math.min(100, state.cityDefense + CONFIG.defenseRecoveryPerDay);
    addEventLog(`📅 Day ${state.day} begins — Demon forces grow stronger.`, 'day');
  }

  // Spawn new invasions
  state.invasionTimer += 1000;
  const interval = Math.max(
    CONFIG.invasionIntervalMin,
    CONFIG.invasionIntervalStart - (state.day - 1) * 1500
  );
  if (state.invasionTimer >= interval) {
    state.invasionTimer = 0;
    const active = state.missions.filter(m => ['active', 'in_progress'].includes(m.status));
    if (active.length < CONFIG.maxSimultaneousInvasions) {
      const m = generateMission();
      state.missions.push(m);
      addEventLog(`🔴 ALERT: ${m.demonIcon} ${m.demonTypeName} invading ${m.location}!`, 'danger');
    }
  }
}
