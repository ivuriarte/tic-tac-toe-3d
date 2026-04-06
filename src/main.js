// ============================================
//  3D Tic Tac Toe — Main Entry (ES Modules)
//  Three.js + OrbitControls + Bloom + GSAP
// ============================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';
import { AudioManager } from './AudioManager.js';

// ──────────────────────────────────────
//  Constants
// ──────────────────────────────────────
const COLOR_X      = new THREE.Color(0x00e5ff);
const COLOR_O      = new THREE.Color(0xff4081);
const COLOR_BOARD  = new THREE.Color(0x1a2a52);
const COLOR_GRID   = new THREE.Color(0x7080c0);
const CELL_SIZE    = 2;
const GAP          = 0.25;
const BOARD_Y      = 0;

const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

// ──────────────────────────────────────
//  State
// ──────────────────────────────────────
let board         = Array(9).fill(null);
let currentPlayer = 'X';
let gameOver      = false;
let scores        = { X: 0, O: 0, draw: 0 };
const cellMeshes  = [];
const pieceMeshes = [];
let winLineObj    = null;
let winLineTimeout = null;
let isResetting   = false;
const audio       = new AudioManager();
let audioResumed  = false;

/** Ensure AudioContext is unlocked (call inside user gesture). */
function ensureAudio() {
  if (audioResumed) return;
  audioResumed = true;
  audio.resume().then(() => {
    audio.startMusic();
    audio.startAmbience();
  }).catch(() => { /* Audio unavailable — continue silently */ });
}

// ──────────────────────────────────────
//  DOM
// ──────────────────────────────────────
const canvas          = document.getElementById('game-canvas');
const loadingScreen   = document.getElementById('loading-screen');
const currentPlayerEl = document.getElementById('current-player');
const turnIndicator   = document.getElementById('turn-indicator');
const gameStatusEl    = document.getElementById('game-status');
const restartBtn      = document.getElementById('restart-btn');
const scoreXEl        = document.querySelector('#score-x .score-value');
const scoreOEl        = document.querySelector('#score-o .score-value');
const scoreDrawEl     = document.querySelector('#score-draw .score-value');

// ──────────────────────────────────────
//  Renderer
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
scene.fog = new THREE.FogExp2(0x0a0a1a, 0.018);

// ──────────────────────────────────────
//  Adaptive Camera — auto-fits the board to any screen size / aspect ratio
// ──────────────────────────────────────
/**
 * Calculate the vertical FOV (degrees) needed so the board is always fully
 * visible in the horizontal direction on narrow (portrait) screens.
 * On landscape screens the standard 45° FOV is used.
 */
function calcAdaptiveFov(aspect) {
  if (aspect >= 1.0) return 45; // landscape / square — use standard FOV

  // Half-width the camera must see: board half-extent + padding
  const BOARD_HALF_EXTENT = (CELL_SIZE * 3 + GAP * 2) / 2 + 0.8;
  // Distance from camera origin to board plane (camera sits at y=10, z=13)
  const CAM_DIST = Math.sqrt(10 * 10 + 13 * 13); // ≈ 16.4

  // Derive hFOV from required extent, then convert to vFOV via aspect
  const hHalfRad = Math.atan(BOARD_HALF_EXTENT / CAM_DIST);
  const vHalfRad = Math.atan(Math.tan(hHalfRad) / aspect);
  const vFov = THREE.MathUtils.radToDeg(vHalfRad) * 2;
  return Math.min(vFov, 80); // hard-cap to avoid excessive fisheye on extreme ratios
}

const camera = new THREE.PerspectiveCamera(
  calcAdaptiveFov(window.innerWidth / window.innerHeight),
  window.innerWidth / window.innerHeight,
  0.1,
  200
);
camera.position.set(0, 10, 13);
camera.lookAt(0, 0, 0);

// ──────────────────────────────────────
//  Orbit Controls (proper addon)
// ──────────────────────────────────────
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 8;
controls.maxDistance = 25;
controls.maxPolarAngle = Math.PI / 2.15;
controls.minPolarAngle = 0.1;
controls.target.set(0, 0, 0);

