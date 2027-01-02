/** Whether an online link is one of Cloudflare's temporary addresses, which never come back once stopped. */
export function isTemporaryLink(url: string | null): boolean {
  return url !== null && URL.canParse(url) && new URL(url).hostname.endsWith(".trycloudflare.com");
}
