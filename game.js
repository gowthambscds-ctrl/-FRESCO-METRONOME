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
const RAIL_COLUMNS = [285, 440, 640, 840, 995];
const RAIL_ROWS = [565, 625];
const RAIL_ROUTE = [
  { x: 285, y: 565 },
  { x: 440, y: 565 },
  { x: 640, y: 565 },
  { x: 840, y: 565 },
  { x: 995, y: 565 },
  { x: 995, y: 625 },
  { x: 840, y: 625 },
  { x: 640, y: 625 },
  { x: 440, y: 625 },
  { x: 285, y: 625 }
];
const RAIL_LOOP_LENGTH = RAIL_ROUTE.reduce((length, point, index) => {
  const next = RAIL_ROUTE[(index + 1) % RAIL_ROUTE.length];
  return length + Math.hypot(next.x - point.x, next.y - point.y);
}, 0);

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

function traceDome() {
  context.beginPath();
  context.moveTo(330, 448);
  context.bezierCurveTo(330, 245, 458, 82, 640, 82);
  context.bezierCurveTo(822, 82, 950, 245, 950, 448);
  context.closePath();
}

function drawArchWindow(x, width, height) {
  const base = 546;
  const top = base - height;
  const archHeight = width * 0.55;
  const opening = context.createLinearGradient(x, top, x + width, base);
  opening.addColorStop(0, "#291f1b");
  opening.addColorStop(0.55, "#855739");
  opening.addColorStop(1, "#e6a55e");

  context.beginPath();
  context.moveTo(x, base);
  context.lineTo(x, top + archHeight);
  context.quadraticCurveTo(x, top, x + width / 2, top);
  context.quadraticCurveTo(x + width, top, x + width, top + archHeight);
  context.lineTo(x + width, base);
  context.closePath();
  context.fillStyle = opening;
  context.fill();
  context.strokeStyle = "#c3a47b";
  context.lineWidth = 12;
  context.stroke();

  context.strokeStyle = "rgba(246, 202, 139, 0.42)";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(x + width / 2, top + 8);
  context.lineTo(x + width / 2, base);
  context.moveTo(x + 12, base - 74);
  context.lineTo(x + width - 12, base - 74);
  context.stroke();
}

function drawStoneBlock(x, y, width, height, shade) {
  context.beginPath();
  context.moveTo(x + 3, y + 5);
  context.lineTo(x + width - 7, y);
  context.lineTo(x + width, y + height - 5);
  context.lineTo(x + 8, y + height);
  context.closePath();
  context.fillStyle = shade;
  context.fill();
  context.strokeStyle = "rgba(55, 43, 33, 0.68)";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgba(255, 226, 177, 0.28)";
  context.beginPath();
  context.moveTo(x + 8, y + 7);
  context.lineTo(x + width - 10, y + 4);
  context.stroke();
}

function drawWoodBeam(x1, y1, x2, y2, width) {
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.strokeStyle = "#38251a";
  context.lineWidth = width + 5;
  context.stroke();
  context.strokeStyle = "#98633a";
  context.lineWidth = width;
  context.stroke();
  context.strokeStyle = "rgba(255, 205, 139, 0.36)";
  context.lineWidth = Math.max(2, width * 0.12);
  context.stroke();
}

function drawRailSegment(start, end) {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const perpendicularX = -(end.y - start.y) / length;
  const perpendicularY = (end.x - start.x) / length;

  for (let distance = 0; distance <= length; distance += 28) {
    const x = start.x + ((end.x - start.x) * distance) / length;
    const y = start.y + ((end.y - start.y) * distance) / length;
    context.beginPath();
    context.moveTo(x - perpendicularX * 12, y - perpendicularY * 12);
    context.lineTo(x + perpendicularX * 12, y + perpendicularY * 12);
    context.strokeStyle = "#453326";
    context.lineWidth = 6;
    context.stroke();
  }

  for (const offset of [-6, 6]) {
    const offsetX = perpendicularX * offset;
    const offsetY = perpendicularY * offset;
    context.beginPath();
    context.moveTo(start.x + offsetX, start.y + offsetY);
    context.lineTo(end.x + offsetX, end.y + offsetY);
    context.strokeStyle = "#49331f";
    context.lineWidth = 9;
    context.stroke();
    context.strokeStyle = "#d7b778";
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = "rgba(255, 237, 190, 0.75)";
    context.lineWidth = 1;
    context.stroke();
  }
}

