// ============================================
//  3D Tic Tac Toe — Main Entry
//  Three.js + GSAP  |  ES Modules via CDN
// ============================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';

// ──────────────────────────────────────
//  Constants
// ──────────────────────────────────────
const COLOR_X = new THREE.Color(0x00e5ff);
const COLOR_O = new THREE.Color(0xff4081);
const COLOR_BOARD = new THREE.Color(0x1a1a2e);
const COLOR_GRID = new THREE.Color(0x3a3a5c);
const COLOR_HIGHLIGHT = new THREE.Color(0xffffff);
const CELL_SIZE = 2;
const GAP = 0.2;
const BOARD_Y = 0;
const WINNING_LINES = [
  [0,1,2],[3,4,5],[6,7,8],  // rows
  [0,3,6],[1,4,7],[2,5,8],  // cols
  [0,4,8],[2,4,6]            // diagonals
];

// ──────────────────────────────────────
//  State
// ──────────────────────────────────────
let board = Array(9).fill(null);     // 'X' | 'O' | null
let currentPlayer = 'X';
let gameOver = false;
let scores = { X: 0, O: 0, draw: 0 };
const cellMeshes = [];               // interactive cell planes
const pieceMeshes = [];              // placed X/O 3D objects
let winLine = null;                  // highlight mesh for winning line

// ──────────────────────────────────────
//  DOM refs
// ──────────────────────────────────────
const canvas = document.getElementById('game-canvas');
const currentPlayerEl = document.getElementById('current-player');
const turnIndicator = document.getElementById('turn-indicator');
const gameStatus = document.getElementById('game-status');
const restartBtn = document.getElementById('restart-btn');
const scoreXEl = document.querySelector('#score-x .score-value');
const scoreOEl = document.querySelector('#score-o .score-value');
const scoreDrawEl = document.querySelector('#score-draw .score-value');

// ──────────────────────────────────────
//  Three.js Setup
// ──────────────────────────────────────
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0a1a);
scene.fog = new THREE.FogExp2(0x0a0a1a, 0.025);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 10, 12);
camera.lookAt(0, 0, 0);

// ──────────────────────────────────────
//  Orbit Controls
// ──────────────────────────────────────
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 8;
controls.maxDistance = 25;
controls.maxPolarAngle = Math.PI / 2.1;
controls.target.set(0, 0, 0);

// ──────────────────────────────────────
//  Post-Processing (Bloom)
// ──────────────────────────────────────
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.6,   // strength
  0.4,   // radius
  0.85   // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ──────────────────────────────────────
//  Lighting
// ──────────────────────────────────────
const ambientLight = new THREE.AmbientLight(0x404060, 1.5);
scene.add(ambientLight);

const mainLight = new THREE.DirectionalLight(0xffffff, 2);
mainLight.position.set(5, 10, 7);
mainLight.castShadow = false;
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0x8888ff, 0.6);
fillLight.position.set(-5, 5, -5);
scene.add(fillLight);

const pointLightX = new THREE.PointLight(COLOR_X.getHex(), 0, 20);
pointLightX.position.set(-4, 3, -4);
scene.add(pointLightX);

const pointLightO = new THREE.PointLight(COLOR_O.getHex(), 0, 20);
pointLightO.position.set(4, 3, 4);
scene.add(pointLightO);

// ──────────────────────────────────────
//  Environment (starfield)
// ──────────────────────────────────────
function createStarfield() {
  const count = 1500;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 80;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 80;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 80;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.08,
    transparent: true,
    opacity: 0.6,
    sizeAttenuation: true,
  });
  const stars = new THREE.Points(geo, mat);
  scene.add(stars);
  return stars;
}
const stars = createStarfield();

// ──────────────────────────────────────
//  Build Board
// ──────────────────────────────────────
const boardGroup = new THREE.Group();
scene.add(boardGroup);

