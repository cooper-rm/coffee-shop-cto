export interface EmailNormalizer {
  normalize(email: string): string;
}

export class TrimLowercaseNormalizer implements EmailNormalizer {
  normalize(email: string): string {
    return email.trim().toLowerCase();
  }
}

export class EmailDeduplicator {
  private readonly normalizer: EmailNormalizer;
  private readonly seen = new Set<string>();
  private readonly result: string[] = [];

  constructor(normalizer: EmailNormalizer = new TrimLowercaseNormalizer()) {
    this.normalizer = normalizer;
  }

  add(email: string): void {
    const key = this.normalizer.normalize(email);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.result.push(email.trim());
  }

  values(): string[] {
    return [...this.result];
  }
}

export function uniqueEmails(emails: string[]): string[] {
  const dedupe = new EmailDeduplicator();
  for (const email of emails) dedupe.add(email);
  return dedupe.values();
}
