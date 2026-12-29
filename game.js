const canvas = document.querySelector("#game-canvas");
let context = canvas?.getContext("2d");

if (!canvas || !context) {
  throw new Error("The game canvas could not be initialized.");
}

const GAME_WIDTH = 1280;
const GAME_HEIGHT = 720;
let workshopBackgroundLayer = null;
let workshopForegroundLayer = null;
let workshopLayerPixelRatio = 0;
const FIXED_DELTA = 1 / 60;
const MAX_FRAME_DELTA = 0.1;
const MAX_UPDATES_PER_FRAME = 8;
const LEVELS = {
  1: {
    name: "Apprentice's Arch",
    rows: [565, 625],
    tempoBpm: 90
  },
  2: {
    name: "Nave Scaffolds",
    rows: [520, 575, 630],
    tempoBpm: 132
  },
  3: {
    name: "Split-Lane Vaults",
    rows: [520, 575, 630],
    tempoBpm: 132,
    laneColumns: {
      gold: [280, 390, 500],
      blue: [780, 890, 1000]
    },
    hazards: {
      row: 1,
      columnsPerSecond: 0.55,
      collisionRadius: 36
    },
    targets: {
      gold: { column: 2, row: 1 },
      blue: { column: 0, row: 1 }
    }
  },
  4: {
    name: "Shifting Cadence",
    rows: [520, 575, 630],
    tempoBpm: 132,
    tempoPattern: [132, 150, 120],
    beatsPerTempo: 8
  }
};
const LEVEL_GUIDE_TITLES = {
  1: "APPRENTICE'S GUIDE",
  2: "NAVE GUIDE",
  3: "SPLIT-LANE GUIDE",
  4: "SHIFTING CADENCE"
};
const RAIL_COLUMNS = [420, 640, 860];
let RAIL_ROWS = [...LEVELS[1].rows];
const PLATFORM_POSITIONS = [420, 640, 860];
const PLASTER_GRID_COLUMNS = 10;
const PLASTER_GRID_ROWS = 6;
const PLASTER_SPREAD_TARGET = 16;
const PLASTER_SMOOTH_RATIO = 0.5;
const PROGRESS_STORAGE_KEY = "fresco-metronome-progress-v2";
const LEGACY_PROGRESS_STORAGE_KEY = "fresco-metronome-unlocked-level";
const LEVEL_COUNT = Object.keys(LEVELS).length;
const ACHIEVEMENTS = {
  "first-restoration": "First Restoration",
  "bridge-builder": "Bridge Builder",
  "vault-runner": "Vault Runner",
  "cart-free": "Cart-Free Crossing",
  "cadence-keeper": "Cadence Keeper",
  "master-restorer": "Master Restorer",
  "arch-star": "Secret of the Arch",
  "nave-star": "Rhythmic Mason",
  "vault-star": "Untouched Vault",
  "cadence-star": "Cadence Virtuoso",
  "star-collector": "Celestial Restorer"
};
const LEVEL_CLEAR_ACHIEVEMENT = {
  1: "first-restoration",
  2: "bridge-builder",
  3: "vault-runner",
  4: "cadence-keeper"
};
const SECRET_STAR_ACHIEVEMENT = {
  1: "arch-star",
  2: "nave-star",
  3: "vault-star",
  4: "cadence-star"
};
const MAIN_MENU_BUTTONS = {
  continue: { x: 100, y: 310, width: 350, height: 60 },
  map: { x: 100, y: 386, width: 350, height: 56 }
};
const LEVEL_MAP_BUTTONS = {
  back: { x: 82, y: 600, width: 250, height: 52 },
  start: { x: 948, y: 600, width: 250, height: 52 }
};
const TERMINAL_BUTTONS = {
  primary: { x: 380, y: 430, width: 230, height: 46 },
  secondary: { x: 670, y: 430, width: 230, height: 46 }
};
const LEVEL_MAP_POINTS = [
  { x: 180, y: 325 },
  { x: 480, y: 430 },
  { x: 800, y: 325 },
  { x: 1100, y: 430 }
];

function defaultProgress() {
  return {
    unlockedLevel: 1,
    completedLevels: [],
    bestScores: {},
    achievements: [],
    stars: []
  };
}

function normalizeProgress(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return null;
  }
  const unlocked = Number(saved.unlockedLevel);
  if (!Number.isInteger(unlocked) || unlocked < 1 || unlocked > LEVEL_COUNT) {
    return null;
  }

  if (!Array.isArray(saved.completedLevels) || !Array.isArray(saved.achievements)) {
    return null;
  }
  const normalizedCompletions = [
    ...new Set(
      saved.completedLevels
        .map(Number)
        .filter((level) => Number.isInteger(level) && level >= 1 && level <= LEVEL_COUNT)
    )
  ].sort((first, second) => first - second);
  const completedLevels = [];
  for (const level of normalizedCompletions) {
    if (level !== completedLevels.length + 1) {
      break;
    }
    completedLevels.push(level);
  }
  const bestScores = {};
  if (saved.bestScores && typeof saved.bestScores === "object" && !Array.isArray(saved.bestScores)) {
    for (const [levelKey, scoreValue] of Object.entries(saved.bestScores)) {
      const level = Number(levelKey);
      const score = Number(scoreValue);
      if (
        Number.isInteger(level) &&
        level >= 1 &&
        level <= LEVEL_COUNT &&
        completedLevels.includes(level) &&
        Number.isFinite(score) &&
        score >= 0
      ) {
        bestScores[level] = Math.floor(score);
      }
    }
  }
  const achievements = [
    ...new Set(
      saved.achievements.filter((id) =>
        Object.prototype.hasOwnProperty.call(ACHIEVEMENTS, id)
      )
    )
  ];
  const stars = [
    ...new Set(
      (Array.isArray(saved.stars) ? saved.stars : [])
        .map(Number)
        .filter(
          (level) =>
            Number.isInteger(level) &&
            completedLevels.includes(level) &&
            Object.prototype.hasOwnProperty.call(SECRET_STAR_ACHIEVEMENT, level)
        )
    )
  ].sort((first, second) => first - second);
  for (const level of stars) {
    const achievement = SECRET_STAR_ACHIEVEMENT[level];
    if (!achievements.includes(achievement)) {
      achievements.push(achievement);
    }
  }
  if (stars.length === LEVEL_COUNT && !achievements.includes("star-collector")) {
    achievements.push("star-collector");
  }
  const inferredUnlocked = Math.min(LEVEL_COUNT, completedLevels.length + 1);

  return {
    unlockedLevel: inferredUnlocked,
    completedLevels,
    bestScores,
    achievements,
    stars
  };
}

function persistProgress(progress) {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.error("Unable to save game progress to browser storage.", error);
  }
}

function loadProgress() {
  let storedProgress;
  let storedLegacyLevel;
  try {
    storedProgress = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    storedLegacyLevel = window.localStorage.getItem(LEGACY_PROGRESS_STORAGE_KEY);
  } catch (error) {
    console.error("Unable to load saved game progress.", error);
    return defaultProgress();
  }

  if (storedProgress !== null) {
    let parsedProgress = null;
    try {
      parsedProgress = JSON.parse(storedProgress);
    } catch (error) {
      console.error("Saved game progress is not valid JSON.", error);
    }
    const normalized = normalizeProgress(parsedProgress);
    if (normalized) {
      return normalized;
    }
    console.error("Saved game progress has an invalid format.");
  }

  if (storedLegacyLevel !== null) {
    const legacyLevel = Number(storedLegacyLevel);
    if (
      Number.isInteger(legacyLevel) &&
      legacyLevel >= 1 &&
      legacyLevel <= LEVEL_COUNT
    ) {
      const completedLevels = Array.from(
        { length: legacyLevel - 1 },
        (_, index) => index + 1
      );
      const migrated = {
        unlockedLevel: legacyLevel,
        completedLevels,
        bestScores: {},
        stars: [],
        achievements: completedLevels
          .map((level) => LEVEL_CLEAR_ACHIEVEMENT[level])
          .filter(Boolean)
      };
      persistProgress(migrated);
      return migrated;
    }
    console.error("Saved unlocked level is invalid; starting from Level 1.");
  }
  return defaultProgress();
}

function formatScore(score) {
  return Math.floor(score).toLocaleString("en-US");
}

function totalBestScore() {
  return Object.values(gameProgress.bestScores).reduce((total, score) => total + score, 0);
}

let gameProgress = loadProgress();
let unlockedLevel = gameProgress.unlockedLevel;
let selectedMapLevel = unlockedLevel;
let menuFocusIndex = 0;
let menuMessage = "";
let onBeatMoves = 0;
let collisionCount = 0;
let lastCompletedScore = 0;
let lastUnlockedAchievements = [];
let lastSecretStarCollected = false;
let failureReason = "";
const railNodes = [
  {
    id: "gold",
    label: "Gold +",
    charge: "+",
    column: 0,
    row: 0,
    fill: ["#fff0ad", "#d18a22"],
    glow: "rgba(255, 201, 76, 0.72)",
    sign: "#fff5d6"
  },
  {
    id: "blue",
    label: "Blue −",
    charge: "−",
    column: RAIL_COLUMNS.length - 1,
    row: 1,
    fill: ["#c5f4ff", "#267bd1"],
    glow: "rgba(77, 190, 255, 0.78)",
    sign: "#effcff"
  }
];

let currentState = "title";
let currentLevel = 1;
let accumulator = 0;
let lastFrameTime = 0;
let stateElapsed = 0;
let playTime = 0;
let selectedNodeId = "gold";
let dragState = null;
let plasterDrag = null;
let plasterToolEnabled = false;
let plasterPhase = "spread";
let plasterStrokes = [];
let wetPlasterCells = new Set();
let smoothedPlasterCells = new Set();
let plasterLessonComplete = false;
let rhythmLessonComplete = false;
let platformColumn = 1;
let transferPlatformColumn = 1;
let platformSynchronized = false;
let synchronizationTimer = 0;
let synchronizationChimePlayed = false;
let metronomeAccumulator = 0;
let metronomeBeat = 0;
let cadenceStagesHit = new Set();
let lastSlideSoundTime = -Infinity;
let audioContext = null;
let audioUnavailableLogged = false;
let interactionMessage = "Gold + selected";
let interactionColor = "#f3cf83";
let guidedHint = "Pick up the trowel to spread wet plaster.";

function currentCadenceStage() {
  return Math.floor(metronomeBeat / LEVELS[4].beatsPerTempo) %
    LEVELS[4].tempoPattern.length;
}

