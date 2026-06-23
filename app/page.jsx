"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const WIDTH = 720;
const HEIGHT = 900;
const COLS = 12;
const ROWS = 14;
const RADIUS = 26;
const ROW_STEP = RADIUS * 1.72;
const TOP_OFFSET = 76;
const SIDE_PADDING = 48;
const SHOOTER = { x: WIDTH / 2, y: HEIGHT - 86 };
const MIN_AIM = -160;
const MAX_AIM = -20;
const SPEED = 14;
const INITIAL_ROWS = 7;
const COLORS = [
  "#ff4f81",
  "#00c2ff",
  "#ffd447",
  "#56e36f",
  "#a86cff",
  "#ff8a30"
];

const COLOR_NAMES = ["berry", "splash", "sun", "leaf", "grape", "orange"];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rand = (max, random = Math.random) => Math.floor(random() * max);
const keyFor = (row, col) => `${row}:${col}`;

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function gridPosition(row, col) {
  const offset = row % 2 === 0 ? 0 : RADIUS;
  return {
    x: SIDE_PADDING + offset + col * RADIUS * 2,
    y: TOP_OFFSET + row * ROW_STEP
  };
}

function cellFromPoint(x, y) {
  let best = { row: 0, col: 0, distance: Number.POSITIVE_INFINITY };

  for (let row = 0; row < ROWS; row += 1) {
    const maxCols = row % 2 === 0 ? COLS : COLS - 1;
    for (let col = 0; col < maxCols; col += 1) {
      const point = gridPosition(row, col);
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance < best.distance) {
        best = { row, col, distance };
      }
    }
  }

  return { row: best.row, col: best.col };
}

function neighbors(row, col) {
  const even = row % 2 === 0;
  const options = even
    ? [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col - 1],
        [row - 1, col],
        [row + 1, col - 1],
        [row + 1, col]
      ]
    : [
        [row, col - 1],
        [row, col + 1],
        [row - 1, col],
        [row - 1, col + 1],
        [row + 1, col],
        [row + 1, col + 1]
      ];

  return options.filter(([r, c]) => {
    const maxCols = r % 2 === 0 ? COLS : COLS - 1;
    return r >= 0 && r < ROWS && c >= 0 && c < maxCols;
  });
}

function createBubble(row, col, colorIndex = rand(COLORS.length), stableId = "") {
  return {
    id: stableId || `${row}-${col}-${Date.now()}-${Math.random()}`,
    row,
    col,
    colorIndex
  };
}

function makeInitialGrid(level = 1) {
  const random = seededRandom(20260514 + level * 101);
  const rows = Math.min(INITIAL_ROWS + Math.floor(level / 3), 9);
  const bubbles = [];

  for (let row = 0; row < rows; row += 1) {
    const maxCols = row % 2 === 0 ? COLS : COLS - 1;
    for (let col = 0; col < maxCols; col += 1) {
      if (row > 2 && random() < 0.14) continue;
      bubbles.push(createBubble(row, col, rand(COLORS.length, random), `initial-${level}-${row}-${col}`));
    }
  }

  return bubbles;
}

function findCluster(grid, startBubble, sameColorOnly = true) {
  const map = new Map(grid.map((bubble) => [keyFor(bubble.row, bubble.col), bubble]));
  const seen = new Set([keyFor(startBubble.row, startBubble.col)]);
  const stack = [startBubble];
  const cluster = [];

  while (stack.length) {
    const current = stack.pop();
    cluster.push(current);

    for (const [row, col] of neighbors(current.row, current.col)) {
      const key = keyFor(row, col);
      if (seen.has(key)) continue;
      const next = map.get(key);
      if (!next) continue;
      if (sameColorOnly && next.colorIndex !== startBubble.colorIndex) continue;
      seen.add(key);
      stack.push(next);
    }
  }

  return cluster;
}

