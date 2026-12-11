export const DHAKA_TIMEZONE = 'Asia/Dhaka';

/**
 * Formats an ISO timestamp string in Bangladesh Standard Time (Asia/Dhaka, UTC+6)
 * regardless of the cashier browser's local OS timezone.
 */
export function formatDhakaDateTime(isoString: string | Date): string {
  const date = typeof isoString === 'string' ? new Date(isoString) : isoString;
  if (Number.isNaN(date.getTime())) {
    return 'Invalid date';
  }

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Returns YYYY-MM-DD for the current date in Asia/Dhaka (UTC+6).
 */
export function getTodayDhakaDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
