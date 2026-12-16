// Destinos de los atajos públicos. Conservan la query (UTM incluida).
// /registro siempre deja mode=register y trial=true.

export type QueryInput = Record<string, unknown> | URLSearchParams;

export function searchParamsFrom(input: QueryInput): URLSearchParams {
  if (input instanceof URLSearchParams) return new URLSearchParams(input);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value == null) continue;
    if (Array.isArray(value)) value.forEach(item => params.append(key, String(item)));
    else params.append(key, String(value));
  }
  return params;
}

export function withQuery(pathname: string, input: QueryInput, set?: Record<string, string>): string {
  const params = searchParamsFrom(input);
  if (set) {
    for (const [key, value] of Object.entries(set)) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function registroLocation(input: QueryInput): string {
  return withQuery('/auth', input, { mode: 'register', trial: 'true' });
}

export function loginLocation(input: QueryInput): string {
  return withQuery('/auth', input);
}

export function demoLocation(input: QueryInput, slug: string): string {
  return withQuery(`/c/${slug}`, input);
}

/** 301 de www al dominio sin www. Solo el host de producción. */
export function apexRedirectUrl(hostname: string, originalUrl: string): string | null {
  const host = String(hostname || '').split(':')[0].toLowerCase();
  if (host !== 'www.wow-smart.com') return null;
  const path = originalUrl.startsWith('/') ? originalUrl : `/${originalUrl}`;
  return `https://wow-smart.com${path}`;
}
