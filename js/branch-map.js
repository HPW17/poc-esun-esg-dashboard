import { loc, BRANCH_STATUS, cssVar } from "./common.js";

// Colours read from theme variables, so they follow light and dark mode.
export const BRANCH_COLORS = {
  get Certified() { return cssVar("--primary"); },
  get "In progress"() { return cssVar("--accent"); },
  get "Not started"() { return cssVar("--target"); },
};

// Ministry of the Interior county boundaries, stored locally (see data/LICENSE-taiwan-atlas.txt).
const MAP_URL = "data/taiwan-counties.json";

// Geographic view window (degrees). Includes Penghu, excludes Kinmen and Matsu.
const MIN_LNG = 119.3;
const MAX_LNG = 122.1;
const MIN_LAT = 21.8;
const MAX_LAT = 25.4;

// Equirectangular projection, corrected for latitude.
const KX = Math.cos((((MIN_LAT + MAX_LAT) / 2) * Math.PI) / 180);
const UNITS_W = (MAX_LNG - MIN_LNG) * KX;
const UNITS_H = MAX_LAT - MIN_LAT;

// Spacing between branches in the same district, in degrees.
const JITTER_LNG = 0.025;
const JITTER_LAT = 0.02;

const HIT_RADIUS = 14;
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;
const ZOOM_STEP = 1.15;
const DRAG_THRESHOLD = 4;

let canvas, ctx, tooltip, onSelect = () => {};
let branches = [];
let points = [];                 // unzoomed pixel positions
let features = null;
let basePxPerUnit = 1;
let view = { k: 1, x: 0, y: 0 }; // zoom factor and pan offset, in CSS pixels
let hover = null;
let drag = null;
let suppressClick = false;

export function mountBranchMap(el, tip, selectHandler) {
  canvas = el;
  ctx = el.getContext("2d");
  tooltip = tip;
  onSelect = selectHandler;

  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("mousedown", onDown);
  el.addEventListener("mouseleave", onLeave);
  el.addEventListener("click", onClick);
  el.addEventListener("dblclick", resetView);
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  window.addEventListener("resize", refreshBranchMap);
  window.addEventListener("themechange", () => draw());

  loadMap();
}

export function updateBranchMap(list) {
  branches = list;
  layout();
  draw();
}

export function refreshBranchMap() {
  if (!canvas) return;
  size();
  clampView();
  layout();
  draw();
}

async function loadMap() {
  try {
    const res = await fetch(MAP_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const topo = await res.json();
    // Expected object name is "counties". If it differs, check Object.keys(topo.objects).
    features = topojson.feature(topo, topo.objects.counties).features;
    draw();
  } catch (err) {
    console.error("Taiwan map failed to load; branch dots will still show.", err);
  }
}

// ---- Projection ----

function toBase(lng, lat) {
  return {
    x: (lng - MIN_LNG) * KX * basePxPerUnit,
    y: (MAX_LAT - lat) * basePxPerUnit,
  };
}

function toScreen(p) {
  return { x: p.x * view.k + view.x, y: p.y * view.k + view.y };
}

// ---- Sizing and layout ----

function size() {
  const w = canvas.clientWidth;
  if (!w) return;
  const dpr = window.devicePixelRatio || 1;
  const h = Math.round((w * UNITS_H) / UNITS_W);
  basePxPerUnit = w / UNITS_W;
  canvas.style.height = `${h}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function layout() {
  const seen = {};
  points = [];
  for (const b of branches) {
    if (!b.approx_coords) {
      console.warn(`${b.name} has no approx_coords; skipped on map.`);
      continue;
    }
    const key = b.district ?? b.region;
    const i = (seen[key] = (seen[key] ?? -1) + 1);
    const lng = b.approx_coords.lng + ((i % 3) - 1) * JITTER_LNG;
    const lat = b.approx_coords.lat - Math.floor(i / 3) * JITTER_LAT;
    points.push({ branch: b, ...toBase(lng, lat) });
  }
}

// ---- Zoom and pan ----

function clampView() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (view.k <= MIN_ZOOM) {
    view = { k: MIN_ZOOM, x: 0, y: 0 };
    return;
  }
  view.x = clamp(view.x, w * (1 - view.k), 0);
  view.y = clamp(view.y, h * (1 - view.k), 0);
}

function zoomAt(cx, cy, factor) {
  const newK = clamp(view.k * factor, MIN_ZOOM, MAX_ZOOM);
  const ratio = newK / view.k;
  view.x = cx - (cx - view.x) * ratio;
  view.y = cy - (cy - view.y) * ratio;
  view.k = newK;
  clampView();
  draw();
}

function resetView() {
  view = { k: 1, x: 0, y: 0 };
  draw();
}

function onWheel(e) {
  e.preventDefault();
  const { x, y } = pos(e);
  zoomAt(x, y, e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
}

function onDown(e) {
  if (e.button !== 0) return;
  suppressClick = false;
  drag = { startX: e.clientX, startY: e.clientY, originX: view.x, originY: view.y, moved: false };
}

function onUp() {
  if (!drag) return;
  suppressClick = drag.moved;
  drag = null;
  canvas.style.cursor = hover ? "pointer" : "default";
}

function onLeave() {
  if (drag) return;
  hover = null;
  tooltip.hidden = true;
  draw();
}

// ---- Hover, click and drawing ----

function onMove(e) {
  if (drag) {
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    canvas.style.cursor = "grabbing";
    view.x = drag.originX + dx;
    view.y = drag.originY + dy;
    clampView();
    tooltip.hidden = true;
    draw();
    return;
  }
  if (e.target !== canvas) return;

  const { x, y } = pos(e);
  hover = nearest(x, y);
  canvas.style.cursor = hover ? "pointer" : "default";
  if (hover) {
    const s = toScreen(hover);
    tooltip.hidden = false;
    tooltip.textContent = `${hover.branch.name} · ${loc(BRANCH_STATUS[hover.branch.status])}`;
    tooltip.style.left = `${Math.min(s.x + 12, canvas.clientWidth - 180)}px`;
    tooltip.style.top = `${s.y + 12}px`;
  } else {
    tooltip.hidden = true;
  }
  draw();
}

function onClick(e) {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  const { x, y } = pos(e);
  const hit = nearest(x, y);
  if (hit) onSelect(hit.branch);
}

function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function nearest(x, y) {
  let best = null;
  let bestDist = HIT_RADIUS;
  for (const p of points) {
    const s = toScreen(p);
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

function projectScreen(lng, lat) {
  return toScreen(toBase(lng, lat));
}

function tracePolygon(geom) {
  const polygons =
    geom.type === "Polygon" ? [geom.coordinates]
    : geom.type === "MultiPolygon" ? geom.coordinates
    : [];
  ctx.beginPath();
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach(([lng, lat], i) => {
        const { x, y } = projectScreen(lng, lat);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
  }
}

function draw() {
  if (!ctx || !canvas.clientWidth) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const primary = cssVar("--primary");
  ctx.clearRect(0, 0, w, h);

  if (features) {
    ctx.lineWidth = 1;
    for (const f of features) {
      tracePolygon(f.geometry);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = primary;
      ctx.fill("evenodd");
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = primary;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const surface = cssVar("--surface");
  for (const p of points) {
    const s = toScreen(p);
    const isHover = hover && hover.branch.branch_id === p.branch.branch_id;
    ctx.beginPath();
    ctx.arc(s.x, s.y, isHover ? 12 : 9, 0, Math.PI * 2);
    ctx.fillStyle = BRANCH_COLORS[p.branch.status] ?? cssVar("--target");
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = surface;
    ctx.stroke();
  }
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}
