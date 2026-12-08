// The screenshot scenes behind ?shot=title|play|goal|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot that chases the
// ball, dribbles at the goal and shoots in range, so the frame is what a real
// match looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_END, EVENT_GOAL, goalCentre } from './world.js';
import { SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 1.5;
const PLAY_SECONDS = 25;
const GOAL_LIMIT_SECONDS = 150;
const SHOOT_RANGE = 320;

/** An autopilot that drives the controlled player like a keen amateur. */
export function createAutopilot() {
  return function autopilot(state) {
    const ctrl = state.controlled;
    const ball = state.ball;
    if (!ctrl) return { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, pass: false };
    const hasBall = ball.owner === ctrl;
    const goal = goalCentre('blue');
    const distGoal = Math.hypot(goal.x - ctrl.x, goal.y - ctrl.y);
    let mx = 0;
    let my = 0;
    let sprint = false;
    // The nearest Cat: pressed hard, pass it off; close by, veer around them.
    let nearestCat = null;
    let nearestCatD = Infinity;
    for (const p of state.players) {
      if (p.team !== 'red') continue;
      const d = Math.hypot(p.x - ctrl.x, p.y - ctrl.y);
      if (d < nearestCatD) { nearestCatD = d; nearestCat = p; }
    }
    if (hasBall && nearestCat && nearestCatD < 40 && ctrl.passCd <= 0) {
      return { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, pass: true };
    }
    if (hasBall) {
      if (distGoal < SHOOT_RANGE && nearestCatD > 40) {
        // Strike first time, at the far corner: a contested shot beats
        // standing around waiting for a lane that never opens.
        const cornerY = goal.y + (ctrl.y < FIELD.height / 2 ? 48 : -48);
        return { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: true, pass: false, shootPower: 0.85, aimX: goal.x, aimY: cornerY };
      }
      let dx = goal.x - ctrl.x;
      let dy = goal.y - ctrl.y;
      if (nearestCat && nearestCatD < 130) {
        const away = Math.atan2(ctrl.y - nearestCat.y, ctrl.x - nearestCat.x);
        dx += Math.cos(away) * 90;
        dy += Math.sin(away) * 90;
      }
      const len = Math.hypot(dx, dy) || 1;
      mx = dx / len; my = dy / len; sprint = true;
    } else {
      const dx = ball.x - ctrl.x;
      const dy = ball.y - ctrl.y;
      const len = Math.hypot(dx, dy) || 1;
      if (len > 12) { mx = dx / len; my = dy / len; }
      sprint = len > 140;
    }
    return { mx, my, sprint, shootHeld: false, shootReleased: false, pass: false };
  };
}

function runFor(world, seconds, pilot) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(STEP, pilot(world.state));
    if (events & EVENT_END) break;
  }
  return events;
}

/**
 * Set `world` to the named scene (title, play, goal or end; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const pilot = createAutopilot();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    runFor(world, TITLE_SECONDS, () => ({ mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, pass: false }));
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, pilot);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    let scored = false;
    for (let t = 0; t < GOAL_LIMIT_SECONDS; t += STEP) {
      const events = world.step(STEP, pilot(world.state));
      if (events & EVENT_GOAL) { scored = true; break; }
      if (events & EVENT_END) break;
    }
    // Freeze a breath into the goal banner so the crowd and confetti show.
    if (scored) {
      for (let i = 0; i < 0.7 / STEP; i += 1) world.step(STEP, pilot(world.state));
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Play to the whistle, however long the goal banners make the match:
  // a fixed time limit stops early with seconds still on the clock, and a
  // full-time screen showing 0:17 left is a lie. The safety cap is far
  // beyond any real match (180 s of play plus a banner per goal).
  for (let t = 0; t < 600; t += STEP) {
    const events = world.step(STEP, pilot(world.state));
    if (events & EVENT_END) break;
  }
  return { screen: SCREEN_FULLTIME, best: Math.max(0, world.state.score.blue) };
}
