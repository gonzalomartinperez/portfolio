const GITHUB_HOSTS = new Set(["github.com", "www.github.com"]);

/** True only for https URLs whose parsed hostname is GitHub, never for look-alike hosts. */
export function isGithubUrl(href: string): boolean {
  try {
    const url = new URL(href);
    return url.protocol === "https:" && GITHUB_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}
