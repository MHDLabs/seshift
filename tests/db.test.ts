import { describe, expect, it } from "vitest";
import { Database, defaultDatabase, validateDatabase } from "../src/db.js";
import { FakeBrowser } from "./fakes.js";

describe("database validation and migration", () => {
  it("accepts a valid database and normalizes legacy colors", () => {
    const validated = validateDatabase({
      schemaVersion: 1,
      profiles: [
        { id: "p1", siteKey: "domain:example.com", name: "Work", color: "turquoise", icon: "circle", cookieStoreId: "firefox-default-1", createdAt: 1, lastUsedAt: null, status: "active" },
      ],
      settings: { switchBehavior: "replace-current-tab", theme: "dark" },
      pendingSwitches: [],
    });
    expect(validated?.profiles[0]?.color).toBe("cyan");
    expect(validated?.settings.switchBehavior).toBe("replace-current-tab");
  });

  it("migrates the pre-pending-switches shape (schema 0 / missing fields)", () => {
    const validated = validateDatabase({
      profiles: [
        { id: "p1", siteKey: "domain:example.com", name: "Work", color: "toolbar", icon: "circle", cookieStoreId: null, createdAt: 1, lastUsedAt: null, status: "creating" },
      ],
      settings: {},
    });
    expect(validated?.schemaVersion).toBe(1);
    expect(validated?.pendingSwitches).toEqual([]);
    expect(validated?.profiles[0]?.color).toBe("gray");
    expect(validated?.settings).toEqual({ switchBehavior: "open-new-tab", theme: "system" });
  });

  it("drops malformed profiles and duplicate ids, keeps valid ones", () => {
    const good = { id: "p1", siteKey: "domain:example.com", name: "Work", color: "blue", icon: "circle", cookieStoreId: null, createdAt: 1, lastUsedAt: null, status: "active" };
    const validated = validateDatabase({
      schemaVersion: 1,
      profiles: [good, { ...good }, { id: "bad" }, "nope", { ...good, id: "p2", status: "bogus" }],
      settings: {},
      pendingSwitches: [{ id: "x", profileId: "p1", sourceTabId: 1, destinationTabId: 2, createdAt: 1, outcome: "navigating" }, { id: "bad" }],
    });
    expect(validated?.profiles.map((p) => p.id)).toEqual(["p1"]);
    expect(validated?.pendingSwitches).toHaveLength(1);
  });

  it("returns null for non-objects and unknown schema versions", () => {
    expect(validateDatabase("nope")).toBeNull();
    expect(validateDatabase({ schemaVersion: 99, profiles: [] })).toBeNull();
    expect(validateDatabase({ schemaVersion: 1, profiles: "nope" })).toBeNull();
  });

  it("starts from defaults when storage is empty", async () => {
    const fake = new FakeBrowser();
    const db = new Database(fake.storage.local);
    expect(await db.load()).toEqual(defaultDatabase());
  });

  it("serializes concurrent writes without losing updates", async () => {
    const fake = new FakeBrowser();
    const db = new Database(fake.storage.local);
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        db.update((loaded) => {
          loaded.profiles.push({
            id: `p${i}`,
            siteKey: "domain:example.com",
            name: `P${i}`,
            color: "blue",
            icon: "circle",
            cookieStoreId: null,
            createdAt: i,
            lastUsedAt: null,
            status: "active",
          });
        }),
      ),
    );
    const loaded = await db.load();
    expect(loaded.profiles).toHaveLength(20);
  });

  it("surfaces failed writes and keeps the queue usable afterwards", async () => {
    const fake = new FakeBrowser();
    const db = new Database(fake.storage.local);
    fake.failStorageSet = true;
    await expect(db.update(() => undefined)).rejects.toThrow("could not be written");
    fake.failStorageSet = false;
    await db.update((loaded) => {
      loaded.settings.theme = "dark";
    });
    expect((await db.load()).settings.theme).toBe("dark");
  });

  it("persists state across Database instances (background restart)", async () => {
    const fake = new FakeBrowser();
    const first = new Database(fake.storage.local);
    await first.update((loaded) => {
      loaded.settings.switchBehavior = "replace-current-tab";
    });
    const second = new Database(fake.storage.local);
    expect((await second.load()).settings.switchBehavior).toBe("replace-current-tab");
  });
});
