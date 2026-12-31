// Packaged WebView URLs are local to one device, not public share destinations.
const PUBLIC_SITE = 'https://www.smartbridge-fet.co.za';
const PACKAGED_ORIGINS = new Set(['capacitor://localhost', 'https://localhost']);
export function publicShareUrl(path, currentOrigin, packaged = false) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[\\\r\n\t]/.test(path)) throw new Error('Invalid public share path');
  const base = new URL(packaged && PACKAGED_ORIGINS.has(currentOrigin) ? PUBLIC_SITE : currentOrigin);
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(base.hostname))) throw new Error('Invalid public share origin');
  if (base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Invalid public share origin');
  const url = new URL(path, base);
  if (url.origin !== base.origin) throw new Error('Invalid public share destination');
  return url.href;
}
