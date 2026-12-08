// Everything the eye sees: the rooftop stand, the striped pitch, the players, the
// ball, the scoreboard, the clock and the screens. The canvas is a fixed 1280x720
// logical area, scaled to the window.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function fmtClock(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(s / 60)).padStart(1, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawStands(state, timeMs) {
    // Rooftop crowd: two stands of dots above and below the pitch; they bounce
    // when the crowd is excited after a goal.
    const bounce = state.crowd;
    for (const band of [{ y0: 8, y1: 84 }, { y0: 636, y1: 712 }]) {
      ctx.fillStyle = band.y0 < 100 ? PALETTE.standTop : PALETTE.standBottom;
      ctx.fillRect(0, band.y0, FIELD.width, band.y1 - band.y0);
      for (let i = 0; i < 90; i += 1) {
        const x = 20 + ((i * 137) % 1240);
        const y = band.y0 + 14 + ((i * 53) % (band.y1 - band.y0 - 26));
        const jump = bounce * Math.abs(Math.sin(timeMs / 160 + i * 1.7)) * 9;
        ctx.fillStyle = ['#ffd23e', '#3fa7ff', '#ff5d47', '#7dff8a', '#ff9de2', '#f2f5f8'][i % 6];
        ctx.beginPath();
        ctx.arc(x, y - jump, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Rooftop skyline silhouettes behind the top stand.
    ctx.fillStyle = '#0a1120';
    const towers = [[40, 46], [120, 70], [230, 52], [1060, 62], [1150, 44], [980, 56]];
    for (const [x, h] of towers) ctx.fillRect(x, 84 - h, 46, h);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(640, 42, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPitch() {
    // Mown stripes.
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitch : PALETTE.pitchDark;
      ctx.fillRect(PITCH.x + (i * PITCH.width) / 8, PITCH.y, PITCH.width / 8, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.pitchLine;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.pitchLine;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes.
    ctx.strokeRect(PITCH.x, PITCH.y + PITCH.height / 2 - 130, 130, 260);
    ctx.strokeRect(PITCH.x + PITCH.width - 130, PITCH.y + PITCH.height / 2 - 130, 130, 260);
    ctx.strokeRect(PITCH.x, PITCH.y + PITCH.height / 2 - 62, 52, 124);
    ctx.strokeRect(PITCH.x + PITCH.width - 52, PITCH.y + PITCH.height / 2 - 62, 52, 124);
  }

  function drawGoals() {
    const midY = PITCH.y + PITCH.height / 2;
    for (const side of ['left', 'right']) {
      const gx = side === 'left' ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const w = GOAL.depth;
      // Netting.
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(side === 'left' ? gx : gx, midY - GOAL.halfHeight, w, GOAL.halfHeight * 2);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i += 1) {
        const y = midY - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 4;
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + w, y); ctx.stroke();
      }
      for (let i = 0; i <= 3; i += 1) {
        const x = gx + (i * w) / 3;
        ctx.beginPath(); ctx.moveTo(x, midY - GOAL.halfHeight); ctx.lineTo(x, midY + GOAL.halfHeight); ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(gx - 3, midY - GOAL.halfHeight - 3, 6, GOAL.halfHeight * 2 + 6);
      ctx.fillRect(gx - 3, midY - GOAL.halfHeight - 3, w + 3, 6);
      ctx.fillRect(gx - 3, midY + GOAL.halfHeight - 3, w + 3, 6);
    }
  }

  function drawPlayer(p, state, timeMs) {
    const team = TEAMS[p.team];
    const isControlled = p.controlled && state.phase === 'play';
    // Ring under the controlled player, pulsing gently.
    if (isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 7 + Math.sin(timeMs / 240) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + PLAYER.radius * 0.8, PLAYER.radius * 0.9, PLAYER.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: kit circle with number, darker outline.
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = team.dark;
    ctx.stroke();
    ctx.fillStyle = team.kit;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.index + 1), p.x, p.y + 0.5);
    // Goalkeeper wears gloves: a white band.
    if (p.role === 'gk') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius - 4, -0.6, 0.6);
      ctx.stroke();
    }
    // Stamina tick under the controlled player.
    if (isControlled) {
      const w = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 8, w, 5);
      ctx.fillStyle = p.stamina > 30 ? '#7dff8a' : '#ffd23e';
      ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 8, (w * p.stamina) / 100, 5);
    }
  }

  function drawBall(state) {
    const b = state.ball;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x + 3, b.y + BALL.radius * 0.9, BALL.radius, BALL.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a2438';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1a2438';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + b.x * 0.01;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 6.5, b.y + Math.sin(a) * 6.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawConfetti(state) {
    for (const pt of state.particles) {
      ctx.fillStyle = pt.colour;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
  }

  function drawScoreboard(state) {
    const w = 460;
    const h = 56;
    const x = (FIELD.width - w) / 2;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = TEAMS.blue.colour;
    ctx.fillText('KIN', x + 52, y + h / 2 + 1);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${state.score.blue}  –  ${state.score.red}`, x + w / 2, y + h / 2 + 1);
    ctx.fillStyle = TEAMS.red.colour;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('CAT', x + w - 52, y + h / 2 + 1);
    // Clock under the score.
    ctx.fillStyle = PALETTE.panel;
    roundRect(x + w / 2 - 52, y + h + 4, 104, 30, 8);
    ctx.fill();
    ctx.fillStyle = state.time <= 30 ? '#ff8a7a' : PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(fmtClock(state.time), x + w / 2, y + h + 20);
  }

  function drawShotMeter(state) {
    const ctrl = state.controlled;
    if (!ctrl || !ctrl.charging || state.phase !== 'play') return;
    const w = 180;
    const h = 12;
    const x = ctrl.x - w / 2;
    const y = ctrl.y - PLAYER.radius - 26;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = ctrl.shotCharge > 0.66 ? '#ff5d47' : '#ffd23e';
    roundRect(x, y, w * ctrl.shotCharge, h, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', ctrl.x, y - 8);
  }

  function drawGoalBanner(state) {
    if (state.phase !== 'goal' || !state.goalTeam) return;
    const team = TEAMS[state.goalTeam];
    ctx.fillStyle = 'rgba(10, 18, 32, 0.55)';
    ctx.fillRect(0, FIELD.height / 2 - 74, FIELD.width, 148);
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', FIELD.width / 2, FIELD.height / 2 - 8);
    ctx.fillStyle = team.colour;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${team.name}  ${state.score.blue} – ${state.score.red}`, FIELD.width / 2, FIELD.height / 2 + 48);
  }

  function panel(title, lines, footnote) {
    ctx.fillStyle = 'rgba(10, 18, 32, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `26px ${FONT}`;
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 268 + i * 42));
    if (footnote) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `20px ${FONT}`;
      ctx.fillText(footnote, FIELD.width / 2, 268 + lines.length * 42 + 34);
    }
  }

  function drawTitle(state, best) {
    panel('STREET KINGS', ['Rooftop Cup — Kings vs Cats, 3 minutes,', 'first to the final whistle wins the roof.'], 'WASD / arrows move · Shift sprint · hold Space to shoot · X / click to pass');
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${TEAMS.blue.name}  0 – 0  ${TEAMS.red.name}`, FIELD.width / 2, 470);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `20px ${FONT}`;
      ctx.fillText(`Best Kings result: ${best}`, FIELD.width / 2, 516);
    }
    ctx.fillStyle = PALETTE.banner;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('Press Enter to kick off', FIELD.width / 2, 584);
  }

  function drawPaused(state) {
    panel('PAUSED', ['Take a breath. The roof is waiting.'], 'Press P or Esc to resume · Enter restarts the match');
  }

  function drawFulltime(state, best) {
    const win = state.score.blue > state.score.red;
    const draw = state.score.blue === state.score.red;
    const title = draw ? 'DRAW ON THE ROOF' : win ? 'KINGS TAKE THE ROOF!' : 'CATS TAKE THE ROOF';
    panel(title, [
      `${TEAMS.blue.name} ${state.score.blue} – ${state.score.red} ${TEAMS.red.name}`,
      `Shots ${state.shots.blue} – ${state.shots.red}   ·   Passes ${state.passes.blue} – ${state.passes.red}`,
      best > 0 ? `Best Kings result: ${best}` : 'Your first Rooftop Cup is in the books.',
    ], 'Press Enter to play again');
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  return {
    draw(state, screen, best, timeMs) {
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawStands(state, timeMs);
      drawPitch();
      drawGoals();
      for (const p of state.players) drawPlayer(p, state, timeMs);
      drawBall(state);
      drawConfetti(state);
      drawScoreboard(state);
      drawShotMeter(state);
      drawGoalBanner(state);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused(state);
      else if (screen === SCREEN_FULLTIME) drawFulltime(state, best);
      // Bottom hint bar during play.
      if (screen === SCREEN_PLAY && state.phase === 'play') {
        ctx.fillStyle = 'rgba(10, 18, 32, 0.6)';
        ctx.fillRect(0, FIELD.height - 26, FIELD.width, 26);
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `15px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('WASD move · Shift sprint · hold Space to shoot · X / click pass · P pause', FIELD.width / 2, FIELD.height - 13);
      }
    },
  };
}