// ──────────────────────────────────────
//  Post-Processing (Bloom)
// ──────────────────────────────────────
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.7,   // strength
  0.4,   // radius
  0.8    // threshold
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ──────────────────────────────────────
//  Lighting
// ──────────────────────────────────────
scene.add(new THREE.AmbientLight(0x404060, 1.8));

const mainLight = new THREE.DirectionalLight(0xffffff, 2.5);
mainLight.position.set(5, 12, 7);
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0x6666bb, 0.8);
fillLight.position.set(-5, 5, -5);
scene.add(fillLight);

const rimX = new THREE.PointLight(COLOR_X.getHex(), 0.5, 30);
rimX.position.set(-6, 4, -6);
scene.add(rimX);

const rimO = new THREE.PointLight(COLOR_O.getHex(), 0.5, 30);
rimO.position.set(6, 4, 6);
scene.add(rimO);

const flashX = new THREE.PointLight(COLOR_X.getHex(), 0, 20);
flashX.position.set(0, 3, 0);
scene.add(flashX);

const flashO = new THREE.PointLight(COLOR_O.getHex(), 0, 20);
flashO.position.set(0, 3, 0);
scene.add(flashO);

// ──────────────────────────────────────
//  Starfield Background
// ──────────────────────────────────────
function createStarfield() {
  const count = 2000;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 40 + Math.random() * 60;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.12,
    transparent: true,
    opacity: 0.5,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}
const stars = createStarfield();
scene.add(stars);

// ──────────────────────────────────────
//  Floating Particles
// ──────────────────────────────────────
function createParticles() {
  const count = 300;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = (Math.random() - 0.5) * 25;
    positions[i * 3 + 1] = Math.random() * 12;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 25;
    const c = new THREE.Color().lerpColors(COLOR_X, COLOR_O, Math.random());
    colors[i * 3]     = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.07,
    transparent: true,
    opacity: 0.35,
    vertexColors: true,
    sizeAttenuation: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}
const particles = createParticles();
scene.add(particles);

// ──────────────────────────────────────
//  Build the Board
// ──────────────────────────────────────
const boardGroup = new THREE.Group();
scene.add(boardGroup);

function buildBoard() {
  const totalSize = CELL_SIZE * 3 + GAP * 2;
  const halfSize = totalSize / 2;

  // Base platform
  const baseGeo = new THREE.BoxGeometry(totalSize + 0.6, 0.12, totalSize + 0.6);
  const baseMat = new THREE.MeshStandardMaterial({
    color: COLOR_BOARD, emissive: 0x0d1a3a, emissiveIntensity: 0.9,
    metalness: 0.75, roughness: 0.25,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = BOARD_Y - 0.12;
  boardGroup.add(base);

  // Glowing edge
  const edgeGeo = new THREE.BoxGeometry(totalSize + 0.7, 0.04, totalSize + 0.7);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x5a6abf, emissive: 0x5a6abf, emissiveIntensity: 1.5,
    metalness: 1, roughness: 0,
  });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.position.y = BOARD_Y - 0.05;
  boardGroup.add(edge);

  // Grid lines
  const gridMat = new THREE.MeshStandardMaterial({
    color: COLOR_GRID, metalness: 0.9, roughness: 0.1,
    emissive: COLOR_GRID, emissiveIntensity: 1.8,
  });

  for (let i = 1; i <= 2; i++) {
    const pos = -halfSize + i * (CELL_SIZE + GAP) - GAP / 2;

    const vGeo = new THREE.BoxGeometry(GAP * 0.5, 0.18, totalSize);
    const vLine = new THREE.Mesh(vGeo, gridMat);
    vLine.position.set(pos, BOARD_Y, 0);
    boardGroup.add(vLine);

    const hGeo = new THREE.BoxGeometry(totalSize, 0.18, GAP * 0.5);
    const hLine = new THREE.Mesh(hGeo, gridMat);
    hLine.position.set(0, BOARD_Y, pos);
    boardGroup.add(hLine);
  }

  // Grid intersection dots
  for (let i = 1; i <= 2; i++) {
    for (let j = 1; j <= 2; j++) {
      const x = -halfSize + i * (CELL_SIZE + GAP) - GAP / 2;
      const z = -halfSize + j * (CELL_SIZE + GAP) - GAP / 2;
      const dotGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.22, 16);
      const dot = new THREE.Mesh(dotGeo, gridMat);
      dot.position.set(x, BOARD_Y, z);
      boardGroup.add(dot);
    }
  }

  // Interactive cell planes
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const x = (col - 1) * (CELL_SIZE + GAP);
      const z = (row - 1) * (CELL_SIZE + GAP);
      const cellGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.88, CELL_SIZE * 0.88);
      const cellMat = new THREE.MeshStandardMaterial({
        color: 0x222244, transparent: true, opacity: 0.0,
        metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide,
      });
      const cell = new THREE.Mesh(cellGeo, cellMat);
      cell.rotation.x = -Math.PI / 2;
      cell.position.set(x, BOARD_Y + 0.07, z);
      cell.userData = { index: row * 3 + col, isCell: true };
      boardGroup.add(cell);
      cellMeshes.push(cell);
    }
  }
}
buildBoard();