function getCurrentTempoBpm() {
  return currentLevel === 4
    ? LEVELS[4].tempoPattern[currentCadenceStage()]
    : LEVELS[currentLevel].tempoBpm;
}

function getNextTempoBpm() {
  const pattern = LEVELS[4].tempoPattern;
  return pattern[(currentCadenceStage() + 1) % pattern.length];
}

function getCadenceBeatsRemaining() {
  return LEVELS[4].beatsPerTempo - (metronomeBeat % LEVELS[4].beatsPerTempo);
}

function getMetronomeInterval() {
  return 60 / getCurrentTempoBpm();
}

function getRhythmWindow() {
  return getMetronomeInterval() * (currentLevel === 1 ? 0.4 : 0.22);
}

function railColumnsForNode(nodeId) {
  return currentLevel === 3 ? LEVELS[3].laneColumns[nodeId] : RAIL_COLUMNS;
}

function railLanes() {
  return currentLevel === 3
    ? [LEVELS[3].laneColumns.gold, LEVELS[3].laneColumns.blue]
    : [RAIL_COLUMNS];
}

function updateCanvasAccessibilityLabel() {
  if (currentState === "title") {
    canvas.setAttribute(
      "aria-label",
      `Fresco Metronome main menu. ${menuFocusIndex === 0 ? `Continue at unlocked Level ${unlockedLevel}` : "Open the journey map"} selected. Use Tab or arrow keys and Enter to choose.`
    );
    return;
  }
  if (currentState === "level-select") {
    const status = menuMessage ? `${menuMessage} ` : "";
    canvas.setAttribute(
      "aria-label",
      `Journey map. ${unlockedLevel} of ${LEVEL_COUNT} levels unlocked. ${gameProgress.achievements.length} of ${Object.keys(ACHIEVEMENTS).length} achievements earned. ${gameProgress.stars.length} of ${LEVEL_COUNT} secret stars found. Selected Level ${selectedMapLevel}: ${LEVELS[selectedMapLevel].name}. ${status}Use arrow keys to select an unlocked level, Enter to start, or Escape to return to the main menu.`
    );
    return;
  }
  if (currentState === "victory") {
    const badges = lastUnlockedAchievements.length
      ? `New achievements: ${lastUnlockedAchievements.map((id) => ACHIEVEMENTS[id]).join(", ")}.`
      : `${gameProgress.achievements.length} achievements earned.`;
    const star = lastSecretStarCollected ? "A secret star was found. " : "";
    canvas.setAttribute(
      "aria-label",
      `Level ${currentLevel} complete. Score ${formatScore(lastCompletedScore)}. ${star}${badges} Press Enter or Space to continue, R to retry, or Escape or M for the main menu.`
    );
    return;
  }
  if (currentState === "failure") {
    canvas.setAttribute(
      "aria-label",
      `Level ${currentLevel} failed. ${failureReason} Press Enter, Space, or R to retry, or Escape or M for the main menu.`
    );
    return;
  }

  const base = `Level ${currentLevel}: ${LEVELS[currentLevel].name}. Metronome at ${getCurrentTempoBpm()} beats per minute.`;
  const instructions =
    currentLevel === 3
      ? "Avoid moving carts and guide each charge along its separate lane to its marked target platform."
      : currentLevel === 4
        ? `Current target ${getCurrentTempoBpm()} BPM. Next target ${getNextTempoBpm()} BPM. BPM cycles through ${LEVELS[4].tempoPattern.join(", ")} every ${LEVELS[4].beatsPerTempo} beats. Match one movement in each cadence and align both platforms.`
        : "Align opposite-charge nodes to connect the scaffold platforms.";
  canvas.setAttribute("aria-label", `${base} ${instructions}`);
}

function laneHazardColumn(nodeId) {
  const columns = railColumnsForNode(nodeId);
  const travelTime = (columns.length - 1) / LEVELS[3].hazards.columnsPerSecond;
  const cycleTime = travelTime * 2;
  const phaseOffset = nodeId === "blue" ? travelTime : 0;
  const phase = (playTime + phaseOffset) % cycleTime;
  return phase <= travelTime
    ? phase * LEVELS[3].hazards.columnsPerSecond
    : (cycleTime - phase) * LEVELS[3].hazards.columnsPerSecond;
}

function laneHazardX(nodeId) {
  const columns = railColumnsForNode(nodeId);
  const position = laneHazardColumn(nodeId);
  const leftIndex = Math.floor(position);
  const rightIndex = Math.min(leftIndex + 1, columns.length - 1);
  const progress = position - leftIndex;
  return columns[leftIndex] + (columns[rightIndex] - columns[leftIndex]) * progress;
}

function drawLaneHazard(nodeId, elapsed) {
  const x = laneHazardX(nodeId);
  const y = RAIL_ROWS[LEVELS[3].hazards.row];
  const glow = context.createRadialGradient(x, y, 2, x, y, 42);
  glow.addColorStop(0, "rgba(255, 139, 82, 0.48)");
  glow.addColorStop(1, "rgba(255, 139, 82, 0)");
  context.fillStyle = glow;
  context.fillRect(x - 42, y - 42, 84, 84);

  context.save();
  context.shadowBlur = 8 + Math.sin(elapsed * 8) * 2;
  context.shadowColor = "#e87950";
  context.fillStyle = "#665543";
  context.fillRect(x - 24, y - 15, 48, 25);
  context.strokeStyle = "#d7b778";
  context.lineWidth = 3;
  context.strokeRect(x - 24, y - 15, 48, 25);
  context.fillStyle = "#d7b778";
  context.fillRect(x - 16, y - 10, 32, 4);
  for (const wheelX of [x - 15, x + 15]) {
    context.beginPath();
    context.arc(wheelX, y + 12, 6, 0, Math.PI * 2);
    context.fillStyle = "#32271f";
    context.fill();
    context.strokeStyle = "#e6c88e";
    context.lineWidth = 2;
    context.stroke();
  }
  context.restore();
}

function updateLaneHazards() {
  if (currentLevel !== 3) {
    return;
  }

  const { row, collisionRadius } = LEVELS[3].hazards;
  const struckNodes = railNodes.filter((node) => {
    if (node.row !== row || dragState?.nodeId === node.id) {
      return false;
    }
    const nodeX = railColumnsForNode(node.id)[node.column];
    return Math.abs(nodeX - laneHazardX(node.id)) <= collisionRadius;
  });

  if (struckNodes.length === 0) {
    return;
  }

  collisionCount += struckNodes.length;
  for (const node of struckNodes) {
    node.column = node.id === "gold" ? 0 : RAIL_COLUMNS.length - 1;
    node.row = node.id === "gold" ? 0 : RAIL_ROWS.length - 1;
  }
  synchronizationTimer = 0;
  synchronizationChimePlayed = false;
  platformSynchronized = false;
  playWarningCrackle();
  const struckLabels = struckNodes.map((node) => node.label).join(" and ");
  guidedHint =
    struckNodes.length === 1
      ? `Avoid the carts; send ${struckLabels} back to its target.`
      : "Avoid the carts and return both charges to their targets.";
  setInteractionMessage(`${struckLabels} hit a cart and returned to start.`, "#ff9c87");
}

function initializeAudio() {
  if (!audioContext) {
    if (!window.AudioContext) {
      if (!audioUnavailableLogged) {
        console.error("Web Audio is unavailable; game sound effects are disabled.");
        audioUnavailableLogged = true;
      }
      return false;
    }
    audioContext = new window.AudioContext();
  }

  if (audioContext.state === "suspended") {
    audioContext.resume().catch((error) => {
      console.error("Unable to resume game audio.", error);
    });
  }
  return true;
}

function playTone(frequency, duration, type, volume, delay = 0, endFrequency = frequency) {
  if (!audioContext || audioContext.state !== "running") {
    return;
  }

  const startTime = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.012, duration / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.01);
}

function playMetronomeTick() {
  const previousTempoBpm = getCurrentTempoBpm();
  const accented = metronomeBeat % 4 === 0;
  playTone(accented ? 1480 : 1060, 0.045, "triangle", accented ? 0.035 : 0.022);
  metronomeBeat += 1;

  if (
    currentLevel === 4 &&
    metronomeBeat % LEVELS[4].beatsPerTempo === 0
  ) {
    const nextTempoBpm = getCurrentTempoBpm();
    playTone(
      nextTempoBpm > previousTempoBpm ? 920 : 680,
      0.08,
      "sine",
      0.025
    );
    playTone(
      nextTempoBpm > previousTempoBpm ? 1280 : 980,
      0.08,
      "sine",
      0.02,
      0.1
    );
    updateCanvasAccessibilityLabel();
    guidedHint = rhythmLessonComplete
      ? `Cadence changed to ${nextTempoBpm} BPM. Hold the alignment.`
      : `Tempo ${nextTempoBpm} BPM. Match a move (${cadenceStagesHit.size}/3).`;
    setInteractionMessage(
      `Tempo: ${nextTempoBpm} BPM · next ${getNextTempoBpm()} in ${getCadenceBeatsRemaining()} beats`,
      "#ffe6a4"
    );
  }
}

function playNodeSlide() {
  const now = audioContext?.currentTime ?? 0;
  if (now - lastSlideSoundTime < 0.09) {
    return;
  }
  lastSlideSoundTime = now;
  playTone(390, 0.11, "triangle", 0.025, 0, 245);
}

function playWarningCrackle() {
  if (!audioContext || audioContext.state !== "running") {
    return;
  }

  const duration = 0.11;
  const buffer = audioContext.createBuffer(
    1,
    Math.floor(audioContext.sampleRate * duration),
    audioContext.sampleRate
  );
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }

  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1650, now);
  filter.Q.setValueAtTime(1.4, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.012);
  gain.gain.setValueAtTime(0.012, now + 0.035);
  gain.gain.linearRampToValueAtTime(0.03, now + 0.055);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audioContext.destination);
  source.start(now);
  source.stop(now + duration);
}

function playSynchronizationChime() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((note, index) => {
    playTone(note, 0.42, "sine", 0.055, index * 0.12);
  });
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  if (pixelRatio !== workshopLayerPixelRatio) {
    workshopBackgroundLayer = null;
    workshopForegroundLayer = null;
    workshopLayerPixelRatio = pixelRatio;
  }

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