function getRailPosition(distance) {
  let remaining = ((distance % RAIL_LOOP_LENGTH) + RAIL_LOOP_LENGTH) % RAIL_LOOP_LENGTH;

  for (let index = 0; index < RAIL_ROUTE.length; index += 1) {
    const start = RAIL_ROUTE[index];
    const end = RAIL_ROUTE[(index + 1) % RAIL_ROUTE.length];
    const segmentLength = Math.hypot(end.x - start.x, end.y - start.y);
    if (remaining <= segmentLength) {
      const progress = remaining / segmentLength;
      return {
        x: start.x + (end.x - start.x) * progress,
        y: start.y + (end.y - start.y) * progress
      };
    }
    remaining -= segmentLength;
  }

  return RAIL_ROUTE[0];
}

function drawRailNode(distance, color, radius) {
  const { x, y } = getRailPosition(distance);
  const glow = context.createRadialGradient(x, y, 1, x, y, radius * 3);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(255, 210, 130, 0)");
  context.fillStyle = glow;
  context.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);

  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#4a3421";
  context.fill();
  context.beginPath();
  context.arc(x, y, radius * 0.58, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function drawRailNetwork(elapsed) {
  for (const y of RAIL_ROWS) {
    for (let column = 0; column < RAIL_COLUMNS.length - 1; column += 1) {
      drawRailSegment(
        { x: RAIL_COLUMNS[column], y },
        { x: RAIL_COLUMNS[column + 1], y }
      );
    }
  }
  for (const x of RAIL_COLUMNS) {
    drawRailSegment({ x, y: RAIL_ROWS[0] }, { x, y: RAIL_ROWS[1] });
  }

  for (const y of RAIL_ROWS) {
    for (const x of RAIL_COLUMNS) {
      context.beginPath();
      context.arc(x, y, 11, 0, Math.PI * 2);
      context.fillStyle = "#49331f";
      context.fill();
      context.strokeStyle = "#e2c487";
      context.lineWidth = 2;
      context.stroke();
    }
  }

  drawRailNode(elapsed * 64, "#ffd982", 9);
  drawRailNode(RAIL_LOOP_LENGTH / 2 - elapsed * 51, "#f7e6c0", 7);
}

function drawWorkshop(elapsed) {
  const room = context.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  room.addColorStop(0, "#372b26");
  room.addColorStop(0.58, "#725640");
  room.addColorStop(1, "#34261f");
  context.fillStyle = room;
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  context.fillStyle = "#594536";
  context.fillRect(0, 118, GAME_WIDTH, 432);

  const sunlight = context.createLinearGradient(920, 110, 590, 560);
  sunlight.addColorStop(0, "rgba(255, 220, 156, 0.36)");
  sunlight.addColorStop(1, "rgba(255, 197, 113, 0)");
  context.fillStyle = sunlight;
  context.beginPath();
  context.moveTo(865, 96);
  context.lineTo(1030, 96);
  context.lineTo(790, 565);
  context.lineTo(535, 565);
  context.closePath();
  context.fill();

  drawArchWindow(77, 170, 330);
  drawArchWindow(1033, 170, 330);

  const domeFill = context.createLinearGradient(640, 70, 640, 460);
  domeFill.addColorStop(0, "#b99b72");
  domeFill.addColorStop(0.55, "#8e7253");
  domeFill.addColorStop(1, "#66503d");
  traceDome();
  context.fillStyle = domeFill;
  context.fill();

  context.save();
  traceDome();
  context.clip();
  for (let radius = 60; radius <= 300; radius += 38) {
    context.beginPath();
    context.ellipse(640, 448, radius, radius * 1.08, 0, Math.PI, Math.PI * 2);
    context.strokeStyle = "rgba(55, 40, 29, 0.34)";
    context.lineWidth = 2;
    context.stroke();
    context.beginPath();
    context.ellipse(640, 448, radius, radius * 1.08 - 5, 0, Math.PI, Math.PI * 2);
    context.strokeStyle = "rgba(239, 211, 164, 0.17)";
    context.lineWidth = 2;
    context.stroke();
  }
  for (let index = 0; index <= 8; index += 1) {
    const footX = 350 + index * 72.5;
    context.beginPath();
    context.moveTo(640, 88);
    context.quadraticCurveTo(640 + (footX - 640) * 0.55, 238, footX, 447);
    context.strokeStyle = "rgba(66, 48, 34, 0.5)";
    context.lineWidth = index % 2 === 0 ? 11 : 7;
    context.stroke();
    context.strokeStyle = "rgba(238, 210, 163, 0.27)";
    context.lineWidth = 2;
    context.stroke();
  }
  context.restore();

  traceDome();
  context.strokeStyle = "#46382d";
  context.lineWidth = 25;
  context.stroke();
  traceDome();
  context.strokeStyle = "#d0b58b";
  context.lineWidth = 9;
  context.stroke();

  context.beginPath();
  context.arc(640, 92, 24, 0, Math.PI * 2);
  context.fillStyle = "#433328";
  context.fill();
  context.beginPath();
  context.arc(640, 92, 14, 0, Math.PI * 2);
  context.fillStyle = "#f4c77d";
  context.globalAlpha = 0.7 + Math.sin(elapsed * 2) * 0.08;
  context.fill();
  context.globalAlpha = 1;

  for (const x of [258, 1002]) {
    const column = context.createLinearGradient(x, 0, x + 48, 0);
    column.addColorStop(0, "#5b4838");
    column.addColorStop(0.45, "#c0a17a");
    column.addColorStop(1, "#6a513c");
    context.fillStyle = column;
    context.fillRect(x, 188, 48, 365);
    context.fillStyle = "#d0b58b";
    context.fillRect(x - 12, 184, 72, 17);
    context.fillRect(x - 12, 542, 72, 19);
  }

  const floor = context.createLinearGradient(0, 540, 0, GAME_HEIGHT);
  floor.addColorStop(0, "#806447");
  floor.addColorStop(1, "#392a22");
  context.fillStyle = floor;
  context.fillRect(0, 550, GAME_WIDTH, 170);
  context.strokeStyle = "rgba(35, 25, 20, 0.48)";
  context.lineWidth = 2;
  for (let y = 575; y < GAME_HEIGHT; y += 35) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(GAME_WIDTH, y);
    context.stroke();
  }
  for (let index = 0; index <= 12; index += 1) {
    const x = index * 110;
    context.beginPath();
    context.moveTo(640 + (x - 640) * 0.13, 550);
    context.lineTo(x, GAME_HEIGHT);
    context.stroke();
  }

  drawRailNetwork(elapsed);

  for (const y of [475, 395, 315, 235]) {
    drawWoodBeam(352, y, 928, y, 17);
    for (let x = 390; x < 920; x += 92) {
      context.beginPath();
      context.arc(x, y + 1, 3, 0, Math.PI * 2);
      context.fillStyle = "#d4a36b";
      context.fill();
    }
  }
  for (const x of [365, 500, 780, 915]) {
    drawWoodBeam(x, 205, x, 548, 15);
  }
  drawWoodBeam(365, 465, 500, 395, 10);
  drawWoodBeam(500, 395, 365, 315, 10);
  drawWoodBeam(780, 395, 915, 315, 10);
  drawWoodBeam(915, 465, 780, 395, 10);

  drawStoneBlock(47, 622, 94, 47, "#9d8263");
  drawStoneBlock(135, 648, 115, 44, "#b39a77");
  drawStoneBlock(1100, 620, 112, 48, "#a48a69");
  drawStoneBlock(1015, 656, 105, 38, "#b9a07b");
  drawStoneBlock(1090, 574, 83, 42, "#c1a883");

  const lampGlow = context.createRadialGradient(1078, 291, 4, 1078, 291, 98);
  lampGlow.addColorStop(0, "rgba(255, 205, 115, 0.55)");
  lampGlow.addColorStop(1, "rgba(255, 174, 76, 0)");
  context.fillStyle = lampGlow;
  context.fillRect(980, 190, 196, 196);
  drawWoodBeam(1078, 174, 1078, 266, 6);
  context.beginPath();
  context.moveTo(1060, 267);
  context.lineTo(1096, 267);
  context.lineTo(1090, 305);
  context.lineTo(1066, 305);
  context.closePath();
  context.fillStyle = "#d89a4f";
  context.fill();
  context.fillStyle = "#ffe6ae";
  context.globalAlpha = 0.75 + Math.sin(elapsed * 5) * 0.12;
  context.fillRect(1068, 273, 20, 25);
  context.globalAlpha = 1;
}

