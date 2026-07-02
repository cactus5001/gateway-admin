/**
 * Append-only JSON audit log helper for transactions.
 * The transactions.logs column stores a JSON-encoded array of log entries.
 */

export interface LogEntry {
  at: string;
  event: string;
  detail?: string;
}

export function appendLog(existingJson: string | null | undefined, entry: LogEntry): string {
  let arr: LogEntry[] = [];
  try {
    arr = existingJson ? JSON.parse(existingJson) : [];
    if (!Array.isArray(arr)) arr = [];
  } catch {
    arr = [];
  }
  arr.push(entry);
  // Cap at 100 entries to avoid unbounded growth
  if (arr.length > 100) arr = arr.slice(-100);
  return JSON.stringify(arr);
}