function nodePosition(node) {
  if (dragState && dragState.nodeId === node.id) {
    return { x: dragState.x, y: dragState.y };
  }
  return {
    x: railColumnsForNode(node.id)[node.column],
    y: RAIL_ROWS[node.row]
  };
}

function drawMosaicNode(node, elapsed) {
  const { x, y } = nodePosition(node);
  const radius = node.id === "gold" ? 16 : 15;
  const glowRadius = radius * (dragState?.nodeId === node.id ? 4 : 3);
  const glow = context.createRadialGradient(x, y, 1, x, y, glowRadius);
  glow.addColorStop(0, node.glow);
  glow.addColorStop(1, "rgba(255, 210, 130, 0)");
  context.fillStyle = glow;
  context.fillRect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);

  if (selectedNodeId === node.id) {
    context.beginPath();
    context.arc(x, y, radius + 8 + Math.sin(elapsed * 5) * 1.5, 0, Math.PI * 2);
    context.strokeStyle = node.glow;
    context.lineWidth = 2;
    context.stroke();
  }

  const face = context.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  face.addColorStop(0, node.fill[0]);
  face.addColorStop(1, node.fill[1]);
  context.beginPath();
  if (node.id === "gold") {
    for (let side = 0; side < 6; side += 1) {
      const angle = -Math.PI / 2 + (side * Math.PI) / 3;
      const pointX = x + Math.cos(angle) * radius;
      const pointY = y + Math.sin(angle) * radius;
      if (side === 0) {
        context.moveTo(pointX, pointY);
      } else {
        context.lineTo(pointX, pointY);
      }
    }
  } else {
    context.moveTo(x, y - radius);
    context.lineTo(x + radius, y);
    context.lineTo(x, y + radius);
    context.lineTo(x - radius, y);
  }
  context.closePath();
  context.fillStyle = face;
  context.fill();
  context.beginPath();
  if (node.id === "gold") {
    for (let side = 0; side < 6; side += 1) {
      const angle = -Math.PI / 2 + (side * Math.PI) / 3;
      context.moveTo(x, y);
      context.lineTo(
        x + Math.cos(angle) * radius * 0.82,
        y + Math.sin(angle) * radius * 0.82
      );
    }
  } else {
    context.moveTo(x, y);
    context.lineTo(x, y - radius * 0.82);
    context.moveTo(x, y);
    context.lineTo(x + radius * 0.82, y);
    context.moveTo(x, y);
    context.lineTo(x, y + radius * 0.82);
    context.moveTo(x, y);
    context.lineTo(x - radius * 0.82, y);
  }
  context.strokeStyle = "rgba(255, 255, 235, 0.38)";
  context.lineWidth = 1;
  context.stroke();
  context.strokeStyle = "#392a20";
  context.lineWidth = 3;
  context.stroke();

  context.beginPath();
  context.moveTo(x - radius * 0.55, y);
  context.lineTo(x + radius * 0.55, y);
  if (node.charge === "+") {
    context.moveTo(x, y - radius * 0.55);
    context.lineTo(x, y + radius * 0.55);
  }
  context.strokeStyle = node.sign;
  context.lineWidth = 3.5;
  context.lineCap = "round";
  context.stroke();
}

function findRailProjection(point, nodeId) {
  let closest = { distance: Infinity, x: point.x, y: point.y };
  const columns = railColumnsForNode(nodeId);

  function considerSegment(start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const progress = Math.max(
      0,
      Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy))
    );
    const x = start.x + dx * progress;
    const y = start.y + dy * progress;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < closest.distance) {
      closest = { distance, x, y };
    }
  }

  for (const y of RAIL_ROWS) {
    for (let column = 0; column < columns.length - 1; column += 1) {
      considerSegment(
        { x: columns[column], y },
        { x: columns[column + 1], y }
      );
    }
  }
  for (const x of columns) {
    for (let row = 0; row < RAIL_ROWS.length - 1; row += 1) {
      considerSegment({ x, y: RAIL_ROWS[row] }, { x, y: RAIL_ROWS[row + 1] });
    }
  }
  return closest;
}

function nearestJunction(point, nodeId) {
  let closest = null;
  const columns = railColumnsForNode(nodeId);
  for (let row = 0; row < RAIL_ROWS.length; row += 1) {
    for (let column = 0; column < columns.length; column += 1) {
      const junction = { column, row, x: columns[column], y: RAIL_ROWS[row] };
      const distance = Math.hypot(point.x - junction.x, point.y - junction.y);
      if (!closest || distance < closest.distance) {
        closest = { ...junction, distance };
      }
    }
  }
  return closest;
}

function isJunctionOccupied(nodeId, column, row) {
  if (currentLevel === 3) {
    return false;
  }
  return railNodes.some(
    (node) => node.id !== nodeId && node.column === column && node.row === row
  );
}

function setInteractionMessage(message, color = "#f3cf83") {
  interactionMessage = message;
  interactionColor = color;
}

function drawSnapPreview() {
  if (!dragState?.onRail || !dragState.target) {
    return;
  }

  const occupied = isJunctionOccupied(
    dragState.nodeId,
    dragState.target.column,
    dragState.target.row
  );
  context.beginPath();
  context.arc(dragState.target.x, dragState.target.y, 22, 0, Math.PI * 2);
  context.setLineDash([5, 4]);
  context.strokeStyle = occupied ? "#ff9c87" : "#fff1b5";
  context.lineWidth = 3;
  context.stroke();
  context.setLineDash([]);
}

function drawRailNodes(elapsed) {
  drawSnapPreview();
  for (const node of railNodes) {
    drawMosaicNode(node, elapsed);
  }
}

function drawSplitLaneGuide(nodeId, title, color) {
  const columns = railColumnsForNode(nodeId);
  const target = LEVELS[3].targets[nodeId];
  const targetX = columns[target.column];
  const targetY = RAIL_ROWS[target.row];

  drawText(title, columns[0] - 4, RAIL_ROWS[0] - 31, 11, color, 700);
  context.beginPath();
  context.arc(targetX, targetY, 23, 0, Math.PI * 2);
  context.setLineDash([6, 4]);
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.stroke();
  context.setLineDash([]);
  drawText("TARGET", targetX - 24, targetY - 38, 9, color, 700);
}

function drawRailNetwork(elapsed) {
  for (const columns of railLanes()) {
    for (const y of RAIL_ROWS) {
      for (let column = 0; column < columns.length - 1; column += 1) {
        drawRailSegment(
          { x: columns[column], y },
          { x: columns[column + 1], y }
        );
      }
    }
    for (const x of columns) {
      for (let row = 0; row < RAIL_ROWS.length - 1; row += 1) {
        drawRailSegment({ x, y: RAIL_ROWS[row] }, { x, y: RAIL_ROWS[row + 1] });
      }
    }

    for (const y of RAIL_ROWS) {
      for (const x of columns) {
        context.beginPath();
        context.arc(x, y, 11, 0, Math.PI * 2);
        context.fillStyle = "#49331f";
        context.fill();
        context.strokeStyle = "#e2c487";
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  if (currentLevel === 3) {
    drawSplitLaneGuide("gold", "LEFT VAULT · GOLD +", "#f3cf83");
    drawSplitLaneGuide("blue", "RIGHT VAULT · BLUE −", "#91dcff");
  }
  drawRailNodes(elapsed);
  if (currentLevel === 3) {
    for (const node of railNodes) {
      drawLaneHazard(node.id, elapsed);
    }
  }
}

function isInsideDome(point) {
  const normalizedX = (point.x - 640) / 310;
  const normalizedY = (point.y - 448) / 366;
  return point.y >= 82 && point.y <= 448 && normalizedX ** 2 + normalizedY ** 2 <= 1.08;
}

function plasterCell(point) {
  const column = Math.max(
    0,
    Math.min(
      PLASTER_GRID_COLUMNS - 1,
      Math.floor(((point.x - 330) / 620) * PLASTER_GRID_COLUMNS)
    )
  );
  const row = Math.max(
    0,
    Math.min(
      PLASTER_GRID_ROWS - 1,
      Math.floor(((point.y - 82) / 366) * PLASTER_GRID_ROWS)
    )
  );
  return `${row}:${column}`;
}

function recordPlasterPoint(point) {
  if (!isInsideDome(point)) {
    return;
  }

  const cell = plasterCell(point);
  if (plasterPhase === "spread") {
    wetPlasterCells.add(cell);
  } else if (wetPlasterCells.has(cell)) {
    smoothedPlasterCells.add(cell);
  }
}

function addPlasterSegment(start, end) {
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const steps = Math.max(1, Math.ceil(distance / 12));
  const stroke = plasterStrokes[plasterStrokes.length - 1];

  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps;
    const point = {
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress
    };
    stroke.points.push(point);
    recordPlasterPoint(point);
  }
}

function drawPlaster() {
  if (plasterStrokes.length === 0) {
    return;
  }

  context.save();
  traceDome();
  context.clip();
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of plasterStrokes) {
    if (stroke.points.length === 1) {
      context.beginPath();
      context.arc(stroke.points[0].x, stroke.points[0].y, 12, 0, Math.PI * 2);
      context.fillStyle =
        stroke.phase === "spread" ? "rgba(238, 219, 177, 0.78)" : "rgba(255, 246, 221, 0.48)";
      context.fill();
      continue;
    }

    context.beginPath();
    context.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let index = 1; index < stroke.points.length; index += 1) {
      context.lineTo(stroke.points[index].x, stroke.points[index].y);
    }
    context.strokeStyle =
      stroke.phase === "spread" ? "rgba(238, 219, 177, 0.78)" : "rgba(255, 246, 221, 0.52)";
    context.lineWidth = stroke.phase === "spread" ? 24 : 27;
    context.stroke();

    if (stroke.phase === "smooth") {
      context.beginPath();
      context.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let index = 1; index < stroke.points.length; index += 1) {
        context.lineTo(stroke.points[index].x, stroke.points[index].y);
      }
      context.strokeStyle = "rgba(255, 251, 232, 0.34)";
      context.lineWidth = 4;
      context.stroke();
    }
  }

  if (plasterDrag) {
    const glow = context.createRadialGradient(
      plasterDrag.lastPoint.x,
      plasterDrag.lastPoint.y,
      1,
      plasterDrag.lastPoint.x,
      plasterDrag.lastPoint.y,
      34
    );
    glow.addColorStop(0, "rgba(255, 243, 210, 0.7)");
    glow.addColorStop(1, "rgba(255, 243, 210, 0)");
    context.fillStyle = glow;
    context.fillRect(
      plasterDrag.lastPoint.x - 34,
      plasterDrag.lastPoint.y - 34,
      68,
      68
    );
  }
  context.restore();
}