// Board entrance animation
boardGroup.position.y = -5;
boardGroup.scale.setScalar(0.01);
gsap.to(boardGroup.position, {
  y: 0, duration: 1.4, ease: 'elastic.out(1, 0.55)', delay: 0.3
});
gsap.to(boardGroup.scale, {
  x: 1, y: 1, z: 1, duration: 1.1, ease: 'back.out(1.7)', delay: 0.3,
  onComplete: () => {
    loadingScreen.style.opacity = '0';
    setTimeout(() => { loadingScreen.style.display = 'none'; }, 500);
    audio.playBoardEntrance();
  }
});

// ──────────────────────────────────────
//  Piece Creation
// ──────────────────────────────────────
function createXPiece() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: COLOR_X, metalness: 0.85, roughness: 0.12,
    emissive: COLOR_X, emissiveIntensity: 0.6,
  });

  const barGeo = new THREE.BoxGeometry(0.22, 0.4, 1.55);
  const bar1 = new THREE.Mesh(barGeo, mat);
  bar1.rotation.y = Math.PI / 4;
  group.add(bar1);

  const bar2 = new THREE.Mesh(barGeo, mat);
  bar2.rotation.y = -Math.PI / 4;
  group.add(bar2);

  // Rounded caps
  const capGeo = new THREE.SphereGeometry(0.14, 12, 12);
  const half = 1.55 / 2 - 0.08;
  [bar1, bar2].forEach(bar => {
    const top = new THREE.Mesh(capGeo, mat);
    top.position.z = half;
    bar.add(top);
    const bot = new THREE.Mesh(capGeo, mat);
    bot.position.z = -half;
    bar.add(bot);
  });

  return group;
}

function createOPiece() {
  const mat = new THREE.MeshStandardMaterial({
    color: COLOR_O, metalness: 0.85, roughness: 0.12,
    emissive: COLOR_O, emissiveIntensity: 0.6,
  });
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.14, 28, 56), mat
  );
  torus.rotation.x = -Math.PI / 2;
  return torus;
}

function getCellWorldPos(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return {
    x: (col - 1) * (CELL_SIZE + GAP),
    z: (row - 1) * (CELL_SIZE + GAP),
  };
}

