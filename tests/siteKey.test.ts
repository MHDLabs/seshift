import { describe, expect, it } from "vitest";
import { resolveSiteKey } from "../src/siteKey.js";

describe("site-key resolution", () => {
  it.each([
    ["https://github.com/", "domain:github.com"],
    ["https://www.github.com/orgs", "domain:github.com"],
    ["https://gist.github.com/user", "domain:github.com"],
    ["https://mail.google.com/mail", "domain:google.com"],
    ["https://user.github.io/project", "domain:user.github.io"],
    ["https://another.github.io/", "domain:another.github.io"],
    ["https://deep.sub.example.co.uk/path", "domain:example.co.uk"],
    ["http://github.com:8080/", "domain:github.com"],
    ["https://EXAMPLE.COM./", "domain:example.com"],
    ["https://münchen.de/", "domain:xn--mnchen-3ya.de"],
  ])("resolves %s to %s", (url, siteKey) => {
    expect(resolveSiteKey(url)).toEqual({ ok: true, siteKey, host: expect.any(String) });
  });

  it.each([
    ["http://localhost:3000/", "origin:http://localhost:3000"],
    ["http://localhost/", "origin:http://localhost"],
    ["https://localhost:8443/app", "origin:https://localhost:8443"],
    ["http://127.0.0.1:8080/", "origin:http://127.0.0.1:8080"],
    ["http://127.0.0.1/", "origin:http://127.0.0.1"],
    ["http://[::1]:3000/", "origin:http://[::1]:3000"],
    ["http://[2001:db8::1]/", "origin:http://[2001:db8::1]"],
    ["http://intranet/", "origin:http://intranet"],
    ["http://intranet:8080/x", "origin:http://intranet:8080"],
  ])("uses an origin fallback for %s", (url, siteKey) => {
    const result = resolveSiteKey(url);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.siteKey).toBe(siteKey);
  });

  it("keeps different origin ports distinct and ignores scheme/port for domains", () => {
    expect(resolveSiteKey("http://localhost:3000").ok).toBe(true);
    const a = resolveSiteKey("http://localhost:3000");
    const b = resolveSiteKey("http://localhost:4000");
    expect(a).not.toEqual(b);
    expect(resolveSiteKey("http://example.com:80")).toEqual(resolveSiteKey("https://example.com:443"));
  });

  it.each([
    "about:config",
    "moz-extension://abc/popup.html",
    "file:///tmp/index.html",
    "ftp://example.com/",
    "javascript:alert(1)",
    "not a url",
    "",
    "https://",
    "http://",
  ])("rejects %s", (url) => {
    expect(resolveSiteKey(url).ok).toBe(false);
  });

  it("rejects malformed hosts", () => {
    expect(resolveSiteKey("http://[::1").ok).toBe(false);
    expect(resolveSiteKey("https://exa mple.com/").ok).toBe(false);
  });
});