function splitLaneTargetsReached() {
  return railNodes.every((node) => {
    const target = LEVELS[3].targets[node.id];
    return node.column === target.column && node.row === target.row;
  });
}

function updateScaffoldPlatform(deltaTime) {
  const goldNode = railNodes.find((node) => node.id === "gold");
  const blueNode = railNodes.find((node) => node.id === "blue");
  const targetsReached = currentLevel === 3 && splitLaneTargetsReached();
  const aligned =
    currentLevel === 3 ? targetsReached : goldNode.column === blueNode.column;
  const targetColumn =
    currentLevel === 1
      ? (goldNode.column + blueNode.column) / 2
      : goldNode.column;
  const targetTransferColumn = currentLevel === 1 ? targetColumn : blueNode.column;
  platformColumn += (targetColumn - platformColumn) * Math.min(1, deltaTime * 4);
  if (Math.abs(targetColumn - platformColumn) < 0.004) {
    platformColumn = targetColumn;
  }
  transferPlatformColumn +=
    (targetTransferColumn - transferPlatformColumn) * Math.min(1, deltaTime * 4);
  if (Math.abs(targetTransferColumn - transferPlatformColumn) < 0.004) {
    transferPlatformColumn = targetTransferColumn;
  }

  const synchronized =
    aligned &&
    platformColumn === targetColumn &&
    transferPlatformColumn === targetTransferColumn;
  const lessonsComplete = plasterLessonComplete && rhythmLessonComplete;
  if (synchronized && !platformSynchronized && !lessonsComplete) {
    setInteractionMessage("Platforms aligned — follow the lesson hints.", "#ffe6a4");
  } else if (!synchronized && platformSynchronized) {
    synchronizationTimer = 0;
    setInteractionMessage(
      currentLevel === 3
        ? "Vault targets missed — return both nodes to their marks."
        : "Transfer bridge disconnected — align the nodes.",
      "#ffbd9f"
    );
    synchronizationChimePlayed = false;
  }

  if (synchronized && lessonsComplete) {
    if (!synchronizationChimePlayed) {
      playSynchronizationChime();
      synchronizationChimePlayed = true;
      guidedHint =
        currentLevel === 1
          ? "Perfect! The arch is synchronized."
          : currentLevel === 2
            ? "Bridge connected! Transfer across the nave."
            : currentLevel === 3
              ? "Both vault platforms are on target."
              : "All cadence targets matched; the platforms are synchronized.";
      setInteractionMessage(
        `${LEVELS[currentLevel].name} synchronized — chime!`,
        "#ffe6a4"
      );
    }
    synchronizationTimer += deltaTime;
    const holdDuration = currentLevel === 1 ? 0.65 : 1.2;
    if (synchronizationTimer >= holdDuration && currentState === "playing") {
      gameEngine.victory();
    }
  } else {
    synchronizationTimer = 0;
  }
  platformSynchronized = synchronized;
}

function scaffoldPlatformX(column = platformColumn, laneId = "gold") {
  const positions =
    currentLevel === 3 ? LEVELS[3].laneColumns[laneId] : PLATFORM_POSITIONS;
  const boundedColumn = Math.max(0, Math.min(positions.length - 1, column));
  const leftIndex = Math.floor(boundedColumn);
  const rightIndex = Math.min(leftIndex + 1, positions.length - 1);
  const progress = boundedColumn - leftIndex;
  return positions[leftIndex] +
    (positions[rightIndex] - positions[leftIndex]) * progress;
}

function drawScaffoldPlatform(
  elapsed,
  column = platformColumn,
  y = 376,
  supportY = 403,
  synchronized = platformSynchronized,
  laneId = "gold"
) {
  const x = scaffoldPlatformX(column, laneId);

  if (synchronized) {
    const glow = context.createRadialGradient(x, y + 12, 6, x, y + 12, 112);
    glow.addColorStop(0, `rgba(255, 218, 133, ${0.22 + Math.sin(elapsed * 4) * 0.05})`);
    glow.addColorStop(1, "rgba(255, 218, 133, 0)");
    context.fillStyle = glow;
    context.fillRect(x - 112, y - 100, 224, 224);
  }

  drawWoodBeam(x - 43, y + 18, x - 43, supportY, 7);
  drawWoodBeam(x + 43, y + 18, x + 43, supportY, 7);
  context.fillStyle = "#49301e";
  context.fillRect(x - 76, y - 2, 152, 27);
  for (let plank = 0; plank < 3; plank += 1) {
    context.fillStyle = ["#bb8450", "#d0a16a", "#a9703e"][plank];
    context.fillRect(x - 72 + plank * 2, y + plank * 7, 144 - plank * 4, 7);
    context.strokeStyle = "rgba(60, 38, 24, 0.72)";
    context.lineWidth = 1;
    context.strokeRect(x - 72 + plank * 2, y + plank * 7, 144 - plank * 4, 7);
  }
  for (const wheelX of [x - 43, x + 43]) {
    context.beginPath();
    context.arc(wheelX, supportY, 8, 0, Math.PI * 2);
    context.fillStyle = synchronized ? "#f3d184" : "#98633a";
    context.fill();
    context.strokeStyle = "#483321";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawTransferBridge(upperX, lowerX) {
  const start = { x: upperX, y: 350 };
  const end = { x: lowerX, y: 418 };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const perpendicularX = (-dy / length) * 14;
  const perpendicularY = (dx / length) * 14;

  context.beginPath();
  context.moveTo(start.x - perpendicularX, start.y - perpendicularY);
  context.lineTo(end.x - perpendicularX, end.y - perpendicularY);
  context.lineTo(end.x + perpendicularX, end.y + perpendicularY);
  context.lineTo(start.x + perpendicularX, start.y + perpendicularY);
  context.closePath();
  context.fillStyle = "#49301e";
  context.fill();
  context.strokeStyle = "#d0a16a";
  context.lineWidth = 3;
  context.stroke();

  for (let distance = 12; distance < length; distance += 24) {
    const progress = distance / length;
    const centerX = start.x + dx * progress;
    const centerY = start.y + dy * progress;
    context.beginPath();
    context.moveTo(centerX - perpendicularX, centerY - perpendicularY);
    context.lineTo(centerX + perpendicularX, centerY + perpendicularY);
    context.strokeStyle = "rgba(239, 198, 137, 0.72)";
    context.lineWidth = 2;
    context.stroke();
  }
}

function drawWorkshopBackgroundLayer() {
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
}

function drawWorkshopForegroundLayer() {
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
}

function createWorkshopLayer(drawLayer) {
  const pixelRatio = workshopLayerPixelRatio || 1;
  const layer = document.createElement("canvas");
  layer.width = Math.round(GAME_WIDTH * pixelRatio);
  layer.height = Math.round(GAME_HEIGHT * pixelRatio);
  const layerContext = layer.getContext("2d");
  if (!layerContext) {
    throw new Error("A workshop background layer could not be initialized.");
  }

  const visibleContext = context;
  context = layerContext;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  try {
    drawLayer();
  } finally {
    context = visibleContext;
  }
  return layer;
}

function ensureWorkshopLayers() {
  if (!workshopBackgroundLayer || !workshopForegroundLayer) {
    const background = createWorkshopLayer(drawWorkshopBackgroundLayer);
    const foreground = createWorkshopLayer(drawWorkshopForegroundLayer);
    workshopBackgroundLayer = background;
    workshopForegroundLayer = foreground;
  }
}

function drawWorkshop(elapsed) {
  ensureWorkshopLayers();
  context.drawImage(workshopBackgroundLayer, 0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawPlaster();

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

  drawRailNetwork(elapsed);
  context.drawImage(workshopForegroundLayer, 0, 0, GAME_WIDTH, GAME_HEIGHT);
  if (currentLevel === 2 || currentLevel === 4) {
    const upperX = scaffoldPlatformX(platformColumn);
    const lowerX = scaffoldPlatformX(transferPlatformColumn);
    drawTransferBridge(upperX, lowerX);
    drawScaffoldPlatform(elapsed, platformColumn, 326, 395);
    drawScaffoldPlatform(elapsed, transferPlatformColumn, 407, 475);
  } else if (currentLevel === 3) {
    drawScaffoldPlatform(elapsed, platformColumn, 366, 435, platformSynchronized, "gold");
    drawScaffoldPlatform(
      elapsed,
      transferPlatformColumn,
      366,
      435,
      platformSynchronized,
      "blue"
    );
  } else {
    drawScaffoldPlatform(elapsed);
  }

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

function drawWrappedText(text, x, y, size, color, maxWidth, lineHeight, weight = 500) {
  context.font = `${weight} ${size}px Georgia, serif`;
  const words = text.split(/\s+/);
  let line = "";
  let lineY = y;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      drawText(line, x, lineY, size, color, weight);
      line = word;
      lineY += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    drawText(line, x, lineY, size, color, weight);
  }
  return lineY + lineHeight;
}

function drawPanel(x, y, width, height, accent) {
  context.fillStyle = "rgba(27, 21, 18, 0.88)";
  context.fillRect(x, y, width, height);
  context.strokeStyle = accent;
  context.lineWidth = 2;
  context.strokeRect(x, y, width, height);
}

function drawMenuButton(button, label, selected, accent = "#d6b179") {
  context.fillStyle = selected
    ? "rgba(131, 91, 43, 0.94)"
    : "rgba(27, 21, 18, 0.9)";
  context.fillRect(button.x, button.y, button.width, button.height);
  context.strokeStyle = selected ? "#ffe3a6" : accent;
  context.lineWidth = selected ? 3 : 1.5;
  context.strokeRect(button.x, button.y, button.width, button.height);
  context.fillStyle = selected ? "#fff1d6" : "#ddc8a4";
  context.font = "700 15px Georgia, serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(
    label,
    button.x + button.width / 2,
    button.y + button.height / 2,
    button.width - 16
  );
  context.textAlign = "left";
  context.textBaseline = "top";
}

function drawConstellationReward(x, y, elapsed) {
  if (gameProgress.stars.length !== LEVEL_COUNT) {
    return;
  }

  context.save();
  context.strokeStyle = "#ffe6a4";
  context.lineWidth = 1.5;
  context.shadowColor = "#ffd56a";
  context.shadowBlur = 12;
  context.beginPath();
  context.ellipse(x, y, 55, 27, -0.25, 0, Math.PI * 2);
  context.stroke();

  for (let index = 0; index < 4; index += 1) {
    const angle = (index * Math.PI) / 2 + elapsed * 0.2;
    const starX = x + Math.cos(angle) * 55;
    const starY = y + Math.sin(angle) * 27;
    context.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const radius = point % 2 === 0 ? 6 : 2.5;
      const pointAngle = (point * Math.PI) / 5 - Math.PI / 2;
      const px = starX + Math.cos(pointAngle) * radius;
      const py = starY + Math.sin(pointAngle) * radius;
      if (point === 0) {
        context.moveTo(px, py);
      } else {
        context.lineTo(px, py);
      }
    }
    context.closePath();
    context.fillStyle = "#fff0c4";
    context.fill();
  }
  context.restore();
}

function drawTitleEmblem(x, y, elapsed) {
  const glow = context.createRadialGradient(x, y, 4, x, y, 64);
  glow.addColorStop(0, "rgba(255, 219, 143, 0.4)");
  glow.addColorStop(1, "rgba(255, 219, 143, 0)");
  context.fillStyle = glow;
  context.fillRect(x - 64, y - 64, 128, 128);

  context.beginPath();
  context.arc(x, y, 43, 0, Math.PI * 2);
  context.fillStyle = "rgba(47, 37, 30, 0.96)";
  context.fill();
  context.strokeStyle = "#e5c587";
  context.lineWidth = 3;
  context.stroke();
  for (let index = 0; index < 8; index += 1) {
    const angle = (index * Math.PI) / 4 + elapsed * 0.08;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * 12, y + Math.sin(angle) * 12);
    context.lineTo(x + Math.cos(angle) * 35, y + Math.sin(angle) * 35);
    context.strokeStyle = index % 2 === 0 ? "#d9a856" : "#68c5d8";
    context.lineWidth = 3;
    context.stroke();
  }
  context.beginPath();
  context.arc(x, y, 11 + Math.sin(elapsed * 2) * 1.5, 0, Math.PI * 2);
  context.fillStyle = "#fff0c4";
  context.fill();
  drawConstellationReward(x, y, elapsed);
}

