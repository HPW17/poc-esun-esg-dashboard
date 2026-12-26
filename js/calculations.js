// Pure functions: no DOM access, no fetching. Inputs are plain numbers from data/*.json.

// Reduction (%) from tonnes. The site shows the published percentages directly;
// this exists to check them against tonnes when those are available.
export function reductionPct(baseTonnes, currentTonnes) {
  if (!baseTonnes || baseTonnes <= 0) throw new Error("baseTonnes must be greater than 0");
  return ((baseTonnes - currentTonnes) / baseTonnes) * 100;
}

// Percentage points still needed to reach a target (0 if already met).
export function gapToTarget(current, target) {
  return Math.max(0, target - current);
}

// Linear pace: percentage points per year needed from latestYear to targetYear.
// Labelled "required pace (linear)" on the page; it is not a forecast.
export function requiredPacePerYear(current, target, latestYear, targetYear) {
  const years = targetYear - latestYear;
  if (years <= 0) return null;
  return gapToTarget(current, target) / years;
}

// KPI tile status, per the spec:
// met = "done"; within threshold points of target = "at_risk"; otherwise "off_track".
export function kpiStatus(current, target, thresholdPts = 10) {
  const gap = target - current;
  if (gap <= 0) return "done";
  if (gap <= thresholdPts) return "at_risk";
  return "off_track";
}

// Roadmap milestone status.
// PROVISIONAL rule: "done" if the published figure meets the target; "on_track" if
// the target year is within `nearTermYears` of the latest figure; otherwise "planned".
// Confirm this rule before the presentation.
export function milestoneStatus({ current, target, latestYear, targetYear, nearTermYears = 5 }) {
  if (current == null) return "planned";
  if (current >= target) return "done";
  if (targetYear - latestYear <= nearTermYears) return "on_track";
  return "planned";
}

// Straight-line path from a start point to an end point, one value per year.
// Used for the dashed SBT glide path on the Overview chart.
export function linearPath(startYear, startValue, endYear, endValue) {
  const years = [];
  const span = endYear - startYear;
  for (let y = startYear; y <= endYear; y++) {
    years.push({ year: y, value: startValue + ((endValue - startValue) * (y - startYear)) / span });
  }
  return years;
}

// ---- Branch helpers ----

export function filterBranches(branches, { region = "all", status = "all", query = "" } = {}) {
  const q = query.trim().toLowerCase();
  return branches.filter((b) =>
    (region === "all" || b.region === region) &&
    (status === "all" || b.status === status) &&
    (q === "" || b.name.toLowerCase().includes(q))
  );
}

export function averageRenewableShare(branches) {
  if (branches.length === 0) return null;
  const sum = branches.reduce((acc, b) => acc + b.renewable_share, 0);
  return Math.round((sum / branches.length) * 10) / 10;
}

export function countByStatus(branches) {
  return branches.reduce((acc, b) => {
    acc[b.status] = (acc[b.status] || 0) + 1;
    return acc;
  }, {});
}

// Sum of monthly electricity across the given branches, 12 values (kWh).
export function monthlyKwhTotals(branches) {
  const totals = Array(12).fill(0);
  for (const b of branches) {
    b.monthly_kwh.forEach((kwh, i) => { totals[i] += kwh; });
  }
  return totals;
}

// Annual emissions for one branch (kgCO2e), using the MOCK grid factor.
// Formula from the spec: kWh × factor × (1 − renewable share).
export function branchEmissionsKg(branch, gridFactor) {
  const annualKwh = branch.monthly_kwh.reduce((a, b) => a + b, 0);
  return annualKwh * gridFactor * (1 - branch.renewable_share / 100);
}

// Year when domestic renewable share reaches the target, at a steady pace per year.
export function yearsToTarget(startPct, pctPerYear, targetPct, startYear) {
  if (pctPerYear <= 0) return null;
  const years = Math.ceil((targetPct - startPct) / pctPerYear);
  return startYear + Math.max(0, years);
}

// Year-by-year path from startYear to the target year, capped at the target.
export function renewablePath(startPct, pctPerYear, targetPct, startYear, endYear) {
  const path = [];
  for (let y = startYear; y <= endYear; y++) {
    const pct = Math.min(targetPct, startPct + pctPerYear * (y - startYear));
    path.push({ year: y, pct: Math.round(pct * 10) / 10 });
  }
  return path;
}
