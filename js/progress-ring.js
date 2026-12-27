// Draws a circular progress ring as inline SVG.
// value: current percentage (0–100); target: goal percentage; label: accessible name.
export function renderProgressRing(container, { value, target, label }) {
  const size = 240;
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const offset = c * (1 - pct / 100);
  const mid = size / 2;

  container.innerHTML = `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${label}">
      <circle cx="${mid}" cy="${mid}" r="${r}" fill="none"
              stroke="var(--border, #E5E2D6)" stroke-width="${stroke}"></circle>
      <circle cx="${mid}" cy="${mid}" r="${r}" fill="none"
              stroke="var(--primary, #0B8F7A)" stroke-width="${stroke}"
              stroke-linecap="round"
              stroke-dasharray="${c}" stroke-dashoffset="${offset}"
              transform="rotate(-90 ${mid} ${mid})"></circle>
      <text x="50%" y="48%" text-anchor="middle" dominant-baseline="middle"
            font-size="30" font-weight="700" fill="var(--ink, #13293D)">${pct.toFixed(1)}%</text>
      <text x="50%" y="63%" text-anchor="middle" font-size="12"
            fill="var(--muted, #5B6B7A)">目標 ${target}%</text>
    </svg>`;
}
