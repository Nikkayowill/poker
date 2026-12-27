const EXACT_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

const HOST_SUFFIXES = [".push.apple.com", ".notify.windows.com"];

export const MAX_PUSH_ENDPOINT_LENGTH = 1024;
export const MAX_PUSH_KEY_LENGTH = 256;

export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length > MAX_PUSH_ENDPOINT_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return EXACT_HOSTS.has(host) || HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isValidPushKey(value: string): boolean {
  return value.length > 0 && value.length <= MAX_PUSH_KEY_LENGTH && /^[A-Za-z0-9_-]+={0,2}$/.test(value);
}