function drawTitle(elapsed) {
  drawPanel(64, 58, 510, 460, "#d6b179");
  drawText("FLORENCE · 1480", 100, 83, 13, "#e7c58b", 700);
  drawText("FRESCO", 100, 112, 42, "#fff1d6", 700);
  drawText("METRONOME", 100, 158, 31, "#f3c97f", 700);
  drawTitleEmblem(493, 151, elapsed);
  drawText("Restore the cupola through craft, rhythm,", 100, 213, 15, "#d9c8ad");
  drawText("and charged mosaic.", 100, 235, 15, "#d9c8ad");

  drawMenuButton(
    MAIN_MENU_BUTTONS.continue,
    `CONTINUE · LEVEL ${unlockedLevel}`,
    menuFocusIndex === 0
  );
  drawMenuButton(
    MAIN_MENU_BUTTONS.map,
    "EXPLORE THE LEVEL MAP",
    menuFocusIndex === 1
  );
  drawText(
    `${unlockedLevel} OF ${LEVEL_COUNT} WORKSHOPS UNLOCKED`,
    100,
    462,
    11,
    "#e7c58b",
    700
  );
  drawText(
    `${gameProgress.achievements.length}/${Object.keys(ACHIEVEMENTS).length} BADGES  ·  ${gameProgress.stars.length}/${LEVEL_COUNT} STARS  ·  BEST ${formatScore(totalBestScore())}`,
    100,
    482,
    10,
    "#e7c58b",
    700
  );
  drawText("TAB / ARROWS SELECT  ·  ENTER CONFIRM", 100, 500, 9, "#b9a98f");
}

function drawLevelMap(elapsed) {
  context.fillStyle = "rgba(12, 10, 9, 0.72)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawPanel(48, 36, 1184, 648, "#d6b179");
  drawText("THE JOURNEY MAP", 84, 65, 25, "#fff1d6", 700);
  drawText(
    "Choose an unlocked workshop · cleared levels stay open",
    86,
    106,
    13,
    "#d9c8ad"
  );
  drawText(
    `${unlockedLevel}/${LEVEL_COUNT} WORKSHOPS OPEN`,
    1000,
    75,
    11,
    "#e7c58b",
    700
  );
  drawText(
    `${gameProgress.achievements.length}/${Object.keys(ACHIEVEMENTS).length} BADGES`,
    1000,
    96,
    10,
    "#e7c58b",
    700
  );
  drawText(
    `${gameProgress.stars.length}/${LEVEL_COUNT} SECRET STARS`,
    1000,
    116,
    10,
    "#ffe6a4",
    700
  );
  const earnedBadges = gameProgress.achievements
    .map((id) => ACHIEVEMENTS[id])
    .join(" · ");
  drawText(
    `BADGES EARNED: ${earnedBadges || "NONE YET"}`,
    86,
    137,
    10,
    "#d9c8ad",
    700
  );

  context.beginPath();
  context.moveTo(LEVEL_MAP_POINTS[0].x, LEVEL_MAP_POINTS[0].y);
  for (let index = 1; index < LEVEL_MAP_POINTS.length; index += 1) {
    const previous = LEVEL_MAP_POINTS[index - 1];
    const point = LEVEL_MAP_POINTS[index];
    const midpointX = (previous.x + point.x) / 2;
    const midpointY = (previous.y + point.y) / 2 + (index % 2 === 1 ? -28 : 28);
    context.quadraticCurveTo(midpointX, midpointY, point.x, point.y);
  }
  context.strokeStyle = "rgba(37, 27, 20, 0.9)";
  context.lineWidth = 18;
  context.lineCap = "round";
  context.stroke();
  context.strokeStyle = "#c09a5c";
  context.lineWidth = 5;
  context.setLineDash([10, 9]);
  context.stroke();
  context.setLineDash([]);

  const accents = ["#f3cf83", "#91dcff", "#f0a86e", "#c5a9ff"];
  for (let level = 1; level <= LEVEL_COUNT; level += 1) {
    const point = LEVEL_MAP_POINTS[level - 1];
    const unlocked = level <= unlockedLevel;
    const selected = level === selectedMapLevel;
    const accent = unlocked ? accents[level - 1] : "#756a5c";
    const radius = selected ? 39 + Math.sin(elapsed * 4) * 2 : 36;
    const nodeGlow = context.createRadialGradient(point.x, point.y, 4, point.x, point.y, 62);
    nodeGlow.addColorStop(0, unlocked ? `${accent}66` : "rgba(92, 82, 70, 0.18)");
    nodeGlow.addColorStop(1, "rgba(20, 16, 13, 0)");
    context.fillStyle = nodeGlow;
    context.fillRect(point.x - 62, point.y - 62, 124, 124);

    context.beginPath();
    context.arc(point.x, point.y, radius, 0, Math.PI * 2);
    context.fillStyle = selected ? "rgba(97, 71, 42, 0.98)" : "rgba(43, 35, 29, 0.98)";
    context.fill();
    context.strokeStyle = selected ? "#fff1c8" : accent;
    context.lineWidth = selected ? 4 : 2.5;
    context.stroke();
    drawText(
      unlocked ? String(level) : "×",
      point.x - (unlocked ? 7 : 6),
      point.y - 16,
      25,
      unlocked ? accent : "#8d8274",
      700
    );

    const label = LEVELS[level].name.toUpperCase();
    context.font = "700 11px Georgia, serif";
    context.textAlign = "center";
    context.fillStyle = unlocked ? "#fff1d6" : "#82796e";
    context.textBaseline = "top";
    context.fillText(label, point.x, point.y + 51, 190);
    context.font = "700 9px Georgia, serif";
    context.fillStyle = unlocked
      ? level < unlockedLevel
        ? "#a8dfa8"
        : accent
      : "#a39789";
    context.fillText(
      gameProgress.completedLevels.includes(level)
        ? "CLEARED"
        : unlocked
          ? "UNLOCKED"
          : "LOCKED",
      point.x,
      point.y + 68,
      190
    );
    const bestScore = gameProgress.bestScores[level];
    context.font = "700 9px Georgia, serif";
    context.fillStyle = bestScore ? accent : "#a39789";
    context.fillText(
      bestScore ? `BEST ${formatScore(bestScore)}` : unlocked ? "NO SCORE YET" : "",
      point.x,
      point.y + 83,
      190
    );
    context.font = "700 9px Georgia, serif";
    context.fillStyle = gameProgress.stars.includes(level) ? "#ffe6a4" : "#a39789";
    context.fillText(
      gameProgress.stars.includes(level)
        ? "★ STAR FOUND"
        : gameProgress.completedLevels.includes(level)
          ? "SECRET STAR HIDDEN"
          : "",
      point.x,
      point.y + 98,
      190
    );
    context.textAlign = "left";
    context.textBaseline = "top";
  }

  drawMenuButton(LEVEL_MAP_BUTTONS.back, "BACK TO MENU", false, "#b9a98f");
  drawMenuButton(
    LEVEL_MAP_BUTTONS.start,
    `START LEVEL ${selectedMapLevel}`,
    true,
    accents[selectedMapLevel - 1]
  );
  context.font = "700 11px Georgia, serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#e7c58b";
  context.fillText(
    `LEVEL ${selectedMapLevel} · ${LEVELS[selectedMapLevel].name.toUpperCase()}`,
    640,
    626,
    560
  );
  context.textAlign = "left";
  context.textBaseline = "top";
  if (menuMessage) {
    drawText(menuMessage, 410, 654, 10, "#ffe6a4", 700);
  }
}

