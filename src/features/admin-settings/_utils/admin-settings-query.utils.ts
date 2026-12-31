// userId is in every key so two accounts on one browser never share data.
// hideDataOnAccessError needs them to start with "admin" and the userId
export const adminSettingsKeys = {
  detail: (userId: string) => ["admin", userId, "settings"] as const,
  update: (userId: string) => ["admin", userId, "settings-update"] as const,
};
