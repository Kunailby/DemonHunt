'use strict';

const HUNTER_CLASSES = {
  exorcist: {
    id: 'exorcist',
    name: 'Exorcist',
    icon: '✝',
    color: '#d4a820',
    description: 'Holy warriors who channel divine power to purify demonic souls.',
    baseStats: { power: 7, speed: 4, endurance: 6 },
    bonusDemonTypes: ['undead', 'wraith'],
    bonusMultiplier: 1.8,
    specialAbility: 'Holy Smite',
    recruitCost: 400
  },
  shadowwalker: {
    id: 'shadowwalker',
    name: 'Shadow Walker',
    icon: '🗡',
    color: '#9b59b6',
    description: 'Silent assassins who strike demons from the darkness, exploiting their blind spots.',
    baseStats: { power: 8, speed: 9, endurance: 3 },
    bonusDemonTypes: ['succubus', 'humanoid'],
    bonusMultiplier: 2.0,
    specialAbility: 'Void Step',
    recruitCost: 500
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'Pyromancer',
    icon: '🔥',
    color: '#e74c3c',
    description: 'Fire mages who wield catastrophic flames to incinerate entire demon hordes.',
    baseStats: { power: 9, speed: 3, endurance: 4 },
    bonusDemonTypes: ['swarm', 'imp'],
    bonusMultiplier: 2.5,
    specialAbility: 'Inferno Wave',
    recruitCost: 550
  },
  runeknight: {
    id: 'runeknight',
    name: 'Rune Knight',
    icon: '🛡',
    color: '#3498db',
    description: 'Ancient warriors covered in protective runes who shield civilians from demonic forces.',
    baseStats: { power: 5, speed: 3, endurance: 10 },
    bonusDemonTypes: ['infernal', 'beast'],
    bonusMultiplier: 1.6,
    specialAbility: 'Runic Barrier',
    recruitCost: 450
  },
  voidhunter: {
    id: 'voidhunter',
    name: 'Void Hunter',
    icon: '⚡',
    color: '#1abc9c',
    description: 'Dimensional hunters who tear rifts between realms to banish powerful demons.',
    baseStats: { power: 7, speed: 6, endurance: 6 },
    bonusDemonTypes: ['lord', 'archfiend'],
    bonusMultiplier: 2.2,
    specialAbility: 'Void Collapse',
    recruitCost: 600
  },
  bloodseeker: {
    id: 'bloodseeker',
    name: 'Blood Seeker',
    icon: '🩸',
    color: '#c0392b',
    description: 'Feral trackers who hunt demons through their infernal blood trail with relentless fury.',
    baseStats: { power: 6, speed: 8, endurance: 5 },
    bonusDemonTypes: ['hellhound', 'beast', 'swarm'],
    bonusMultiplier: 2.0,
    specialAbility: 'Blood Frenzy',
    recruitCost: 480
  }
};

const DEMON_TYPES = {
  imp: {
    id: 'imp',
    name: 'Imp Swarm',
    icon: '👿',
    types: ['swarm', 'imp'],
    description: 'Individually weak but attack in overwhelming numbers to exhaust defenders.',
    threatMultiplier: 0.7,
    rewardMultiplier: 0.8,
    minDay: 1
  },
  hellhound: {
    id: 'hellhound',
    name: 'Hellhound Pack',
    icon: '🐺',
    types: ['beast', 'hellhound'],
    description: 'Ferocious demon hounds that hunt in coordinated packs with terrifying speed.',
    threatMultiplier: 1.0,
    rewardMultiplier: 1.0,
    minDay: 1
  },
  succubus: {
    id: 'succubus',
    name: 'Succubus Coven',
    icon: '😈',
    types: ['succubus', 'humanoid'],
    description: 'Demonic temptresses who corrupt and weaken hunters through supernatural allure.',
    threatMultiplier: 1.3,
    rewardMultiplier: 1.2,
    minDay: 3
  },
  wraith: {
    id: 'wraith',
    name: 'Shadow Wraith',
    icon: '👻',
    types: ['wraith', 'undead'],
    description: 'Ethereal beings that phase through physical barriers, immune to most weapons.',
    threatMultiplier: 1.5,
    rewardMultiplier: 1.4,
    minDay: 5
  },
  infernal: {
    id: 'infernal',
    name: 'Infernal Titan',
    icon: '🔥',
    types: ['infernal'],
    description: 'Massive fire demons that level entire city blocks with a single strike.',
    threatMultiplier: 2.0,
    rewardMultiplier: 1.8,
    minDay: 8
  },
  lord: {
    id: 'lord',
    name: 'Demon Lord',
    icon: '💀',
    types: ['lord', 'archfiend'],
    description: 'Ancient demon lords of immeasurable power who command entire demon armies.',
    threatMultiplier: 3.0,
    rewardMultiplier: 3.0,
    minDay: 12
  }
};

