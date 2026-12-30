/**
 * A refusal's form on the page a server serves: it stands after the page's own words, so it starts with a small letter, and
 * one of a single sentence has no period at its end. One of two sentences ends with one, as the first of them does.
 */
export function reasonEnd(s: string): string {
  const bare = s.replace(/\.$/, "");
  return /[.?!] [A-Z]/.test(bare.replace(/\b(St|Ft|Mt)\. /g, "$1 ")) ? `${bare}.` : bare;
}
/** The check of an order's shape words its own as sentences. */
export const asReason = (s: string): string => reasonEnd(s.charAt(0).toLowerCase() + s.slice(1));