function placePiece(index, player) {
  const { x, z } = getCellWorldPos(index);
  const piece = player === 'X' ? createXPiece() : createOPiece();
  piece.position.set(x, BOARD_Y + 5, z);
  piece.scale.setScalar(0);
  piece.userData.cellIndex = index;
  boardGroup.add(piece);
  pieceMeshes.push(piece);

  gsap.to(piece.position, { y: BOARD_Y + 0.3, duration: 0.65, ease: 'bounce.out' });
  gsap.to(piece.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(2.5)' });
  gsap.from(piece.rotation, {
    y: player === 'X' ? Math.PI * 2 : -Math.PI * 2,
    duration: 0.75, ease: 'power2.out',
  });

  const flash = player === 'X' ? flashX : flashO;
  flash.position.set(x, 3, z);
  gsap.fromTo(flash, { intensity: 5 }, { intensity: 0, duration: 0.9, ease: 'power2.out' });
}

// ──────────────────────────────────────
//  Win Line Visualization
// ──────────────────────────────────────
function showWinLine(indices, player) {
  const positions = indices.map(i => {
    const { x, z } = getCellWorldPos(i);
    return new THREE.Vector3(x, BOARD_Y + 0.45, z);
  });

  const start = positions[0];
  const end   = positions[2];
  const dir   = new THREE.Vector3().subVectors(end, start);
  const len   = dir.length() + 1.2;
  const mid   = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const color = player === 'X' ? COLOR_X : COLOR_O;

  const geo = new THREE.CylinderGeometry(0.08, 0.08, len, 20);
  geo.rotateZ(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 2.5,
    metalness: 1, roughness: 0, transparent: true, opacity: 0,
  });

  winLineObj = new THREE.Mesh(geo, mat);
  winLineObj.position.copy(mid);
  winLineObj.position.y = BOARD_Y + 0.5;
  winLineObj.rotation.y = -Math.atan2(dir.z, dir.x);
  winLineObj.scale.set(0.01, 0.01, 0.01);
  boardGroup.add(winLineObj);

  gsap.to(mat, { opacity: 1, duration: 0.4, ease: 'power2.out' });
  gsap.to(winLineObj.scale, {
    x: 1, y: 1.8, z: 1.8, duration: 0.9, ease: 'elastic.out(1, 0.4)',
  });

  const rim = player === 'X' ? rimX : rimO;
  gsap.to(rim, { intensity: 3, duration: 0.4, yoyo: true, repeat: 3, ease: 'sine.inOut' });

  // Bloom pulse on win
  gsap.to(bloomPass, {
    strength: 1.5, duration: 0.5, yoyo: true, repeat: 2, ease: 'sine.inOut',
  });

  indices.forEach((idx, i) => {
    const piece = pieceMeshes.find(p => p.userData.cellIndex === idx);
    if (piece) {
      gsap.to(piece.position, {
        y: BOARD_Y + 0.8, duration: 0.8, ease: 'sine.inOut',
        yoyo: true, repeat: -1, delay: i * 0.12,
      });
      gsap.to(piece.rotation, {
        y: piece.rotation.y + Math.PI * 2, duration: 2, ease: 'none', repeat: -1,
      });
    }
  });

  spawnCelebration(mid, color);
}

// ──────────────────────────────────────
//  Celebration Burst
// ──────────────────────────────────────
const celebrationParticles = [];

