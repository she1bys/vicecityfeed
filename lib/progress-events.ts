/**
 * Tells the achievement banner to look for new badges straight away, after
 * something that can earn rep (a post, a place found). Kept apart from
 * lib/reputation.ts so the composer doesn't load the reputation rules.
 */
export const PROGRESS_EVENT = "vcf-progress";

export function notifyProgress(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROGRESS_EVENT));
}

// A post that leaves the page when it's sent (the phone composer goes back to
// Snapmatic): the next page change checks at once instead of waiting.
let expected = false;

export function expectProgress(): void {
  expected = true;
}

export function takeExpectedProgress(): boolean {
  const value = expected;
  expected = false;
  return value;
}
