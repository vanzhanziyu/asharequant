function num(value, digits = 2) {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) ? '—' : n.toFixed(digits);
}
function signed(value, digits = 2) {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) ? '—' : `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
}
function tone(value) { return value === null || value === undefined ? 'muted' : Number(value) >= 0 ? 'up' : 'down'; }
module.exports = { num, signed, tone };
