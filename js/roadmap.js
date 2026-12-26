import { init, state, T, loc, statusTag, STATUS_TEXT } from "./common.js";
import { milestoneStatus } from "./calculations.js";

let items = [];
let selected = null;

init(() => {
  fillStatusFilter();
  document.getElementById("f-roadmap-status").addEventListener("change", render);
  document.getElementById("timeline").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-index]");
    if (!btn) return;
    selected = Number(btn.dataset.index);
    showDetail();
  });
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
      current: null,
      target: c.targets.renewable_overseas_2040_pct,
      latestYear: 2024,
      targetYear: 2040,
      source: { "zh-TW": "玉山公開目標", en: "E.SUN published target" },
    },
    {
      year: 2050,
      title: { "zh-TW": "達成淨零碳排", en: "Net-zero carbon emissions" },
      current: null,
      target: 100,
      latestYear: 2024,
      targetYear: c.targets.net_zero_year,
      source: { "zh-TW": "玉山公開目標", en: "E.SUN published target" },
    },
  ];

  items = raw.map((m) => ({
    ...m,
    computed: m.status ?? milestoneStatus(m),
  }));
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
    "zh-TW": "狀態依公開數據與目標年計算。點選節點查看來源。",
    en: "Status is calculated from published figures and target years. Select a node to see its source.",
  });

  document.getElementById("timeline").innerHTML = items
    .map(
      (m, i) => `
    <li class="timeline__item" ${filter === "all" || m.computed === filter ? "" : "hidden"}>
      <button type="button" class="timeline__node" data-index="${i}"
        data-status="${m.computed.replace("_", "-")}"
        aria-label="${m.year}: ${loc(m.title)}"
        aria-pressed="${selected === i}"></button>
      <span class="timeline__year">${m.year}</span>
    </li>`
    )
    .join("");

  showDetail();
}

function showDetail() {
  const card = document.getElementById("milestone-detail");
  const m = selected != null ? items[selected] : null;
  if (!m) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  const current =
    m.current == null
      ? loc({ "zh-TW": "尚無公開數據", en: "No published figure yet" })
      : `${m.current}%`;
  card.innerHTML = `
    <div class="card__title">${m.year}</div>
    <h2>${loc(m.title)}</h2>
    <p class="detail-row">${statusTag(m.computed)}</p>
    <p class="detail-row"><strong>${T("target_prefix")}:</strong> ${m.target != null ? `${m.target}%` : "—"}</p>
    <p class="detail-row"><strong>${loc({ "zh-TW": "目前數值", en: "Current value" })}:</strong> ${current}</p>
    <p class="card__footnote">${loc({ "zh-TW": "來源：", en: "Source: " })}${loc(m.source)}</p>`;
}
