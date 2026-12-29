const canvas = document.querySelector("#game-canvas");
const context = canvas?.getContext("2d");

if (!canvas || !context) {
  throw new Error("The game canvas could not be initialized.");
}

const GAME_WIDTH = 1280;
const GAME_HEIGHT = 720;
const FIXED_DELTA = 1 / 60;
const MAX_FRAME_DELTA = 0.1;
const MAX_UPDATES_PER_FRAME = 8;
const COLORS = {
  background: "#080d17",
  panel: "#111827",
  text: "#f8fafc",
  muted: "#aab6ca",
  cyan: "#67e8f9",
  violet: "#a78bfa",
  green: "#86efac",
  red: "#fda4af"
};

let currentState = "title";
let accumulator = 0;
let lastFrameTime = 0;
let stateElapsed = 0;
let playTime = 0;

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(
    canvas.width / GAME_WIDTH,
    0,
    0,
    canvas.height / GAME_HEIGHT,
    0,
    0
  );
}

function drawBackdrop(accent, elapsed) {
  const gradient = context.createLinearGradient(0, 0, GAME_WIDTH, GAME_HEIGHT);
  gradient.addColorStop(0, COLORS.background);
  gradient.addColorStop(1, COLORS.panel);
  context.fillStyle = gradient;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const pulse = 0.08 + (Math.sin(elapsed * 1.8) + 1) * 0.035;
  const glow = context.createRadialGradient(
    GAME_WIDTH / 2,
    280,
    8,
    GAME_WIDTH / 2,
    280,
    430
  );
  glow.addColorStop(0, `${accent}${Math.round(pulse * 255).toString(16).padStart(2, "0")}`);
  glow.addColorStop(1, `${accent}00`);
  context.fillStyle = glow;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  context.strokeStyle = "rgba(203, 213, 225, 0.055)";
  context.lineWidth = 1;
  for (let x = 40; x < GAME_WIDTH; x += 40) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, GAME_HEIGHT);
    context.stroke();
  }
  for (let y = 40; y < GAME_HEIGHT; y += 40) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(GAME_WIDTH, y);
    context.stroke();
  }
}

function drawCenteredText(text, y, size, color, weight = 500) {
  context.fillStyle = color;
  context.font = `${weight} ${size}px system-ui, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, GAME_WIDTH / 2, y, GAME_WIDTH - 120);
}

function drawScreen({ accent, label, title, subtitle, prompt, elapsed }) {
  drawBackdrop(accent, elapsed);

  context.fillStyle = accent;
  context.font = "700 14px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label.toUpperCase(), GAME_WIDTH / 2, 220);

  drawCenteredText(title, 300, 64, COLORS.text, 700);
  drawCenteredText(subtitle, 370, 20, COLORS.muted);

  context.globalAlpha = 0.7 + (Math.sin(elapsed * 3) + 1) * 0.15;
  drawCenteredText(prompt, 490, 15, accent, 650);
  context.globalAlpha = 1;
}

const states = {
  title: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawScreen({
        accent: COLORS.cyan,
        label: "Fresco Metronome",
        title: "A new rhythm",
        subtitle: "Your next game starts here.",
        prompt: "PRESS ENTER OR SPACE TO START",
        elapsed
      });
    }
  },
  playing: {
    update(deltaTime) {
      stateElapsed += deltaTime;
      playTime += deltaTime;
      // Add gameplay updates here. Call gameEngine.victory() or gameEngine.failure()
      // when the game's win or loss condition is reached.
    },
    render(elapsed) {
      drawScreen({
        accent: COLORS.cyan,
        label: "Now playing",
        title: "Game in progress",
        subtitle: "Add gameplay to the playing state's update function.",
        prompt: `ESC TO PAUSE  ·  ${playTime.toFixed(1)}s`,
        elapsed
      });
    }
  },
  paused: {
    update() {},
    render(elapsed) {
      drawScreen({
        accent: COLORS.violet,
        label: "Paused",
        title: "Take a breath",
        subtitle: "Your game is paused.",
        prompt: "ENTER OR ESC TO RESUME  ·  R FOR TITLE",
        elapsed
      });
    }
  },
  victory: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawScreen({
        accent: COLORS.green,
        label: "Level complete",
        title: "Victory!",
        subtitle: "You reached the win condition.",
        prompt: "ENTER OR SPACE TO PLAY AGAIN  ·  ESC FOR TITLE",
        elapsed
      });
    }
  },
  failure: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawScreen({
        accent: COLORS.red,
        label: "Game over",
        title: "Try again",
        subtitle: "You reached the loss condition.",
        prompt: "ENTER OR SPACE TO RETRY  ·  ESC FOR TITLE",
        elapsed
      });
    }
  }
};

const allowedTransitions = {
  title: ["playing"],
  playing: ["paused", "victory", "failure", "title"],
  paused: ["playing", "title"],
  victory: ["playing", "title"],
  failure: ["playing", "title"]
};

function transitionTo(nextState) {
  if (!states[nextState]) {
    throw new Error(`Unknown game state: ${nextState}`);
  }
  if (!allowedTransitions[currentState].includes(nextState)) {
    throw new Error(`Cannot transition from "${currentState}" to "${nextState}".`);
  }

  currentState = nextState;
  stateElapsed = 0;
  accumulator = 0;
}

function startGame() {
  playTime = 0;
  transitionTo("playing");
}

function pauseGame() {
  transitionTo("paused");
}

function resumeGame() {
  transitionTo("playing");
}

function showTitle() {
  transitionTo("title");
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();
  const activationKey = key === "enter" || key === " ";

  if (activationKey || key === "escape" || key === "r") {
    event.preventDefault();
  }
  if (event.repeat) {
    return;
  }

  if (currentState === "title" && activationKey) {
    startGame();
  } else if (currentState === "playing" && key === "escape") {
    pauseGame();
  } else if (currentState === "paused") {
    if (activationKey || key === "escape") {
      resumeGame();
    } else if (key === "r") {
      showTitle();
    }
  } else if (
    (currentState === "victory" || currentState === "failure") &&
    activationKey
  ) {
    startGame();
  } else if (
    (currentState === "victory" || currentState === "failure") &&
    key === "escape"
  ) {
    showTitle();
  }
}

function frame(timestamp) {
  const frameDelta = lastFrameTime
    ? Math.min((timestamp - lastFrameTime) / 1000, MAX_FRAME_DELTA)
    : 0;
  lastFrameTime = timestamp;
  accumulator += frameDelta;

  let updates = 0;
  while (accumulator >= FIXED_DELTA && updates < MAX_UPDATES_PER_FRAME) {
    const stateBeforeUpdate = currentState;
    states[stateBeforeUpdate].update(FIXED_DELTA);
    if (currentState !== stateBeforeUpdate) {
      accumulator = 0;
      break;
    }
    accumulator -= FIXED_DELTA;
    updates += 1;
  }
  if (updates === MAX_UPDATES_PER_FRAME) {
    accumulator = 0;
  }

  states[currentState].render(stateElapsed + accumulator);
  window.requestAnimationFrame(frame);
}

window.gameEngine = Object.freeze({
  get state() {
    return currentState;
  },
  start: startGame,
  pause: pauseGame,
  resume: resumeGame,
  victory() {
    transitionTo("victory");
  },
  failure() {
    transitionTo("failure");
  },
  returnToTitle: showTitle
});

window.addEventListener("keydown", handleKeyDown);
const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);
resizeCanvas();
window.requestAnimationFrame(frame);
