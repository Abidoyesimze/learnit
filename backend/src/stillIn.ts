import { requiredDates } from "./cohorts";
import { localDate } from "./streak";

type Participant = { timezone: string; dates: ReadonlySet<string> };

export function summarizeStillIn(
  { start, end }: { start: number; end: number },
  participants: Participant[],
  now: Date,
) {
  const started = now.getTime() >= start * 1000;
  const days = Array.from({ length: Math.round((end - start) / 86400) }, (_, i) => ({
    day: i + 1,
    open: started && now.getTime() >= (start + i * 86400) * 1000,
    completed: 0,
    onTrack: 0,
  }));
  if (!started) return { joined: participants.length, stillIn: participants.length, days };

  const calendars = new Map<string, { today: string; required: string[] }>();
  let stillIn = 0;

  for (const { timezone, dates } of participants) {
    let calendar = calendars.get(timezone);
    if (!calendar) {
      calendar = { today: localDate(now, timezone), required: requiredDates(start, end, timezone) };
      calendars.set(timezone, calendar);
    }
    const { today, required } = calendar;
    let onTrack = true;
    for (const [i, date] of required.entries()) {
      const day = days[i];
      if (date > today) continue;
      day.open = true;
      const completed = dates.has(date);
      if (completed) day.completed++;
      if (onTrack && completed) day.onTrack++;
      onTrack &&= completed || date === today;
    }
    if (onTrack) stillIn++;
  }

  return { joined: participants.length, stillIn, days };
}
