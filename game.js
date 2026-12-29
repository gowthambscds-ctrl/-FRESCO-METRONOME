const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");

const game = {
  width: 1280,
  height: 720,
  background: "#111827",
  lastFrameTime: 0
};

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(
    canvas.width / game.width,
    0,
    0,
    canvas.height / game.height,
    0,
    0
  );
}

function update(deltaTime) {
  // Add game state updates here. deltaTime is measured in seconds.
}

function render() {
  context.fillStyle = game.background;
  context.fillRect(0, 0, game.width, game.height);
}

function frame(timestamp) {
  const deltaTime = game.lastFrameTime
    ? Math.min((timestamp - game.lastFrameTime) / 1000, 0.1)
    : 0;

  game.lastFrameTime = timestamp;
  update(deltaTime);
  render();
  window.requestAnimationFrame(frame);
}

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
window.requestAnimationFrame(frame);