function spawnCelebration(center, color) {
  const count = 80;
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3]     = center.x;
    positions[i * 3 + 1] = center.y;
    positions[i * 3 + 2] = center.z;
    velocities.push({
      x: (Math.random() - 0.5) * 0.25,
      y: Math.random() * 0.18 + 0.06,
      z: (Math.random() - 0.5) * 0.25,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color, size: 0.14, transparent: true, opacity: 1,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  celebrationParticles.push({ mesh: pts, velocities, life: 1.0 });
}

function updateCelebrationParticles(dt) {
  for (let i = celebrationParticles.length - 1; i >= 0; i--) {
    const cp = celebrationParticles[i];
    cp.life -= dt * 0.5;
    if (cp.life <= 0) {
      scene.remove(cp.mesh);
      cp.mesh.geometry.dispose();
      cp.mesh.material.dispose();
      celebrationParticles.splice(i, 1);
      continue;
    }
    cp.mesh.material.opacity = cp.life;
    const pos = cp.mesh.geometry.attributes.position.array;
    for (let j = 0; j < cp.velocities.length; j++) {
      const v = cp.velocities[j];
      pos[j * 3]     += v.x;
      pos[j * 3 + 1] += v.y;
      pos[j * 3 + 2] += v.z;
      v.y -= 0.003;
    }
    cp.mesh.geometry.attributes.position.needsUpdate = true;
  }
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

function makeMove(index) {
  if (board[index] || gameOver) return;
  ensureAudio();

  board[index] = currentPlayer;
  placePiece(index, currentPlayer);
  audio.playPlace(currentPlayer);
  cellMeshes[index].material.opacity = 0;

  const result = checkWin();
  if (result) {
    gameOver = true;
    scores[result.winner]++;
    updateScoreUI();
    winLineTimeout = setTimeout(() => showWinLine(result.line, result.winner), 300);
    audio.playWin(result.winner);
    showStatus(result.winner + ' Wins!', result.winner);
    return;
  }

  if (board.every(c => c !== null)) {
    gameOver = true;
    scores.draw++;
    updateScoreUI();
    audio.playDraw();
    showStatus("It's a Draw!", 'draw');
    return;
  }

  currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
  audio.playTurnChange(currentPlayer);
  updateTurnUI();
}

function resetGame() {
  if (isResetting) return;
  isResetting = true;

  clearTimeout(winLineTimeout);
  winLineTimeout = null;

  pieceMeshes.forEach(p => {
    gsap.killTweensOf(p.position);
    gsap.killTweensOf(p.rotation);
    gsap.killTweensOf(p.scale);
  });

  pieceMeshes.forEach((piece, i) => {
    gsap.to(piece.position, { y: BOARD_Y + 6, duration: 0.4, delay: i * 0.04, ease: 'power2.in' });
    gsap.to(piece.scale, {
      x: 0, y: 0, z: 0, duration: 0.35, delay: i * 0.04 + 0.1, ease: 'back.in(2)',
      onComplete: () => {
        piece.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(m => m.dispose());
          }
        });
        boardGroup.remove(piece);
      },
    });
  });

  if (winLineObj) {
    const lineRef = winLineObj;
    gsap.to(lineRef.material, {
      opacity: 0, duration: 0.3,
      onComplete: () => {
        if (lineRef.geometry) lineRef.geometry.dispose();
        if (lineRef.material) lineRef.material.dispose();
        boardGroup.remove(lineRef);
        if (winLineObj === lineRef) winLineObj = null;
      }
    });
  }

  // Reset bloom
  gsap.killTweensOf(bloomPass);
  gsap.to(bloomPass, { strength: 0.7, duration: 0.3 });

  celebrationParticles.forEach(cp => {
    scene.remove(cp.mesh);
    cp.mesh.geometry.dispose();
    cp.mesh.material.dispose();
  });
  celebrationParticles.length = 0;

  gsap.killTweensOf(rimX);
  gsap.killTweensOf(rimO);
  gsap.to(rimX, { intensity: 0.5, duration: 0.3 });
  gsap.to(rimO, { intensity: 0.5, duration: 0.3 });

  setTimeout(() => {
    board = Array(9).fill(null);
    pieceMeshes.length = 0;
    currentPlayer = 'X';
    gameOver = false;
    cellMeshes.forEach(c => { c.material.opacity = 0; });
    updateTurnUI();
    gameStatusEl.className = 'hidden';
    restartBtn.classList.add('hidden');
    turnIndicator.style.display = '';
    isResetting = false;
  }, 550);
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
  gameStatusEl.textContent = text;
  gameStatusEl.classList.remove('hidden', 'win-x', 'win-o', 'draw');
  if (type === 'X')      gameStatusEl.classList.add('win-x');
  else if (type === 'O') gameStatusEl.classList.add('win-o');
  else                   gameStatusEl.classList.add('draw');
  restartBtn.classList.remove('hidden');
  turnIndicator.style.display = 'none';
}

// ──────────────────────────────────────
//  Raycasting / Interaction
// ──────────────────────────────────────
const raycaster = new THREE.Raycaster();
const mouse     = new THREE.Vector2(9999, 9999);
let hoveredCell = null;
let pointerDown = null;

canvas.addEventListener('pointermove', (e) => {
  mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0) pointerDown = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !pointerDown) return;
  const dx = e.clientX - pointerDown.x;
  const dy = e.clientY - pointerDown.y;
  pointerDown = null;
  if (Math.sqrt(dx * dx + dy * dy) > 6) return;

  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(cellMeshes);
  if (hits.length > 0) makeMove(hits[0].object.userData.index);
});

