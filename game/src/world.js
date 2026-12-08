// The match itself, with no DOM in it: pitch, players, ball, AI, clock and goals.
// main.js drives it from the keyboard and mouse; shots.js and the Node test driver
// drive it from an autopilot. Every step is deterministic for a fixed seed.
import { BALL, FIELD, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_END = 2;
export const EVENT_KICKOFF = 4;
export const EVENT_SHOT = 8;
export const EVENT_PASS = 16;

const GOAL_BANNER_SECONDS = 2.4;
const STEAL_RADIUS = 26;
const CLAIM_RADIUS = 26;
/** How close a fast ball must get to a goalkeeper for a save. */
const SAVE_RADIUS = 42;

/** The centre of the goal `team` attacks. */
export function goalCentre(team) {
  const x = team === 'blue' ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH.y + PITCH.height / 2 };
}

function makePlayer(team, index, spot) {
  return {
    team, index, role: index === 0 ? 'gk' : 'field',
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    fx: team === 'blue' ? 1 : -1, fy: 0,
    stamina: PLAYER.staminaMax,
    tackleCd: 0, passCd: 0, saveCd: 0, pressTime: 0, shotCharge: 0, charging: false,
    controlled: false,
  };
}

function clampToPitch(p, margin) {
  p.x = Math.max(PITCH.x - GOAL.depth + margin, Math.min(PITCH.x + PITCH.width + GOAL.depth - margin, p.x));
  p.y = Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.height - margin, p.y));
}

