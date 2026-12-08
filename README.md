# Street Kings: Rooftop Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Rhcuan69/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Rhcuan69/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A rooftop street soccer match: the **Rooftop Kings** against the **Alley Cats**, three minutes on a floodlit roof above the city, first to the final whistle wins the roof. Entry for the [make.fun bounty best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome. No network requests, no libraries, no build step.

- **WASD / arrow keys** — move the ringed Kings player (auto-switches to the King nearest the ball)
- **Shift** — sprint (drains stamina, shown under your player)
- **Hold Space, release** — charge and shoot at the goal (aim with the mouse, or your running direction)
- **X or left click** — pass to the best-placed teammate
- **P / Esc** — pause · **Enter** — kick off / play again

4v4 with goalkeepers, real ball physics, tackles and steals, a three-minute clock, a scoreboard, a bouncing rooftop crowd, confetti and a whistle at full time.

## Files

- `game/` — the playable game as static files (`index.html` + `src/*.js`, zero dependencies)
- `screenshots/` — four real renders of the game in a browser (title, play, goal, full time)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's copy, unchanged
- `serve.ts` — tiny static server for local play-testing

## License

MIT — see [LICENSE](LICENSE).
