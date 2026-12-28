// Shows one update from live-scores.json as a score card.

const STATUS = { live: 'Live', break: 'Break', finished: 'Final score' };

function line({ team, runs, wickets, overs }) {
  const row = document.createElement('p');
  row.className = 'score-line';
  row.append(team, Object.assign(document.createElement('strong'), {
    textContent: `${runs}/${wickets} (${overs})`,
  }));
  return row;
}

// How many runs the batting team still needs, from how many balls.
function whatIsLeft({ batting, bowling }) {
  const [overs, balls = 0] = batting.overs.split('.').map(Number);
  const needed = bowling.runs + 1 - batting.runs;
  const ballsLeft = 120 - (overs * 6 + balls);
  return needed > 0 ? `${batting.team} need ${needed} runs from ${ballsLeft} balls` : `${batting.team} won`;
}

export function showScore(card, update) {
  const status = document.createElement('span');
  status.className = 'score-status';
  status.dataset.status = update.status;
  status.textContent = STATUS[update.status];

  const left = document.createElement('small');
  left.textContent = whatIsLeft(update);

  card.className = 'score-card';
  card.replaceChildren(status, line(update.batting), line(update.bowling), left);
}