function createBoard() {
  // Base platform
  const baseGeo = new THREE.BoxGeometry(
    CELL_SIZE * 3 + GAP * 4,
    0.15,
    CELL_SIZE * 3 + GAP * 4
  );
  const baseMat = new THREE.MeshStandardMaterial({
    color: COLOR_BOARD,
    metalness: 0.7,
    roughness: 0.3,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = BOARD_Y - 0.1;
  boardGroup.add(base);

  // Grid lines
  const gridMat = new THREE.MeshStandardMaterial({
    color: COLOR_GRID,
    metalness: 0.9,
    roughness: 0.15,
    emissive: COLOR_GRID,
    emissiveIntensity: 0.15,
  });

  const totalSize = CELL_SIZE * 3 + GAP * 2;
  const halfSize = totalSize / 2;

  for (let i = 1; i <= 2; i++) {
    const pos = -halfSize + i * (CELL_SIZE + GAP) - GAP / 2;

    // vertical line
    const vGeo = new THREE.BoxGeometry(GAP * 0.6, 0.2, totalSize);
    const vLine = new THREE.Mesh(vGeo, gridMat);
    vLine.position.set(pos, BOARD_Y, 0);
    boardGroup.add(vLine);

    // horizontal line
    const hGeo = new THREE.BoxGeometry(totalSize, 0.2, GAP * 0.6);
    const hLine = new THREE.Mesh(hGeo, gridMat);
    hLine.position.set(0, BOARD_Y, pos);
    boardGroup.add(hLine);
  }

  // Invisible cell planes for raycasting
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * (CELL_SIZE + GAP);
      const z = (row - 1) * (CELL_SIZE + GAP);
      const cellGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.9, CELL_SIZE * 0.9);
      const cellMat = new THREE.MeshStandardMaterial({
        color: 0x1a1a2e,
        transparent: true,
        opacity: 0.0,
        metalness: 0.5,
        roughness: 0.5,
      });
      const cell = new THREE.Mesh(cellGeo, cellMat);
      cell.rotation.x = -Math.PI / 2;
      cell.position.set(x, BOARD_Y + 0.08, z);
      cell.userData.index = row * 3 + col;
      cell.userData.isCell = true;
      boardGroup.add(cell);
      cellMeshes.push(cell);
    }
  }
}
createBoard();

// Animate board entrance
boardGroup.position.y = -3;
boardGroup.scale.set(0.01, 0.01, 0.01);
gsap.to(boardGroup.position, {
  y: 0, duration: 1.2, ease: 'elastic.out(1, 0.6)', delay: 0.2
});
gsap.to(boardGroup.scale, {
  x: 1, y: 1, z: 1, duration: 1.0, ease: 'back.out(1.7)', delay: 0.2
});

// ──────────────────────────────────────
//  Create Game Pieces (X and O)
// ──────────────────────────────────────
function createXPiece() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: COLOR_X,
    metalness: 0.8,
    roughness: 0.15,
    emissive: COLOR_X,
    emissiveIntensity: 0.5,
  });

  const barGeo = new THREE.BoxGeometry(0.2, 0.35, 1.5);

  const bar1 = new THREE.Mesh(barGeo, mat);
  bar1.rotation.y = Math.PI / 4;
  group.add(bar1);

  const bar2 = new THREE.Mesh(barGeo, mat);
  bar2.rotation.y = -Math.PI / 4;
  group.add(bar2);

  return group;
}

function createOPiece() {
  const mat = new THREE.MeshStandardMaterial({
    color: COLOR_O,
    metalness: 0.8,
    roughness: 0.15,
    emissive: COLOR_O,
    emissiveIntensity: 0.5,
  });

  const torusGeo = new THREE.TorusGeometry(0.55, 0.12, 24, 48);
  const torus = new THREE.Mesh(torusGeo, mat);
  torus.rotation.x = -Math.PI / 2;
  return torus;
}

function placePiece(index, player) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  const x = (col - 1) * (CELL_SIZE + GAP);
  const z = (row - 1) * (CELL_SIZE + GAP);

  const piece = player === 'X' ? createXPiece() : createOPiece();
  piece.position.set(x, BOARD_Y + 3, z);
  piece.scale.set(0, 0, 0);
  boardGroup.add(piece);
  pieceMeshes.push(piece);

  // Drop animation
  gsap.to(piece.position, {
    y: BOARD_Y + 0.25,
    duration: 0.6,
    ease: 'bounce.out',
  });

  // Scale in
  gsap.to(piece.scale, {
    x: 1, y: 1, z: 1,
    duration: 0.5,
    ease: 'back.out(2)',
  });

  // Spin in
  gsap.from(piece.rotation, {
    y: Math.PI * 2,
    duration: 0.7,
    ease: 'power2.out',
  });

  // Flash the corresponding point light
  const light = player === 'X' ? pointLightX : pointLightO;
  gsap.fromTo(light, { intensity: 3 }, {
    intensity: 0,
    duration: 0.8,
    ease: 'power2.out',
  });
}