function findFloating(grid) {
  const map = new Map(grid.map((bubble) => [keyFor(bubble.row, bubble.col), bubble]));
  const connected = new Set();
  const stack = grid.filter((bubble) => bubble.row === 0);

  for (const bubble of stack) {
    connected.add(keyFor(bubble.row, bubble.col));
  }

  while (stack.length) {
    const current = stack.pop();
    for (const [row, col] of neighbors(current.row, current.col)) {
      const key = keyFor(row, col);
      if (connected.has(key)) continue;
      const next = map.get(key);
      if (!next) continue;
      connected.add(key);
      stack.push(next);
    }
  }

  return grid.filter((bubble) => !connected.has(keyFor(bubble.row, bubble.col)));
}

function shade(hex, amount) {
  const value = hex.replace("#", "");
  const number = parseInt(value, 16);
  const r = clamp((number >> 16) + amount, 0, 255);
  const g = clamp(((number >> 8) & 255) + amount, 0, 255);
  const b = clamp((number & 255) + amount, 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawBubble(ctx, x, y, colorIndex, scale = 1, wink = false) {
  const radius = RADIUS * scale;
  const color = COLORS[colorIndex];
  const gradient = ctx.createRadialGradient(
    x - radius * 0.35,
    y - radius * 0.45,
    radius * 0.1,
    x,
    y,
    radius
  );

  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.16, shade(color, 70));
  gradient.addColorStop(0.58, color);
  gradient.addColorStop(1, shade(color, -46));

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.lineWidth = Math.max(2, 3 * scale);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x - radius * 0.24, y - radius * 0.1, radius * 0.1, 0, Math.PI * 2);
  ctx.arc(x + radius * 0.24, y - radius * 0.1, radius * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(28, 39, 84, 0.74)";
  ctx.fill();

  if (wink) {
    ctx.beginPath();
    ctx.moveTo(x + radius * 0.12, y - radius * 0.11);
    ctx.lineTo(x + radius * 0.36, y - radius * 0.06);
    ctx.lineWidth = 2.4 * scale;
    ctx.strokeStyle = "rgba(28, 39, 84, 0.74)";
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(x, y + radius * 0.12, radius * 0.22, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.lineWidth = 2.2 * scale;
  ctx.strokeStyle = "rgba(28, 39, 84, 0.56)";
  ctx.stroke();
  ctx.restore();
}

function drawStar(ctx, x, y, radius, color, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const length = i % 2 === 0 ? radius : radius * 0.45;
    const angle = (Math.PI * 2 * i) / 10 - Math.PI / 2;
    ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function GameCanvas({
  grid,
  active,
  currentColor,
  angle,
  particles,
  feedback,
  onPointerAim,
  onShoot
}) {
  const canvasRef = useRef(null);
  const dprRef = useRef(1);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = dprRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WIDTH, HEIGHT);

    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#fdf7ff");
    sky.addColorStop(0.45, "#e5fbff");
    sky.addColorStop(1, "#fff7dc");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.save();
    ctx.globalAlpha = 0.58;
    for (let i = 0; i < 10; i += 1) {
      const x = 60 + i * 72;
      const y = 36 + Math.sin(i * 1.7) * 10;
      drawStar(ctx, x, y, 9 + (i % 3) * 3, COLORS[i % COLORS.length], i * 0.3);
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = "rgba(76, 96, 180, 0.16)";
    ctx.lineWidth = 2;
    for (let row = 0; row < ROWS; row += 1) {
      const maxCols = row % 2 === 0 ? COLS : COLS - 1;
      for (let col = 0; col < maxCols; col += 1) {
        const { x, y } = gridPosition(row, col);
        ctx.beginPath();
        ctx.arc(x, y, RADIUS * 0.74, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (const bubble of grid) {
      const { x, y } = gridPosition(bubble.row, bubble.col);
      drawBubble(ctx, x, y, bubble.colorIndex, 1, bubble.id.length % 3 === 0);
    }

    const radians = (angle * Math.PI) / 180;
    const aimEnd = {
      x: SHOOTER.x + Math.cos(radians) * 620,
      y: SHOOTER.y + Math.sin(radians) * 620
    };
    ctx.save();
    ctx.setLineDash([14, 14]);
    ctx.lineCap = "round";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(48, 59, 125, 0.28)";
    ctx.beginPath();
    ctx.moveTo(SHOOTER.x, SHOOTER.y);
    ctx.lineTo(aimEnd.x, aimEnd.y);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(SHOOTER.x, SHOOTER.y);
    ctx.rotate(radians + Math.PI / 2);
    ctx.fillStyle = "#5141b8";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-18, -30, 36, 84, 18);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawBubble(
      ctx,
      active ? active.x : SHOOTER.x,
      active ? active.y : SHOOTER.y,
      active ? active.colorIndex : currentColor,
      active ? 0.98 : 1.08,
      true
    );

    for (const particle of particles) {
      ctx.save();
      ctx.globalAlpha = particle.life;
      if (particle.kind === "star") {
        drawStar(
          ctx,
          particle.x,
          particle.y,
          particle.size,
          COLORS[particle.colorIndex],
          particle.spin
        );
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[particle.colorIndex];
        ctx.fill();
      }
      ctx.restore();
    }

    if (feedback) {
      ctx.save();
      ctx.globalAlpha = feedback.life;
      ctx.font = "800 42px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = feedback.color;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 8;
      ctx.strokeText(feedback.text, feedback.x, feedback.y);
      ctx.fillText(feedback.text, feedback.x, feedback.y);
      ctx.restore();
    }
  }, [active, angle, currentColor, feedback, grid, particles]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    dprRef.current = dpr;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    paint();
  }, [paint]);

  useEffect(() => {
    paint();
  }, [paint]);

  const getPoint = useCallback((event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const source = event.touches?.[0] ?? event.changedTouches?.[0] ?? event;
    return {
      x: ((source.clientX - rect.left) / rect.width) * WIDTH,
      y: ((source.clientY - rect.top) / rect.height) * HEIGHT
    };
  }, []);

  const handleMove = useCallback(
    (event) => {
      onPointerAim(getPoint(event));
    },
    [getPoint, onPointerAim]
  );

  const handleShoot = useCallback(
    (event) => {
      event.preventDefault();
      const point = getPoint(event);
      onPointerAim(point);
      onShoot();
    },
    [getPoint, onPointerAim, onShoot]
  );

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      aria-label="Bubble Pop Carnival game board"
      onMouseMove={handleMove}
      onClick={handleShoot}
      onTouchMove={handleMove}
      onTouchStart={handleMove}
      onTouchEnd={handleShoot}
      role="img"
    />
  );
}

export default function BubbleShooterPage() {
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [shots, setShots] = useState(0);
  const [grid, setGrid] = useState(() => makeInitialGrid(1));
  const [currentColor, setCurrentColor] = useState(1);
  const [nextColor, setNextColor] = useState(4);
  const [angle, setAngle] = useState(-90);
  const [active, setActive] = useState(null);
  const [particles, setParticles] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [status, setStatus] = useState("ready");
  const gridRef = useRef(grid);
  const activeRef = useRef(active);
  const nextColorRef = useRef(nextColor);
  const currentColorRef = useRef(currentColor);
  const angleRef = useRef(angle);
  const statusRef = useRef(status);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    nextColorRef.current = nextColor;
  }, [nextColor]);

  useEffect(() => {
    currentColorRef.current = currentColor;
  }, [currentColor]);

  useEffect(() => {
    angleRef.current = angle;
  }, [angle]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const remainingColors = useMemo(() => {
    const used = new Set(grid.map((bubble) => bubble.colorIndex));
    return COLORS.map((color, index) => ({ color, index })).filter(({ index }) => used.has(index));
  }, [grid]);

  const goal = Math.max(0, grid.length);

  const burstAt = useCallback((bubbles, strong = false) => {
    const created = [];
    for (const bubble of bubbles) {
      const { x, y } = gridPosition(bubble.row, bubble.col);
      const count = strong ? 8 : 5;
      for (let i = 0; i < count; i += 1) {
        const direction = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * (strong ? 5.2 : 3.4);
        created.push({
          id: `${bubble.id}-${i}-${Math.random()}`,
          x,
          y,
          vx: Math.cos(direction) * speed,
          vy: Math.sin(direction) * speed - 1,
          life: 0.9 + Math.random() * 0.35,
          size: strong ? 4 + Math.random() * 8 : 3 + Math.random() * 5,
          colorIndex: bubble.colorIndex,
          spin: Math.random() * Math.PI,
          kind: i % 3 === 0 ? "star" : "dot"
        });
      }
    }
    setParticles((items) => [...items, ...created].slice(-180));
  }, []);

  const showFeedback = useCallback((text, x, y, color = "#5141b8") => {
    setFeedback({ text, x, y, color, life: 1 });
  }, []);

  const settleBubble = useCallback(
    (movingBubble) => {
      let target = cellFromPoint(movingBubble.x, movingBubble.y);
      const occupied = new Set(gridRef.current.map((bubble) => keyFor(bubble.row, bubble.col)));

      if (occupied.has(keyFor(target.row, target.col))) {
        let fallback = null;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const [row, col] of neighbors(target.row, target.col)) {
          const key = keyFor(row, col);
          if (occupied.has(key)) continue;
          const point = gridPosition(row, col);
          const distance = Math.hypot(point.x - movingBubble.x, point.y - movingBubble.y);
          if (distance < bestDistance) {
            fallback = { row, col };
            bestDistance = distance;
          }
        }
        target = fallback ?? target;
      }

      const placed = createBubble(target.row, target.col, movingBubble.colorIndex);
      const withPlaced = [...gridRef.current, placed];
      const cluster = findCluster(withPlaced, placed, true);
      let updated = withPlaced;
      let popped = [];

      if (cluster.length >= 3) {
        const clusterKeys = new Set(cluster.map((bubble) => keyFor(bubble.row, bubble.col)));
        updated = withPlaced.filter((bubble) => !clusterKeys.has(keyFor(bubble.row, bubble.col)));
        const floating = findFloating(updated);
        const floatingKeys = new Set(floating.map((bubble) => keyFor(bubble.row, bubble.col)));
        updated = updated.filter((bubble) => !floatingKeys.has(keyFor(bubble.row, bubble.col)));
        popped = [...cluster, ...floating];
        burstAt(popped, cluster.length >= 5);
        const gained = cluster.length * 25 + floating.length * 45;
        setScore((value) => value + gained);
        showFeedback(`+${gained}`, movingBubble.x, movingBubble.y - 22, COLORS[movingBubble.colorIndex]);
      } else {
        showFeedback("Boop!", movingBubble.x, movingBubble.y - 18, "#5141b8");
      }

      setGrid(updated);
      setShots((value) => value + 1);
      setCurrentColor(nextColorRef.current);
      setNextColor(rand(COLORS.length));
      setActive(null);

      if (updated.length === 0) {
        const nextLevel = level + 1;
        setLevel(nextLevel);
        setGrid(makeInitialGrid(nextLevel));
        setScore((value) => value + 500);
        showFeedback("Level Up!", WIDTH / 2, HEIGHT / 2, "#ff4f81");
      } else if (updated.some((bubble) => gridPosition(bubble.row, bubble.col).y > SHOOTER.y - 90)) {
        setStatus("over");
        showFeedback("Try Again!", WIDTH / 2, HEIGHT / 2, "#ff4f81");
      }
    },
    [burstAt, level, showFeedback]
  );

  const aimAt = useCallback((point) => {
    if (statusRef.current === "over") return;
    const degrees = (Math.atan2(point.y - SHOOTER.y, point.x - SHOOTER.x) * 180) / Math.PI;
    setAngle(clamp(degrees, MIN_AIM, MAX_AIM));
  }, []);

  const shoot = useCallback(() => {
    if (activeRef.current || statusRef.current === "over") return;
    const radians = (angleRef.current * Math.PI) / 180;
    setActive({
      x: SHOOTER.x,
      y: SHOOTER.y,
      vx: Math.cos(radians) * SPEED,
      vy: Math.sin(radians) * SPEED,
      colorIndex: currentColorRef.current
    });
  }, []);

  const restart = useCallback(() => {
    setLevel(1);
    setScore(0);
    setShots(0);
    setGrid(makeInitialGrid(1));
    setCurrentColor(rand(COLORS.length));
    setNextColor(rand(COLORS.length));
    setActive(null);
    setParticles([]);
    setFeedback(null);
    setStatus("ready");
    setAngle(-90);
  }, []);

  useEffect(() => {
    let frame = 0;
    let raf = 0;

    const tick = () => {
      frame += 1;

      setActive((bubble) => {
        if (!bubble) return bubble;

        let next = {
          ...bubble,
          x: bubble.x + bubble.vx,
          y: bubble.y + bubble.vy
        };

        if (next.x <= SIDE_PADDING || next.x >= WIDTH - SIDE_PADDING) {
          next.vx *= -1;
          next.x = clamp(next.x, SIDE_PADDING, WIDTH - SIDE_PADDING);
        }

        const hitTop = next.y <= TOP_OFFSET - RADIUS * 0.25;
        const hitBubble = gridRef.current.some((item) => {
          const point = gridPosition(item.row, item.col);
          return Math.hypot(point.x - next.x, point.y - next.y) < RADIUS * 1.72;
        });

        if (hitTop || hitBubble) {
          settleBubble(next);
          return null;
        }

        return next;
      });

      setParticles((items) =>
        items
          .map((particle) => ({
            ...particle,
            x: particle.x + particle.vx,
            y: particle.y + particle.vy,
            vy: particle.vy + 0.08,
            spin: particle.spin + 0.08,
            life: particle.life - 0.018,
            size: particle.size * 0.992
          }))
          .filter((particle) => particle.life > 0 && particle.y < HEIGHT + 30)
      );

      if (frame % 2 === 0) {
        setFeedback((item) =>
          item
            ? {
                ...item,
                y: item.y - 0.8,
                life: item.life - 0.025
              }
            : null
        );
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [settleBubble]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "ArrowLeft") {
        setAngle((value) => clamp(value - 5, MIN_AIM, MAX_AIM));
      }
      if (event.key === "ArrowRight") {
        setAngle((value) => clamp(value + 5, MIN_AIM, MAX_AIM));
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        shoot();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shoot]);

  return (
    <main className="game-shell">
      <section className="game-stage" aria-label="Bubble Pop Carnival">
        <div className="brand-row">
          <div>
            <p className="eyebrow">Bubble Pop Carnival</p>
            <h1>Color Blasts Await</h1>
          </div>
          <button className="restart-button" onClick={restart} type="button">
            Restart
          </button>
        </div>

        <div className="game-layout">
          <div className="canvas-wrap">
            <GameCanvas
              active={active}
              angle={angle}
              currentColor={currentColor}
              feedback={feedback}
              grid={grid}
              onPointerAim={aimAt}
              onShoot={shoot}
              particles={particles}
            />
          </div>

          <aside className="hud" aria-label="Game status">
            <div className="hud-tile score">
              <span>Score</span>
              <strong>{score.toLocaleString()}</strong>
            </div>
            <div className="hud-grid">
              <div className="hud-tile">
                <span>Level</span>
                <strong>{level}</strong>
              </div>
              <div className="hud-tile">
                <span>Shots</span>
                <strong>{shots}</strong>
              </div>
            </div>
            <div className="next-panel">
              <span>Next</span>
              <div
                className="next-bubble"
                style={{ "--bubble": COLORS[nextColor] }}
                aria-label={`${COLOR_NAMES[nextColor]} bubble next`}
              />
            </div>
            <div className="palette-panel">
              {remainingColors.map(({ color, index }) => (
                <span
                  className="palette-dot"
                  key={color}
                  style={{ "--dot": color }}
                  aria-label={`${COLOR_NAMES[index]} bubbles remain`}
                />
              ))}
            </div>
            <div className={status === "over" ? "status-pill danger" : "status-pill"}>
              {status === "over" ? "Game Over" : `${goal} bubbles left`}
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
