import { loc, BRANCH_STATUS } from "./common.js";

export const BRANCH_COLORS = {
  Certified: "#0B8F7A",
  "In progress": "#8E7328",
  "Not started": "#9AA3AD",
};

// Schematic anchor positions (fractions of canvas width and height).
const ANCHORS = {
  North: [0.5, 0.2],
  Central: [0.42, 0.47],
  South: [0.46, 0.76],
  East: [0.82, 0.47],
};

// Rough, simplified outline of the main island. Schematic only.
const OUTLINE = [
  [0.52, 0.05], [0.6, 0.12], [0.62, 0.3], [0.66, 0.45], [0.6, 0.6],
  [0.55, 0.8], [0.5, 0.95], [0.42, 0.85], [0.4, 0.65], [0.36, 0.45],
  [0.38, 0.25], [0.45, 0.1],
];

const HIT_RADIUS = 14;

let canvas, ctx, tooltip, onSelect = () => {};
let branches = [];
let points = [];
let hover = null;

export function mountBranchMap(el, tip, selectHandler) {
  canvas = el;
  ctx = el.getContext("2d");
  tooltip = tip;
  onSelect = selectHandler;

  el.addEventListener("mousemove", (e) => {
    const { x, y } = pos(e);
    hover = nearest(x, y);
    el.style.cursor = hover ? "pointer" : "default";
    if (hover) {
      tooltip.hidden = false;
      tooltip.textContent = `${hover.branch.name} · ${loc(BRANCH_STATUS[hover.branch.status])}`;
      tooltip.style.left = `${Math.min(x + 12, el.clientWidth - 180)}px`;
      tooltip.style.top = `${y + 12}px`;
    } else {
      tooltip.hidden = true;
    }
    draw();
  });

  el.addEventListener("mouseleave", () => {
    hover = null;
    tooltip.hidden = true;
    draw();
  });

  el.addEventListener("click", (e) => {
    const hit = nearest(...Object.values(pos(e)));
    if (hit) onSelect(hit.branch);
  });

  window.addEventListener("resize", refreshBranchMap);
}

export function updateBranchMap(list) {
  branches = list;
  layout();
  draw();
}

export function refreshBranchMap() {
  if (!canvas) return;
  size();
  layout();
  draw();
}

function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function size() {
  const w = canvas.clientWidth;
  if (!w) return;
  const dpr = window.devicePixelRatio || 1;
  const h = Math.round(w * 0.85);
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function layout() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const seen = {};
  points = branches.map((b) => {
    const i = (seen[b.region] = (seen[b.region] ?? -1) + 1);
    const [ax, ay] = ANCHORS[b.region] ?? [0.5, 0.5];
    return {
      branch: b,
      x: (ax + ((i % 3) - 1) * 0.07) * w,
      y: (ay + Math.floor(i / 3) * 0.07) * h,
    };
  });
}

function nearest(x, y) {
  let best = null;
  let bestDist = HIT_RADIUS;
  for (const p of points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

function draw() {
  if (!ctx || !canvas.clientWidth) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);

  ctx.beginPath();
  OUTLINE.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * w, y * h) : ctx.lineTo(x * w, y * h)));
  ctx.closePath();
  ctx.fillStyle = "rgba(11,143,122,0.07)";
  ctx.fill();
  ctx.strokeStyle = "rgba(11,143,122,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (const p of points) {
    const isHover = hover && hover.branch.branch_id === p.branch.branch_id;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isHover ? 12 : 9, 0, Math.PI * 2);
    ctx.fillStyle = BRANCH_COLORS[p.branch.status] ?? "#9AA3AD";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }
}