export function createWorld(random) {
  const world = {
    random,
    state: null,
    reset,
    step,
  };

  function freshState() {
    const players = [];
    for (const team of ['blue', 'red']) {
      FORMATION[team].forEach((spot, index) => players.push(makePlayer(team, index, spot)));
    }
    return {
      time: MATCH_SECONDS,
      score: { blue: 0, red: 0 },
      phase: 'play',
      phaseTimer: 0,
      players,
      ball: { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, owner: null },
      kickoffTeam: 'blue',
      goalTeam: null,
      goalScorer: null,
      crowd: 0.15,
      particles: [],
      controlled: null,
      switchTimer: 0,
      shots: { blue: 0, red: 0 },
      passes: { blue: 0, red: 0 },
      saves: { blue: 0, red: 0 },
    };
  }

  function reset() {
    world.state = freshState();
    placeKickoff(world.state, 'blue');
    pickControlled(world.state);
  }

  function placeKickoff(state, team) {
    state.players.forEach((p) => {
      const spot = FORMATION[p.team][p.index];
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0;
      p.fx = p.team === 'blue' ? 1 : -1; p.fy = 0;
      p.tackleCd = 0; p.passCd = 0; p.shotCharge = 0; p.charging = false;
    });
    const forward = state.players.find((p) => p.team === team && p.index === 3);
    state.ball.x = FIELD.width / 2;
    state.ball.y = FIELD.height / 2;
    state.ball.vx = 0; state.ball.vy = 0;
    state.ball.owner = forward;
    state.kickoffTeam = team;
  }

  function pickControlled(state) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 'blue' || p.role !== 'field') continue;
      const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    state.players.forEach((p) => { p.controlled = p === best; });
    state.controlled = best;
  }

  /** Where `player` wants to run, as a unit-ish direction and a sprint flag. */
  function aiIntent(state, player) {
    const ball = state.ball;
    const myGoal = goalCentre(player.team);
    const ballOwner = ball.owner;
    const hasBall = ballOwner === player;

    if (player.role === 'gk') {
      const gx = player.team === 'blue' ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
      const ballNear = Math.abs(ball.x - gx) < 260 && ballOwner !== player;
      const fast = Math.hypot(ball.vx, ball.vy) > 240;
      // A fast ball is a shot or a driven pass: hold the line and track its
      // height, or the keeper is dragged off the line and beaten at the
      // corner. A slow loose ball is safe to come out and claim.
      const tx = ballNear && !fast ? ball.x : gx;
      const ty = ballNear ? ball.y : PITCH.y + PITCH.height / 2 + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.65;
      return steer(player, tx, ty, ballNear ? 1 : 0.55);
    }

    if (hasBall) {
      // Dribble at the goal, veering away from the nearest defender.
      let dx = myGoal.x - player.x;
      let dy = myGoal.y - player.y;
      const near = nearestOpponent(state, player);
      if (near && near.d < 90) {
        const away = Math.atan2(player.y - near.p.y, player.x - near.p.x);
        dx += Math.cos(away) * 70;
        dy += Math.sin(away) * 70;
      }
      const dist = Math.hypot(myGoal.x - player.x, myGoal.y - player.y);
      // Pressed hard, lay it off to a teammate; close in with a lane, shoot
      // for a corner; otherwise keep the ball moving.
      if (near && near.d < 62) {
        return { mx: 0, my: 0, sprint: false, shoot: false, pass: true };
      }
      const laneClear = !near || near.d > 70;
      return { ...steer(player, player.x + dx, player.y + dy, 0.9), shoot: dist < 320 && laneClear, pass: false };
    }

    if (ballOwner && ballOwner.team === player.team) {
      // Support run: spread out ahead of the ball carrier.
      const spot = supportSpot(state, player);
      return steer(player, spot.x, spot.y, 0.7);
    }

    // Chase the ball, or hold a midfield shape when far away.
    const d = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (d < 320 || ballOwner === null) return steer(player, ball.x, ball.y, 1);
    const home = FORMATION[player.team][player.index];
    return steer(player, home.x + (ball.x - FIELD.width / 2) * 0.25, home.y + (ball.y - FIELD.height / 2) * 0.3, 0.6);
  }

  function supportSpot(state, player) {
    const ball = state.ball;
    const dir = player.team === 'blue' ? 1 : -1;
    const lane = player.index === 1 ? -150 : player.index === 2 ? 150 : 0;
    return {
      x: Math.max(PITCH.x + 40, Math.min(PITCH.x + PITCH.width - 40, ball.x + dir * 190)),
      y: Math.max(PITCH.y + 50, Math.min(PITCH.y + PITCH.height - 50, ball.y + lane)),
    };
  }

  function nearestOpponent(state, player) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team === player.team) continue;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best === null ? null : { p: best, d: bestD };
  }

  function steer(player, tx, ty, speedScale) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const len = Math.hypot(dx, dy);
    if (len < 6) return { mx: 0, my: 0, sprint: false, shoot: false, pass: false };
    return { mx: dx / len, my: dy / len, sprint: speedScale > 0.85, shoot: false, pass: false };
  }

  function shootAt(player, state, tx, ty, power) {
    const ball = state.ball;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = BALL.shootSpeed * (0.55 + 0.45 * power);
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.x = player.x + (dx / len) * (PLAYER.radius + BALL.radius + 2);
    ball.y = player.y + (dy / len) * (PLAYER.radius + BALL.radius + 2);
    ball.owner = null;
    state.shots[player.team] += 1;
    player.shotCharge = 0;
    player.charging = false;
  }

  function passBall(player, state) {
    const mates = state.players.filter((p) => p.team === player.team && p !== player && p.role === 'field');
    if (mates.length === 0) return false;
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const forward = (m.x - player.x) * (player.team === 'blue' ? 1 : -1);
      const d = Math.hypot(m.x - player.x, m.y - player.y);
      const near = nearestOpponent(state, m);
      const openness = near ? Math.min(near.d, 200) : 200;
      const score = forward * 0.8 - d * 0.35 + openness * 0.9;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    if (!best) return false;
    const ball = state.ball;
    const dx = best.x - player.x;
    const dy = best.y - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = Math.min(BALL.passSpeed, 380 + len * 0.9);
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.x = player.x + (dx / len) * (PLAYER.radius + BALL.radius + 2);
    ball.y = player.y + (dy / len) * (PLAYER.radius + BALL.radius + 2);
    ball.owner = null;
    state.passes[player.team] += 1;
    player.passCd = PLAYER.passCooldown;
    return true;
  }

  function movePlayer(state, player, intent, dt) {
    const sprinting = intent.sprint && player.stamina > 1 && (intent.mx !== 0 || intent.my !== 0);
    // Dribbling costs pace: a carrier runs slower than a chaser, so pressing
    // wins the ball back instead of the carrier strolling into the goal.
    const dribbling = state.ball.owner === player;
    const speed = (sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * (player.role === 'gk' ? 0.85 : 1) * (dribbling ? 0.72 : 1);
    const tx = intent.mx * speed;
    const ty = intent.my * speed;
    player.vx += (tx - player.vx) * Math.min(1, (PLAYER.accel / speed) * dt);
    player.vy += (ty - player.vy) * Math.min(1, (PLAYER.accel / speed) * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    if (Math.hypot(player.vx, player.vy) > 20) {
      const len = Math.hypot(player.vx, player.vy);
      player.fx = player.vx / len;
      player.fy = player.vy / len;
    }
    if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    player.tackleCd = Math.max(0, player.tackleCd - dt);
    player.passCd = Math.max(0, player.passCd - dt);
    player.saveCd = Math.max(0, player.saveCd - dt);
    clampToPitch(player, PLAYER.radius);
  }

  function stepBall(state, dt) {
    const ball = state.ball;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.fx * (PLAYER.radius + BALL.radius - 2);
      ball.y = o.y + o.fy * (PLAYER.radius + BALL.radius - 2);
      ball.vx = o.vx;
      ball.vy = o.vy;
      // A dribbled ball carried over the line counts, just like a shot.
      const midY = PITCH.y + PITCH.height / 2;
      if (Math.abs(ball.y - midY) < GOAL.halfHeight) {
        if (ball.x < PITCH.x) return 'red';
        if (ball.x > PITCH.x + PITCH.width) return 'blue';
      }
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }

    const top = PITCH.y + BALL.radius;
    const bottom = PITCH.y + PITCH.height - BALL.radius;
    const midY = PITCH.y + PITCH.height / 2;
    const inMouth = Math.abs(ball.y - midY) < GOAL.halfHeight;
    const leftLine = PITCH.x + BALL.radius;
    const rightLine = PITCH.x + PITCH.width - BALL.radius;

    if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * 0.55; }

    // Left goal: red attacks it, so a ball crossing the line inside the mouth is a red goal.
    if (ball.x < PITCH.x) {
      if (inMouth) return 'red';
      if (ball.x < leftLine) { ball.x = leftLine; ball.vx = Math.abs(ball.vx) * 0.55; }
    }
    if (ball.x > PITCH.x + PITCH.width) {
      if (inMouth) return 'blue';
      if (ball.x > rightLine) { ball.x = rightLine; ball.vx = -Math.abs(ball.vx) * 0.55; }
    }
    return 0;
  }

  function claimBall(state) {
    const ball = state.ball;
    if (ball.owner) return;
    if (Math.hypot(ball.vx, ball.vy) > 520) return;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < CLAIM_RADIUS && d < bestD) { bestD = d; best = p; }
    }
    if (best) ball.owner = best;
  }

  /**
   * A goalkeeper within reach of a fast ball parries it away instead of letting
   * every shot on target fly in: the ball is punched out to the side with its
   * pace killed, and the keeper needs a moment before the next save.
   */
  function goalkeeperSave(state) {
    const ball = state.ball;
    if (ball.owner) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 240) return;
    for (const p of state.players) {
      if (p.role !== 'gk' || p.saveCd > 0) continue;
      const towardGoal = (p.team === 'blue' && ball.vx < 0) || (p.team === 'red' && ball.vx > 0);
      if (!towardGoal) continue;
      // Only react to a ball that is actually heading for the net: where
      // will it cross this goal line? A pass across the face of goal that
      // would fly wide is left alone, so the keeper is ready for the shot.
      const lineX = p.team === 'blue' ? PITCH.x : PITCH.x + PITCH.width;
      const t = (lineX - ball.x) / ball.vx;
      if (t < 0 || t > 2) continue;
      const crossY = ball.y + ball.vy * t;
      if (Math.abs(crossY - (PITCH.y + PITCH.height / 2)) > GOAL.halfHeight) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d > SAVE_RADIUS) continue;
      ball.vx = -ball.vx * 0.35 + (p.team === 'blue' ? 1 : -1) * 120;
      ball.vy = random.range(-260, 260);
      ball.x = p.x + (p.team === 'blue' ? 1 : -1) * (PLAYER.radius + BALL.radius + 2);
      p.saveCd = 0.5;
      state.saves[p.team] += 1;
      return;
    }
  }

  function stealBall(state, dt) {
    const ball = state.ball;
    if (!ball.owner) return;
    const owner = ball.owner;
    // A tackle is won on the carrier, not on the ball a step ahead of them,
    // and only by staying on the carrier's shoulder for a beat: a defender
    // flashing past does not win the ball, so the carrier has time to pass.
    for (const p of state.players) {
      if (p.team === owner.team) continue;
      const d = Math.hypot(p.x - owner.x, p.y - owner.y);
      if (d < STEAL_RADIUS + 4) {
        p.pressTime += dt;
        if (p.pressTime > 0.45 && p.tackleCd <= 0) {
          ball.owner = p;
          p.tackleCd = PLAYER.tackleCooldown;
          p.pressTime = 0;
          return;
        }
      } else {
        p.pressTime = 0;
      }
    }
  }

  function spawnConfetti(state, team) {
    const gx = team === 'blue' ? PITCH.x + PITCH.width : PITCH.x;
    for (let i = 0; i < 90; i += 1) {
      state.particles.push({
        x: gx + (team === 'blue' ? -1 : 1) * random.range(0, 60),
        y: PITCH.y + PITCH.height / 2 + random.range(-GOAL.halfHeight, GOAL.halfHeight),
        vx: (team === 'blue' ? -1 : 1) * random.range(40, 260),
        vy: random.range(-260, 60),
        life: random.range(0.8, 1.8),
        colour: ['#ffd23e', '#3fa7ff', '#ff5d47', '#7dff8a', '#ff9de2'][i % 5],
        size: random.range(3, 7),
      });
    }
  }

  function stepParticles(state, dt) {
    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      pt.vx *= Math.max(0, 1 - 0.6 * dt);
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
  }

  function step(dt, control) {
    const state = world.state;
    if (!state) return 0;
    let events = 0;
    stepParticles(state, dt);
    state.crowd = Math.max(0.12, state.crowd - dt * 0.25);

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        placeKickoff(state, state.goalTeam === 'blue' ? 'red' : 'blue');
        state.phase = 'play';
        state.goalTeam = null;
        state.goalScorer = null;
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;

    state.time -= dt;
    if (state.time <= 0) {
      state.time = 0;
      state.phase = 'fulltime';
      return EVENT_END;
    }

    // Move every player: the controlled one by `control`, the rest by AI.
    for (const player of state.players) {
      let intent;
      if (player.controlled && control) {
        intent = controlIntent(player, control, state);
      } else {
        intent = aiIntent(state, player);
        if (intent.shoot && state.ball.owner === player) {
          const target = goalCentre(player.team);
          // Aim for a corner, with a little error: a central shot is a
          // goalkeeper's ball, a corner is a goal.
          const dist = Math.hypot(target.x - player.x, target.y - player.y);
          const corner = random.next() < 0.5 ? -48 : 48;
          const spread = corner + random.range(-10, 10);
          shootAt(player, state, target.x, target.y + spread, random.range(0.6, 1));
          events |= EVENT_SHOT;
        } else if (intent.pass && state.ball.owner === player && player.passCd <= 0) {
          if (passBall(player, state)) events |= EVENT_PASS;
        }
      }
      movePlayer(state, player, intent, dt);
    }

    // The controlled player's shot and pass come from the control input.
    const ctrl = state.controlled;
    if (ctrl && control) {
      if (control.shootReleased && state.ball.owner === ctrl) {
        // A scripted release (the demo autopilot) may name its power
        // directly; a human release uses the charge built up while held.
        const power = control.shootPower != null ? control.shootPower : ctrl.shotCharge;
        let tx; let ty;
        if (control.aimX !== undefined && control.aimY !== undefined) {
          tx = control.aimX; ty = control.aimY;
        } else {
          const target = goalCentre('blue');
          tx = target.x; ty = target.y + (ctrl.y - FIELD.height / 2) * 0.2;
        }
        shootAt(ctrl, state, tx, ty, Math.max(0.15, power));
        events |= EVENT_SHOT;
      } else if (control.pass && state.ball.owner === ctrl && ctrl.passCd <= 0) {
        if (passBall(ctrl, state)) events |= EVENT_PASS;
      }
    }

    stealBall(state, dt);
    const goal = stepBall(state, dt);
    if (goal) {
      state.score[goal] += 1;
      state.goalTeam = goal;
      state.goalScorer = state.ball.owner;
      state.phase = 'goal';
      state.phaseTimer = GOAL_BANNER_SECONDS;
      state.crowd = 1;
      spawnConfetti(state, goal);
      state.ball.vx = 0; state.ball.vy = 0;
      events |= EVENT_GOAL;
      return events;
    }
    goalkeeperSave(state);
    claimBall(state);

    // The controlled player follows the ball when possession changes hands,
    // re-checked a few times a second so the switch never flickers.
    state.switchTimer -= dt;
    if (state.switchTimer <= 0) {
      state.switchTimer = 0.25;
      if (!state.controlled || state.ball.owner === null || state.ball.owner.team === 'red') {
        pickControlled(state);
      }
    }
    return events;
  }

  function controlIntent(player, control, state) {
    const intent = {
      mx: control.mx || 0,
      my: control.my || 0,
      sprint: Boolean(control.sprint),
      shoot: false,
      pass: false,
    };
    if (control.shootHeld && state.ball.owner === player) {
      player.charging = true;
      player.shotCharge = Math.min(1, player.shotCharge + STEP / PLAYER.shotChargeTime);
    } else if (!control.shootHeld) {
      player.charging = false;
    }
    return intent;
  }

  reset();
  return world;
}
