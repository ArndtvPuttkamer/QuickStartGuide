const COLS = 10;
const ROWS = 20;
const BLOCK = 30;
const LINE_SCORES = [0, 40, 100, 300, 1200];
const INITIAL_DROP_INTERVAL = 1000;
const MIN_DROP_INTERVAL = 120;
const DROP_SPEED_INCREMENT = 70;
const PREVIEW_GRID_SIZE = 4;

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
ctx.scale(BLOCK, BLOCK);

const previewCanvas = document.getElementById("preview");
const ptx = previewCanvas.getContext("2d");
ptx.scale(BLOCK, BLOCK);

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");
const speedEl = document.getElementById("speed");
const overlay = document.getElementById("overlay");
const overlayText = document.getElementById("overlay-text");
const overlayBtn = document.getElementById("overlay-btn");
const startBtn = document.getElementById("start-btn");
const pauseBtn = document.getElementById("pause-btn");

const COLORS = {
  T: "#8e7dff",
  O: "#f7d046",
  L: "#f4a261",
  J: "#4cc9f0",
  I: "#30e0a1",
  S: "#9ef01a",
  Z: "#ef476f"
};

const SHAPES = {
  T: [
    [0, 0, 0],
    [1, 1, 1],
    [0, 1, 0]
  ],
  O: [
    [1, 1],
    [1, 1]
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0]
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0]
  ],
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0]
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0]
  ]
};

let board = createMatrix(COLS, ROWS);
let piece = null;
let nextPiece = randomPiece();
let dropCounter = 0;
let dropInterval = INITIAL_DROP_INTERVAL;
let lastTime = 0;
let running = false;
let paused = false;
let score = 0;
let lines = 0;
let level = 1;

function createMatrix(w, h) {
  return Array.from({ length: h }, () => Array(w).fill(0));
}

function randomPiece() {
  const types = Object.keys(SHAPES);
  const type = types[Math.floor(Math.random() * types.length)];
  return {
    matrix: SHAPES[type].map(row => [...row]),
    pos: { x: Math.floor(COLS / 2) - 1, y: 0 },
    type
  };
}

function rotate(matrix, dir = 1) {
  const size = matrix.length;
  let result = matrix;
  // Rotate clockwise 90° once if dir > 0, three times if dir < 0 (equivalent to counter-clockwise)
  const rotations = dir > 0 ? 1 : 3;
  for (let i = 0; i < rotations; i++) {
    const temp = createMatrix(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        temp[x][size - 1 - y] = result[y][x];
      }
    }
    result = temp;
  }
  return result;
}

function collide(boardState, p) {
  for (let y = 0; y < p.matrix.length; y++) {
    for (let x = 0; x < p.matrix[y].length; x++) {
      if (p.matrix[y][x] !== 0) {
        const bx = x + p.pos.x;
        const by = y + p.pos.y;
        if (bx < 0 || bx >= COLS || by >= ROWS || (by >= 0 && boardState[by][bx] !== 0)) {
          return true;
        }
      }
    }
  }
  return false;
}

function merge(boardState, p) {
  for (let y = 0; y < p.matrix.length; y++) {
    for (let x = 0; x < p.matrix[y].length; x++) {
      if (p.matrix[y][x] !== 0) {
        const bx = x + p.pos.x;
        const by = y + p.pos.y;
        if (by >= 0) {
          boardState[by][bx] = p.type;
        }
      }
    }
  }
}

function sweep() {
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (board[y].every(cell => cell !== 0)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(0));
      cleared++;
      y++;
    }
  }
  if (cleared > 0) {
    lines += cleared;
    score += LINE_SCORES[cleared] * level;
    level = 1 + Math.floor(lines / 10);
    dropInterval = Math.max(MIN_DROP_INTERVAL, INITIAL_DROP_INTERVAL - (level - 1) * DROP_SPEED_INCREMENT);
    updateScore();
  }
}

function drawCell(x, y, color, targetCtx) {
  const ctxTarget = targetCtx || ctx;
  ctxTarget.fillStyle = color;
  ctxTarget.fillRect(x, y, 1, 1);
  ctxTarget.fillStyle = "rgba(0,0,0,0.18)";
  ctxTarget.fillRect(x, y + 0.65, 1, 0.35);
  ctxTarget.fillStyle = "rgba(255,255,255,0.1)";
  ctxTarget.fillRect(x, y, 1, 0.35);
}

function draw() {
  ctx.fillStyle = "#0d1427";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x]) {
        drawCell(x, y, COLORS[board[y][x]]);
      } else {
        ctx.strokeStyle = "rgba(255,255,255,0.04)";
        ctx.strokeRect(x, y, 1, 1);
      }
    }
  }

  if (piece) {
    piece.matrix.forEach((row, y) => {
      row.forEach((value, x) => {
        if (value !== 0) {
          drawCell(x + piece.pos.x, y + piece.pos.y, COLORS[piece.type]);
        }
      });
    });
  }
}

