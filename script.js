const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const speedDisplay = document.getElementById("speed");
const seasonDisplay = document.getElementById("season");
const elapsedDisplay = document.getElementById("elapsed");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const DISTANCE_PER_PIXEL = 1.6;
const MAX_VIEW_DISTANCE = HEIGHT * DISTANCE_PER_PIXEL;
const ROAD_SAMPLE_STEP = 6;
const SEASON_DURATION = 60 * 1000;

const SEASONS = [
  {
    name: "春",
    colors: {
      skyTop: "#a9d8ff",
      skyBottom: "#f4fcff",
      ground: "#76c67a",
      roadside: "#4f9c54",
      road: "#5b5247",
      lane: "#f8f1d6",
      treeTrunk: "#4a2f20",
      foliageMain: "#68b75a",
      foliageAlt: "#9edc8d",
      highlight: "#ffd6e5"
    },
    particles: {
      colors: ["rgba(255, 204, 235, 0.9)", "rgba(255, 182, 219, 0.8)"],
      size: [4, 9],
      speedY: [14, 22],
      speedX: [-18, 18]
    }
  },
  {
    name: "夏",
    colors: {
      skyTop: "#5fc4ff",
      skyBottom: "#dff6ff",
      ground: "#4da65a",
      roadside: "#3a8144",
      road: "#4b4940",
      lane: "#f5f8d7",
      treeTrunk: "#3a2c1f",
      foliageMain: "#3f9f4f",
      foliageAlt: "#6cc96f",
      highlight: "#fff27a"
    },
    particles: {
      colors: ["rgba(255, 255, 180, 0.9)", "rgba(255, 255, 130, 0.8)"],
      size: [2, 4],
      speedY: [-4, 4],
      speedX: [-10, 10]
    }
  },
  {
    name: "秋",
    colors: {
      skyTop: "#ffb75e",
      skyBottom: "#ffe6c1",
      ground: "#d08c3f",
      roadside: "#b56a2f",
      road: "#5c4434",
      lane: "#f8f0d6",
      treeTrunk: "#4d2e1f",
      foliageMain: "#e67f2b",
      foliageAlt: "#ffb347",
      highlight: "#ffc38a"
    },
    particles: {
      colors: ["rgba(255, 188, 107, 0.8)", "rgba(255, 160, 66, 0.75)"],
      size: [5, 10],
      speedY: [20, 35],
      speedX: [-25, 25]
    }
  },
  {
    name: "冬",
    colors: {
      skyTop: "#6ea0ff",
      skyBottom: "#ffffff",
      ground: "#d6e5ff",
      roadside: "#b5ccf5",
      road: "#6c7786",
      lane: "#ffffff",
      treeTrunk: "#3f4d5c",
      foliageMain: "#dce6f5",
      foliageAlt: "#b8c9dd",
      highlight: "#f3f8ff"
    },
    particles: {
      colors: ["rgba(255, 255, 255, 0.9)", "rgba(220, 230, 255, 0.85)"],
      size: [3, 7],
      speedY: [25, 45],
      speedX: [-6, 6]
    }
  }
];

const state = {
  distance: 0,
  car: {
    x: WIDTH / 2,
    y: HEIGHT * 0.78,
    speed: 0,
    angle: 0
  },
  keys: new Set(),
  startTime: performance.now()
};

let lastFrameTime = performance.now();
let activeSeasonIndex = 0;
let currentPalette = mixPalettes(SEASONS[0], SEASONS[0], 0);
let particles = [];

const scenery = [];
const SCENERY_COUNT = 36;

const ACCELERATION = 18;
const BRAKE_DECEL = 32;
const NATURAL_DECEL = 10;
const MAX_SPEED = 62; // ~220km/h
const TURN_FORCE = 140;
const OFFROAD_PENALTY = 28;

function init() {
  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) {
      event.preventDefault();
    }
    state.keys.add(event.code);
  });

  window.addEventListener("keyup", (event) => {
    state.keys.delete(event.code);
  });

  initScenery();
  initParticles();
  requestAnimationFrame(loop);
}

function initScenery() {
  scenery.length = 0;
  const spacing = MAX_VIEW_DISTANCE / SCENERY_COUNT;
  for (let i = 0; i < SCENERY_COUNT; i++) {
    scenery.push(createScenery(state.distance + i * spacing + randRange(80, 220)));
  }
}

function initParticles() {
  particles = Array.from({ length: 80 }, () => createParticle(true));
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastFrameTime) / 1000, 0.1);
  lastFrameTime = timestamp;
  update(timestamp, dt);
  draw();
  requestAnimationFrame(loop);
}

