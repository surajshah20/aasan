import NepaliDate from 'nepali-date-converter';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)] ?? d);
}

/**
 * Converts an ISO date string (YYYY-MM-DD) to a Nepali Bikram Sambat date string
 * using `nepali-date-converter`.
 */
export function formatNepaliBSDate(dateISO: string, includeYear = false): string {
  try {
    const [y, m, d] = dateISO.split('-').map(Number);
    if (!y || !m || !d) return dateISO;
    const adDate = new Date(y, m - 1, d);
    const bs = new NepaliDate(adDate);
    return bs.format(includeYear ? 'DD MMMM YYYY' : 'DD MMMM', 'np');
  } catch {
    return dateISO;
  }
}