// ──────────────────────────────────────
//  Win Line Glow
// ──────────────────────────────────────
function showWinLine(indices, player) {
  const positions = indices.map(i => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    return new THREE.Vector3(
      (col - 1) * (CELL_SIZE + GAP),
      BOARD_Y + 0.3,
      (row - 1) * (CELL_SIZE + GAP)
    );
  });

  const start = positions[0];
  const end = positions[2];
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length() + 1;
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

  const color = player === 'X' ? COLOR_X : COLOR_O;
  const geo = new THREE.CylinderGeometry(0.06, 0.06, length, 16);
  geo.rotateZ(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2,
    metalness: 1,
    roughness: 0,
    transparent: true,
    opacity: 0,
  });

  winLine = new THREE.Mesh(geo, mat);
  winLine.position.copy(mid);
  winLine.position.y = BOARD_Y + 0.4;

  // orient line
  const angle = Math.atan2(dir.z, dir.x);
  winLine.rotation.y = -angle;

  boardGroup.add(winLine);

  gsap.to(mat, {
    opacity: 0.9,
    duration: 0.5,
    ease: 'power2.out',
  });

  gsap.to(winLine.scale, {
    x: 1, y: 1.5, z: 1.5,
    duration: 0.8,
    ease: 'elastic.out(1, 0.5)',
  });

  // Pulse winning pieces
  indices.forEach((idx, i) => {
    const piece = findPieceAtIndex(idx);
    if (piece) {
      gsap.to(piece.position, {
        y: BOARD_Y + 0.6,
        duration: 0.6,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        delay: i * 0.1,
      });
    }
  });
}

function findPieceAtIndex(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  const tx = (col - 1) * (CELL_SIZE + GAP);
  const tz = (row - 1) * (CELL_SIZE + GAP);

  return pieceMeshes.find(p => {
    return Math.abs(p.position.x - tx) < 0.1 && Math.abs(p.position.z - tz) < 0.1;
  });
}

// ──────────────────────────────────────
//  Game Logic
// ──────────────────────────────────────
function checkWin() {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return null;
}

function checkDraw() {
  return board.every(cell => cell !== null);
}

function makeMove(index) {
  if (board[index] || gameOver) return;

  board[index] = currentPlayer;
  placePiece(index, currentPlayer);

  // Hide cell highlight
  cellMeshes[index].material.opacity = 0;

  const result = checkWin();
  if (result) {
    gameOver = true;
    scores[result.winner]++;
    updateScoreUI();
    showWinLine(result.line, result.winner);
    showStatus(`${result.winner} Wins!`, result.winner);
    return;
  }

  if (checkDraw()) {
    gameOver = true;
    scores.draw++;
    updateScoreUI();
    showStatus("It's a Draw!", 'draw');
    return;
  }

  currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
  updateTurnUI();
}

function resetGame() {
  // Kill all GSAP tweens on pieces
  pieceMeshes.forEach(p => {
    gsap.killTweensOf(p.position);
    gsap.killTweensOf(p.rotation);
    gsap.killTweensOf(p.scale);
  });

  // Animate pieces out
  pieceMeshes.forEach((piece, i) => {
    gsap.to(piece.scale, {
      x: 0, y: 0, z: 0,
      duration: 0.3,
      delay: i * 0.05,
      ease: 'back.in(2)',
      onComplete: () => boardGroup.remove(piece),
    });
  });

  // Remove win line
  if (winLine) {
    gsap.to(winLine.material, {
      opacity: 0,
      duration: 0.3,
      onComplete: () => {
        boardGroup.remove(winLine);
        winLine = null;
      }
    });
  }

  // Reset state after animations
  setTimeout(() => {
    board = Array(9).fill(null);
    pieceMeshes.length = 0;
    currentPlayer = 'X';
    gameOver = false;

    cellMeshes.forEach(c => { c.material.opacity = 0; });

    updateTurnUI();
    gameStatus.classList.add('hidden');
    gameStatus.className = 'hidden';
    restartBtn.classList.add('hidden');
    turnIndicator.style.display = '';
  }, 500);
}

// ──────────────────────────────────────
//  UI Updates
// ──────────────────────────────────────
function updateTurnUI() {
  currentPlayerEl.textContent = currentPlayer;
  currentPlayerEl.className = currentPlayer === 'X' ? 'player-x' : 'player-o';
}