function update(now, dt) {
  updateSeason(now);
  updateCar(dt);
  updateScenery();
  updateParticles(dt);
  updateHud(now);
}

function updateSeason(now) {
  const elapsed = now - state.startTime;
  const totalPhase = elapsed / SEASON_DURATION;
  const baseIndex = Math.floor(totalPhase) % SEASONS.length;
  const nextIndex = (baseIndex + 1) % SEASONS.length;
  const blend = easeInOut(totalPhase - Math.floor(totalPhase));

  if (baseIndex !== activeSeasonIndex) {
    activeSeasonIndex = baseIndex;
    refreshParticles();
  }

  currentPalette = mixPalettes(SEASONS[baseIndex], SEASONS[nextIndex], blend);
  seasonDisplay.textContent = SEASONS[baseIndex].name;
}

function updateCar(dt) {
  const car = state.car;
  const accelerating = state.keys.has("ArrowUp") || state.keys.has("KeyW");
  const braking = state.keys.has("ArrowDown") || state.keys.has("KeyS");
  const left = state.keys.has("ArrowLeft") || state.keys.has("KeyA");
  const right = state.keys.has("ArrowRight") || state.keys.has("KeyD");

  if (accelerating) {
    car.speed += ACCELERATION * dt;
  }
  if (braking) {
    car.speed -= BRAKE_DECEL * dt;
  }
  if (!accelerating && !braking) {
    car.speed -= NATURAL_DECEL * dt;
  }

  if (car.speed < 0) {
    car.speed = 0;
  }
  if (car.speed > MAX_SPEED) {
    car.speed = MAX_SPEED;
  }

  const steeringInput = (left ? -1 : 0) + (right ? 1 : 0);
  const steeringStrength = (car.speed / MAX_SPEED + 0.2) * TURN_FORCE * dt;
  car.x += steeringInput * steeringStrength;
  car.angle = lerp(car.angle, steeringInput * 0.35 * (car.speed / MAX_SPEED), Math.min(12 * dt, 1));

  const carWorldDistance = state.distance + (HEIGHT - car.y) * DISTANCE_PER_PIXEL;
  const roadCenter = roadCenterAt(carWorldDistance);
  const halfWidth = roadWidthAt(carWorldDistance) / 2 - 16;
  const carOffset = car.x - roadCenter;
  const offRoad = Math.abs(carOffset) > halfWidth;

  if (offRoad) {
    car.speed = Math.max(0, car.speed - OFFROAD_PENALTY * dt);
    car.x = roadCenter + Math.sign(carOffset) * halfWidth;
  }

  const edgePadding = 40;
  car.x = clamp(car.x, edgePadding, WIDTH - edgePadding);

  state.distance += car.speed * dt;
}

function updateScenery() {
  const viewLimit = state.distance + MAX_VIEW_DISTANCE + 200;
  for (const tree of scenery) {
    if (tree.distance - state.distance < -80) {
      const offsetDistance = randRange(MAX_VIEW_DISTANCE * 0.8, MAX_VIEW_DISTANCE * 1.3);
      Object.assign(tree, createScenery(state.distance + offsetDistance));
    }
    if (tree.distance > viewLimit) {
      tree.distance = state.distance + randRange(MAX_VIEW_DISTANCE * 0.5, MAX_VIEW_DISTANCE * 1.2);
    }
  }
}

function updateParticles(dt) {
  const config = SEASONS[activeSeasonIndex].particles;
  for (const particle of particles) {
    particle.x += particle.speedX * dt;
    particle.y += particle.speedY * dt;

    if (particle.y > HEIGHT + 20 || particle.y < -40 || particle.x < -40 || particle.x > WIDTH + 40) {
      resetParticle(particle, config, false);
    }
  }
}

function updateHud(now) {
  const elapsedMs = now - state.startTime;
  const seconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainSeconds = seconds % 60;
  elapsedDisplay.textContent = `${minutes}:${remainSeconds.toString().padStart(2, "0")}`;
  speedDisplay.textContent = Math.round(state.car.speed * 3.6).toString();
}

