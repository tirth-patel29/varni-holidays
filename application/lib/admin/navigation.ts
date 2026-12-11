/**
 * Centralized Admin Navigation & Active-Route Resolution
 *
 * Guarantees that at most ONE navigation item is active for any given
 * pathname + query string, using specificity scoring:
 *   1. Exact path + matching query parameters (highest)
 *   2. Exact path match
 *   3. Most specific configured nested prefix match (e.g. dynamic [id] routes)
 *
 * Index/overview routes with `exactOnly: true` never match child routes,
 * preventing sibling or parent routes from being highlighted simultaneously.
 */

export interface AdminNavChild {
  id: string;
  label: string;
  href: string;
  requiredPermission?: boolean;
  /**
   * When true, only exact pathname matches are allowed (never prefix/sub-route matches).
   * Use for index routes like /admin, /admin/communications, /admin/reports, /admin/payments.
   */
  exactOnly?: boolean;
  /**
   * Optional additional route prefixes that should highlight this item
   * (e.g. dynamic detail routes or sub-views not listed separately in the sidebar).
   */
  matchPrefixes?: string[];
}

export interface AdminNavCategory<TIcon = unknown> {
  id: string;
  label: string;
  icon: TIcon;
  defaultHref: string;
  children: AdminNavChild[];
  requiredPermission?: boolean;
}

export interface ActiveNavResolution {
  activeItemId: string | null;
  activeCategoryId: string | null;
}

export type SearchParamsLike =
  | URLSearchParams
  | { get(name: string): string | null }
  | Record<string, string | null | undefined>
  | null
  | undefined;

/**
 * Normalizes a URL pathname by stripping query/hash fragments, collapsing
 * duplicate slashes, and removing trailing slashes (except for '/').
 */
export function normalizePathname(rawPathname: string): string {
  if (!rawPathname) return '/';
  const withoutHash = rawPathname.split('#')[0] ?? '';
  const withoutQuery = withoutHash.split('?')[0] ?? '';
  const collapsed = withoutQuery.replace(/\/{2,}/g, '/');
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed || '/';
}

function parseHref(href: string): { path: string; queryEntries: Array<[string, string]> } {
  const [rawPath, rawQuery] = href.split('?');
  const path = normalizePathname(rawPath || '/');
  if (!rawQuery) {
    return { path, queryEntries: [] };
  }
  const params = new URLSearchParams(rawQuery);
  return { path, queryEntries: Array.from(params.entries()) };
}

function getQueryParam(searchParams: SearchParamsLike, key: string): string | null {
  if (!searchParams) return null;
  if (typeof (searchParams as URLSearchParams).get === 'function') {
    return (searchParams as URLSearchParams).get(key);
  }
  const val = (searchParams as Record<string, string | null | undefined>)[key];
  return val ?? null;
}

function matchesPrefix(normalizedPathname: string, prefix: string): boolean {
  const normalizedPrefix = normalizePathname(prefix);
  if (normalizedPrefix === '/') {
    return normalizedPathname === '/';
  }
  return (
    normalizedPathname === normalizedPrefix ||
    normalizedPathname.startsWith(`${normalizedPrefix}/`)
  );
}

/**
 * Computes the specificity score for a single nav child against the current URL.
 * Returns 0 if the child does not match.
 */
function scoreNavChild(
  child: AdminNavChild,
  normalizedPathname: string,
  searchParams: SearchParamsLike
): number {
  const { path: targetPath, queryEntries } = parseHref(child.href);

  // Case 1: Item specifies query parameters (e.g. /admin?tab=inbox, /admin/bookings?service=HOTEL)
  if (queryEntries.length > 0) {
    if (normalizedPathname !== targetPath) return 0;
    const allMatch = queryEntries.every(([k, v]) => getQueryParam(searchParams, k) === v);
    if (!allMatch) return 0;
    return 10000 + targetPath.length + queryEntries.length * 100;
  }

  // Case 2: Exact pathname match (ignoring unrelated query params like ?page=2 or ?status=NEW)
  if (normalizedPathname === targetPath) {
    return 1000 + targetPath.length;
  }

  // Case 3: Configured nested route matching (detail pages, etc.)
  if (!child.exactOnly && targetPath !== '/') {
    if (normalizedPathname.startsWith(`${targetPath}/`)) {
      return targetPath.length;
    }
  }

  // Case 4: Explicit extra prefixes
  if (child.matchPrefixes && child.matchPrefixes.length > 0) {
    let bestExtra = 0;
    for (const prefix of child.matchPrefixes) {
      if (matchesPrefix(normalizedPathname, prefix)) {
        const normalizedPrefix = normalizePathname(prefix);
        if (normalizedPrefix.length > bestExtra) {
          bestExtra = normalizedPrefix.length;
        }
      }
    }
    if (bestExtra > 0) {
      return bestExtra;
    }
  }

  return 0;
}

/**
 * Resolves the single most specific active navigation child and its parent category.
 */
export function resolveActiveAdminNav<TIcon>(
  categories: AdminNavCategory<TIcon>[],
  pathname: string,
  searchParams?: SearchParamsLike
): ActiveNavResolution {
  const normalizedPathname = normalizePathname(pathname);

  let bestScore = 0;
  let activeItemId: string | null = null;
  let activeCategoryId: string | null = null;

  for (const category of categories) {
    for (const child of category.children) {
      const score = scoreNavChild(child, normalizedPathname, searchParams);
      if (score > bestScore) {
        bestScore = score;
        activeItemId = child.id;
        activeCategoryId = category.id;
      }
    }
  }

  return { activeItemId, activeCategoryId };
}
