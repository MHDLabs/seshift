// Minimal Firefox WebExtensions surface used by Seshift. Declaring only what
// is used keeps the core testable with fakes and avoids a broad API wrapper.
export interface ContextualIdentity {
  cookieStoreId: string;
  name: string;
  color: string;
  icon: string;
}

export interface SupportedColor {
  color: string;
  colorCode: string;
}

export interface SupportedIcon {
  icon: string;
  iconUrl: string;
}

export interface Tab {
  id?: number;
  windowId?: number;
  url?: string;
  cookieStoreId?: string;
  active?: boolean;
}

export interface StorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export interface EventHandle<T extends (...args: never[]) => void> {
  addListener(listener: T): void;
  removeListener?(listener: T): void;
  hasListener?(listener: T): boolean;
}

export interface NavigationDetails {
  tabId: number;
  url: string;
  frameId: number;
  timeStamp: number;
  error?: string;
}

export interface FirefoxApis {
  storage: { local: StorageArea };
  contextualIdentities: {
    query(details: Record<string, unknown>): Promise<ContextualIdentity[]>;
    get(cookieStoreId: string): Promise<ContextualIdentity>;
    create(details: { name: string; color: string; icon: string }): Promise<ContextualIdentity>;
    update(cookieStoreId: string, details: { name?: string; color?: string; icon?: string }): Promise<ContextualIdentity>;
    remove(cookieStoreId: string): Promise<ContextualIdentity>;
    getSupportedColors(): Promise<SupportedColor[]>;
    getSupportedIcons(): Promise<SupportedIcon[]>;
    onRemoved: EventHandle<(changeInfo: { contextualIdentity: ContextualIdentity }) => void>;
  };
  tabs: {
    query(queryInfo: Record<string, unknown>): Promise<Tab[]>;
    create(createProperties: {
      url?: string;
      cookieStoreId?: string;
      active?: boolean;
      windowId?: number;
      index?: number;
    }): Promise<Tab>;
    update(tabId: number, updateProperties: { url?: string; active?: boolean }): Promise<Tab>;
    remove(tabIds: number | number[]): Promise<void>;
    get(tabId: number): Promise<Tab>;
    onRemoved: EventHandle<(tabId: number, removeInfo: { windowId: number; isWindowClosing: boolean }) => void>;
  };
  webNavigation: {
    onCompleted: EventHandle<(details: NavigationDetails) => void>;
    onErrorOccurred: EventHandle<(details: NavigationDetails) => void>;
  };
  runtime: {
    onMessage: EventHandle<(message: unknown, sender: unknown, sendResponse: (r: unknown) => void) => unknown>;
    onInstalled: EventHandle<(details: { reason: string }) => void>;
    onStartup: EventHandle<() => void>;
    sendMessage?(message: unknown): Promise<unknown>;
  };
}

/** The real Firefox `browser` global, typed through the narrow surface above. */
export function realBrowserApis(): FirefoxApis {
  const g = globalThis as unknown as { browser?: FirefoxApis };
  if (!g.browser) throw new Error("browser API is not available");
  return g.browser;
}