function drawText(text, x, y, size, color, weight = 500) {
  context.fillStyle = color;
  context.font = `${weight} ${size}px Georgia, serif`;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText(text, x, y);
}

function drawPanel(x, y, width, height, accent) {
  context.fillStyle = "rgba(27, 21, 18, 0.88)";
  context.fillRect(x, y, width, height);
  context.strokeStyle = accent;
  context.lineWidth = 2;
  context.strokeRect(x, y, width, height);
}

function drawTitle(elapsed) {
  drawPanel(70, 72, 480, 230, "#d6b179");
  drawText("FLORENCE  ·  1480", 100, 99, 14, "#e7c58b", 700);
  drawText("The Cupola", 100, 132, 44, "#fff1d6", 700);
  drawText("Workshop", 100, 177, 44, "#fff1d6", 700);
  drawText("Brass rails guide bright nodes across the workshop.", 100, 237, 16, "#d9c8ad");
  context.globalAlpha = 0.76 + (Math.sin(elapsed * 3) + 1) * 0.12;
  drawText("PRESS ENTER OR SPACE TO BEGIN", 100, 270, 13, "#f3c97f", 700);
  context.globalAlpha = 1;
}

function drawPlaying(elapsed) {
  drawPanel(32, 28, 405, 56, "#d6b179");
  drawText("THE CUPOLA WORKSHOP", 52, 42, 17, "#fff1d6", 700);
  drawText("CONNECTED RAILS  ·  2 MOVING NODES", 52, 64, 10, "#e7c58b", 700);
  drawPanel(1060, 28, 188, 56, "#d6b179");
  drawText(`WORK TIME  ${elapsed.toFixed(1)}s`, 1080, 49, 14, "#fff1d6", 700);
  drawPanel(515, 650, 250, 38, "#d6b179");
  drawText("ESC  ·  PAUSE", 586, 660, 13, "#fff1d6", 700);
}

