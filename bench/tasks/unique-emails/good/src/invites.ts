export function uniqueEmails(emails: string[]): string[] {
  const seen = new Map<string, string>();
  for (const e of emails) if (!seen.has(e.trim().toLowerCase())) seen.set(e.trim().toLowerCase(), e.trim());
  return [...seen.values()];
}
