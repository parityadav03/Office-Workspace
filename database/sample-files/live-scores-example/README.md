# Live scores example

This is what Willow Labs sends while a match is running, and a small widget that shows it.

- `live-scores.json` is one full update. A new one arrives after every ball.
- `src/widget.js` turns an update into a score card.
- `src/widget.css` is its style.

## Try it

    import { showScore } from './src/widget.js';

    const update = await (await fetch('live-scores.json')).json();
    showScore(document.querySelector('#score'), update);

`status` is `live`, `break` or `finished`. Overs are text, because 18.2 means 18 overs and 2 balls.
