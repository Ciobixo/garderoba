import { KINDS } from './notes.js';

const LOCALE = 'ro-RO';
const PLURALS = new Intl.PluralRules('ro');

/** Romanian counts: "1 haină", "2 haine", "20 de haine". */
export function formatCount(count, one, many) {
  const form = PLURALS.select(count);
  if (form === 'one') return `${count} ${one}`;
  return form === 'few' ? `${count} ${many}` : `${count} de ${many}`;
}

/** The calendar day on this phone, such as "2026-12-20". */
export function toDay(date) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const formatDate = (date) => date.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

export function formatMoment(isoText) {
  const date = new Date(isoText);
  return `${formatDate(date)}, ${date.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`;
}

/** Groups days by month, newest month first: [{ month: 'decembrie 2026', days: [3, 4, 20] }]. */
export function groupDays(days) {
  const months = [...new Set(days.map((day) => day.slice(0, 7)))].toSorted().toReversed();
  return months.map((month) => ({
    month: new Date(`${month}-01T12:00:00`).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }),
    days: days.filter((day) => day.startsWith(month)).toSorted().map((day) => Number(day.slice(8))),
  }));
}

/** One text with everything, ready to paste into a message. */
export function describeUsage({ items, outfits, days, notes }, now) {
  const counts = [
    formatCount(items, 'haină', 'haine'),
    formatCount(outfits, 'ținută', 'ținute'),
    formatCount(days.length, 'zi', 'zile'),
  ].join(', ');
  return [
    `Garderoba, ${formatDate(now)}`,
    counts,
    ...groupDays(days).map((group) => `${group.month}: ${group.days.join(', ')}`),
    '',
    notes.length > 0 ? 'Idei și probleme:' : 'Nicio notiță încă.',
    ...notes.map(({ kind, text, screen, createdAt }) =>
      `\n${[KINDS[kind], formatMoment(createdAt), screen].filter(Boolean).join(' · ')}\n${text}`),
  ].join('\n');
}