function drawPlaying(elapsed) {
  const selectedNode = railNodes.find((node) => node.id === selectedNodeId);
  const nodesAligned = railNodes[0].column === railNodes[1].column;
  const lessonsComplete = plasterLessonComplete && rhythmLessonComplete;
  const laneTargetsReached =
    currentLevel === 3 ? splitLaneTargetsReached() : nodesAligned;
  const scaffoldStatus = platformSynchronized
    ? lessonsComplete
      ? currentLevel === 2 || currentLevel === 4
        ? "BRIDGE TRANSFER READY"
        : currentLevel === 3
          ? "VAULT TARGETS LOCKED"
          : "ARCH SYNCHRONIZED"
      : currentLevel === 3
        ? "TARGETS REACHED · FOLLOW HINTS"
        : currentLevel === 4
          ? `CADENCE ${cadenceStagesHit.size}/3 · FOLLOW HINTS`
          : "ARCH ALIGNED · FOLLOW HINTS"
    : laneTargetsReached
      ? currentLevel === 3
        ? "PLATFORMS MOVING TO TARGETS"
        : "PLATFORM MOVING"
      : !plasterLessonComplete
        ? "SPREAD & SMOOTH PLASTER"
        : !rhythmLessonComplete
          ? currentLevel === 4
            ? `MATCH CADENCES ${cadenceStagesHit.size}/3`
            : "SLIDE ON THE BEAT"
          : currentLevel === 3
            ? "ROUTE NODES TO TARGETS"
            : currentLevel === 4
              ? `MATCH CADENCES ${cadenceStagesHit.size}/3`
              : "ALIGN OPPOSITE CHARGES";
  const plasterStatus = !plasterToolEnabled
    ? "P TO PICK UP TROWEL"
    : plasterPhase === "spread"
      ? "TROWEL · SPREAD WET PLASTER"
      : "TROWEL · SMOOTH THE SURFACE";
  drawPanel(32, 28, 405, 72, "#d6b179");
  drawText(`LEVEL ${currentLevel}  ·  ${LEVELS[currentLevel].name.toUpperCase()}`, 52, 37, 15, "#fff1d6", 700);
  drawText(`${selectedNode.label.toUpperCase()} NODE SELECTED`, 52, 59, 10, selectedNode.glow, 700);
  drawText(plasterStatus, 52, 77, 10, plasterToolEnabled ? "#fff1d6" : "#c9b99f", 700);
  drawPanel(465, 28, 430, 72, "#d6b179");
  const tempoLabel =
    currentLevel === 4
      ? `NOW ${getCurrentTempoBpm()} → NEXT ${getNextTempoBpm()} BPM · ${getCadenceBeatsRemaining()} BEATS`
      : `${getCurrentTempoBpm()} BPM`;
  drawText(
    `${LEVEL_GUIDE_TITLES[currentLevel]} · ${tempoLabel}`,
    485,
    38,
    9,
    "#e7c58b",
    700
  );
  drawText(guidedHint, 485, 59, 11, "#fff1d6", 700);
  const beatInterval = getMetronomeInterval();
  const beatDistance = Math.min(
    metronomeAccumulator,
    beatInterval - metronomeAccumulator
  );
  const beatPulse = Math.max(0, 1 - beatDistance / (getRhythmWindow() * 1.8));
  context.beginPath();
  context.arc(869, 67, 6 + beatPulse * 3, 0, Math.PI * 2);
  context.fillStyle = `rgba(255, 219, 143, ${0.35 + beatPulse * 0.65})`;
  context.fill();
  context.strokeStyle = "#fff0c4";
  context.lineWidth = 1;
  context.stroke();
  drawPanel(1060, 28, 188, 72, "#d6b179");
  drawText(`WORK TIME  ${elapsed.toFixed(1)}s`, 1080, 39, 13, "#fff1d6", 700);
  drawText(scaffoldStatus, 1080, 64, 9, platformSynchronized ? "#ffe6a4" : "#e7c58b", 700);
  drawPanel(32, 650, 1216, 42, "#d6b179");
  drawText("TAB / TAP NODE  ·  ARROWS/WASD  ·  P TROWEL  ·  DRAG & RELEASE", 52, 663, 11, "#fff1d6", 700);
  drawText(interactionMessage, 730, 663, 11, interactionColor, 700);
}

function drawModal({
  elapsed,
  accent,
  label,
  title,
  description,
  prompt,
  details = [],
  buttons = null
}) {
  context.fillStyle = "rgba(15, 13, 12, 0.56)";
  context.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawPanel(330, 195, 620, 330, accent);
  drawText(label.toUpperCase(), 380, 225, 14, accent, 700);
  drawText(title, 380, 260, 38, "#fff1d6", 700);
  const detailsY = drawWrappedText(description, 380, 319, 16, "#d9c8ad", 520, 21);
  details.forEach((detail, index) => {
    drawText(detail, 380, detailsY + 3 + index * 18, 11, index === 0 ? "#ffe6a4" : "#d9c8ad", 700);
  });
  if (buttons) {
    drawMenuButton(buttons.primary, buttons.primaryLabel, true, accent);
    drawMenuButton(buttons.secondary, buttons.secondaryLabel, false, "#b9a98f");
  }
  context.globalAlpha = 0.8 + (Math.sin(elapsed * 3) + 1) * 0.1;
  drawText(prompt, 380, buttons ? 486 : 445, buttons ? 11 : 13, accent, 700);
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
  "level-select": {
    update(deltaTime) {
      stateElapsed += deltaTime;
    },
    render(elapsed) {
      drawWorkshop(elapsed);
      drawLevelMap(elapsed);
    }
  },
  playing: {
    update(deltaTime) {
      stateElapsed += deltaTime;
      playTime += deltaTime;
      updateLaneHazards();
      updateScaffoldPlatform(deltaTime);
      metronomeAccumulator += deltaTime;
      while (metronomeAccumulator >= getMetronomeInterval()) {
        metronomeAccumulator -= getMetronomeInterval();
        playMetronomeTick();
      }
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
      const bestScore = gameProgress.bestScores[currentLevel] || 0;
      const hasNextLevel = currentLevel < LEVEL_COUNT;
      const details = [
        `SCORE ${formatScore(lastCompletedScore)}  ·  BEST ${formatScore(bestScore)}`,
        lastUnlockedAchievements.length
          ? `NEW BADGES: ${lastUnlockedAchievements.map((id) => ACHIEVEMENTS[id]).join(", ")}`
          : `${gameProgress.achievements.length}/${Object.keys(ACHIEVEMENTS).length} ACHIEVEMENTS EARNED`,
        lastSecretStarCollected
          ? `★ SECRET STAR FOUND · ${gameProgress.stars.length}/${LEVEL_COUNT}`
          : `${gameProgress.stars.length}/${LEVEL_COUNT} SECRET STARS`
      ];
      drawModal({
        elapsed,
        accent: "#86efac",
        label: "Level complete",
        title: LEVELS[currentLevel].name,
        description:
          currentLevel === 2
            ? "Two scaffold platforms now span the nave."
            : currentLevel === 3
              ? "Both vault-lane platforms reached their targets."
              : currentLevel === 4
                ? "The scaffold held through every target cadence."
                : "Opposite charges aligned; the scaffold is in sync.",
        details,
        buttons: {
          primary: TERMINAL_BUTTONS.primary,
          secondary: TERMINAL_BUTTONS.secondary,
          primaryLabel: hasNextLevel
            ? `CONTINUE TO LEVEL ${currentLevel + 1}`
            : `REPLAY LEVEL ${currentLevel}`,
          secondaryLabel: "MAIN MENU"
        },
        prompt: "ENTER / SPACE · CONTINUE   R · RETRY   ESC / M · MENU"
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
        description: failureReason,
        details: ["Your completed levels, best scores, and badges are safe."],
        buttons: {
          primary: TERMINAL_BUTTONS.primary,
          secondary: TERMINAL_BUTTONS.secondary,
          primaryLabel: "RETRY LEVEL",
          secondaryLabel: "MAIN MENU"
        },
        prompt: "ENTER / SPACE / R · RETRY   ESC / M · MENU"
      });
    }
  }
};

const allowedTransitions = {
  title: ["playing", "level-select"],
  "level-select": ["playing", "title"],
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

  if (nextState !== "playing" && (dragState || plasterDrag)) {
    const activePointer = dragState || plasterDrag;
    if (canvas.hasPointerCapture(activePointer.pointerId)) {
      canvas.releasePointerCapture(activePointer.pointerId);
    }
    dragState = null;
    plasterDrag = null;
    canvas.classList.remove("is-dragging");
  }

  if (nextState === "title") {
    document.title = "Fresco Metronome — Main Menu";
  } else if (nextState === "level-select") {
    document.title = "Fresco Metronome — Journey Map";
  }
  currentState = nextState;
  stateElapsed = 0;
  accumulator = 0;
  updateCanvasAccessibilityLabel();
}

function startGame(level = currentLevel) {
  if (!LEVELS[level]) {
    throw new Error(`Unknown level: ${level}`);
  }

  currentLevel = level;
  metronomeBeat = 0;
  cadenceStagesHit = new Set();
  RAIL_ROWS = [...LEVELS[currentLevel].rows];
  document.title = `Fresco Metronome — Level ${currentLevel}: ${LEVELS[currentLevel].name}`;
  updateCanvasAccessibilityLabel();
  initializeAudio();
  playTime = 0;
  onBeatMoves = 0;
  collisionCount = 0;
  lastCompletedScore = 0;
  lastUnlockedAchievements = [];
  lastSecretStarCollected = false;
  failureReason = "";
  railNodes[0].column = 0;
  railNodes[0].row = 0;
  railNodes[1].column = RAIL_COLUMNS.length - 1;
  railNodes[1].row = RAIL_ROWS.length - 1;
  selectedNodeId = "gold";
  platformColumn = currentLevel === 1 ? 1 : railNodes[0].column;
  transferPlatformColumn = currentLevel === 1 ? 1 : railNodes[1].column;
  platformSynchronized = false;
  synchronizationTimer = 0;
  synchronizationChimePlayed = false;
  metronomeAccumulator = getMetronomeInterval() / 2;
  plasterToolEnabled = false;
  plasterPhase = "spread";
  plasterStrokes = [];
  wetPlasterCells = new Set();
  smoothedPlasterCells = new Set();
  plasterLessonComplete = currentLevel >= 2;
  rhythmLessonComplete = currentLevel >= 2 && currentLevel !== 4;
  guidedHint =
    currentLevel === 1
      ? "Easy: press P and drag a few strokes, then smooth."
      : currentLevel === 2
        ? `Tempo quickens to ${LEVELS[currentLevel].tempoBpm} BPM. Align both platforms.`
        : currentLevel === 3
          ? "Dodge the carts; guide both charges to their targets."
          : "Match a move at each target BPM, then align both platforms.";
  setInteractionMessage(
    currentLevel === 1
      ? "Gold + selected"
      : currentLevel === 2
        ? `Tempo changed: ${LEVELS[currentLevel].tempoBpm} BPM`
        : currentLevel === 3
          ? "Carts patrol both lanes. Gold + selected"
          : `Cadence starts at ${getCurrentTempoBpm()} BPM.`
  );
  transitionTo("playing");
}

