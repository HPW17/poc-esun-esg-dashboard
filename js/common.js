import { loadData, t } from "./data.js";

export const LAST_UPDATED = "2026-12-16";

export const state = {
  lang: localStorage.getItem("esg-lang") || "zh-TW",
  data: null,
};

export const STATUS_TEXT = {
  done: { "zh-TW": "已完成", en: "Done" },
  on_track: { "zh-TW": "進行中", en: "On track" },
  at_risk: { "zh-TW": "有風險", en: "At risk" },
  off_track: { "zh-TW": "落後目標", en: "Off track" },
  planned: { "zh-TW": "規劃中", en: "Planned" },
};

export const REGIONS = {
  North: { "zh-TW": "北部", en: "North" },
  Central: { "zh-TW": "中部", en: "Central" },
  South: { "zh-TW": "南部", en: "South" },
  East: { "zh-TW": "東部", en: "East" },
};

export const BRANCH_STATUS = {
  Certified: { "zh-TW": "已取得綠建築", en: "Certified" },
  "In progress": { "zh-TW": "進行中", en: "In progress" },
  "Not started": { "zh-TW": "未開始", en: "Not started" },
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const T = (key) => t(state.data.texts, state.lang, key);
export const loc = (obj) => obj[state.lang] ?? obj.en;
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function statusTag(status) {
  return `<span class="tag tag--${status.replace("_", "-")}">${loc(STATUS_TEXT[status])}</span>`;
}

export async function init(onReady) {
  try {
    state.data = await loadData();
  } catch (err) {
    console.error(err);
    document.querySelector(".content").insertAdjacentHTML(
      "afterbegin",
      `<div class="card"><p>Could not load dashboard data.</p><pre>${err.message}</pre></div>`
    );
    return;
  }
  applyLang();
  document.getElementById("lang-toggle")?.addEventListener("click", () => {
    state.lang = state.lang === "zh-TW" ? "en" : "zh-TW";
    localStorage.setItem("esg-lang", state.lang);
    applyLang();
    window.dispatchEvent(new Event("langchange"));
  });
  bindPanel();
  onReady();
}

export function applyLang() {
  document.documentElement.lang = state.lang === "zh-TW" ? "zh-Hant" : "en";
  document.title = T("site_title");
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = T(el.dataset.i18n);
  });
  const updated = document.getElementById("last-updated");
  if (updated) updated.textContent = `${T("last_updated")}: ${LAST_UPDATED}`;
  const toggle = document.getElementById("lang-toggle");
  if (toggle) toggle.textContent = state.lang === "zh-TW" ? "EN" : "中文";
}

export function countUp(el, to, decimals = 1, duration = 800) {
  if (reducedMotion) {
    el.textContent = to.toFixed(decimals);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    el.textContent = (to * p).toFixed(decimals);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function animateBar(el, percent) {
  requestAnimationFrame(() => {
    el.style.width = `${percent}%`;
  });
}

function bindPanel() {
  const panel = document.getElementById("panel");
  if (!panel) return;
  panel.querySelector(".panel__close").addEventListener("click", closePanel);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePanel();
  });
}

export function openPanel(html) {
  const panel = document.getElementById("panel");
  panel.querySelector(".panel__body").innerHTML = html;
  panel.dataset.open = "true";
  panel.setAttribute("aria-hidden", "false");
  panel.querySelector(".panel__close").focus();
}

export function closePanel() {
  const panel = document.getElementById("panel");
  if (!panel) return;
  panel.dataset.open = "false";
  panel.setAttribute("aria-hidden", "true");
}
