'use strict';

let tickHandle = null;

function startGame() {
  state.reset();

  // Start with one of each of three iconic classes
  ['exorcist', 'shadowwalker', 'pyromancer'].forEach(cls => {
    state.hunters.push(createHunter(cls));
  });

  generateRecruitPool();
  addEventLog('⚔️ Earth Defense Command is online. Defend humanity!', 'info');

  if (tickHandle) clearInterval(tickHandle);
  tickHandle = setInterval(() => {
    gameTick();
    ui.render();
  }, 1000);

  ui.render();
  ui.renderRecruits();
}

document.addEventListener('DOMContentLoaded', () => {
  ui.init();
  startGame();
});
