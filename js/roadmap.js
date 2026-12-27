import { init, state, T, loc, statusTag, STATUS_TEXT } from "./common.js";
import { milestoneStatus } from "./calculations.js";

let items = [];

init(() => {
  fillStatusFilter();
  document.getElementById("f-roadmap-status").addEventListener("change", render);
  render();
  window.addEventListener("langchange", () => {
    fillStatusFilter();
    render();
  });
});

function fillStatusFilter() {
  const sel = document.getElementById("f-roadmap-status");
  const current = sel.value || "all";
  const options = [["all", T("all")], ...["done", "on_track", "planned"].map((k) => [k, loc(STATUS_TEXT[k])])];
  sel.innerHTML = options.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  sel.value = current;
}

function buildItems() {
  const { published: p, config: c } = state.data;
  const raw = [
    {
      year: 2021,
      title: { "zh-TW": "承諾 1.5°C 科學基礎減碳目標", en: "Committed to the 1.5°C science-based target" },
      status: "done",
      target: null,
      current: null,
      source: { "zh-TW": "玉山 2021 年公開新聞稿", en: "E.SUN press release, 2021" },
    },
    {
      year: 2024,
      title: { "zh-TW": "範疇一＋二減量已超過 2030 年 SBT 目標", en: "Scope 1+2 reduction beyond the 2030 SBT" },
      current: p.scope12.reduction_pct_vs_base["2024"],
      target: c.targets.scope12_reduction_2030_pct,
      latestYear: 2024,
      targetYear: 2030,
      source: { "zh-TW": "玉山公開數據（2024 年）", en: "E.SUN published figures (2024)" },
    },
    {
      year: 2027,
      title: { "zh-TW": "自有獨棟建築全數達綠建築標準", en: "All owned standalone buildings green-certified" },
      current: p.green_building_compliance.value_pct,
      target: c.targets.green_buildings_2027_pct,
      latestYear: 2025,
      targetYear: 2027,
      source: { "zh-TW": "玉山公開數據（2025 年 10 月）", en: "E.SUN published figures (Oct 2025)" },
    },
    {
      year: 2030,
      title: { "zh-TW": "國內據點 100% 使用再生能源", en: "100% renewable power at domestic branches" },
      current: p.renewable_share_domestic.value_pct,
      target: c.targets.renewable_domestic_2030_pct,
      latestYear: 2024,
      targetYear: 2030,
      source: { "zh-TW": "玉山公開數據（2024 年）", en: "E.SUN published figures (2024)" },
    },
    {
      year: 2040,
      title: { "zh-TW": "海外據點 100% 使用再生能源", en: "100% renewable power at overseas branches" },
      current: c.targets.overseas_renewable_illustrative_pct,
      illustrative: true,
      target: c.targets.renewable_overseas_2040_pct,
      latestYear: 2024,
      targetYear: 2040,
      source: { "zh-TW": "玉山公開目標；目前數值為示意", en: "E.SUN published target; current value illustrative" },
    },
    {
      year: 2050,
      title: { "zh-TW": "達成淨零碳排", en: "Net-zero carbon emissions" },
      current: 15,
      illustrative: true,
      target: 100,
      latestYear: 2024,
      targetYear: c.targets.net_zero_year,
      source: { "zh-TW": "玉山公開目標；目前數值為示意", en: "E.SUN published target; current value illustrative" },
    },
  ];

  items = raw.map((m) => ({
    ...m,
    computed: m.status ?? milestoneStatus(m),
    pct: progressOf(m),
  }));
}

// Percent complete: done = 100; otherwise current ÷ target, capped at 100.
function progressOf(m) {
  if (m.status === "done") return 100;
  if (m.current != null && m.target) return Math.min(100, Math.round((m.current / m.target) * 100));
  return null;
}

function render() {
  buildItems();
  const filter = document.getElementById("f-roadmap-status").value || "all";
  const onTrack = items.filter((m) => m.computed === "done" || m.computed === "on_track").length;

  document.getElementById("headline").textContent = loc({
    "zh-TW": `${items.length} 個里程碑中，${onTrack} 個已完成或進行中`,
    en: `${onTrack} of ${items.length} milestones are done or on track`,
  });
  document.getElementById("lead").textContent = loc({
    "zh-TW": "狀態與完成百分比依公開數據與目標年計算；標示「示意」的數字僅供參考。",
    en: "Status and completion are calculated from published figures and target years. Figures marked illustrative are for reference only.",
  });

  const illustrative = loc({ "zh-TW": "示意", en: "illustrative" });
  const noData = loc({ "zh-TW": "尚無數據", en: "No data yet" });

  document.getElementById("timeline").innerHTML = items
    .map((m) => {
      const hidden = filter === "all" || m.computed === filter ? "" : " hidden";
      const pctText = m.pct == null ? noData : `${m.pct}%${m.illustrative ? ` (${illustrative})` : ""}`;
      const target = m.target != null ? `${m.target}%` : "—";
      const current =
        m.current == null
          ? loc({ "zh-TW": "尚無公開數據", en: "No published figure yet" })
          : `${m.current}%${m.illustrative ? ` (${illustrative})` : ""}`;
      return `
    <li class="milestone"${hidden}>
      <div class="milestone__year">${m.year}</div>
      <div class="milestone__body">
        <h2 class="milestone__title">${loc(m.title)}</h2>
        <p class="milestone__meta">${statusTag(m.computed)}</p>
        <div class="milestone__progress">
          <div class="progress"><div class="progress__bar" style="width:${m.pct ?? 0}%"></div></div>
          <span>${pctText}</span>
        </div>
        <p class="milestone__detail"><strong>${T("target_prefix")}:</strong> ${target} · <strong>${loc({ "zh-TW": "目前數值", en: "Current value" })}:</strong> ${current}</p>
        <p class="card__footnote">${loc({ "zh-TW": "來源：", en: "Source: " })}${loc(m.source)}</p>
      </div>
    </li>`;
    })
    .join("");
}
