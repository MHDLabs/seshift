import {
  applyTheme,
  errorMessage,
  filterProfiles,
  formatDate,
  sendMessage,
  statusLabel,
  type ProfileView,
  type SupportedView,
} from "./ui-common.js";

declare const browser: {
  runtime: { getManifest(): { version: string } };
};

let profiles: ProfileView[] = [];
let supported: SupportedView | null = null;
let settings: { switchBehavior: "open-new-tab" | "replace-current-tab"; theme: "system" | "dark" | "light" } = {
  switchBehavior: "open-new-tab",
  theme: "system",
};
let contextOk = false;
const tabCounts = new Map<string, number>();

function el<T extends HTMLElement>(tag: string, className?: string): T {
  const node = document.createElement(tag) as T;
  if (className) node.className = className;
  return node;
}

function showPageError(message: string): void {
  const node = document.getElementById("page-error") as HTMLParagraphElement;
  node.textContent = message;
  node.hidden = false;
}

function hidePageError(): void {
  const node = document.getElementById("page-error") as HTMLParagraphElement;
  node.hidden = true;
  node.textContent = "";
}

function setPageStatus(message: string): void {
  (document.getElementById("page-status") as HTMLParagraphElement).textContent = message;
}

function colorCodeFor(color: string): string {
  return supported?.colors.find((c) => c.color === color)?.colorCode ?? "#888888";
}

async function refresh(): Promise<void> {
  const [settingsResult, supportedResult, listResult, contextResult] = await Promise.all([
    sendMessage({ type: "get-settings" }),
    sendMessage({ type: "get-supported" }),
    sendMessage({ type: "list-profiles" }),
    sendMessage({ type: "get-context" }),
  ]);
  if (settingsResult.ok && settingsResult.settings) {
    settings = settingsResult.settings as typeof settings;
    applyTheme(settings.theme);
    syncSettingsForm();
  }
  if (supportedResult.ok && supportedResult.supported) supported = supportedResult.supported as SupportedView;
  if (listResult.ok && Array.isArray(listResult.profiles)) profiles = listResult.profiles as ProfileView[];
  contextOk = Boolean(contextResult.ok && (contextResult.context as { siteKey?: string } | undefined)?.siteKey);
  tabCounts.clear();
  for (const profile of profiles) {
    const countResult = await sendMessage({ type: "count-tabs", profileId: profile.id });
    tabCounts.set(profile.id, countResult.ok && typeof countResult.count === "number" ? countResult.count : 0);
  }
  render();
}

function syncSettingsForm(): void {
  const form = document.getElementById("settings-form") as HTMLFormElement;
  const radio = form.querySelector<HTMLInputElement>(`input[name="switchBehavior"][value="${settings.switchBehavior}"]`);
  if (radio) radio.checked = true;
  (document.getElementById("theme-select") as HTMLSelectElement).value = settings.theme;
}

function render(): void {
  const query = (document.getElementById("search") as HTMLInputElement).value;
  const visible = filterProfiles(profiles, query);
  const list = document.getElementById("profile-list") as HTMLUListElement;
  list.textContent = "";
  (document.getElementById("empty-state") as HTMLParagraphElement).hidden = profiles.length !== 0;
  for (const profile of visible) {
    list.append(renderProfileCard(profile));
  }
}

