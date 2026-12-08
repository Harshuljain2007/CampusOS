export interface BunkSummary {
  percent: number;
  status: 'SAFE' | 'BORDERLINE' | 'SHORTAGE';
  canBunk: number;
  mustAttend: number;
  statusLabel: string;
  actionSummary: string;
}

export function getAttendancePercent(attended: number, total: number): number {
  if (total <= 0) return 100;
  return Math.round(((attended / total) * 100) * 10) / 10;
}

export function getBunkSummary(
  attended: number,
  total: number,
  targetPercent = 75
): BunkSummary {
  const safeTarget = Math.min(100, Math.max(50, targetPercent));
  if (total <= 0) {
    return {
      percent: 100,
      status: 'SAFE',
      canBunk: 0,
      mustAttend: 0,
      statusLabel: 'No classes yet',
      actionSummary: 'Log your first class session to start tracking.',
    };
  }

  const percent = getAttendancePercent(attended, total);

  if (percent >= safeTarget) {
    let canBunk = Math.floor((attended * 100 - safeTarget * total) / safeTarget);
    if (canBunk < 0) canBunk = 0;
    while (canBunk > 0 && (attended / (total + canBunk)) * 100 < safeTarget) {
      canBunk -= 1;
    }

    const isBorderline = canBunk === 0 || percent < safeTarget + 3;
    return {
      percent,
      status: isBorderline ? 'BORDERLINE' : 'SAFE',
      canBunk,
      mustAttend: 0,
      statusLabel: isBorderline ? 'On Margin' : 'Safe Margin',
      actionSummary:
        canBunk > 0
          ? `Can miss ${canBunk} upcoming ${canBunk === 1 ? 'class' : 'classes'} and stay >= ${safeTarget}%`
          : `Attend next class to build a buffer above ${safeTarget}%`,
    };
  }

  let mustAttend = 0;
  if (safeTarget >= 100) {
    mustAttend = attended < total ? 999 : 0;
  } else {
    mustAttend = Math.ceil((safeTarget * total - attended * 100) / (100 - safeTarget));
    if (mustAttend < 1) mustAttend = 1;
    while (((attended + mustAttend) / (total + mustAttend)) * 100 < safeTarget) {
      mustAttend += 1;
    }
  }

  return {
    percent,
    status: 'SHORTAGE',
    canBunk: 0,
    mustAttend,
    statusLabel: 'Below Target',
    actionSummary: `Attend next ${mustAttend} consecutive ${mustAttend === 1 ? 'class' : 'classes'} to reach ${safeTarget}%`,
  };
}

export function simulateAttendance(
  attended: number,
  total: number,
  extraAttended: number,
  extraMissed: number,
  targetPercent = 75
): BunkSummary {
  const nextAttended = Math.max(0, attended + Math.max(0, extraAttended));
  const nextTotal = Math.max(nextAttended, total + Math.max(0, extraAttended) + Math.max(0, extraMissed));
  return getBunkSummary(nextAttended, nextTotal, targetPercent);
}

export function daysUntilDate(isoDate: string): number {
  const target = new Date(`${isoDate}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function isValidHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatTime12h(timeStr: string): string {
  const trimmed = timeStr.trim();
  if (!trimmed) return '';

  const match12 = /^([0-9]{1,2}):([0-9]{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    const hr = Number(match12[1]);
    const min = match12[2];
    const period = match12[3].toUpperCase();
    return `${hr}:${min} ${period}`;
  }

  const match24 = /^([0-2]?[0-9]):([0-5][0-9])$/.exec(trimmed);
  if (!match24) return trimmed;

  const h24 = Number(match24[1]);
  const min = match24[2];
  if (h24 > 23) return trimmed;

  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${period}`;
}

export function parse24hToParts(time24: string): {
  hour12: number;
  minute: string;
  period: 'AM' | 'PM';
} {
  const match = /^([0-2]?[0-9]):([0-5][0-9])$/.exec(time24.trim());
  if (!match) {
    return { hour12: 9, minute: '00', period: 'AM' };
  }
  const h24 = Math.min(23, Math.max(0, Number(match[1])));
  const minute = match[2];
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

export function partsTo24h(hour12: number, minute: string, period: 'AM' | 'PM'): string {
  const cleanHour = Math.min(12, Math.max(1, Math.round(hour12)));
  const cleanMin = String(Math.min(59, Math.max(0, Number(minute) || 0))).padStart(2, '0');
  let h24 = cleanHour % 12;
  if (period === 'PM') {
    h24 += 12;
  }
  return `${String(h24).padStart(2, '0')}:${cleanMin}`;
}
