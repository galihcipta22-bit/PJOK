export function matchesTextColumnFilter(
  value: string | null | undefined,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return String(value ?? '')
    .toLowerCase()
    .includes(q);
}

export function matchesNumericColumnFilter(
  value: number | null | undefined,
  query: string
): boolean {
  const raw = query.trim().toLowerCase();
  if (!raw) return true;

  const isEmpty = value === null || value === undefined || Number.isNaN(value);
  if (raw === 'kosong' || raw === '-' || raw === 'null' || raw === 'belum') {
    return isEmpty;
  }
  if (raw === 'terisi' || raw === 'ada') {
    return !isEmpty;
  }
  if (isEmpty) return false;

  const normalized = raw.replace(/,/g, '.');
  const rangeMatch = normalized.match(
    /^(-?\d+(?:\.\d+)?)\s*(?:-|\.\.)\s*(-?\d+(?:\.\d+)?)$/
  );
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return value >= Math.min(min, max) && value <= Math.max(min, max);
    }
  }

  const cmpMatch = normalized.match(/^(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)$/);
  if (cmpMatch) {
    const op = cmpMatch[1];
    const target = Number(cmpMatch[2]);
    if (!Number.isFinite(target)) return true;
    if (op === '>=') return value >= target;
    if (op === '<=') return value <= target;
    if (op === '>') return value > target;
    if (op === '<') return value < target;
    if (op === '=') return value === target;
  }

  return String(value).toLowerCase().includes(normalized);
}

export function matchesFractionColumnFilter(
  completed: number,
  total: number,
  query: string
): boolean {
  const raw = query.trim().toLowerCase();
  if (!raw) return true;
  const formatted = `${completed}/${total}`.toLowerCase();
  if (formatted.includes(raw)) return true;
  return matchesNumericColumnFilter(completed, raw);
}