function advanceAfterVictory() {
  const nextLevel = currentLevel + 1;
  startGame(LEVELS[nextLevel] && nextLevel <= unlockedLevel ? nextLevel : currentLevel);
}

function calculateLevelScore() {
  const speedBonus = Math.max(0, 600 - Math.floor(playTime * 10));
  return Math.max(0, 1000 + onBeatMoves * 100 + speedBonus - collisionCount * 200);
}

function meetsSecretStarObjective(level) {
  if (level === 1) {
    return onBeatMoves >= 1;
  }
  if (level === 2) {
    return onBeatMoves >= 4;
  }
  if (level === 3) {
    return collisionCount === 0;
  }
  return onBeatMoves >= 6 && cadenceStagesHit.size === LEVELS[4].tempoPattern.length;
}

function unlockAchievement(id) {
  if (gameProgress.achievements.includes(id)) {
    return;
  }
  gameProgress.achievements.push(id);
  lastUnlockedAchievements.push(id);
}

function completeCurrentLevel() {
  if (currentState !== "playing") {
    throw new Error(`Cannot complete a level from "${currentState}".`);
  }

  lastCompletedScore = calculateLevelScore();
  lastUnlockedAchievements = [];
  if (!gameProgress.completedLevels.includes(currentLevel)) {
    gameProgress.completedLevels.push(currentLevel);
    gameProgress.completedLevels.sort((first, second) => first - second);
  }
  gameProgress.bestScores[currentLevel] = Math.max(
    gameProgress.bestScores[currentLevel] || 0,
    lastCompletedScore
  );
  unlockAchievement(LEVEL_CLEAR_ACHIEVEMENT[currentLevel]);
  lastSecretStarCollected = false;
  if (
    meetsSecretStarObjective(currentLevel) &&
    !gameProgress.stars.includes(currentLevel)
  ) {
    gameProgress.stars.push(currentLevel);
    gameProgress.stars.sort((first, second) => first - second);
    lastSecretStarCollected = true;
    unlockAchievement(SECRET_STAR_ACHIEVEMENT[currentLevel]);
    if (gameProgress.stars.length === LEVEL_COUNT) {
      unlockAchievement("star-collector");
    }
  }
  if (currentLevel === 3 && collisionCount === 0) {
    unlockAchievement("cart-free");
  }
  if (gameProgress.completedLevels.length === LEVEL_COUNT) {
    unlockAchievement("master-restorer");
  }

  unlockedLevel = Math.min(LEVEL_COUNT, Math.max(unlockedLevel, currentLevel + 1));
  gameProgress.unlockedLevel = unlockedLevel;
  selectedMapLevel = unlockedLevel;
  persistProgress(gameProgress);
  transitionTo("victory");
}

function defaultFailureReason() {
  if (currentLevel === 2) {
    return "The nave bridge lost its connection. Retry and align both scaffold platforms.";
  }
  if (currentLevel === 3) {
    return "A cart disrupted the vault crossing. Retry and guide both charges around the moving carts.";
  }
  if (currentLevel === 4) {
    return "The platforms fell out of cadence. Retry and match a move at each tempo before aligning them.";
  }
  return "The arch slipped out of alignment. Retry, then spread the plaster and match the metronome.";
}

function failCurrentLevel(reason = defaultFailureReason()) {
  if (currentState !== "playing") {
    throw new Error(`Cannot fail a level from "${currentState}".`);
  }
  if (typeof reason !== "string" || !reason.trim()) {
    throw new TypeError("A failure reason must be a non-empty string.");
  }
  failureReason = reason.trim();
  transitionTo("failure");
}

function pauseGame() {
  transitionTo("paused");
}

function resumeGame() {
  transitionTo("playing");
}

function showTitle() {
  menuFocusIndex = 0;
  selectedMapLevel = unlockedLevel;
  menuMessage = "";
  transitionTo("title");
}

function openLevelMap() {
  selectedMapLevel = Math.min(unlockedLevel, Math.max(1, selectedMapLevel));
  menuMessage = "";
  transitionTo("level-select");
}

function startSelectedLevel() {
  if (selectedMapLevel > unlockedLevel) {
    menuMessage = `Complete Level ${selectedMapLevel - 1} to unlock this workshop.`;
    return;
  }
  menuMessage = "";
  startGame(selectedMapLevel);
}

function refreshGuidedHint() {
  if (!plasterLessonComplete) {
    guidedHint =
      plasterPhase === "spread"
        ? `Easy plaster: drag across more of the arch (${wetPlasterCells.size}/${PLASTER_SPREAD_TARGET}).`
        : "Easy smoothing: retrace half of the wet plaster.";
  } else if (!rhythmLessonComplete) {
    guidedHint =
      currentLevel === 4
        ? `Match one on-beat move at each tempo (${cadenceStagesHit.size}/3).`
        : currentLevel === 1
          ? "Easy rhythm: move either node near one metronome tick."
          : "Listen for the tick, then slide a node on the beat.";
  } else {
    guidedHint =
      currentLevel === 3
        ? "Avoid the carts; send both charges to their marked targets."
        : currentLevel === 4
          ? "All cadences matched! Align both charges and platforms."
        : "Align Gold + and Blue − in one column.";
  }
}

function recordNodeMovement(node, playSound = true) {
  if (playSound) {
    playNodeSlide();
  }
  const beatInterval = getMetronomeInterval();
  const distanceToBeat = Math.min(
    metronomeAccumulator,
    beatInterval - metronomeAccumulator
  );

  if (distanceToBeat <= getRhythmWindow()) {
    onBeatMoves += 1;
    if (currentLevel === 4) {
      cadenceStagesHit.add(currentCadenceStage());
      rhythmLessonComplete =
        cadenceStagesHit.size === LEVELS[4].tempoPattern.length;
      guidedHint = rhythmLessonComplete
        ? "All cadences matched! Align both charges and platforms."
        : `On beat at ${getCurrentTempoBpm()} BPM. Cadences matched: ${cadenceStagesHit.size}/3.`;
      setInteractionMessage(
        `On beat · ${getCurrentTempoBpm()} BPM · ${cadenceStagesHit.size}/3`,
        node.glow
      );
      return;
    }

    rhythmLessonComplete = true;
    guidedHint = currentLevel === 3
      ? "Good rhythm! Dodge carts on the way to your target."
      : plasterLessonComplete
        ? "Good rhythm! Align both charges in one column."
        : "Good rhythm! Next, spread and smooth the plaster.";
    setInteractionMessage(`On the beat! ${node.label} moved.`, node.glow);
  } else {
    refreshGuidedHint();
    setInteractionMessage("Off beat — wait for a tick, then slide.", "#ffe6a4");
  }
}

function moveSelectedNode(columnDelta, rowDelta) {
  const node = railNodes.find((candidate) => candidate.id === selectedNodeId);
  const column = node.column + columnDelta;
  const row = node.row + rowDelta;

  if (
    column < 0 ||
    column >= RAIL_COLUMNS.length ||
    row < 0 ||
    row >= RAIL_ROWS.length
  ) {
    setInteractionMessage("End of rail — choose another direction.", "#ffd982");
    playWarningCrackle();
    return;
  }

  const occupied = isJunctionOccupied(node.id, column, row);
  if (occupied) {
    setInteractionMessage("Junction occupied — choose another rail.", "#ff9c87");
    playWarningCrackle();
    return;
  }

  node.column = column;
  node.row = row;
  recordNodeMovement(node);
}

function cycleSelectedNode(reverse) {
  const selectedIndex = railNodes.findIndex((node) => node.id === selectedNodeId);
  const offset = reverse ? -1 : 1;
  const nextIndex = (selectedIndex + offset + railNodes.length) % railNodes.length;
  selectedNodeId = railNodes[nextIndex].id;
  setInteractionMessage(`${railNodes[nextIndex].label} selected.`, railNodes[nextIndex].glow);
}

function canvasPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / bounds.width) * GAME_WIDTH,
    y: ((event.clientY - bounds.top) / bounds.height) * GAME_HEIGHT
  };
}

function pointInsideButton(point, button) {
  return (
    point.x >= button.x &&
    point.x <= button.x + button.width &&
    point.y >= button.y &&
    point.y <= button.y + button.height
  );
}

function togglePlasterTool() {
  plasterToolEnabled = !plasterToolEnabled;
  if (plasterToolEnabled) {
    const action = plasterPhase === "spread" ? "spread wet plaster" : "smooth wet plaster";
    guidedHint =
      plasterPhase === "spread"
        ? "Drag broad, steady strokes across the arch."
        : "Retrace the wet areas with a steady smoothing pass.";
    setInteractionMessage(`Trowel ready · drag over the dome to ${action}.`, "#fff0c4");
  } else {
    refreshGuidedHint();
    setInteractionMessage("Trowel put away.", "#d9c8ad");
  }
}

function beginPlasterStroke(event, point) {
  plasterDrag = { pointerId: event.pointerId, lastPoint: point };
  plasterStrokes.push({ phase: plasterPhase, points: [point] });
  recordPlasterPoint(point);
  canvas.setPointerCapture(event.pointerId);
}

function continuePlasterStroke(event) {
  const point = canvasPoint(event);
  if (!isInsideDome(point)) {
    setInteractionMessage("Keep the trowel on the dome surface.", "#ffbd9f");
    return;
  }

  addPlasterSegment(plasterDrag.lastPoint, point);
  plasterDrag.lastPoint = point;
}

function finishPlasterStroke() {
  plasterDrag = null;
  if (plasterPhase === "spread") {
    if (wetPlasterCells.size >= PLASTER_SPREAD_TARGET) {
      plasterPhase = "smooth";
      guidedHint = "Wet plaster ready · retrace it with a steady pass.";
      setInteractionMessage("Wet plaster spread · make a smoothing pass.", "#fff0c4");
    } else {
      guidedHint = "Spread broad strokes across more of the arch.";
      setInteractionMessage(
        `Spread plaster across more of the dome (${wetPlasterCells.size}/${PLASTER_SPREAD_TARGET}).`,
        "#fff0c4"
      );
    }
    return;
  }

  const requiredCells = Math.ceil(wetPlasterCells.size * PLASTER_SMOOTH_RATIO);
  if (smoothedPlasterCells.size >= requiredCells) {
    plasterStrokes = [];
    wetPlasterCells = new Set();
    smoothedPlasterCells = new Set();
    plasterPhase = "spread";
    plasterLessonComplete = true;
    refreshGuidedHint();
    setInteractionMessage("Plaster smoothed and reset · spread a fresh layer.", "#ffe6a4");
  } else {
    guidedHint = "Retrace the wet patches to smooth the whole layer.";
    setInteractionMessage(
      `Smooth the wet areas (${smoothedPlasterCells.size}/${requiredCells}).`,
      "#fff0c4"
    );
  }
}

