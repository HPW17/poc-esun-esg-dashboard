import { loc, BRANCH_STATUS } from "./common.js";

export const BRANCH_COLORS = {
  Certified: "#0B8F7A",
  "In progress": "#8E7328",
  "Not started": "#9AA3AD",
};

// Ministry of the Interior county boundaries, distributed via taiwan-atlas (MIT).
// Data: 內政部國土測繪中心 (Open Government Data License v1.0).
const MAP_URL = "https://cdn.jsdelivr.net/npm/taiwan-atlas/counties-10t.json";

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

let canvas, ctx, tooltip, onSelect = () => {};
let branches = [];
let points = [];
let hover = null;
let features = null;
let pxPerUnit = 1;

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
    const { x, y } = pos(e);
    const hit = nearest(x, y);
    if (hit) onSelect(hit.branch);
  });

  window.addEventListener("resize", refreshBranchMap);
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
    refreshBranchMap();
  } catch (err) {
    console.error("Taiwan map failed to load; branch dots will still show.", err);
  }
}

function toPixel(lng, lat) {
  return {
    x: (lng - MIN_LNG) * KX * pxPerUnit,
    y: (MAX_LAT - lat) * pxPerUnit,
  };
}

function pos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function size() {
  const w = canvas.clientWidth;
  if (!w) return;
  const dpr = window.devicePixelRatio || 1;
  const h = Math.round((w * UNITS_H) / UNITS_W);
  pxPerUnit = w / UNITS_W;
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
    points.push({ branch: b, ...toPixel(lng, lat) });
  }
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

function tracePolygon(geom) {
  const polygons =
    geom.type === "Polygon" ? [geom.coordinates]
    : geom.type === "MultiPolygon" ? geom.coordinates
    : [];
  ctx.beginPath();
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach(([lng, lat], i) => {
        const { x, y } = toPixel(lng, lat);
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
  ctx.clearRect(0, 0, w, h);

  if (features) {
    ctx.fillStyle = "rgba(11,143,122,0.08)";
    ctx.strokeStyle = "rgba(11,143,122,0.45)";
    ctx.lineWidth = 1;
    for (const f of features) {
      tracePolygon(f.geometry);
      ctx.fill("evenodd");
      ctx.stroke();
    }
  }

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
