import {
  applyTheme,
  errorMessage,
  sendMessage,
  statusLabel,
  type ProfileView,
  type SupportedView,
} from "./ui-common.js";

interface ContextView {
  url?: string;
  siteKey: string | null;
  unsupportedReason: string | null;
}

let context: ContextView = { siteKey: null, unsupportedReason: "no-tab" };
let profiles: ProfileView[] = [];
let settings: { switchBehavior: "open-new-tab" | "replace-current-tab"; theme: "system" | "dark" | "light" } = {
  switchBehavior: "open-new-tab",
  theme: "system",
};
let supported: SupportedView | null = null;

function el<T extends HTMLElement>(tag: string, className?: string): T {
  const node = document.createElement(tag) as T;
  if (className) node.className = className;
  return node;
}

function showError(message: string): void {
  const node = document.getElementById("form-error") as HTMLParagraphElement;
  node.textContent = message;
  node.hidden = false;
}

function hideError(): void {
  const node = document.getElementById("form-error") as HTMLParagraphElement;
  node.hidden = true;
  node.textContent = "";
}

function setStatus(message: string): void {
  (document.getElementById("status") as HTMLParagraphElement).textContent = message;
}

function colorCodeFor(color: string): string {
  return supported?.colors.find((c) => c.color === color)?.colorCode ?? "#888888";
}

async function refresh(): Promise<void> {
  const contextResult = await sendMessage({ type: "get-context" });
  if (contextResult.ok && contextResult.context) {
    context = contextResult.context as ContextView;
  }
  const settingsResult = await sendMessage({ type: "get-settings" });
  if (settingsResult.ok && settingsResult.settings) {
    settings = settingsResult.settings as typeof settings;
    applyTheme(settings.theme);
  }
  const supportedResult = await sendMessage({ type: "get-supported" });
  if (supportedResult.ok && supportedResult.supported) {
    supported = supportedResult.supported as SupportedView;
    fillSelects();
  }
  if (context.siteKey) {
    const listResult = await sendMessage({ type: "list-profiles", siteKey: context.siteKey });
    if (listResult.ok && Array.isArray(listResult.profiles)) {
      profiles = listResult.profiles as ProfileView[];
    }
  } else {
    profiles = [];
  }
  render();
}

function fillSelects(): void {
  if (!supported) return;
  const colorSelect = document.getElementById("profile-color") as HTMLSelectElement;
  const iconSelect = document.getElementById("profile-icon") as HTMLSelectElement;
  if (colorSelect.options.length === 0) {
    for (const color of supported.colors) {
      const option = document.createElement("option");
      option.value = color.color;
      option.textContent = color.color;
      colorSelect.append(option);
    }
  }
  if (iconSelect.options.length === 0) {
    for (const icon of supported.icons) {
      const option = document.createElement("option");
      option.value = icon.icon;
      option.textContent = icon.icon;
      iconSelect.append(option);
    }
  }
}

