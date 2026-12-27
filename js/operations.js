import { init, state, T, loc, openPanel, REGIONS, BRANCH_STATUS, cssVar } from "./common.js";
import {
  filterBranches,
  averageRenewableShare,
  monthlyKwhTotals,
  branchEmissionsKg,
  countByStatus,
  yearsToTarget,
  renewablePath,
} from "./calculations.js";
import { mountBranchMap, updateBranchMap, refreshBranchMap, BRANCH_COLORS } from "./branch-map.js";
import { renderProgressRing } from "./progress-ring.js";

const filters = { region: "all", status: "all", query: "" };
const MONTHS = {
  "zh-TW": ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const TREE_T_PER_YEAR = 0.02; // illustrative: tonnes of CO2 absorbed per tree per year

let kwhChart = null;
let panelChart = null;
let scenarioChart = null;
let scenarioList = [];

const fmt = (n) => Math.round(n).toLocaleString(state.lang === "zh-TW" ? "zh-TW" : "en-US");
const factor = () => state.data.config.grid_emission_factor.value;
const annualKwh = (b) => b.monthly_kwh.reduce((a, c) => a + c, 0);

// Convert a hex colour from the theme into rgba with a given opacity.
function withAlpha(hex, alpha) {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Chart.js text and grid colours follow the current theme.
function applyChartTheme() {
  Chart.defaults.color = cssVar("--ink-muted");
  Chart.defaults.borderColor = cssVar("--border");
}

init(() => {
  applyChartTheme();
  setupTabs();
  setupFilters();
  mountBranchMap(document.getElementById("branch-map"), document.getElementById("map-tooltip"), showBranch);
  fillFilterOptions();
  render();
  window.addEventListener("langchange", () => {
    fillFilterOptions();
    render();
  });
  window.addEventListener("themechange", () => {
    applyChartTheme();
    render();
  });
});

function setupTabs() {
  document.querySelectorAll('[role="tab"]').forEach((tab) => {
    tab.addEventListener("click", () => selectTab(tab));
  });
}

function selectTab(tab) {
  document.querySelectorAll('[role="tab"]').forEach((t) => {
    t.setAttribute("aria-selected", String(t === tab));
  });
  document.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
    panel.hidden = panel.id !== tab.getAttribute("aria-controls");
  });
  kwhChart?.resize();
  scenarioChart?.resize();
  if (tab.getAttribute("aria-controls") === "tab-buildings") refreshBranchMap();
}

function setupFilters() {
  document.getElementById("f-region").addEventListener("change", (e) => {
    filters.region = e.target.value;
    render();
  });
  document.getElementById("f-status").addEventListener("change", (e) => {
    filters.status = e.target.value;
    render();
  });
  document.getElementById("f-query").addEventListener("input", (e) => {
    filters.query = e.target.value;
    render();
  });

  const rows = document.getElementById("branch-rows");
  rows.addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-id]");
    if (row) showBranchById(row.dataset.id);
  });
  rows.addEventListener("keydown", (e) => {
    if (e.key === "Enter") e.target.closest("tr[data-id]")?.click();
  });
}

function fillFilterOptions() {
  const regionSel = document.getElementById("f-region");
  regionSel.innerHTML = [
    `<option value="all">${T("all")}</option>`,
    ...Object.entries(REGIONS).map(([v, l]) => `<option value="${v}">${loc(l)}</option>`),
  ].join("");
  regionSel.value = filters.region;

  const statusSel = document.getElementById("f-status");
  statusSel.innerHTML = [
    `<option value="all">${T("all")}</option>`,
    ...Object.entries(BRANCH_STATUS).map(([v, l]) => `<option value="${v}">${loc(l)}</option>`),
  ].join("");
  statusSel.value = filters.status;

  document.getElementById("f-query").placeholder = T("search_branch");
}