function drawModal({ elapsed, accent, label, title, description, prompt }) {
  context.fillStyle = "rgba(15, 13, 12, 0.56)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawPanel(365, 218, 550, 285, accent);
  drawText(label.toUpperCase(), 410, 254, 14, accent, 700);
  drawText(title, 410, 291, 42, "#fff1d6", 700);
  drawText(description, 410, 359, 17, "#d9c8ad");
  context.globalAlpha = 0.8 + (Math.sin(elapsed * 3) + 1) * 0.1;
  drawText(prompt, 410, 438, 13, accent, 700);
  context.globalAlpha = 1;
}

const states = {
  title: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawWorkshop(elapsed);
      drawTitle(elapsed);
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
      drawWorkshop(elapsed);
      drawPlaying(playTime);
    }
  },
  paused: {
    update() {},
    render(elapsed) {
      drawWorkshop(elapsed);
      drawModal({
        elapsed,
        accent: "#c4b5fd",
        label: "Paused",
        title: "Take a breath",
        description: "The workshop is quiet for a moment.",
        prompt: "ENTER OR ESC TO RESUME  ·  R FOR TITLE"
      });
    }
  },
  victory: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawWorkshop(elapsed);
      drawModal({
        elapsed,
        accent: "#86efac",
        label: "Level complete",
        title: "A dome made whole",
        description: "Your work will stand for generations.",
        prompt: "ENTER OR SPACE TO PLAY AGAIN  ·  ESC FOR TITLE"
      });
    }
  },
  failure: {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawWorkshop(elapsed);
      drawModal({
        elapsed,
        accent: "#fda4af",
        label: "Work halted",
        title: "Try again",
        description: "The cupola still awaits its final stones.",
        prompt: "ENTER OR SPACE TO RETRY  ·  ESC FOR TITLE"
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
