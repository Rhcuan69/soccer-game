// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full time. Sounds are synthesized with WebAudio: a kick thump, a whistle
// and a crowd cheer, all made up here, no audio files.
//
// ?seed=N fixes the match. ?shot=title|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_END, EVENT_GOAL, EVENT_SHOT } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

/** Synthesized sounds only; every call is guarded so silence never breaks play. */
const sounds = (() => {
  let ctx = null;
  function audio() {
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }
  function thump() {
    const ac = audio();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, ac.currentTime + 0.12);
      gain.gain.setValueAtTime(0.35, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.14);
      osc.connect(gain).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + 0.15);
    } catch { /* silence is fine */ }
  }
  function whistle(times) {
    const ac = audio();
    if (!ac) return;
    try {
      for (let i = 0; i < times; i += 1) {
        const start = ac.currentTime + i * 0.35;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2350, start);
        osc.frequency.linearRampToValueAtTime(2100, start + 0.28);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.12, start + 0.03);
        gain.gain.setValueAtTime(0.12, start + 0.22);
        gain.gain.linearRampToValueAtTime(0.0001, start + 0.3);
        osc.connect(gain).connect(ac.destination);
        osc.start(start);
        osc.stop(start + 0.32);
      }
    } catch { /* silence is fine */ }
  }
  function cheer() {
    const ac = audio();
    if (!ac) return;
    try {
      const length = Math.floor(ac.sampleRate * 1.1);
      const buffer = ac.createBuffer(1, length, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ac.createBufferSource();
      source.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.22, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 1.1);
      source.connect(filter).connect(gain).connect(ac.destination);
      source.start();
    } catch { /* silence is fine */ }
  }
  return { thump, whistle, cheer };
})();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // A fixed clock for staged shots: the crowd bounce and the controlled
  // player's ring pulse read the time, so a real clock would make two
  // captures of the same scene differ pixel by pixel.
  const shotTimeMs = 1000;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, shotTimeMs);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sounds.whistle(1);
    announce('Kick off. Rooftop Kings against Alley Cats, three minutes.');
  }

  function endGame() {
    screen = SCREEN_FULLTIME;
    sounds.whistle(3);
    const kings = world.state.score.blue;
    if (kings > best) {
      best = kings;
      saveBest(best);
    }
    announce(`Full time. Kings ${world.state.score.blue}, Cats ${world.state.score.red}.`);
  }

  const input = createInput(canvas, (action) => {
    if (action === ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME) startGame();
    } else if (action === ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        last = performance.now();
        announce('Playing.');
      }
    }
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const events = world.step(STEP, input.read());
        if (events & EVENT_SHOT) sounds.thump();
        if (events & EVENT_GOAL) {
          sounds.cheer();
          sounds.whistle(1);
          announce(`Goal! ${world.state.score.blue} to the Kings, ${world.state.score.red} to the Cats.`);
        }
        if (events & EVENT_END) endGame();
      }
    }
    renderer.draw(world.state, screen, best, now);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