function render() {
  const all = state.data.branches.branches;
  const list = filterBranches(all, filters);
  const counts = countByStatus(list);

  document.getElementById("headline").textContent = loc({
    "zh-TW": `符合條件的 ${list.length} 間分行中，${counts.Certified ?? 0} 間已取得綠建築`,
    en: `${counts.Certified ?? 0} of ${list.length} branches in view are certified`,
  });
  document.getElementById("lead").textContent = loc({
    "zh-TW": "分行層級數據為示意；只有銀行整體的 2024 年數據為公開資料。",
    en: "Branch-level data is illustrative. Only the bank-wide 2024 figures are published.",
  });

  renderSummary(list);
  renderTable(list);
  renderKwhChart(list);
  renderRenewable(list);
  renderComparison();
  renderScenario(list);
  renderBuildings(list);
  updateBranchMap(list);
}

function renderSummary(list) {
  const kwh = list.reduce((s, b) => s + annualKwh(b), 0);
  const avg = averageRenewableShare(list);
  const tonnes = list.reduce((s, b) => s + branchEmissionsKg(b, factor()), 0) / 1000;

  document.getElementById("emissions-summary").innerHTML = [
    summaryCard({ "zh-TW": "年度用電量", en: "Annual Electricity Usage" }, `${fmt(kwh)} kWh`),
    summaryCard({ "zh-TW": "平均再生能源占比", en: "Average Renewable Energy Share" }, avg == null ? "—" : `${avg}%`),
    summaryCard({ "zh-TW": "估計排放量（公噸）", en: "Estimated Emissions (tons)" }, fmt(tonnes)),
  ].join("");
}

function summaryCard(label, value) {
  return `<article class="card"><div class="card__title">${loc(label)}</div><div class="kpi-number summary-value">${value}</div></article>`;
}

