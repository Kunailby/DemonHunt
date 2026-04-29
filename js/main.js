'use strict';

let _tick = null;

function startGame() {
  // Clear any running game
  if (_tick) { clearInterval(_tick); _tick = null; }

  // Reset state and hide game over screen
  state.reset();
  document.getElementById('gameover').classList.add('hidden');
  document.getElementById('assign-sheet').classList.add('hidden');

  // Starting roster — one of each iconic class
  ['exorcist', 'shadowwalker', 'pyromancer'].forEach(cls => {
    state.hunters.push(createHunter(cls));
  });

  generateRecruitPool();
  addEventLog('⚔️ Earth Defense Command online. Defend Montréal!', 'info');

  // First render
  ui.render();

  // Game loop — 1 second ticks
  _tick = setInterval(() => {
    gameTick();
    ui.render();
  }, 1000);
}

document.addEventListener('DOMContentLoaded', () => {
  ui.init();
  startGame();
});
