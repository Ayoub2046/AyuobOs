import type { CalendarEvent } from '../types';

function escapeIcs(raw: string): string {
  return String(raw ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function utcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function allDayStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function parseReminderMins(description: string | null | undefined, fallback: number): number | null {
  const text = String(description ?? '');
  const match = text.match(/Reminder:\s*([^·\n]+)/i);
  if (!match) return fallback;
  const val = match[1].trim().toLowerCase();
  if (val.includes('none') || val.includes('off')) return null;
  if (val.includes('at time') || val === '0' || val.startsWith('0 ')) return 0;
  const numMatch = val.match(/(\d+)/);
  const num = numMatch ? Number(numMatch[1]) : fallback;
  if (!Number.isFinite(num)) return fallback;
  if (val.includes('day')) return num * 1440;
  if (val.includes('hour') || val.includes('hr')) return num * 60;
  return num;
}

function parseRRule(description: string | null | undefined): string | null {
  const match = String(description ?? '').match(/Repeat:\s*(Daily|Weekly|Monthly)/i);
  if (!match) return null;
  const freq = match[1].toUpperCase();
  if (freq === 'DAILY') return 'FREQ=DAILY;COUNT=60';
  if (freq === 'WEEKLY') return 'FREQ=WEEKLY;COUNT=26';
  if (freq === 'MONTHLY') return 'FREQ=MONTHLY;COUNT=12';
  return null;
}

function formatTrigger(mins: number): string {
  if (mins <= 0) return 'PT0S';
  if (mins % 1440 === 0) return `-P${mins / 1440}D`;
  if (mins % 60 === 0) return `-PT${mins / 60}H`;
  return `-PT${mins}M`;
}

function eventToVEvent(ev: CalendarEvent, defaultReminderMinutes: number): string[] {
  const startDt = new Date(ev.start_at);
  const rawEnd = ev.end_at ? new Date(ev.end_at) : new Date(startDt.getTime() + 60 * 60 * 1000);
  const endDt = Number.isNaN(rawEnd.getTime()) || rawEnd <= startDt ? new Date(startDt.getTime() + 60 * 60 * 1000) : rawEnd;

  const lines: string[] = [
    'BEGIN:VEVENT',
    `UID:event-${ev.id}@ayuobos.app`,
    `DTSTAMP:${utcStamp(new Date())}`,
  ];

  if (ev.all_day) {
    lines.push(`DTSTART;VALUE=DATE:${allDayStamp(startDt)}`);
    const nextDay = new Date(Date.UTC(endDt.getUTCFullYear(), endDt.getUTCMonth(), endDt.getUTCDate() + 1));
    lines.push(`DTEND;VALUE=DATE:${allDayStamp(nextDay)}`);
  } else {
    lines.push(`DTSTART:${utcStamp(startDt)}`);
    lines.push(`DTEND:${utcStamp(endDt)}`);
  }

  lines.push(`SUMMARY:${escapeIcs(ev.title)}`);
  lines.push(`CATEGORIES:${escapeIcs(ev.type)}`);
  if (ev.location) lines.push(`LOCATION:${escapeIcs(ev.location)}`);
  if (ev.description) lines.push(`DESCRIPTION:${escapeIcs(ev.description)}`);

  const rrule = parseRRule(ev.description);
  if (rrule) lines.push(`RRULE:${rrule}`);

  const reminderMins = parseReminderMins(ev.description, defaultReminderMinutes);
  if (reminderMins !== null) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`Reminder: ${ev.title}`)}`,
      `TRIGGER:${formatTrigger(reminderMins)}`,
      'END:VALARM',
    );
    if (reminderMins > 0 && !ev.all_day) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcs(`${ev.title} is starting now`)}`,
        'TRIGGER:PT0S',
        'END:VALARM',
      );
    }
  }

  lines.push('END:VEVENT');
  return lines;
}

function triggerDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Downloads a single event as an .ics file with built-in phone reminder alarm (VALARM). */
export function downloadSingleEventIcs(ev: CalendarEvent, defaultReminderMinutes = 15): void {
  const slug = ev.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'event';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AYUOB OS//Personal Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...eventToVEvent(ev, defaultReminderMinutes),
    'END:VCALENDAR',
  ].join('\r\n');

  triggerDownload(`${slug}.ics`, `${ics}\r\n`);
}

/** Downloads multiple schedule events as a single .ics calendar file with reminders. */
export function downloadScheduleIcs(events: CalendarEvent[], defaultReminderMinutes = 15): void {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AYUOB OS//Personal Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:AYUOB OS Schedule',
  ];
  for (const ev of events) {
    lines.push(...eventToVEvent(ev, defaultReminderMinutes));
  }
  lines.push('END:VCALENDAR');
  triggerDownload('ayuob-os-schedule.ics', `${lines.join('\r\n')}\r\n`);
}

/** Builds a 1-tap Google Calendar "Add Event" link for Android, iPhone & Web. */
export function buildGoogleCalendarEventUrl(ev: CalendarEvent): string {
  const startDt = new Date(ev.start_at);
  const rawEnd = ev.end_at ? new Date(ev.end_at) : new Date(startDt.getTime() + 60 * 60 * 1000);
  const endDt = Number.isNaN(rawEnd.getTime()) || rawEnd <= startDt ? new Date(startDt.getTime() + 60 * 60 * 1000) : rawEnd;

  const dates = ev.all_day
    ? `${allDayStamp(startDt)}/${allDayStamp(new Date(Date.UTC(endDt.getUTCFullYear(), endDt.getUTCMonth(), endDt.getUTCDate() + 1)))}`
    : `${utcStamp(startDt)}/${utcStamp(endDt)}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates,
  });
  if (ev.location) params.set('location', ev.location);
  if (ev.description) params.set('details', ev.description);
  const rrule = parseRRule(ev.description);
  if (rrule) params.set('recur', `RRULE:${rrule}`);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
