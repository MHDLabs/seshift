// Shared helpers for the popup and options pages. No browser API calls
// happen here except through sendMessage; all state changes go through
// the background layer.

export interface ProfileView {
  id: string;
  siteKey: string;
  name: string;
  color: string;
  icon: string;
  cookieStoreId: string | null;
  createdAt: number;
  lastUsedAt: number | null;
  status: string;
}

export interface SupportedView {
  colors: { color: string; colorCode: string }[];
  icons: { icon: string; iconUrl: string }[];
}

export type MessageResult = { ok: boolean; [key: string]: unknown };

declare const browser: {
  runtime: {
    sendMessage(message: unknown): Promise<unknown>;
    getManifest(): { version: string };
  };
};

export function sendMessage(message: unknown): Promise<MessageResult> {
  return browser.runtime.sendMessage(message) as Promise<MessageResult>;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function statusLabel(status: string): string {
  switch (status) {
    case "active":
      return "Active";
    case "missing":
      return "Container missing";
    case "creating":
      return "Creating…";
    case "deleting":
      return "Deleting…";
    case "recovery-required":
      return "Needs recovery";
    default:
      return status;
  }
}

export function filterProfiles(profiles: ProfileView[], query: string): ProfileView[] {
  const q = query.trim().toLowerCase();
  if (!q) return profiles;
  return profiles.filter(
    (p) => p.name.toLowerCase().includes(q) || p.siteKey.toLowerCase().includes(q),
  );
}

export function formatDate(timestamp: number | null): string {
  if (timestamp === null) return "Never";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
}

export function applyTheme(theme: "system" | "dark" | "light"): void {
  document.documentElement.dataset.theme = theme;
}

export function errorMessage(result: MessageResult): string {
  if (typeof result.message === "string" && result.message) return result.message;
  return "Something went wrong. Your tabs and profiles were left unchanged.";
}
