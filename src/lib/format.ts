/**
 * Format a DeFiLlama project slug into a human-readable name.
 * Examples: "aave-v3" -> "Aave V3", "compound-v2" -> "Compound V2", "lido" -> "Lido".
 */
export function formatProjectName(slug: string): string {
  const trimmed = slug.trim();
  if (!trimmed) return slug;

  return trimmed
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^v\d+[a-z]*$/i.test(part)) return part.toUpperCase();
      if (/^\d+$/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join(' ');
}
