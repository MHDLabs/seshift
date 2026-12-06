import { parse } from "tldts";
import { SeshiftError, ERRORS } from "./errors.js";

export type SiteKeyResult =
  | { ok: true; siteKey: string; host: string }
  | { ok: false; reason: string };

const IPV4_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
// IPv6 after URL parsing: hostname has no brackets, contains at least two colons.
const IPV6_RE = /^[0-9a-fA-F:]+:[0-9a-fA-F:]+$/;

function isIp(host: string): boolean {
  return IPV4_RE.test(host) || IPV6_RE.test(host);
}

function bracketHost(host: string): string {
  return host.includes(":") ? `[${host}]` : host;
}

/**
 * Resolve a URL string to a Seshift site key.
 *
 * Registrable domains use the Public Suffix List including private suffixes
 * (via tldts), ignoring scheme and port. Hosts without a registrable domain
 * (localhost, IPs, single labels) fall back to a normalized origin that
 * preserves scheme and port. Only http/https are supported.
 */
export function resolveSiteKey(urlString: string): SiteKeyResult {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return { ok: false, reason: "invalid-url" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "unsupported-scheme" };
  }
  // URL parsing lowercases the host and converts IDN to punycode; strip a
  // trailing dot the parser may keep for a fully-qualified name. IPv6
  // hostnames arrive bracketed from the URL parser; work unbracketed and
  // re-add brackets only when building an origin key.
  const rawHost = url.hostname;
  const host = (rawHost.startsWith("[") && rawHost.endsWith("]")
    ? rawHost.slice(1, -1)
    : rawHost
  ).replace(/\.$/, "");
  if (!host) return { ok: false, reason: "missing-host" };

  if (isIp(host) || host === "localhost") {
    const port = url.port ? `:${url.port}` : "";
    return {
      ok: true,
      siteKey: `origin:${url.protocol}//${bracketHost(host)}${port}`,
      host,
    };
  }

  const parsed = parse(host, { allowPrivateDomains: true });
  const domain = parsed.domain;
  if (!domain) {
    // No registrable domain (e.g. a bare intranet name): origin fallback.
    const port = url.port ? `:${url.port}` : "";
    return {
      ok: true,
      siteKey: `origin:${url.protocol}//${bracketHost(host)}${port}`,
      host,
    };
  }
  return { ok: true, siteKey: `domain:${domain}`, host };
}

/** Resolve or throw a user-facing error. Never logs or stores the URL. */
export function requireSiteKey(urlString: string | undefined): string {
  if (!urlString) {
    throw new SeshiftError(ERRORS.unsupportedUrl, "This page does not have a supported website address.");
  }
  const result = resolveSiteKey(urlString);
  if (!result.ok) {
    throw new SeshiftError(ERRORS.unsupportedUrl, "This page does not have a supported website address.");
  }
  return result.siteKey;
}

export function isSupportedUrl(urlString: string | undefined): boolean {
  if (!urlString) return false;
  return resolveSiteKey(urlString).ok;
}