function drawPreview() {
  ptx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  if (!nextPiece) return;
  const matrix = nextPiece.matrix;
  const offsetX = Math.floor((PREVIEW_GRID_SIZE - matrix[0].length) / 2);
  const offsetY = Math.floor((PREVIEW_GRID_SIZE - matrix.length) / 2);
  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) {
        drawCell(x + offsetX, y + offsetY, COLORS[nextPiece.type], ptx);
      }
    });
  });
}

function playerDrop() {
  piece.pos.y++;
  if (collide(board, piece)) {
    piece.pos.y--;
    merge(board, piece);
    sweep();
    spawnPiece();
  }
  dropCounter = 0;
}

function hardDrop() {
  while (!collide(board, piece)) {
    piece.pos.y++;
  }
  piece.pos.y--;
  merge(board, piece);
  sweep();
  spawnPiece();
  dropCounter = 0;
}

function move(offset) {
  piece.pos.x += offset;
  if (collide(board, piece)) {
    piece.pos.x -= offset;
  }
}

function rotatePiece(dir) {
  const rotated = rotate(piece.matrix, dir);
  const oldMatrix = piece.matrix;
  piece.matrix = rotated;
  let offset = 0;
  while (collide(board, piece)) {
    offset = offset === 0 ? (dir > 0 ? 1 : -1) : -(offset + (offset > 0 ? 1 : -1));
    piece.pos.x += offset;
    if (Math.abs(offset) > piece.matrix[0].length) {
      piece.matrix = oldMatrix;
      piece.pos.x -= offset;
      return;
    }
  }
}

function spawnPiece() {
  piece = nextPiece;
  nextPiece = randomPiece();
  piece.pos.y = 0;
  piece.pos.x = Math.floor(COLS / 2) - Math.ceil(piece.matrix[0].length / 2);
  drawPreview();
  if (collide(board, piece)) {
    gameOver();
  }
}

function update(time = 0) {
  if (!running || paused) return;
  const delta = time - lastTime;
  lastTime = time;
  dropCounter += delta;
  if (dropCounter > dropInterval) {
    playerDrop();
  }
  draw();
  requestAnimationFrame(update);
}

function updateScore() {
  scoreEl.textContent = score;
  levelEl.textContent = level;
  linesEl.textContent = lines;
  const speedMultiplier = (INITIAL_DROP_INTERVAL / dropInterval).toFixed(1);
  speedEl.textContent = `${speedMultiplier}x`;
}

function resetGame() {
  board = createMatrix(COLS, ROWS);
  score = 0;
  lines = 0;
  level = 1;
  dropInterval = INITIAL_DROP_INTERVAL;
  dropCounter = 0;
  lastTime = 0;
  running = true;
  paused = false;
  overlay.classList.add("hidden");
  overlayText.textContent = "Game Over";
  piece = null;
  nextPiece = randomPiece();
  updateScore();
  spawnPiece();
  requestAnimationFrame(update);
}

function gameOver() {
  running = false;
  overlayText.textContent = "Game Over";
  overlay.classList.remove("hidden");
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  if (!paused) {
    overlay.classList.add("hidden");
    requestAnimationFrame(update);
  } else {
    overlayText.textContent = "Paused";
    overlay.classList.remove("hidden");
  }
}

document.addEventListener("keydown", event => {
  if (!piece && event.code === "Enter") {
    event.preventDefault();
    resetGame();
  }
  switch (event.code) {
    case "ArrowLeft":
      event.preventDefault();
      if (running && !paused) move(-1);
      break;
    case "ArrowRight":
      event.preventDefault();
      if (running && !paused) move(1);
      break;
    case "ArrowDown":
      event.preventDefault();
      if (running && !paused) playerDrop();
      break;
    case "ArrowUp":
    case "KeyX":
      event.preventDefault();
      if (running && !paused) rotatePiece(1);
      break;
    case "Space":
      event.preventDefault();
      if (running && !paused) hardDrop();
      break;
    case "KeyP":
      event.preventDefault();
      togglePause();
      break;
    default:
      break;
  }
});

document.querySelectorAll(".pad").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!running || paused) return;
    const action = btn.dataset.action;
    if (action === "left") move(-1);
    if (action === "right") move(1);
    if (action === "rotate") rotatePiece(1);
    if (action === "down") playerDrop();
    if (action === "hard-drop") hardDrop();
  });
});

startBtn.addEventListener("click", () => resetGame());
overlayBtn.addEventListener("click", () => resetGame());
pauseBtn.addEventListener("click", () => togglePause());

// Start with an idle overlay and preview so the page looks alive.
draw();
drawPreview();
overlayText.textContent = "Press Start to play";
overlay.classList.remove("hidden");
