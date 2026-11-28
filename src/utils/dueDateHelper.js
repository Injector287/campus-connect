/**
 * Fee due-date resolver.
 * Maps ERP "Fee Due Starts From" dates to the actual "last date without fine"
 * published in `calendar.json` for exam and semester fees.
 */
import calendarData from '../../calendar.json';

/** Parses a `DD/MM/YYYY`, `DD-MM-YYYY`, or `DD.MM.YYYY` date string. */
function parseDateValue(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const clean = dateStr.trim().replace(/[\/\s.]+/g, '-');
  const parts = clean.split('-');
  if (parts.length < 3) return null;

  const dd = parseInt(parts[0], 10);
  const mm = parseInt(parts[1], 10);
  const yyyy = parseInt(parts[2].length === 2 ? `20${parts[2]}` : parts[2], 10);
  if (isNaN(dd) || isNaN(mm) || isNaN(yyyy)) return null;

  return new Date(yyyy, mm - 1, dd);
}

function formatDateSlash(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Infers the actual last date without fine from calendar.json for a fee item,
 * using the ERP "Fee Due Starts From" date as the lower bound (due end > due from).
 */
export function resolveDueDate(category, dueFromStr) {
  const cat = (category || '').toLowerCase();
  const dueFromDate = parseDateValue(dueFromStr);

  const isExamFee = cat.includes('exam');
  const isSemesterFee = cat.includes('semester') && !isExamFee;

  if (!isExamFee && !isSemesterFee) {
    return dueFromStr || '';
  }

  const candidates = [];
  for (const entry of calendarData) {
    if (!entry?.event || !entry?.date) continue;
    const ev = entry.event.toLowerCase();
    if (!ev.includes('last date') || !ev.includes('without fine')) continue;

    const matches = isExamFee
      ? ev.includes('exam')
      : ev.includes('semester fee');

    if (!matches) continue;

    const evDate = parseDateValue(entry.date);
    if (!evDate) continue;

    if (dueFromDate && evDate.getTime() <= dueFromDate.getTime()) {
      continue;
    }
    candidates.push(evDate);
  }

  if (candidates.length === 0) {
    return dueFromStr || '';
  }

  candidates.sort((a, b) => a.getTime() - b.getTime());
  return formatDateSlash(candidates[0]);
}