// Montreal boroughs & neighbourhoods used as invasion sites
const MONTREAL_DISTRICTS = [
  { name: 'Plateau-Mont-Royal',       lat: 45.5231, lng: -73.5803 },
  { name: 'Rosemont',                 lat: 45.5441, lng: -73.5736 },
  { name: 'Verdun',                   lat: 45.4618, lng: -73.5705 },
  { name: 'Côte-des-Neiges',          lat: 45.4935, lng: -73.6224 },
  { name: 'Outremont',                lat: 45.5150, lng: -73.6090 },
  { name: 'Villeray',                 lat: 45.5512, lng: -73.6187 },
  { name: 'Ahuntsic',                 lat: 45.5639, lng: -73.6638 },
  { name: 'Le Sud-Ouest',             lat: 45.4739, lng: -73.5649 },
  { name: 'Hochelaga-Maisonneuve',    lat: 45.5382, lng: -73.5395 },
  { name: 'Rivière-des-Prairies',     lat: 45.6197, lng: -73.5574 },
  { name: 'Saint-Laurent',            lat: 45.5125, lng: -73.6969 },
  { name: 'Anjou',                    lat: 45.5854, lng: -73.5618 },
  { name: 'Montréal-Nord',            lat: 45.5999, lng: -73.6220 },
  { name: 'LaSalle',                  lat: 45.4316, lng: -73.6397 },
  { name: 'Lachine',                  lat: 45.4313, lng: -73.6886 },
  { name: 'Downtown (Centre-Ville)',  lat: 45.5017, lng: -73.5673 },
  { name: 'Vieux-Montréal',           lat: 45.5048, lng: -73.5543 },
  { name: 'Mile End',                 lat: 45.5197, lng: -73.5978 },
  { name: 'Little Italy',             lat: 45.5372, lng: -73.6136 },
  { name: 'Griffintown',              lat: 45.4905, lng: -73.5645 },
  { name: 'Saint-Michel',             lat: 45.5680, lng: -73.5993 },
  { name: 'Pierrefonds',              lat: 45.4940, lng: -73.8238 },
  { name: 'Saint-Léonard',            lat: 45.5819, lng: -73.5850 },
  { name: 'Westmount',                lat: 45.4855, lng: -73.5972 }
];

const HUNTER_NAMES = {
  first: [
    'Kira', 'Damien', 'Lyra', 'Marcus', 'Zara', 'Raven',
    'Axel', 'Seraph', 'Drake', 'Nova', 'Cain', 'Selene',
    'Rex', 'Mira', 'Zion', 'Vale', 'Ash', 'Nyx', 'Blaze', 'Storm',
    'Dex', 'Sable', 'Orion', 'Luna', 'Vex', 'Ember', 'Hex', 'Wren'
  ],
  last: [
    'Hellbane', 'Darkmore', 'Voidwalker', 'Soulfire', 'Demonbane',
    'Ashveil', 'Nightfall', 'Ironwill', 'Bloodpact', 'Stormborn',
    'Grimhart', 'Shadowend', 'Lightbringer', 'Duskblade', 'Thornwood',
    'Wraithbane', 'Coldfire', 'Steelsorrow', 'Voidborn', 'Deathwatch'
  ]
};

const CONFIG = {
  startingShards: 1500,
  startingDefense: 100,
  invasionIntervalStart: 35000,   // ms between invasions (decreases with days)
  invasionIntervalMin: 12000,     // minimum invasion interval
  invasionDeadline: 90000,        // ms before unhandled invasion damages defense
  missionDurationBase: 20000,     // base ms for mission completion
  missionDurationVar: 15000,      // random variance added to mission duration
  hunterRecoveryTime: 15000,      // ms of recovery after mission
  woundedRecoveryTime: 60000,     // ms for wounded hunter to recover
  defenseOnFail: 10,              // defense % lost per failed/expired invasion
  defenseRecoveryPerDay: 2,       // defense % recovered per in-game day (passive)
  baseThreatPower: 15,            // power required per threat level × demon multiplier
  maxSimultaneousInvasions: 6,
  recruitRefreshCost: 200,
  startingHunters: 3,
  recruitPoolSize: 4,
  dayDuration: 60000,             // ms per in-game day
  xpThresholds: [0, 100, 250, 500, 1000],  // XP needed for each level
  xpOnSuccess: 30,
  xpOnPartial: 15,
  xpOnFailure: 5
};