function renderTable(list) {
  const headers = [
    loc({ "zh-TW": "分行", en: "Branch" }),
    loc({ "zh-TW": "區域", en: "Region" }),
    loc({ "zh-TW": "狀態", en: "Status" }),
    loc({ "zh-TW": "年度用電 (kWh)", en: "Annual kWh" }),
    loc({ "zh-TW": "再生能源", en: "Renewable" }),
    loc({ "zh-TW": "估計排放 (t)", en: "Est. emissions (t)" }),
  ];
  document.getElementById("branch-head").innerHTML = `<tr>${headers
    .map((h, i) => `<th${i >= 3 ? ' class="num"' : ""}>${h}</th>`)
    .join("")}</tr>`;

  document.getElementById("branch-rows").innerHTML = list.length
    ? list
        .map(
          (b) => `
        <tr data-id="${b.branch_id}" tabindex="0">
          <td>${b.name}</td>
          <td>${loc(REGIONS[b.region])}</td>
          <td>${loc(BRANCH_STATUS[b.status])}</td>
          <td class="num">${fmt(annualKwh(b))}</td>
          <td class="num">${b.renewable_share}%</td>
          <td class="num">${(branchEmissionsKg(b, factor()) / 1000).toFixed(1)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6">${loc({ "zh-TW": "沒有符合條件的分行", en: "No branches match these filters" })}</td></tr>`;
}

function renderKwhChart(list) {
  kwhChart?.destroy();
  const primary = cssVar("--primary");
  document.getElementById("kwh-title").textContent = loc({
    "zh-TW": "篩選範圍內的月度用電量",
    en: "Monthly electricity in view (illustrative)",
  });
  kwhChart = new Chart(document.getElementById("kwh-chart"), {
    type: "line",
    data: {
      labels: MONTHS[state.lang],
      datasets: [
        {
          label: "kWh",
          data: monthlyKwhTotals(list),
          borderColor: primary,
          backgroundColor: withAlpha(primary, 0.12),
          fill: true,
          tension: 0.3,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } },
    },
  });
}

function renderRenewable(list) {
  const { renewable_share_domestic: r } = state.data.published;
  const target = state.data.config.targets.renewable_domestic_2030_pct;
  const avg = averageRenewableShare(list);

  renderProgressRing(document.getElementById("renew-ring"), {
    value: r.value_pct,
    target,
    label: loc({ "zh-TW": "國內再生能源占比環形圖", en: "Domestic renewable share ring" }),
  });

  document.getElementById("renew-title").textContent = loc({
    "zh-TW": `國內據點再生能源占比（${r.year} 年，已公開）`,
    en: `Domestic renewable share (${r.year}, published)`,
  });
  document.getElementById("renew-text").textContent = loc({
    "zh-TW": `${r.value_pct}%，2030 年目標 ${target}%`,
    en: `${r.value_pct}%, against a 2030 target of ${target}%`,
  });
  document.getElementById("renew-note").textContent = loc({
    "zh-TW": `目前僅有 2024 年的公開數據，因此沒有趨勢圖。篩選分行的平均占比為示意：${avg ?? "—"}%。`,
    en: `Only the 2024 figure is published, so there is no trend chart. The average for branches in view is illustrative: ${avg ?? "—"}%.`,
  });
}

function renderComparison() {
  const { renewable_share_domestic: r } = state.data.published;
  const overseas = state.data.config.targets.overseas_renewable_illustrative_pct;

  document.getElementById("domestic-pct").textContent = `${r.value_pct}%`;
  document.getElementById("overseas-pct").textContent = `${overseas}%`;
  document.getElementById("overseas-note").textContent = loc({
    "zh-TW": "海外據點（示意）",
    en: "Overseas branches (illustrative)",
  });

  requestAnimationFrame(() => {
    document.getElementById("domestic-bar").style.width = `${Math.min(100, r.value_pct)}%`;
    document.getElementById("overseas-bar").style.width = `${Math.min(100, overseas)}%`;
  });
}

function renderScenario(list) {
  const slider = document.getElementById("scenario-slider");
  scenarioList = list;

  const update = () => {
    const pace = Number(slider.value);
    const { renewable_share_domestic: r } = state.data.published;
    const { renewable_domestic_2030_pct: targetPct, renewable_domestic_2030_year: targetYear } =
      state.data.config.targets;
    const startPct = r.value_pct;
    const startYear = r.year;

    const reachYear = yearsToTarget(startPct, pace, targetPct, startYear);
    const gap = reachYear - targetYear;

    document.getElementById("scenario-label").textContent = loc({
      "zh-TW": `每年提高 ${pace} 個百分點`,
      en: `Raising the share by ${pace} points per year`,
    });
    document.getElementById("scenario-result").textContent = loc({
      "zh-TW": `按此速度，${reachYear} 年可達 ${targetPct}%（示意）`,
      en: `At this pace, ${targetPct}% is reached in ${reachYear} (illustrative)`,
    });
    document.getElementById("scenario-gap").textContent = loc({
      "zh-TW":
        gap === 0
          ? `恰好與 ${targetYear} 年目標同年達標`
          : gap < 0
            ? `比 ${targetYear} 年目標提早 ${-gap} 年`
            : `比 ${targetYear} 年目標晚 ${gap} 年`,
      en:
        gap === 0
          ? `Exactly on the ${targetYear} target year`
          : gap < 0
            ? `${-gap} years ahead of the ${targetYear} target`
            : `${gap} years behind the ${targetYear} target`,
    });

    const endYear = Math.max(reachYear, targetYear);
    const years = [];
    for (let y = startYear; y <= endYear; y++) years.push(y);
    const path = renewablePath(startPct, pace, targetPct, startYear, endYear).map((p) => p.pct);
    const straight = years.map((y) =>
      Math.min(targetPct, startPct + ((targetPct - startPct) * (y - startYear)) / (targetYear - startYear))
    );

    scenarioChart?.destroy();
    scenarioChart = new Chart(document.getElementById("scenario-chart"), {
      type: "line",
      data: {
        labels: years,
        datasets: [
          {
            label: loc({ "zh-TW": "情境路徑（示意）", en: "Scenario path (illustrative)" }),
            data: path,
            borderColor: cssVar("--primary"),
            tension: 0.2,
            pointRadius: 2,
          },
          {
            label: loc({ "zh-TW": "直線目標路徑", en: "Straight-line target path" }),
            data: straight,
            borderColor: cssVar("--accent"),
            borderDash: [6, 4],
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: "bottom" } },
        scales: { y: { min: 0, max: 100, title: { display: true, text: "%" } } },
      },
    });

    const kwh = scenarioList.reduce((sum, b) => sum + annualKwh(b), 0);
    const avoidedT = (kwh * factor() * (targetPct - startPct)) / 100 / 1000;
    const trees = avoidedT / TREE_T_PER_YEAR;
    document.getElementById("scenario-carbon").textContent = loc({
      "zh-TW": `達標後每年約減少 ${fmt(avoidedT)} 公噸排放，相當於約 ${fmt(trees)} 棵樹一年的吸收量（示意換算：每棵樹約 ${TREE_T_PER_YEAR} 公噸/年）`,
      en: `Once the target is met, about ${fmt(avoidedT)} t less emitted per year, roughly the annual uptake of ${fmt(trees)} trees (illustrative: ${TREE_T_PER_YEAR} t per tree per year)`,
    });
    document.getElementById("scenario-note").textContent = loc({
      "zh-TW": "依篩選範圍內分行的示意用電量與示意電網排放係數估算，僅供示意。",
      en: "Estimated from illustrative branch electricity in view and the illustrative grid factor. For illustration only.",
    });
  };

  if (!slider.dataset.bound) {
    slider.addEventListener("input", update);
    slider.dataset.bound = "true";
  }
  update();
}

function renderBuildings(list) {
  const { green_building_compliance: g, certified_green_branches: c } = state.data.published;
  const counts = countByStatus(list);

  document.getElementById("branch-map").setAttribute(
    "aria-label",
    loc({ "zh-TW": "分行示意地圖", en: "Schematic map of branches" })
  );
  document.getElementById("map-legend").innerHTML = Object.entries(BRANCH_STATUS)
    .map(
      ([k, l]) =>
        `<span><span class="dot" style="background:${BRANCH_COLORS[k]}"></span>${loc(l)} (${counts[k] ?? 0})</span>`
    )
    .join("");

  document.getElementById("buildings-summary").innerHTML = `
    <div class="card__title">${loc({ "zh-TW": "已公開的整體數據", en: "Published bank-wide figures" })}</div>
    <p class="card__takeaway"><strong class="kpi-number summary-value">${g.value_pct}%</strong>
      ${loc({
        "zh-TW": "自有獨棟建築已符合綠建築標準（截至 2025 年 10 月）",
        en: "of owned standalone buildings meet green-building standards (as of Oct 2025)",
      })}</p>
    <p class="card__takeaway"><strong class="kpi-number summary-value">${c.count}</strong>
      ${loc({ "zh-TW": "間綠建築營業據點", en: "certified green branches" })}</p>
    <p class="card__footnote">${loc({
      "zh-TW": "地圖上的分行狀態為示意，不代表實際認證情形。",
      en: "Branch statuses on the map are illustrative and do not reflect actual certification.",
    })}</p>`;
}

function showBranchById(id) {
  const b = state.data.branches.branches.find((x) => x.branch_id === id);
  if (b) showBranch(b);
}

function showBranch(b) {
  const illustrative = loc({ "zh-TW": "示意", en: "illustrative" });
  const basis =
    b.status_basis === "illustrative"
      ? illustrative
      : `${loc({ "zh-TW": "已公開", en: "Published" })}: ${b.status_basis.replace(/^published:\s*/, "")}`;

  openPanel(`
    <h2>${b.name}</h2>
    <p class="detail-row">${loc(REGIONS[b.region])} · ${loc(BRANCH_STATUS[b.status])}</p>
    <p class="detail-row"><strong>${loc({ "zh-TW": "狀態依據", en: "Status basis" })}:</strong> ${basis}</p>
    <p class="detail-row"><strong>${loc({ "zh-TW": "再生能源占比", en: "Renewable share" })}:</strong> ${b.renewable_share}% (${illustrative})</p>
    <p class="detail-row"><strong>${loc({ "zh-TW": "年度用電", en: "Annual electricity" })}:</strong> ${fmt(annualKwh(b))} kWh (${illustrative})</p>
    <p class="detail-row"><strong>${loc({ "zh-TW": "估計排放", en: "Estimated emissions" })}:</strong> ${(branchEmissionsKg(b, factor()) / 1000).toFixed(1)} t (${illustrative})</p>
    <div class="chart-box chart-box--small"><canvas id="branch-kwh"></canvas></div>
  `);

  panelChart?.destroy();
  panelChart = new Chart(document.getElementById("branch-kwh"), {
    type: "line",
    data: {
      labels: MONTHS[state.lang],
      datasets: [
        {
          label: "kWh",
          data: b.monthly_kwh,
          borderColor: cssVar("--primary"),
          tension: 0.3,
          pointRadius: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true } },
    },
  });
}
