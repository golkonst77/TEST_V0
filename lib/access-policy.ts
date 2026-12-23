/** Server policy. Ordinary admin grants, independent of local service operations. */
export const adminGrants = Object.freeze({
  "cms.read": "read",
  "cms.write": "write",
  "cms.publish": "write",
  "settings.read": "read",
  "settings.write": "write",
  "pricing.read": "read",
  "pricing.write": "write",
  "calculator.read": "read",
  "calculator.write": "write",
  "media.read": "read",
  "media.upload": "write",
  "media.delete": "delete",
  "checklists.read": "read",
  "checklists.manage": "write",
  "checklists.publish": "write",
  "checklists.delete": "delete",
  "reviews.read": "read",
  "reviews.write": "write",
  "reviews.moderate": "write",
  "reviews.delete": "delete",
  "reviews.reset": "write",
  "reviews.import": "write",
  "coupons.read": "read",
  "subscribers.read": "read",
  "campaigns.read": "read",
  "campaigns.manage": "write",
  "campaigns.delete": "delete",
  "campaigns.send": "write",
  "integrations.read": "read",
  "integrations.execute": "write",
  "diagnostics.read": "read",
} as const)

// These contracts require separate checks. No implicit grants to admin.
export const separateAccess = Object.freeze({
  "public.read": "read",
  "public.submit": "write",
  "profile.self.read": "read",
  "profile.self.write": "write",
  "session.login": "write",
  "session.verify": "read",
  "session.logout": "write",
  "scheduler.execute": "write",
  "maintenance.execute": "write",
  "diagnostics.test": "write",
} as const)

export type AdminPermission = keyof typeof adminGrants
export type Permission = AdminPermission | keyof typeof separateAccess
