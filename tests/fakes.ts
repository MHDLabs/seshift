import type {
  ContextualIdentity,
  FirefoxApis,
  NavigationDetails,
  SupportedColor,
  SupportedIcon,
  Tab,
} from "../src/firefox.js";

type Listener = (...args: never[]) => unknown;

class Emitter {
  listeners: Listener[] = [];
  addListener(listener: Listener): void {
    this.listeners.push(listener);
  }
  removeListener(listener: Listener): void {
    this.listeners = this.listeners.filter((l) => l !== listener);
  }
  emit(...args: never[]): void {
    for (const l of [...this.listeners]) l(...args);
  }
}

export const DEFAULT_COLORS: SupportedColor[] = [
  { color: "blue", colorCode: "#37adff" },
  { color: "cyan", colorCode: "#00a49a" },
  { color: "gray", colorCode: "#7a7a7a" },
  { color: "green", colorCode: "#51cf5e" },
  { color: "orange", colorCode: "#ff9f1a" },
  { color: "pink", colorCode: "#ff4bda" },
  { color: "purple", colorCode: "#af51f5" },
  { color: "red", colorCode: "#e22800" },
  { color: "violet", colorCode: "#8a5cff" },
  { color: "yellow", colorCode: "#e8d44d" },
];

export const DEFAULT_ICONS: SupportedIcon[] = [
  "briefcase", "cart", "chill", "circle", "dollar", "fence", "fingerprint", "food", "fruit", "gift", "pet", "tree", "vacation",
].map((icon) => ({ icon, iconUrl: `resource://usercontext-content/${icon}.svg` }));

export class FakeBrowser implements FirefoxApis {
  store: Record<string, unknown> = {};
  identities: ContextualIdentity[] = [];
  tabList: Tab[] = [];
  failStorageSet = false;
  failIdentityCreate = false;
  failIdentityRemove = false;
  failIdentityQuery = false;
  failTabCreate = false;
  failTabUpdate = false;
  failTabRemove = false;
  failSupported = false;
  private identityCounter = 1;
  private tabCounter = 1;

  onRemovedIdentities = new Emitter();
  onCompleted = new Emitter();
  onErrorOccurred = new Emitter();
  onTabRemoved = new Emitter();
  onMessage = new Emitter();
  onInstalled = new Emitter();
  onStartup = new Emitter();

