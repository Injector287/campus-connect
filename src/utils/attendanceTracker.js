/**
 * Attendance projection utilities.
 * Computes the active semester's working-day window from `calendar.json`
 * and calculates "what-if" attendance buffers and end-of-semester projections.
 */
import calendarData from '../../calendar.json';

/** Parses a `DD.MM.YYYY` calendar string into a local Date object. */
function parseCalDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.trim().split('.');
  if (parts.length !== 3) return null;
  const [dd, mm, yyyy] = parts.map(Number);
  if (isNaN(dd) || isNaN(mm) || isNaN(yyyy)) return null;
  return new Date(yyyy, mm - 1, dd);
}

function formatShortDate(date) {
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Finds the active semester window from calendar.json:
 * from "College Reopens..." to the last "Second CIA" event in that semester.
 * Working days after the last Second CIA are excluded (attendance closed).
 */
export function getSemesterAttendanceWindow(referenceDate = new Date()) {
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());

  const parsed = calendarData
    .map(entry => ({ ...entry, dateObj: parseCalDate(entry.date) }))
    .filter(entry => entry.dateObj !== null)
    .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

  // Identify semester start indices ("College Reopens for II, III UG..." or "College Reopens for EVEN Semester")
  const starts = [];
  for (let i = 0; i < parsed.length; i++) {
    const ev = (parsed[i].event || '').toLowerCase();
    if (ev.includes('college reopens for') && !ev.includes('christmas')) {
      starts.push({
        index: i,
        dateObj: parsed[i].dateObj,
        label: ev.includes('even') ? 'EVEN Semester' : 'ODD Semester'
      });
    }
  }

  const windows = starts.map((s, idx) => {
    const nextStartIdx = idx + 1 < starts.length ? starts[idx + 1].index : parsed.length;
    let lastCia2Idx = -1;
    for (let j = s.index; j < nextStartIdx; j++) {
      const ev = (parsed[j].event || '').toLowerCase();
      if (ev.includes('second cia')) {
        lastCia2Idx = j;
      }
    }
    const endIdx = lastCia2Idx !== -1 ? lastCia2Idx : nextStartIdx - 1;
    const endDateObj = parsed[endIdx]?.dateObj || s.dateObj;

    const workingDays = parsed
      .slice(s.index, endIdx + 1)
      .filter(d => d.is_working_day);

    return {
      label: s.label,
      startDate: s.dateObj,
      endDate: endDateObj,
      endDateFormatted: formatShortDate(endDateObj),
      totalWorkingDays: workingDays.length,
      remainingWorkingDays: workingDays.filter(d => d.dateObj.getTime() > today.getTime()).length
    };
  });

  if (windows.length === 0) {
    return {
      label: 'Current Semester',
      totalWorkingDays: 0,
      remainingWorkingDays: 0,
      endDateFormatted: ''
    };
  }

  // Pick the window containing today, or the first upcoming window, or the last window
  const active =
    windows.find(w => today.getTime() >= w.startDate.getTime() && today.getTime() <= w.endDate.getTime()) ||
    windows.find(w => today.getTime() < w.startDate.getTime()) ||
    windows[windows.length - 1];

  return active;
}

/**
 * Projects current, immediate "what-if", and end-of-semester attendance percentages.
 * Assumes 5 lecture hours per remaining working day.
 */
export function computeOverallProjection({
  currentPresent,
  currentTotal,
  remainingWorkingDays,
  targetPct,
  simMissHours = 0,
  simAttendHours = 0
}) {
  const target = targetPct / 100;
  const currentPct = currentTotal > 0 ? (currentPresent / currentTotal) * 100 : 0;

  // Immediate "what-if" projection
  const immPresent = currentPresent + simAttendHours;
  const immTotal = currentTotal + simAttendHours + simMissHours;
  const immPct = immTotal > 0 ? (immPresent / immTotal) * 100 : 0;

  // Immediate buffer (independent of calendar)
  const safeToMissNow = currentPct >= targetPct && target > 0
    ? Math.max(0, Math.floor((currentPresent - target * currentTotal) / target))
    : 0;
  const needToAttendNow = currentPct < targetPct && target < 1
    ? Math.max(0, Math.ceil((target * currentTotal - currentPresent) / (1 - target)))
    : 0;

  // End-of-semester projection (5 hrs/day post attendance release)
  const remainingTotalHours = remainingWorkingDays * 5;
  const eodTotal = currentTotal + remainingTotalHours;
  const effectiveMissedFromRemaining = Math.min(simMissHours, remainingTotalHours);
  const eodPresent = currentPresent + Math.max(0, remainingTotalHours - effectiveMissedFromRemaining);
  const eodPct = eodTotal > 0 ? (eodPresent / eodTotal) * 100 : 0;

  const maxPossiblePct = eodTotal > 0 ? ((currentPresent + remainingTotalHours) / eodTotal) * 100 : 0;
  const rawMissable = Math.floor(currentPresent + remainingTotalHours - target * eodTotal);
  const isTargetReachable = rawMissable >= 0;
  const eodMissableHours = Math.max(0, Math.min(remainingTotalHours, rawMissable));

  return {
    currentPct,
    immPct,
    immPresent,
    immTotal,
    safeToMissNow,
    needToAttendNow,
    remainingWorkingDays,
    remainingTotalHours,
    eodPct,
    eodPresent,
    eodTotal,
    maxPossiblePct,
    isTargetReachable,
    eodMissableHours
  };
}