function renderProfileCard(profile: ProfileView): HTMLLIElement {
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
  const tabCount = tabCounts.get(profile.id) ?? 0;
  meta.textContent = `${profile.siteKey} · ${profile.icon} · ${profile.color} · ${tabCount} open tab${tabCount === 1 ? "" : "s"} · Created ${formatDate(profile.createdAt)} · Last used ${formatDate(profile.lastUsedAt)}`;
  item.append(head, meta);

  // Rename and appearance.
  const renameRow = el<HTMLDivElement>("div", "rename-row");
  const nameWrap = el<HTMLDivElement>("div");
  const nameLabel = el<HTMLLabelElement>("label");
  nameLabel.textContent = "Profile name";
  nameLabel.htmlFor = `name-${profile.id}`;
  const nameInput = el<HTMLInputElement>("input");
  nameInput.type = "text";
  nameInput.id = `name-${profile.id}`;
  nameInput.value = profile.name;
  nameInput.maxLength = 100;
  nameWrap.append(nameLabel, nameInput);
  const colorWrap = el<HTMLDivElement>("div");
  const colorLabel = el<HTMLLabelElement>("label");
  colorLabel.textContent = "Color";
  colorLabel.htmlFor = `color-${profile.id}`;
  const colorSelect = el<HTMLSelectElement>("select");
  colorSelect.id = `color-${profile.id}`;
  for (const color of supported?.colors ?? []) {
    const option = document.createElement("option");
    option.value = color.color;
    option.textContent = color.color;
    colorSelect.append(option);
  }
  colorSelect.value = profile.color;
  colorWrap.append(colorLabel, colorSelect);
  const iconWrap = el<HTMLDivElement>("div");
  const iconLabel = el<HTMLLabelElement>("label");
  iconLabel.textContent = "Icon";
  iconLabel.htmlFor = `icon-${profile.id}`;
  const iconSelect = el<HTMLSelectElement>("select");
  iconSelect.id = `icon-${profile.id}`;
  for (const icon of supported?.icons ?? []) {
    const option = document.createElement("option");
    option.value = icon.icon;
    option.textContent = icon.icon;
    iconSelect.append(option);
  }
  iconSelect.value = profile.icon;
  iconWrap.append(iconLabel, iconSelect);
  renameRow.append(nameWrap, colorWrap, iconWrap);
  const saveButton = el<HTMLButtonElement>("button");
  saveButton.type = "button";
  saveButton.textContent = "Save name and appearance";
  saveButton.disabled = profile.status === "deleting";
  saveButton.addEventListener("click", async () => {
    hidePageError();
    const result = await sendMessage({
      type: "update-profile",
      profileId: profile.id,
      name: nameInput.value,
      color: colorSelect.value,
      icon: iconSelect.value,
    });
    if (!result.ok) showPageError(errorMessage(result));
    else {
      setPageStatus("Profile updated.");
      await refresh();
    }
  });
  renameRow.append(saveButton);
  item.append(renameRow);

  const actions = el<HTMLDivElement>("div", "profile-actions");
  if (profile.status === "active") {
    const switchButton = el<HTMLButtonElement>("button", "primary");
    switchButton.type = "button";
    switchButton.textContent = settings.switchBehavior === "replace-current-tab" ? "Switch here" : "Open in new tab";
    switchButton.disabled = !contextOk;
    switchButton.title = contextOk ? "" : "Open a supported website page first";
    switchButton.addEventListener("click", async () => {
      hidePageError();
      const result = await sendMessage({ type: "switch-profile", profileId: profile.id, behavior: settings.switchBehavior });
      if (!result.ok) showPageError(errorMessage(result));
      else setPageStatus("Switched.");
    });
    actions.append(switchButton);
  }
  if (profile.status === "missing" || profile.status === "recovery-required") {
    const recreate = el<HTMLButtonElement>("button");
    recreate.type = "button";
    recreate.textContent = "Recreate container";
    recreate.addEventListener("click", async () => {
      hidePageError();
      const result = await sendMessage({ type: "recreate-profile", profileId: profile.id });
      if (!result.ok) showPageError(errorMessage(result));
      else {
        setPageStatus("Container recreated.");
        await refresh();
      }
    });
    actions.append(recreate);
  }
  const deleteButton = el<HTMLButtonElement>("button", "danger");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete profile";
  deleteButton.disabled = profile.status === "deleting";
  deleteButton.addEventListener("click", () => {
    const confirmBox = el<HTMLDivElement>("div", "delete-confirm");
    const warning = el<HTMLParagraphElement>("p");
    warning.textContent = `Delete “${profile.name}”? This closes ${tabCount} open tab${tabCount === 1 ? "" : "s"} in this profile's container and removes the container. This cannot be undone.`;
    const confirm = el<HTMLButtonElement>("button", "danger");
    confirm.type = "button";
    confirm.textContent = "Close tabs and delete";
    const cancel = el<HTMLButtonElement>("button");
    cancel.type = "button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => confirmBox.remove());
    confirm.addEventListener("click", async () => {
      hidePageError();
      const result = await sendMessage({ type: "delete-profile", profileId: profile.id });
      if (!result.ok) showPageError(errorMessage(result));
      else {
        setPageStatus("Profile deleted.");
        await refresh();
      }
    });
    confirmBox.append(warning, confirm, cancel);
    item.append(confirmBox);
    confirm.focus();
  });
  actions.append(deleteButton);
  item.append(actions);
  return item;
}

export function initOptions(): void {
  try {
    (document.getElementById("version") as HTMLSpanElement).textContent = browser.runtime.getManifest().version;
  } catch {
    // Version text falls back to the static value in the HTML.
  }
  (document.getElementById("search") as HTMLInputElement).addEventListener("input", render);
  const settingsForm = document.getElementById("settings-form") as HTMLFormElement;
  settingsForm.addEventListener("change", async () => {
    hidePageError();
    const formData = new FormData(settingsForm);
    const switchBehavior = formData.get("switchBehavior") as "open-new-tab" | "replace-current-tab";
    const theme = formData.get("theme") as "system" | "dark" | "light";
    const result = await sendMessage({ type: "update-settings", settings: { switchBehavior, theme } });
    if (!result.ok) {
      showPageError(errorMessage(result));
      return;
    }
    settings = { switchBehavior, theme };
    applyTheme(theme);
    (document.getElementById("settings-status") as HTMLParagraphElement).textContent = "Settings saved.";
    render();
  });
  void refresh().catch(() => showPageError("Profiles could not be loaded. Try reopening this page."));
}

document.addEventListener("DOMContentLoaded", initOptions);
