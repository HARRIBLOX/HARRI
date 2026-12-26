/**
 * Shared repository base-path helper for GitHub Pages project sites.
 * - Locally & in AI Studio: NEXT_PUBLIC_BASE_PATH is empty ('').
 * - On GitHub Pages (/repo-name): NEXT_PUBLIC_BASE_PATH is set to '/repo-name'.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/$/, '');

export function assetUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PATH}${normalized}`;
}