function render(): void {
  const siteLine = document.getElementById("site-line") as HTMLParagraphElement;
  const unsupported = document.getElementById("unsupported") as HTMLParagraphElement;
  const createButton = document.getElementById("create-button") as HTMLButtonElement;
  const nameInput = document.getElementById("profile-name") as HTMLInputElement;
  if (context.siteKey) {
    siteLine.textContent = context.siteKey;
    unsupported.hidden = true;
    createButton.disabled = false;
    nameInput.disabled = false;
  } else {
    siteLine.textContent = "No supported website on the current tab.";
    unsupported.textContent = "Open an HTTP or HTTPS page to use Seshift. Internal Firefox pages and other schemes are not supported.";
    unsupported.hidden = false;
    createButton.disabled = true;
    nameInput.disabled = true;
  }

  const list = document.getElementById("profile-list") as HTMLUListElement;
  list.textContent = "";
  const empty = document.getElementById("empty-state") as HTMLParagraphElement;
  empty.hidden = !(context.siteKey && profiles.length === 0);
  for (const profile of profiles) {
    const item = el<HTMLLIElement>("li", "profile-card");
    const head = el<HTMLDivElement>("div", "profile-head");
    const dot = el<HTMLSpanElement>("span", "color-dot");
    dot.style.backgroundColor = colorCodeFor(profile.color);
    dot.setAttribute("aria-hidden", "true");
    const name = el<HTMLSpanElement>("span", "profile-name");
    name.textContent = profile.name;
    const badge = el<HTMLSpanElement>("span", "badge");
    badge.textContent = statusLabel(profile.status);
    head.append(dot, name, badge);
    const meta = el<HTMLParagraphElement>("p", "profile-meta");
    meta.textContent = `${profile.icon} · ${profile.color}`;
    item.append(head, meta);

    const actions = el<HTMLDivElement>("div", "profile-actions");
    if (profile.status === "active") {
      const switchButton = el<HTMLButtonElement>("button", "primary");
      switchButton.type = "button";
      switchButton.textContent =
        settings.switchBehavior === "replace-current-tab" ? "Switch here" : "Open in new tab";
      switchButton.addEventListener("click", () => void onSwitch(profile));
      actions.append(switchButton);
    } else if (profile.status === "missing" || profile.status === "recovery-required") {
      const recreate = el<HTMLButtonElement>("button");
      recreate.type = "button";
      recreate.textContent = "Recreate container";
      recreate.addEventListener("click", () => void onRecreate(profile));
      actions.append(recreate);
    }
    item.append(actions);
    list.append(item);
  }

  const behaviorLine = document.getElementById("behavior-line") as HTMLParagraphElement;
  behaviorLine.textContent =
    settings.switchBehavior === "replace-current-tab"
      ? "Switching replaces the current tab after the destination loads."
      : "Switching opens the profile in a new tab and keeps this tab.";
}

async function onSwitch(profile: ProfileView): Promise<void> {
  hideError();
  setStatus("Switching…");
  const result = await sendMessage({
    type: "switch-profile",
    profileId: profile.id,
    behavior: settings.switchBehavior,
  });
  if (!result.ok) {
    showError(errorMessage(result));
    setStatus("");
    return;
  }
  setStatus("Switched.");
  await refresh();
}

async function onRecreate(profile: ProfileView): Promise<void> {
  hideError();
  const result = await sendMessage({ type: "recreate-profile", profileId: profile.id });
  if (!result.ok) {
    showError(errorMessage(result));
    return;
  }
  setStatus("Container recreated.");
  await refresh();
}

export function initPopup(): void {
  const form = document.getElementById("create-form") as HTMLFormElement;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideError();
    if (!context.siteKey) return;
    const name = (document.getElementById("profile-name") as HTMLInputElement).value;
    const color = (document.getElementById("profile-color") as HTMLSelectElement).value;
    const icon = (document.getElementById("profile-icon") as HTMLSelectElement).value;
    const button = document.getElementById("create-button") as HTMLButtonElement;
    button.disabled = true;
    try {
      const result = await sendMessage({
        type: "create-profile",
        siteKey: context.siteKey,
        name,
        color,
        icon,
        openUrl: context.url,
      });
      if (!result.ok) {
        showError(errorMessage(result));
        return;
      }
      if (typeof result.warning === "string") {
        setStatus(result.warning);
      } else {
        setStatus("Profile created.");
      }
      (document.getElementById("profile-name") as HTMLInputElement).value = "";
      await refresh();
    } finally {
      button.disabled = false;
    }
  });

  (document.getElementById("open-manager") as HTMLButtonElement).addEventListener("click", async () => {
    await sendMessage({ type: "open-manager" });
  });

  void refresh().catch(() => showError("Seshift could not load. Try reopening the popup."));
}

document.addEventListener("DOMContentLoaded", initPopup);