function updateScoreUI() {
  scoreXEl.textContent = scores.X;
  scoreOEl.textContent = scores.O;
  scoreDrawEl.textContent = scores.draw;
}

function showStatus(text, type) {
  gameStatus.textContent = text;
  gameStatus.classList.remove('hidden', 'win-x', 'win-o', 'draw');
  if (type === 'X') gameStatus.classList.add('win-x');
  else if (type === 'O') gameStatus.classList.add('win-o');
  else gameStatus.classList.add('draw');
  restartBtn.classList.remove('hidden');
  turnIndicator.style.display = 'none';
}

updateTurnUI();

// ──────────────────────────────────────
//  Raycasting / Interaction
// ──────────────────────────────────────
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hoveredCell = null;

canvas.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

canvas.addEventListener('pointerdown', (e) => {
  // Ignore right-click/middle-click
  if (e.button !== 0) return;
  // Store for detecting drag vs click
  canvas._pointerDownPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0) return;
  const down = canvas._pointerDownPos;
  if (!down) return;

  // Only register click if mouse didn't move much (not a drag)
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  if (Math.sqrt(dx * dx + dy * dy) > 5) return;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(cellMeshes);

  if (intersects.length > 0) {
    const cell = intersects[0].object;
    makeMove(cell.userData.index);
  }
});

restartBtn.addEventListener('click', resetGame);

// ──────────────────────────────────────
//  Hover Effect
// ──────────────────────────────────────
function updateHover() {
  if (gameOver) {
    if (hoveredCell) {
      hoveredCell.material.opacity = 0;
      hoveredCell = null;
    }
    canvas.style.cursor = 'default';
    return;
  }

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(cellMeshes);

  // Reset previous hover
  if (hoveredCell) {
    gsap.to(hoveredCell.material, { opacity: 0, duration: 0.2 });
    hoveredCell = null;
  }

  if (intersects.length > 0) {
    const cell = intersects[0].object;
    const idx = cell.userData.index;
    if (!board[idx]) {
      hoveredCell = cell;
      const hoverColor = currentPlayer === 'X' ? COLOR_X : COLOR_O;
      cell.material.color.copy(hoverColor);
      cell.material.emissive = hoverColor;
      cell.material.emissiveIntensity = 0.3;
      gsap.to(cell.material, { opacity: 0.25, duration: 0.2 });
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = 'default';
    }
  } else {
    canvas.style.cursor = 'default';
  }
}

// ──────────────────────────────────────
//  Floating Particles
// ──────────────────────────────────────
function createParticles() {
  const count = 200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 20;
    positions[i * 3 + 1] = Math.random() * 10;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 20;

    // Mix of cyan and pink
    const t = Math.random();
    const color = new THREE.Color().lerpColors(COLOR_X, COLOR_O, t);
    colors[i * 3]     = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;

    sizes[i] = Math.random() * 0.05 + 0.02;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.06,
    transparent: true,
    opacity: 0.4,
    vertexColors: true,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const particles = new THREE.Points(geo, mat);
  scene.add(particles);
  return particles;
}
const particles = createParticles();

// ──────────────────────────────────────
//  Animation Loop
// ──────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const elapsed = clock.getElapsedTime();
  const delta = clock.getDelta();

  // Rotate starfield slowly
  stars.rotation.y = elapsed * 0.01;
  stars.rotation.x = Math.sin(elapsed * 0.005) * 0.1;

  // Animate particles
  const pPositions = particles.geometry.attributes.position.array;
  for (let i = 0; i < pPositions.length; i += 3) {
    pPositions[i + 1] += Math.sin(elapsed * 0.5 + i) * 0.002;
    pPositions[i]     += Math.cos(elapsed * 0.3 + i) * 0.001;
  }
  particles.geometry.attributes.position.needsUpdate = true;
  particles.rotation.y = elapsed * 0.02;

  // Gentle board breathing
  boardGroup.position.y = Math.sin(elapsed * 0.8) * 0.05;

  // Update hover
  updateHover();

  // Orbit controls
  controls.update();

  // Render with post-processing
  composer.render();
}

animate();

// ──────────────────────────────────────
//  Resize Handler
// ──────────────────────────────────────
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(w, h);
});

// ──────────────────────────────────────
//  Keyboard shortcut
// ──────────────────────────────────────
window.addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') {
    if (gameOver) resetGame();
  }
});
