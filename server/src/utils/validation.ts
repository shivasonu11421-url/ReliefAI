import { Response } from 'express';
import { z } from 'zod';

/**
 * Safely parses JSON from database columns or request fields without throwing on malformed input.
 */
export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Validates a request payload against a Zod schema, sending a 400 JSON error on failure.
 * Returns the parsed output data (with defaults applied) when valid, or null when a response has already been sent.
 */
export function parseBody<S extends z.ZodTypeAny>(
  schema: S,
  body: unknown,
  res: Response,
  fallbackMessage = 'Invalid request payload.'
): z.infer<S> | null {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || fallbackMessage;
    res.status(400).json({ error: firstIssue, details: parsed.error.flatten() });
    return null;
  }
  return parsed.data as z.infer<S>;
}

export const latSchema = z
  .number()
  .finite()
  .min(-90, 'Latitude must be between -90 and 90.')
  .max(90, 'Latitude must be between -90 and 90.');
export const lngSchema = z
  .number()
  .finite()
  .min(-180, 'Longitude must be between -180 and 180.')
  .max(180, 'Longitude must be between -180 and 180.');
export const langSchema = z.enum(['en', 'te', 'hi']);
export const severitySchema = z.enum(['critical', 'high', 'medium', 'low']);

/**
 * Parses an optional numeric coordinate string, avoiding Number("") === 0 pitfalls.
 */
export function parseOptionalCoord(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= min && raw <= max ? raw : fallback;
  }
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= min && num <= max ? num : fallback;
}
