// Tolerant frontmatter field helpers (Zod 4 from astro/zod).
// Every field: null/'' -> undefined, optional, .catch(undefined), coerces sensible values,
// and logs one build warning per fallback so a single bad field never stops publishing.
import { z } from 'astro/zod';

function describe(value) {
  if (value === undefined) return 'undefined';
  if (value instanceof Date) return `Date(${Number.isNaN(value.getTime()) ? 'Invalid' : value.toISOString()})`;
  let text;
  try {
    text = typeof value === 'string' ? JSON.stringify(value) : String(value);
  } catch {
    text = Object.prototype.toString.call(value);
  }
  if (text.length > 100) text = text.slice(0, 97) + '...';
  return `${typeof value === 'string' ? 'string ' : ''}${text}`;
}

/** Log one warning per schema fallback. */
export function logContentWarning(field, message, value) {
  console.warn(`[content-schema] שדה "${field}": ${message} (ערך: ${describe(value)})`);
}

// Zod calls `.catch()` callbacks with `undefined` while converting a schema to JSON Schema
// (Astro does this for content types) — that is not a real fallback, so stay quiet then.
// During real parsing the inner `.optional()` already accepts undefined, so a real invalid
// value always arrives here as a non-undefined input.
function fallbackToUndefined(field, message) {
  return (ctx) => {
    const input = ctx?.input ?? ctx?.value;
    if (input !== undefined) logContentWarning(field, message, input);
    return undefined;
  };
}

/**
 * Optional string. null/'' -> undefined, numbers/booleans/dates -> String, anything else -> undefined + warning.
 */
export function tolerantString(field) {
  const message = 'ערך לא תקין הוחלף ב-undefined (fallback: undefined)';
  return z.preprocess(
    (value) => {
      if (value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed === '' ? undefined : trimmed;
      }
      if (typeof value === 'number' || typeof value === 'boolean') return String(value);
      if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
      logContentWarning(field, message, value);
      return undefined;
    },
    z.string().optional().catch(fallbackToUndefined(field, message)),
  );
}

/**
 * Optional finite number. Numeric strings (comma or dot decimal) are coerced; anything else -> undefined + warning.
 */
export function tolerantNumber(field) {
  const message = 'ערך לא תקין הוחלף ב-undefined (fallback: undefined)';
  return z.preprocess(
    (value) => {
      if (value === null || value === undefined) return undefined;
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed === '') return undefined;
        const n = Number(trimmed.replace(',', '.'));
        if (Number.isFinite(n)) return n;
        logContentWarning(field, message, value);
        return undefined;
      }
      if (typeof value === 'number') {
        if (Number.isFinite(value)) return value;
        logContentWarning(field, message, value);
        return undefined;
      }
      logContentWarning(field, message, value);
      return undefined;
    },
    z.number().optional().catch(fallbackToUndefined(field, message)),
  );
}

/**
 * Optional calendar date. Accepts Date, YYYY-MM-DD (real calendar dates only) or ISO date-time strings.
 * Everything else (garbage strings, impossible dates like 2027-02-30, numbers) -> undefined + warning.
 */
export function tolerantDate(field) {
  const message = 'ערך לא תקין הוחלף ב-undefined (fallback: undefined)';
  return z.preprocess(
    (value) => {
      if (value === null || value === undefined) return undefined;
      if (value instanceof Date) {
        if (!Number.isNaN(value.getTime())) return value;
        logContentWarning(field, message, value);
        return undefined;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed === '') return undefined;
        const dateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
        if (dateOnly) {
          const year = Number(dateOnly[1]);
          const month = Number(dateOnly[2]);
          const day = Number(dateOnly[3]);
          const date = new Date(Date.UTC(year, month - 1, day));
          if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
            return date;
          }
          logContentWarning(field, 'תאריך לא קיים הוחלף ב-undefined (fallback: undefined)', value);
          return undefined;
        }
        if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed)) {
          const date = new Date(trimmed);
          if (!Number.isNaN(date.getTime())) return date;
        }
        logContentWarning(field, message, value);
        return undefined;
      }
      logContentWarning(field, message, value);
      return undefined;
    },
    z.date().optional().catch(fallbackToUndefined(field, message)),
  );
}

/**
 * Fail-closed draft flag: ONLY boolean false, null/undefined or '' mean "published".
 * Every other value (true, "false", "no", 0, 1, "true", garbage) means "draft" and is logged.
 */
export function failClosedDraft(field = 'draft') {
  return z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === '' || value === false) return false;
      if (value === true) return true;
      logContentWarning(field, 'ערך טיוטה לא צפוי — העמוד יוסתר מהאתר (fail closed: draft)', value);
      return true;
    },
    z.boolean().catch(true),
  );
}