  storage = {
    local: {
      get: async (keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>> => {
        if (typeof keys === "string") {
          return keys in this.store ? { [keys]: structuredClone(this.store[keys]) } : {};
        }
        return structuredClone(this.store);
      },
      set: async (items: Record<string, unknown>): Promise<void> => {
        if (this.failStorageSet) throw new Error("storage unavailable");
        Object.assign(this.store, structuredClone(items));
      },
      remove: async (keys: string | string[]): Promise<void> => {
        for (const k of Array.isArray(keys) ? keys : [keys]) delete this.store[k];
      },
    },
  };

  contextualIdentities = {
    query: async (): Promise<ContextualIdentity[]> => {
      if (this.failIdentityQuery) throw new Error("containers unavailable");
      return structuredClone(this.identities);
    },
    get: async (cookieStoreId: string): Promise<ContextualIdentity> => {
      const found = this.identities.find((i) => i.cookieStoreId === cookieStoreId);
      if (!found) throw new Error("identity not found");
      return structuredClone(found);
    },
    create: async (details: { name: string; color: string; icon: string }): Promise<ContextualIdentity> => {
      if (this.failIdentityCreate) throw new Error("create failed");
      const identity: ContextualIdentity = {
        cookieStoreId: `firefox-container-${this.identityCounter++}`,
        ...details,
      };
      this.identities.push(structuredClone(identity));
      return structuredClone(identity);
    },
    update: async (
      cookieStoreId: string,
      details: { name?: string; color?: string; icon?: string },
    ): Promise<ContextualIdentity> => {
      const found = this.identities.find((i) => i.cookieStoreId === cookieStoreId);
      if (!found) throw new Error("identity not found");
      Object.assign(found, details);
      return structuredClone(found);
    },
    remove: async (cookieStoreId: string): Promise<ContextualIdentity> => {
      if (this.failIdentityRemove) throw new Error("remove failed");
      const index = this.identities.findIndex((i) => i.cookieStoreId === cookieStoreId);
      if (index === -1) throw new Error("identity not found");
      const [removed] = this.identities.splice(index, 1);
      this.onRemovedIdentities.emit({ contextualIdentity: structuredClone(removed) } as never);
      return structuredClone(removed as ContextualIdentity);
    },
    getSupportedColors: async (): Promise<SupportedColor[]> => {
      if (this.failSupported) throw new Error("containers disabled");
      return structuredClone(DEFAULT_COLORS);
    },
    getSupportedIcons: async (): Promise<SupportedIcon[]> => {
      if (this.failSupported) throw new Error("containers disabled");
      return structuredClone(DEFAULT_ICONS);
    },
    onRemoved: this.onRemovedIdentities as never,
  };

  tabs = {
    query: async (queryInfo: Record<string, unknown>): Promise<Tab[]> => {
      return structuredClone(
        this.tabList.filter((t) => {
          if (queryInfo.cookieStoreId !== undefined && t.cookieStoreId !== queryInfo.cookieStoreId) return false;
          if (queryInfo.active !== undefined && t.active !== queryInfo.active) return false;
          if (queryInfo.currentWindow !== undefined && queryInfo.currentWindow && !t.active) return false;
          return true;
        }),
      );
    },
    create: async (props: { url?: string; cookieStoreId?: string; active?: boolean; windowId?: number }): Promise<Tab> => {
      if (this.failTabCreate) throw new Error("tab create failed");
      const tab: Tab = { id: this.tabCounter++, windowId: props.windowId ?? 1, url: props.url, cookieStoreId: props.cookieStoreId, active: props.active };
      this.tabList.push(structuredClone(tab));
      return structuredClone(tab);
    },
    update: async (tabId: number, props: { url?: string; active?: boolean }): Promise<Tab> => {
      if (this.failTabUpdate) throw new Error("tab update failed");
      const tab = this.tabList.find((t) => t.id === tabId);
      if (!tab) throw new Error("tab not found");
      Object.assign(tab, props);
      return structuredClone(tab);
    },
    remove: async (tabIds: number | number[]): Promise<void> => {
      if (this.failTabRemove) throw new Error("tab remove failed");
      const ids = Array.isArray(tabIds) ? tabIds : [tabIds];
      for (const id of ids) {
        const index = this.tabList.findIndex((t) => t.id === id);
        if (index !== -1) {
          this.tabList.splice(index, 1);
          this.onTabRemoved.emit(id as never, { windowId: 1, isWindowClosing: false } as never);
        }
      }
    },
    get: async (tabId: number): Promise<Tab> => {
      const tab = this.tabList.find((t) => t.id === tabId);
      if (!tab) throw new Error("tab not found");
      return structuredClone(tab);
    },
    onRemoved: this.onTabRemoved as never,
  };

  webNavigation = {
    onCompleted: this.onCompleted as never,
    onErrorOccurred: this.onErrorOccurred as never,
  };

  runtime = {
    onMessage: this.onMessage as never,
    onInstalled: this.onInstalled as never,
    onStartup: this.onStartup as never,
  };

  emitNavigation(tabId: number, kind: "completed" | "error", url = "https://example.com/"): void {
    const details: NavigationDetails = { tabId, url, frameId: 0, timeStamp: Date.now(), error: kind === "error" ? "NS_ERROR_UNKNOWN" : undefined };
    if (kind === "completed") this.onCompleted.emit(details as never);
    else this.onErrorOccurred.emit(details as never);
  }

  addTab(tab: Partial<Tab> & { url: string }): Tab {
    const full: Tab = { id: this.tabCounter++, windowId: 1, active: false, ...tab };
    this.tabList.push(structuredClone(full));
    return structuredClone(full);
  }
}
