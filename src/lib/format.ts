const dateFormatter = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long', timeZone: 'UTC' });

/** Hebrew long date, e.g. "5 בינואר 2027". Dates are formatted in UTC so the stored calendar day never shifts. */
export function formatDateHe(date: Date): string {
  return dateFormatter.format(date);
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Convert an Israeli phone number to a tel: URI (+972...). Returns null when it does not look like a phone. */
export function telHref(raw?: string | null): string | null {
  const value = (raw ?? '').trim();
  if (!value) return null;
  let compact = value.replace(/[^\d+]/g, '');
  if (compact.startsWith('+')) compact = '+' + compact.slice(1).replace(/\D/g, '');
  else if (compact.startsWith('00')) compact = '+' + compact.slice(2);
  else if (compact.startsWith('0')) compact = '+972' + compact.slice(1);
  else if (compact.startsWith('972')) compact = '+' + compact;
  const digits = compact.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return 'tel:' + compact;
}

export function mailtoHref(raw?: string | null): string | null {
  const value = (raw ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return 'mailto:' + value;
}
