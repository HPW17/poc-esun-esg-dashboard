import { init, state, T, loc, countUp, animateBar, statusTag, openPanel, cssVar } from "./common.js";
import { kpiStatus, linearPath } from "./calculations.js";

let chart = null;
let tiles = [];

init(() => {
  applyChartTheme();
  render(true);
  window.addEventListener("langchange", () => render(false));
  window.addEventListener("themechange", () => {
    applyChartTheme();
    render(false);
  });

  const grid = document.getElementById("kpis");
  grid.addEventListener("click", (e) => {
    const card = e.target.closest("[data-kpi]");
    if (!card) return;
    const tile = tiles.find((t) => t.id === card.dataset.kpi);
    openPanel(`
      <h2>${loc(tile.label)}</h2>
      <p class="detail-row">${T("target_prefix")} ${tile.year}: ${tile.target}%</p>
      <p class="card__footnote">${tile.source}</p>
    `);
  });
  grid.addEventListener("keydown", (e) => {
    if (e.key === "Enter") e.target.closest("[data-kpi]")?.click();
  });
});

function applyChartTheme() {
  Chart.defaults.color = cssVar("--ink-muted");
  Chart.defaults.borderColor = cssVar("--border");
}

function render(firstRun) {
  const { published: p, config: c } = state.data;
  const sbt = c.targets.scope12_reduction_2030_pct;
  const reduction = p.scope12.reduction_pct_vs_base["2024"];

  tiles = [
    {
      id: "scope12",
      value: reduction,
      target: sbt,
      year: 2030,
      label: { "zh-TW": "營運碳排放較 2020 年減少", en: "Operational emissions below 2020" },
      source: `Source: ${p.scope12.sources.join("; ")}`,
    },
    {
      id: "renewable",
      value: p.renewable_share_domestic.value_pct,
      target: c.targets.renewable_domestic_2030_pct,
      year: 2030,
      label: { "zh-TW": "國內據點再生能源占比", en: "Domestic renewable share" },
      source: `Source: ${p.renewable_share_domestic.source}`,
    },
    {
      id: "buildings",
      value: p.green_building_compliance.value_pct,
      target: c.targets.green_buildings_2027_pct,
      year: 2027,
      label: { "zh-TW": "自有獨棟建築綠建築達成率", en: "Owned buildings green-certified" },
      source: `Source: ${p.green_building_compliance.source}`,
    },
  ];

  document.getElementById("headline").textContent = headline(reduction, sbt);
  document.getElementById("lead").textContent = loc({
    "zh-TW": "以下數據皆來自玉山公開揭露，點選指標可查看來源。",
    en: "All figures below come from E.SUN's public disclosures. Select a tile to see its source.",
  });

  document.getElementById("kpis").innerHTML = tiles.map(kpiCard).join("");
  tiles.forEach((tile) => {
    const card = document.querySelector(`[data-kpi="${tile.id}"]`);
    animateBar(card.querySelector(".progress__bar"), Math.min(100, (tile.value / tile.target) * 100));
    const num = card.querySelector(".kpi-number");
    if (firstRun) countUp(num, tile.value);
    else num.textContent = tile.value.toFixed(1);
  });

  drawTrend(p, sbt);
}

function kpiCard(tile) {
  const status = kpiStatus(tile.value, tile.target);
  return `
    <article class="card kpi" data-kpi="${tile.id}" tabindex="0">
      <div class="card__title">${loc(tile.label)}</div>
      <div class="kpi-number">0</div>
      <div class="target">${T("target_prefix")} ${tile.year}: ${tile.target}%</div>
      <div class="progress"><div class="progress__bar"></div></div>
      <div style="margin-top:12px">${statusTag(status)}</div>
    </article>`;
}

function headline(reduction, sbt) {
  return reduction >= sbt
    ? loc({
        "zh-TW": `相較 2020 年基準，自身營運碳排放已減少 ${reduction}%，已超過 2030 年 ${sbt}% 的目標。`,
        en: `Operational emissions are ${reduction}% below the 2020 baseline, beyond the 2030 target of ${sbt}%.`,
      })
    : loc({
        "zh-TW": `相較 2020 年基準，自身營運碳排放已減少 ${reduction}%，距離 2030 年 ${sbt}% 的目標仍有差距。`,
        en: `Operational emissions are ${reduction}% below the 2020 baseline, short of the 2030 target of ${sbt}%.`,
      });
}

function drawTrend(p, sbt) {
  const path = linearPath(2020, 0, 2030, sbt);
  const labels = path.map((d) => String(d.year));
  const actual = path.map((d) =>
    d.year === 2020 ? 0 : p.scope12.reduction_pct_vs_base[String(d.year)] ?? null
  );
  const glide = path.map((d) => Math.round(d.value * 10) / 10);

  chart?.destroy();
  chart = new Chart(document.getElementById("trend"), {
    data: {
      labels,
      datasets: [
        {
          type: "bar",
          label: loc({ "zh-TW": "實際減量（已公開）", en: "Actual reduction (published)" }),
          data: actual,
          backgroundColor: cssVar("--primary"),
          borderRadius: 6,
          maxBarThickness: 40,
        },
        {
          type: "line",
          label: loc({ "zh-TW": `2030 目標路徑（${sbt}%）`, en: `Path to 2030 target (${sbt}%)` }),
          data: glide,
          borderColor: cssVar("--accent"),
          borderDash: [6, 6],
          borderWidth: 2,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: matchMedia("(prefers-reduced-motion: reduce)").matches ? false : { duration: 600 },
      plugins: { legend: { position: "bottom" } },
      scales: { y: { min: 0, max: 60, ticks: { callback: (v) => `${v}%` } } },
    },
  });

  document.getElementById("trend-title").textContent = loc({
    "zh-TW": "自身營運碳排放相對 2020 年基準的減量",
    en: "Operational emissions reduction vs. 2020 baseline",
  });
  document.getElementById("trend-takeaway").textContent = loc({
    "zh-TW": "實線柱狀為已公開數據；虛線為通往 2030 年目標的直線路徑。",
    en: "Bars show published figures; the dashed line is a straight-line path to the 2030 target.",
  });
  document.getElementById("trend-footnote").textContent = `Source: ${p.scope12.sources.join("; ")}`;
}