function draw() {
  drawBackground();
  drawGround();
  drawRoad();
  drawScenery();
  drawParticles();
  drawCar();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT * 0.55);
  gradient.addColorStop(0, currentPalette.skyTop);
  gradient.addColorStop(1, currentPalette.skyBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = currentPalette.highlight;
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT * 0.35);
  ctx.quadraticCurveTo(WIDTH * 0.3, HEIGHT * 0.2, WIDTH * 0.55, HEIGHT * 0.34);
  ctx.lineTo(WIDTH, HEIGHT * 0.25);
  ctx.lineTo(WIDTH, HEIGHT * 0.38);
  ctx.quadraticCurveTo(WIDTH * 0.5, HEIGHT * 0.27, 0, HEIGHT * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawGround() {
  ctx.fillStyle = currentPalette.ground;
  ctx.fillRect(0, HEIGHT * 0.35, WIDTH, HEIGHT * 0.65);
}

function drawRoad() {
  const leftEdge = [];
  const rightEdge = [];

  for (let y = 0; y <= HEIGHT; y += ROAD_SAMPLE_STEP) {
    const distanceAhead = (HEIGHT - y) * DISTANCE_PER_PIXEL;
    const worldDistance = state.distance + distanceAhead;
    const center = roadCenterAt(worldDistance);
    const halfWidth = roadWidthAt(worldDistance) / 2;
    leftEdge.push({ x: center - halfWidth, y });
    rightEdge.push({ x: center + halfWidth, y });
  }

  ctx.fillStyle = currentPalette.roadside;
  ctx.beginPath();
  ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
  leftEdge.forEach((point) => ctx.lineTo(point.x, point.y));
  for (let i = rightEdge.length - 1; i >= 0; i--) {
    const point = rightEdge[i];
    ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = currentPalette.road;
  ctx.beginPath();
  const inset = 18;
  ctx.moveTo(leftEdge[0].x + inset, leftEdge[0].y);
  leftEdge.forEach((point) => ctx.lineTo(point.x + inset, point.y));
  for (let i = rightEdge.length - 1; i >= 0; i--) {
    const point = rightEdge[i];
    ctx.lineTo(point.x - inset, point.y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = currentPalette.lane;
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 24]);
  ctx.beginPath();
  for (let y = 0; y <= HEIGHT; y += ROAD_SAMPLE_STEP) {
    const distanceAhead = (HEIGHT - y) * DISTANCE_PER_PIXEL;
    const worldDistance = state.distance + distanceAhead;
    const center = roadCenterAt(worldDistance);
    const laneOffset = 0;
    if (y === 0) {
      ctx.moveTo(center + laneOffset, y);
    } else {
      ctx.lineTo(center + laneOffset, y);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawScenery() {
  for (const tree of scenery) {
    const distanceAhead = tree.distance - state.distance;
    if (distanceAhead < 0 || distanceAhead > MAX_VIEW_DISTANCE + 150) {
      continue;
    }

    const y = HEIGHT - distanceAhead / DISTANCE_PER_PIXEL;
    const center = roadCenterAt(tree.distance);
    const halfWidth = roadWidthAt(tree.distance) / 2;
    const x = center + tree.side * (halfWidth + tree.offset);
    const scale = clamp(1 - distanceAhead / (MAX_VIEW_DISTANCE + 200), 0.2, 1.1);
    const height = tree.size * scale * 2.2;
    const width = tree.size * scale * 0.9;

    ctx.save();
    ctx.globalAlpha = clamp(0.35 + scale * 0.65, 0.3, 0.95);
    ctx.fillStyle = currentPalette.treeTrunk;
    ctx.fillRect(x - width * 0.15, y - height * 0.15, width * 0.3, height * 0.3);

    const leafColor = mixColor(currentPalette.foliageMain, currentPalette.foliageAlt, tree.colorMix);
    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.ellipse(x, y - height * 0.55, width, height * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawParticles() {
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const particle of particles) {
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCar() {
  const car = state.car;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  ctx.fillStyle = "#d32f2f";
  ctx.beginPath();
  ctx.roundRect(-18, -34, 36, 68, 10);
  ctx.fill();

  ctx.fillStyle = "#b71c1c";
  ctx.beginPath();
  ctx.roundRect(-16, -30, 32, 60, 10);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
  ctx.beginPath();
  ctx.roundRect(-12, -20, 24, 32, 8);
  ctx.fill();

  ctx.fillStyle = "#212121";
  ctx.fillRect(-18, -34, 8, 8);
  ctx.fillRect(10, -34, 8, 8);
  ctx.fillRect(-18, 26, 8, 8);
  ctx.fillRect(10, 26, 8, 8);

  ctx.restore();
}

function createScenery(baseDistance) {
  const side = Math.random() < 0.5 ? -1 : 1;
  return {
    distance: baseDistance,
    side,
    offset: randRange(70, 160),
    size: randRange(16, 32),
    colorMix: Math.random()
  };
}

function createParticle(initial = false) {
  const particle = {};
  resetParticle(particle, SEASONS[activeSeasonIndex].particles, initial);
  return particle;
}

function resetParticle(particle, config, initial) {
  const colorIndex = Math.floor(Math.random() * config.colors.length);
  particle.color = config.colors[colorIndex];
  particle.size = randRange(config.size[0], config.size[1]);
  particle.speedY = randRange(config.speedY[0], config.speedY[1]);
  particle.speedX = randRange(config.speedX[0], config.speedX[1]);
  particle.x = Math.random() * WIDTH;
  particle.y = initial
    ? Math.random() * HEIGHT
    : particle.speedY > 0
    ? randRange(-40, -10)
    : randRange(HEIGHT + 10, HEIGHT + 40);
}

function refreshParticles() {
  const config = SEASONS[activeSeasonIndex].particles;
  for (const particle of particles) {
    resetParticle(particle, config, true);
  }
}

function roadCenterAt(distance) {
  const curve1 = Math.sin(distance * 0.0023) * 120;
  const curve2 = Math.sin(distance * 0.0011 + 1.2) * 90;
  return WIDTH / 2 + curve1 + curve2;
}

function roadWidthAt(distance) {
  return 280 + Math.sin(distance * 0.0009) * 60 + Math.sin(distance * 0.0018) * 30;
}

function mixPalettes(seasonA, seasonB, t) {
  return {
    skyTop: mixColor(seasonA.colors.skyTop, seasonB.colors.skyTop, t),
    skyBottom: mixColor(seasonA.colors.skyBottom, seasonB.colors.skyBottom, t),
    ground: mixColor(seasonA.colors.ground, seasonB.colors.ground, t),
    roadside: mixColor(seasonA.colors.roadside, seasonB.colors.roadside, t),
    road: mixColor(seasonA.colors.road, seasonB.colors.road, t),
    lane: mixColor(seasonA.colors.lane, seasonB.colors.lane, t),
    treeTrunk: mixColor(seasonA.colors.treeTrunk, seasonB.colors.treeTrunk, t),
    foliageMain: mixColor(seasonA.colors.foliageMain, seasonB.colors.foliageMain, t),
    foliageAlt: mixColor(seasonA.colors.foliageAlt, seasonB.colors.foliageAlt, t),
    highlight: mixColor(seasonA.colors.highlight, seasonB.colors.highlight, t)
  };
}

function mixColor(colorA, colorB, t) {
  const c1 = hexOrRgbaToRgb(colorA);
  const c2 = hexOrRgbaToRgb(colorB);
  const r = Math.round(lerp(c1.r, c2.r, t));
  const g = Math.round(lerp(c1.g, c2.g, t));
  const b = Math.round(lerp(c1.b, c2.b, t));
  const a = lerp(c1.a, c2.a, t);
  if (a < 1) {
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function hexOrRgbaToRgb(color) {
  if (color.startsWith("#")) {
    return hexToRgb(color);
  }
  if (color.startsWith("rgba")) {
    const [r, g, b, a] = color
      .replace(/rgba\(|\)|\s/g, "")
      .split(",")
      .map(Number);
    return { r, g, b, a };
  }
  if (color.startsWith("rgb")) {
    const [r, g, b] = color
      .replace(/rgb\(|\)|\s/g, "")
      .split(",")
      .map(Number);
    return { r, g, b, a: 1 };
  }
  return { r: 255, g: 255, b: 255, a: 1 };
}

function hexToRgb(hex) {
  const cleanHex = hex.replace("#", "");
  const chunk = cleanHex.length === 3 ? cleanHex.split("").map((ch) => ch + ch) : cleanHex.match(/.{2}/g);
  const [r, g, b] = chunk.map((value) => parseInt(value, 16));
  return { r, g, b, a: 1 };
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(start, end, t) {
  return start + (end - start) * t;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

CanvasRenderingContext2D.prototype.roundRect =
  CanvasRenderingContext2D.prototype.roundRect ||
  function (x, y, width, height, radius) {
    const radii = Array.isArray(radius) ? radius : [radius, radius, radius, radius];
    this.beginPath();
    this.moveTo(x + radii[0], y);
    this.lineTo(x + width - radii[1], y);
    this.quadraticCurveTo(x + width, y, x + width, y + radii[1]);
    this.lineTo(x + width, y + height - radii[2]);
    this.quadraticCurveTo(x + width, y + height, x + width - radii[2], y + height);
    this.lineTo(x + radii[3], y + height);
    this.quadraticCurveTo(x, y + height, x, y + height - radii[3]);
    this.lineTo(x, y + radii[0]);
    this.quadraticCurveTo(x, y, x + radii[0], y);
    this.closePath();
    return this;
  };

init();