function updateDragPosition(event) {
  const node = railNodes.find((candidate) => candidate.id === dragState.nodeId);
  const projection = findRailProjection(canvasPoint(event), node.id);
  if (projection.distance > 34) {
    dragState.onRail = false;
    setInteractionMessage("Keep the node on a rail to move it.", "#ffbd9f");
    return;
  }

  if (Math.hypot(projection.x - dragState.x, projection.y - dragState.y) > 4) {
    playNodeSlide();
  }
  dragState.onRail = true;
  dragState.x = projection.x;
  dragState.y = projection.y;
  dragState.target = nearestJunction(projection, node.id);
  const occupied = isJunctionOccupied(
    node.id,
    dragState.target.column,
    dragState.target.row
  );
  if (occupied) {
    setInteractionMessage("Junction occupied — release elsewhere.", "#ff9c87");
  } else {
    setInteractionMessage(`${node.label} · release to snap.`, node.glow);
  }
}

function handlePointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  const point = canvasPoint(event);
  if (currentState === "title") {
    event.preventDefault();
    canvas.focus();
    if (pointInsideButton(point, MAIN_MENU_BUTTONS.continue)) {
      menuFocusIndex = 0;
      startGame(unlockedLevel);
    } else if (pointInsideButton(point, MAIN_MENU_BUTTONS.map)) {
      menuFocusIndex = 1;
      openLevelMap();
    }
    return;
  }
  if (currentState === "level-select") {
    event.preventDefault();
    canvas.focus();
    if (pointInsideButton(point, LEVEL_MAP_BUTTONS.back)) {
      showTitle();
      return;
    }
    if (pointInsideButton(point, LEVEL_MAP_BUTTONS.start)) {
      startSelectedLevel();
      return;
    }
    for (let index = 0; index < LEVEL_MAP_POINTS.length; index += 1) {
      const level = index + 1;
      const mapPoint = LEVEL_MAP_POINTS[index];
      if (Math.hypot(point.x - mapPoint.x, point.y - mapPoint.y) > 82) {
        continue;
      }
      if (level <= unlockedLevel) {
        selectedMapLevel = level;
        menuMessage = `Selected Level ${level}: ${LEVELS[level].name}.`;
        updateCanvasAccessibilityLabel();
      } else {
        menuMessage = `Complete Level ${level - 1} to unlock this workshop.`;
        updateCanvasAccessibilityLabel();
      }
      return;
    }
    return;
  }
  if (currentState === "victory" || currentState === "failure") {
    event.preventDefault();
    canvas.focus();
    if (pointInsideButton(point, TERMINAL_BUTTONS.primary)) {
      if (currentState === "victory") {
        advanceAfterVictory();
      } else {
        startGame(currentLevel);
      }
    } else if (pointInsideButton(point, TERMINAL_BUTTONS.secondary)) {
      showTitle();
    }
    return;
  }
  if (currentState !== "playing") {
    return;
  }

  if (plasterToolEnabled && isInsideDome(point)) {
    event.preventDefault();
    initializeAudio();
    beginPlasterStroke(event, point);
    canvas.classList.add("is-dragging");
    canvas.focus();
    return;
  }
  if (plasterToolEnabled) {
    setInteractionMessage("Trowel can only be used on the dome.", "#ffbd9f");
  }

  const hit = railNodes.find((node) => {
    const position = nodePosition(node);
    return Math.hypot(point.x - position.x, point.y - position.y) <= 32;
  });
  if (!hit) {
    return;
  }

  event.preventDefault();
  initializeAudio();
  selectedNodeId = hit.id;
  const position = nodePosition(hit);
  dragState = {
    nodeId: hit.id,
    pointerId: event.pointerId,
    x: position.x,
    y: position.y,
    onRail: true,
    target: { column: hit.column, row: hit.row, ...position }
  };
  canvas.classList.add("is-dragging");
  canvas.focus();
  canvas.setPointerCapture(event.pointerId);
  setInteractionMessage(`${hit.label} selected · drag along a rail.`, hit.glow);
}

function handlePointerMove(event) {
  if (currentState === "playing" && plasterDrag?.pointerId === event.pointerId) {
    event.preventDefault();
    continuePlasterStroke(event);
    return;
  }
  if (currentState === "playing" && dragState?.pointerId === event.pointerId) {
    event.preventDefault();
    updateDragPosition(event);
  }
}

function handlePointerUp(event) {
  if (plasterDrag?.pointerId === event.pointerId) {
    if (isInsideDome(canvasPoint(event))) {
      continuePlasterStroke(event);
    }
    finishPlasterStroke();
    canvas.classList.remove("is-dragging");
    return;
  }
  if (!dragState || dragState.pointerId !== event.pointerId) {
    return;
  }

  updateDragPosition(event);
  const drag = dragState;
  const node = railNodes.find((candidate) => candidate.id === drag.nodeId);
  if (!drag.onRail) {
    setInteractionMessage("Move canceled — stay on a rail.", "#ffbd9f");
    playWarningCrackle();
  } else {
    const occupied = isJunctionOccupied(
      node.id,
      drag.target.column,
      drag.target.row
    );
    if (occupied) {
      setInteractionMessage("Junction occupied — node returned to its rail.", "#ff9c87");
    } else {
      const moved =
        node.column !== drag.target.column || node.row !== drag.target.row;
      node.column = drag.target.column;
      node.row = drag.target.row;
      if (moved) {
        recordNodeMovement(node, false);
      } else {
        setInteractionMessage(`${node.label} remains at this junction.`, node.glow);
      }
    }
    if (occupied) {
      playWarningCrackle();
    }
  }

  dragState = null;
  canvas.classList.remove("is-dragging");
}

function handlePointerCancel(event) {
  if (plasterDrag?.pointerId === event.pointerId) {
    plasterDrag = null;
    canvas.classList.remove("is-dragging");
    setInteractionMessage("Plaster stroke canceled.", "#ffbd9f");
    return;
  }
  if (dragState?.pointerId === event.pointerId) {
    dragState = null;
    canvas.classList.remove("is-dragging");
    setInteractionMessage("Move canceled.", "#ffbd9f");
  }
}

function handleKeyDown(event) {
  const key = event.key.toLowerCase();
  const activationKey = key === "enter" || key === " ";
  const movement = {
    arrowleft: [-1, 0],
    a: [-1, 0],
    arrowright: [1, 0],
    d: [1, 0],
    arrowup: [0, -1],
    w: [0, -1],
    arrowdown: [0, 1],
    s: [0, 1]
  }[key];

  if (
    activationKey ||
    key === "escape" ||
    key === "r" ||
    ((currentState === "victory" || currentState === "failure") && key === "m") ||
    (currentState === "title" && (movement || key === "tab" || key === "m")) ||
    (currentState === "level-select" && (movement || key === "tab")) ||
    (currentState === "playing" && key === "p") ||
    (currentState === "playing" && (movement || key === "tab"))
  ) {
    event.preventDefault();
  }
  if (event.repeat && !movement) {
    return;
  }

  if (currentState === "title" && activationKey) {
    if (menuFocusIndex === 0) {
      startGame(unlockedLevel);
    } else {
      openLevelMap();
    }
  } else if (
    currentState === "title" &&
    (key === "tab" || movement || key === "m")
  ) {
    if (key === "m") {
      openLevelMap();
    } else {
      menuFocusIndex = menuFocusIndex === 0 ? 1 : 0;
      updateCanvasAccessibilityLabel();
    }
  } else if (currentState === "level-select" && key === "escape") {
    showTitle();
  } else if (
    currentState === "level-select" &&
    (movement || key === "tab")
  ) {
    const stepBackward =
      key === "arrowleft" ||
      key === "arrowup" ||
      key === "a" ||
      key === "w" ||
      (key === "tab" && event.shiftKey);
    const nextLevel = selectedMapLevel + (stepBackward ? -1 : 1);
    if (nextLevel >= 1 && nextLevel <= unlockedLevel) {
      selectedMapLevel = nextLevel;
      menuMessage = `Selected Level ${nextLevel}: ${LEVELS[nextLevel].name}.`;
      updateCanvasAccessibilityLabel();
    }
  } else if (currentState === "level-select" && activationKey) {
    startSelectedLevel();
  } else if (currentState === "playing") {
    if (key === "escape") {
      pauseGame();
    } else if (key === "tab") {
      cycleSelectedNode(event.shiftKey);
    } else if (movement) {
      moveSelectedNode(movement[0], movement[1]);
    } else if (key === "p") {
      togglePlasterTool();
    }
  } else if (currentState === "paused") {
    if (activationKey || key === "escape") {
      resumeGame();
    } else if (key === "r") {
      showTitle();
    }
  } else if (currentState === "victory") {
    if (activationKey) {
      advanceAfterVictory();
    } else if (key === "r") {
      startGame(currentLevel);
    } else if (key === "escape" || key === "m") {
      showTitle();
    }
  } else if (currentState === "failure") {
    if (activationKey || key === "r") {
      startGame(currentLevel);
    } else if (key === "escape" || key === "m") {
      showTitle();
    }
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
  get level() {
    return currentLevel;
  },
  get unlockedLevel() {
    return unlockedLevel;
  },
  get progress() {
    return {
      unlockedLevel: gameProgress.unlockedLevel,
      completedLevels: [...gameProgress.completedLevels],
      bestScores: { ...gameProgress.bestScores },
      achievements: [...gameProgress.achievements],
      stars: [...gameProgress.stars],
      constellationRewardUnlocked: gameProgress.stars.length === LEVEL_COUNT
    };
  },
  start: startGame,
  pause: pauseGame,
  resume: resumeGame,
  victory() {
    completeCurrentLevel();
  },
  failure(reason) {
    failCurrentLevel(reason);
  },
  returnToTitle: showTitle
});

window.addEventListener("keydown", handleKeyDown);
canvas.addEventListener("pointerdown", handlePointerDown);
canvas.addEventListener("pointermove", handlePointerMove);
canvas.addEventListener("pointerup", handlePointerUp);
canvas.addEventListener("pointercancel", handlePointerCancel);
const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);
updateCanvasAccessibilityLabel();
resizeCanvas();
window.requestAnimationFrame(frame);
