export type BangladeshWeekdayValue =
  | 'Saturday'
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday';

export interface BangladeshWeekdayOption {
  value: BangladeshWeekdayValue;
  labelEn: string;
  labelBn: string;
  order: number;
}

export const BANGLADESH_WEEKDAYS: readonly BangladeshWeekdayOption[] = [
  { value: 'Saturday', labelEn: 'Saturday', labelBn: 'শনিবার', order: 0 },
  { value: 'Sunday', labelEn: 'Sunday', labelBn: 'রবিবার', order: 1 },
  { value: 'Monday', labelEn: 'Monday', labelBn: 'সোমবার', order: 2 },
  { value: 'Tuesday', labelEn: 'Tuesday', labelBn: 'মঙ্গলবার', order: 3 },
  { value: 'Wednesday', labelEn: 'Wednesday', labelBn: 'বুধবার', order: 4 },
  { value: 'Thursday', labelEn: 'Thursday', labelBn: 'বৃহস্পতিবার', order: 5 },
  { value: 'Friday', labelEn: 'Friday', labelBn: 'শুক্রবার', order: 6 },
] as const;

const WEEKDAY_MAP = new Map<string, BangladeshWeekdayOption>(
  BANGLADESH_WEEKDAYS.map((d) => [d.value.toLowerCase(), d])
);

export const BANGLADESH_TIMEZONE = 'Asia/Dhaka';

export function getCurrentBangladeshDay(): BangladeshWeekdayValue {
  try {
    const dayName = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      timeZone: BANGLADESH_TIMEZONE,
    }).format(new Date());
    const found = WEEKDAY_MAP.get(dayName.trim().toLowerCase());
    if (found) return found.value;
  } catch {
    // Fallback below
  }
  return 'Saturday';
}

export function getCurrentBangladeshDateTimeLabel(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: BANGLADESH_TIMEZONE,
      weekday: 'long',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
    return `${parts} (BST · বাংলাদেশ সময়)`;
  } catch {
    return 'Bangladesh Standard Time (UTC+6)';
  }
}

export function resolveRoutineWeekday(rawValue: string): BangladeshWeekdayValue {
  const trimmed = (rawValue ?? '').trim();
  const direct = WEEKDAY_MAP.get(trimmed.toLowerCase());
  if (direct) return direct.value;

  // Support legacy YYYY-MM-DD routine dates seamlessly by mapping to Bangladesh weekday
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    try {
      const parsed = new Date(`${trimmed}T12:00:00+06:00`);
      if (!Number.isNaN(parsed.getTime())) {
        const dayName = new Intl.DateTimeFormat('en-US', {
          weekday: 'long',
          timeZone: BANGLADESH_TIMEZONE,
        }).format(parsed);
        const mapped = WEEKDAY_MAP.get(dayName.trim().toLowerCase());
        if (mapped) return mapped.value;
      }
    } catch {
      // Ignore parse fallback
    }
  }

  return getCurrentBangladeshDay();
}

export function getRoutineDayOption(rawValue: string): BangladeshWeekdayOption {
  const resolved = resolveRoutineWeekday(rawValue);
  return WEEKDAY_MAP.get(resolved.toLowerCase()) ?? BANGLADESH_WEEKDAYS[0];
}

export function formatRoutineDay(rawValue: string): string {
  const option = getRoutineDayOption(rawValue);
  return `${option.labelBn} (${option.labelEn})`;
}

export function getRoutineDayOrder(rawValue: string): number {
  return getRoutineDayOption(rawValue).order;
}

export function formatTimeToBangladesh12h(timeValue: string): string {
  const trimmed = (timeValue ?? '').trim();
  if (!trimmed) return '';

  // Already formatted 12-hour string
  if (/(am|pm)/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;

  const hours24 = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours24) ||
    Number.isNaN(minutes) ||
    hours24 < 0 ||
    hours24 > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return trimmed;
  }

  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minuteStr = String(minutes).padStart(2, '0');
  return `${hours12}:${minuteStr} ${period}`;
}

export function formatBangladeshTimeRange(startTime: string, endTime: string): string {
  const start = formatTimeToBangladesh12h(startTime);
  const end = formatTimeToBangladesh12h(endTime);
  if (!start && !end) return '';
  if (!end) return `${start} (BST)`;
  return `${start} – ${end} (BST)`;
}

export function parseTime24To12hParts(time24: string): {
  hour12: number;
  minute: number;
  period: 'AM' | 'PM';
} {
  const match = /^(\d{1,2}):(\d{2})$/.exec((time24 ?? '').trim());
  if (!match) {
    return { hour12: 4, minute: 0, period: 'PM' };
  }
  const h24 = Math.min(23, Math.max(0, Number(match[1]) || 0));
  const m = Math.min(59, Math.max(0, Number(match[2]) || 0));
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute: m, period };
}

export function parts12hToTime24(
  hour12: number,
  minute: number,
  period: 'AM' | 'PM'
): string {
  const safeHour12 = Math.min(12, Math.max(1, hour12));
  const safeMinute = Math.min(59, Math.max(0, minute));
  let h24 = safeHour12 % 12;
  if (period === 'PM') {
    h24 += 12;
  }
  return `${String(h24).padStart(2, '0')}:${String(safeMinute).padStart(2, '0')}`;
}
