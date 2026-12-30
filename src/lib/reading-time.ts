/**
 * Estimate reading time in minutes for a Markdown/plain-text body.
 */
export function getReadingTime(content: string | undefined): string {
  if (!content) return "1 min read";
  const words = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/[#*_~>\-[\]()!]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}