restartBtn.addEventListener('click', () => {
  ensureAudio();
  audio.playRestart();
  resetGame();
});

// ──────────────────────────────────────
//  Hover
// ──────────────────────────────────────
function updateHover() {
  if (gameOver) {
    if (hoveredCell) { hoveredCell.material.opacity = 0; hoveredCell = null; }
    canvas.style.cursor = 'default';
    return;
  }

  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(cellMeshes);

  const newHovered = hits.length > 0 && !board[hits[0].object.userData.index]
    ? hits[0].object
    : null;

  // Only fade out if leaving a cell
  if (hoveredCell && hoveredCell !== newHovered) {
    gsap.to(hoveredCell.material, { opacity: 0, duration: 0.15, overwrite: true });
  }

  // Only fade in if entering a new cell
  if (newHovered && newHovered !== hoveredCell) {
    const hc = currentPlayer === 'X' ? COLOR_X : COLOR_O;
    newHovered.material.color.copy(hc);
    newHovered.material.emissive = hc.clone();
    newHovered.material.emissiveIntensity = 0.35;
    gsap.to(newHovered.material, { opacity: 0.3, duration: 0.15, overwrite: true });
    canvas.style.cursor = 'pointer';
    audio.playHover();
  } else if (!newHovered) {
    canvas.style.cursor = 'default';
  }

  hoveredCell = newHovered;
}

// ──────────────────────────────────────
//  Mute Button
// ──────────────────────────────────────
const muteBtn = document.getElementById('mute-btn');
function toggleMute() {
  ensureAudio();
  const muted = audio.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-pressed', String(muted));
}
muteBtn.addEventListener('click', toggleMute);

// Set controls hint based on input method (touch vs mouse)
const controlsHintEl = document.getElementById('controls-hint');
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  controlsHintEl.textContent = 'Tap a cell to play · Drag to rotate · Pinch to zoom';
} else {
  controlsHintEl.textContent = 'Click a cell to play · Drag to rotate · Scroll to zoom';
}

// ──────────────────────────────────────
//  Keyboard
// ──────────────────────────────────────
window.addEventListener('keydown', (e) => {
  if ((e.key === 'r' || e.key === 'R') && gameOver) resetGame();
  if (e.key === 'm' || e.key === 'M') toggleMute();
});

// ──────────────────────────────────────
//  Resize — keeps renderer + camera in sync on every screen-size change
//  (orientation flip, keyboard appearing on Android, etc.)
// ──────────────────────────────────────
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;

  camera.aspect = aspect;
  camera.fov    = calcAdaptiveFov(aspect);
  camera.updateProjectionMatrix();

  renderer.setSize(w, h);
  composer.setSize(w, h);
  if (bloomPass?.resolution) bloomPass.resolution.set(w, h);

  // Loosen orbit range on portrait so users can zoom out far enough
  controls.minDistance = aspect < 1 ? 10 : 8;
  controls.maxDistance = aspect < 1 ? 30 : 25;
}
window.addEventListener('resize', onResize);
// Android fires orientationchange separately from resize
window.addEventListener('orientationchange', () => { setTimeout(onResize, 200); });

// ──────────────────────────────────────
//  Main Loop
// ──────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const elapsed = clock.getElapsedTime();
  const dt      = clock.getDelta();

  stars.rotation.y = elapsed * 0.008;

  const pp = particles.geometry.attributes.position.array;
  for (let i = 0; i < pp.length; i += 3) {
    pp[i + 1] += Math.sin(elapsed * 0.4 + i * 0.7) * 0.0015;
    pp[i]     += Math.cos(elapsed * 0.25 + i * 0.5) * 0.0008;
  }
  particles.geometry.attributes.position.needsUpdate = true;
  particles.rotation.y = elapsed * 0.015;

  boardGroup.position.y += Math.sin(elapsed * 0.7) * 0.0003;

  updateCelebrationParticles(dt || 0.016);

  if (!gameOver) {
    pieceMeshes.forEach(p => { p.rotation.y += 0.003; });
  }

  controls.update();
  updateHover();
  composer.render();
}

animate();
