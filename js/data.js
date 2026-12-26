// Loads the four JSON files and checks their shape before any page uses them.

const DATA_DIR = "data/";

async function getJSON(name) {
  const res = await fetch(DATA_DIR + name, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Could not load ${name} (HTTP ${res.status})`);
  return res.json();
}

export async function loadData() {
  const [published, config, branches, texts] = await Promise.all([
    getJSON("published.json"),
    getJSON("config.json"),
    getJSON("branches.json"),
    getJSON("texts.json"),
  ]);
  validate(published, config, branches);
  return { published, config, branches, texts };
}

function validate(published, config, branches) {
  const errors = [];

  if (!published.scope12?.reduction_pct_vs_base) errors.push("published.scope12 is missing");
  if (typeof published.renewable_share_domestic?.value_pct !== "number") errors.push("renewable share missing");
  if (typeof published.green_building_compliance?.value_pct !== "number") errors.push("building compliance missing");
  if (typeof config.targets?.scope12_reduction_2030_pct !== "number") errors.push("2030 SBT target missing");

  const ids = new Set();
  for (const b of branches.branches) {
    if (ids.has(b.branch_id)) errors.push(`duplicate branch_id ${b.branch_id}`);
    ids.add(b.branch_id);
    if (!Array.isArray(b.monthly_kwh) || b.monthly_kwh.length !== 12) {
      errors.push(`${b.branch_id}: monthly_kwh must have 12 values`);
    }
    if (b.renewable_share < 0 || b.renewable_share > 100) {
      errors.push(`${b.branch_id}: renewable_share must be 0 to 100`);
    }
  }

  if (errors.length) throw new Error("Data check failed:\n" + errors.join("\n"));
}

// Look up a UI string. Falls back to English, then to the key itself.
export function t(texts, lang, key) {
  return texts[lang]?.[key] ?? texts.en?.[key] ?? key;
}
