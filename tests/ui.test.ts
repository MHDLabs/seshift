// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filterProfiles, statusLabel, escapeHtml, formatDate } from "../src/ui-common.js";

describe("ui helpers", () => {
  it("filters by name or site key, case-insensitively", () => {
    const profiles = [
      { id: "1", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", cookieStoreId: "c1", createdAt: 1, lastUsedAt: null, status: "active" },
      { id: "2", siteKey: "domain:example.com", name: "Personal", color: "red", icon: "circle", cookieStoreId: "c2", createdAt: 1, lastUsedAt: null, status: "missing" },
    ];
    expect(filterProfiles(profiles, "git")).toHaveLength(1);
    expect(filterProfiles(profiles, "PERSONAL")).toHaveLength(1);
    expect(filterProfiles(profiles, "  ")).toHaveLength(2);
    expect(filterProfiles(profiles, "zzz")).toHaveLength(0);
  });

  it("labels every lifecycle status", () => {
    expect(statusLabel("active")).toBe("Active");
    expect(statusLabel("missing")).toBe("Container missing");
    expect(statusLabel("creating")).toBe("Creating…");
    expect(statusLabel("deleting")).toBe("Deleting…");
    expect(statusLabel("recovery-required")).toBe("Needs recovery");
  });

  it("escapes HTML and formats dates safely", () => {
    expect(escapeHtml('<b>"x"</b>')).toBe("&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    expect(formatDate(null)).toBe("Never");
    expect(formatDate(0)).toContain("1970");
  });
});

function popupHtml(): string {
  return readFileSync(join(process.cwd(), "src/popup.html"), "utf8").replace(
    '<script src="popup.js"></script>',
    "",
  );
}

function optionsHtml(): string {
  return readFileSync(join(process.cwd(), "src/options.html"), "utf8").replace(
    '<script src="options.js"></script>',
    "",
  );
}

describe("popup", () => {
  beforeEach(() => {
    vi.resetModules();
    document.documentElement.removeAttribute("data-theme");
  });

  async function mountPopup(messages: (message: Record<string, unknown>) => unknown) {
    document.body.innerHTML = popupHtml();
    (globalThis as unknown as { browser: unknown }).browser = {
      runtime: { sendMessage: (message: unknown) => Promise.resolve(messages(message as Record<string, unknown>)) },
    };
    const popup = await import("../src/popup.js");
    popup.initPopup();
    await vi.waitFor(() => {
      expect(document.querySelectorAll("#profile-list li").length).toBeGreaterThanOrEqual(0);
      expect(document.getElementById("site-line")?.textContent).not.toBe("Loading…");
    });
  }

  const supported = {
    colors: [
      { color: "blue", colorCode: "#37adff" },
      { color: "red", colorCode: "#e22800" },
    ],
    icons: [
      { icon: "circle", iconUrl: "resource://x/circle.svg" },
      { icon: "gift", iconUrl: "resource://x/gift.svg" },
    ],
  };

  it("lists profiles for the current site and shows the switch behavior", async () => {
    const calls: unknown[] = [];
    await mountPopup((message) => {
      calls.push(message);
      if (message.type === "get-context") return { ok: true, context: { url: "https://github.com/", siteKey: "domain:github.com", unsupportedReason: null } };
      if (message.type === "get-settings") return { ok: true, settings: { switchBehavior: "replace-current-tab", theme: "system" } };
      if (message.type === "get-supported") return { ok: true, supported };
      if (message.type === "list-profiles")
        return {
          ok: true,
          profiles: [
            { id: "p1", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", cookieStoreId: "c1", createdAt: 1, lastUsedAt: null, status: "active" },
            { id: "p2", siteKey: "domain:github.com", name: "Lost", color: "red", icon: "gift", cookieStoreId: "c2", createdAt: 1, lastUsedAt: null, status: "missing" },
          ],
        };
      return { ok: true };
    });
    expect(document.getElementById("site-line")?.textContent).toBe("domain:github.com");
    const items = document.querySelectorAll("#profile-list li");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain("Work");
    expect(items[0]?.textContent).toContain("Active");
    expect(items[1]?.textContent).toContain("Container missing");
    expect(items[1]?.textContent).toContain("Recreate container");
    expect(document.getElementById("behavior-line")?.textContent).toContain("replaces the current tab");
  });

  it("shows an unsupported message and disables creation on internal pages", async () => {
    await mountPopup((message) => {
      if (message.type === "get-context") return { ok: true, context: { url: "about:config", siteKey: null, unsupportedReason: "unsupported-scheme" } };
      if (message.type === "get-settings") return { ok: true, settings: { switchBehavior: "open-new-tab", theme: "system" } };
      if (message.type === "get-supported") return { ok: true, supported };
      return { ok: true };
    });
    expect(document.getElementById("unsupported")?.hidden).toBe(false);
    expect((document.getElementById("create-button") as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelectorAll("#profile-list li")).toHaveLength(0);
  });

  it("creates a profile from the form and refreshes the list", async () => {
    const created: unknown[] = [];
    let listedOnce = false;
    await mountPopup((message) => {
      if (message.type === "get-context") return { ok: true, context: { url: "https://github.com/", siteKey: "domain:github.com", unsupportedReason: null } };
      if (message.type === "get-settings") return { ok: true, settings: { switchBehavior: "open-new-tab", theme: "system" } };
      if (message.type === "get-supported") return { ok: true, supported };
      if (message.type === "list-profiles") {
        if (!listedOnce) {
          listedOnce = true;
          return { ok: true, profiles: [] };
        }
        return {
          ok: true,
          profiles: [
            { id: "p1", siteKey: "domain:github.com", name: "New", color: "blue", icon: "circle", cookieStoreId: "c1", createdAt: 1, lastUsedAt: null, status: "active" },
          ],
        };
      }
      if (message.type === "create-profile") {
        created.push(message);
        return { ok: true, profile: { id: "p1" }, tabOpened: true };
      }
      return { ok: true };
    });
    expect(document.querySelectorAll("#profile-list li")).toHaveLength(0);
    (document.getElementById("profile-name") as HTMLInputElement).value = "New";
    (document.getElementById("create-form") as HTMLFormElement).dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      expect(document.querySelectorAll("#profile-list li")).toHaveLength(1);
    });
    expect(created).toHaveLength(1);
    expect((created[0] as { name: string }).name).toBe("New");
    expect(document.getElementById("status")?.textContent).toBe("Profile created.");
  });

  it("shows a switch error without losing the list", async () => {
    await mountPopup((message) => {
      if (message.type === "get-context") return { ok: true, context: { url: "https://github.com/", siteKey: "domain:github.com", unsupportedReason: null } };
      if (message.type === "get-settings") return { ok: true, settings: { switchBehavior: "open-new-tab", theme: "system" } };
      if (message.type === "get-supported") return { ok: true, supported };
      if (message.type === "list-profiles")
        return {
          ok: true,
          profiles: [
            { id: "p1", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", cookieStoreId: "c1", createdAt: 1, lastUsedAt: null, status: "active" },
          ],
        };
      if (message.type === "switch-profile") return { ok: false, code: "switch-failed", message: "Destination failed." };
      return { ok: true };
    });
    const button = document.querySelector<HTMLButtonElement>("#profile-list button");
    button?.click();
    await vi.waitFor(() => {
      expect(document.getElementById("form-error")?.textContent).toBe("Destination failed.");
    });
    expect(document.querySelectorAll("#profile-list li")).toHaveLength(1);
  });
});

describe("options page", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function mountOptions(messages: (message: Record<string, unknown>) => unknown) {
    document.body.innerHTML = optionsHtml();
    (globalThis as unknown as { browser: unknown }).browser = {
      runtime: {
        sendMessage: (message: unknown) => Promise.resolve(messages(message as Record<string, unknown>)),
        getManifest: () => ({ version: "1.0.0" }),
      },
    };
    const options = await import("../src/options.js");
    options.initOptions();
    await vi.waitFor(() => {
      expect(document.querySelectorAll("#profile-list li").length).toBeGreaterThanOrEqual(0);
    });
    // Wait for the async tab-count refresh to settle.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const baseProfiles = [
    { id: "p1", siteKey: "domain:github.com", name: "Work", color: "blue", icon: "circle", cookieStoreId: "c1", createdAt: 1, lastUsedAt: null, status: "active" },
    { id: "p2", siteKey: "domain:example.com", name: "Personal", color: "red", icon: "gift", cookieStoreId: "c2", createdAt: 1, lastUsedAt: null, status: "missing" },
  ];

  function handler(overrides: Record<string, unknown> = {}) {
    return (message: Record<string, unknown>) => {
      if (message.type === "get-settings") return { ok: true, settings: { switchBehavior: "open-new-tab", theme: "system" } };
      if (message.type === "get-supported")
        return {
          ok: true,
          supported: {
            colors: [
              { color: "blue", colorCode: "#37adff" },
              { color: "red", colorCode: "#e22800" },
            ],
            icons: [
              { icon: "circle", iconUrl: "x" },
              { icon: "gift", iconUrl: "x" },
            ],
          },
        };
      if (message.type === "list-profiles") return { ok: true, profiles: baseProfiles };
      if (message.type === "get-context") return { ok: true, context: { url: "https://github.com/", siteKey: "domain:github.com", unsupportedReason: null } };
      if (message.type === "count-tabs") return { ok: true, count: message.profileId === "p1" ? 2 : 0 };
      return overrides[message.type as string] ?? { ok: true };
    };
  }

  it("searches by website or name and shows tab counts", async () => {
    await mountOptions(handler());
    expect(document.querySelectorAll("#profile-list li")).toHaveLength(2);
    const search = document.getElementById("search") as HTMLInputElement;
    search.value = "example";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.querySelectorAll("#profile-list li")).toHaveLength(1);
    expect(document.querySelector("#profile-list li")?.textContent).toContain("Personal");
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(document.querySelector("#profile-list li")?.textContent).toContain("2 open tabs");
  });

  it("requires confirmation showing the tab count before deletion", async () => {
    const deleted: unknown[] = [];
    await mountOptions((message) => {
      if (message.type === "delete-profile") {
        deleted.push(message);
        return { ok: true };
      }
      return handler()(message);
    });
    const deleteButton = [...document.querySelectorAll<HTMLButtonElement>("#profile-list button")].find((b) => b.textContent === "Delete profile");
    deleteButton?.click();
    await vi.waitFor(() => {
      expect(document.querySelector(".delete-confirm")?.textContent).toContain("2 open tabs");
    });
    expect(deleted).toHaveLength(0);
    const confirm = [...document.querySelectorAll<HTMLButtonElement>(".delete-confirm button")].find((b) => b.textContent === "Close tabs and delete");
    confirm?.click();
    await vi.waitFor(() => {
      expect(deleted).toHaveLength(1);
    });
  });

  it("persists settings changes", async () => {
    const saved: unknown[] = [];
    await mountOptions((message) => {
      if (message.type === "update-settings") {
        saved.push(message);
        return { ok: true, settings: (message as { settings: unknown }).settings };
      }
      return handler()(message);
    });
    const theme = document.getElementById("theme-select") as HTMLSelectElement;
    theme.value = "dark";
    theme.dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() => {
      expect(saved).toHaveLength(1);
    });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
