'use strict';

class GameState {
  constructor() {
    this.reset();
  }

  reset() {
    this.shards = CONFIG.startingShards;
    this.cityDefense = CONFIG.startingDefense;
    this.day = 1;
    this.hunters = [];
    this.missions = [];
    this.recruitPool = [];
    this.log = [];
    this.nextHunterId = 1;
    this.nextMissionId = 1;
    this.dayTimer = 0;
    this.invasionTimer = CONFIG.invasionIntervalStart - 15000; // first invasion ~15s in
    this.gameOver = false;
    this.totalMissions = 0;
    this.successfulMissions = 0;
    this.shardsEarned = 0;
  }
}

const state = new GameState();
