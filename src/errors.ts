// Shared error type. The `code` is stable for UI messages; `profileId` lets
// callers find a record that was left in a recoverable state.
export class SeshiftError extends Error {
  readonly code: string;
  readonly profileId?: string;

  constructor(code: string, message: string, profileId?: string) {
    super(message);
    this.name = "SeshiftError";
    this.code = code;
    if (profileId !== undefined) this.profileId = profileId;
  }
}

export const ERRORS = {
  unsupportedUrl: "unsupported-url",
  invalidProfile: "invalid-profile",
  profileNotFound: "profile-not-found",
  containerUnavailable: "container-unavailable",
  containerCreateFailed: "container-create-failed",
  containerRemoveFailed: "container-remove-failed",
  tabCreateFailed: "tab-create-failed",
  tabUpdateFailed: "tab-update-failed",
  tabRemoveFailed: "tab-remove-failed",
  switchFailed: "switch-failed",
  storageFailed: "storage-failed",
  invalidState: "invalid-state",
  wrongSite: "wrong-site",
} as const;
