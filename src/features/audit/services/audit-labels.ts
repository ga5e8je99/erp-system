/**
 * Human-readable rendering for audit trail rows.
 *
 * The audit table stores machine action codes (`USER_CREATE`, `ROLE_UPDATE`,
 * ...). This module maps the known ones to message keys and gives every other
 * code a readable fallback, so the activity view never shows a raw enum.
 */

export type AuditActionTone = "success" | "warning" | "danger" | "neutral";

const ACTION_MESSAGE_KEYS: Record<string, string> = {
  USER_CREATE: "userCreate",
  USER_UPDATE: "userUpdate",
  USER_ACTIVATE: "userActivate",
  USER_DEACTIVATE: "userDeactivate",
  USER_PASSWORD_RESET: "userPasswordReset",
  ROLE_CREATE: "roleCreate",
  ROLE_UPDATE: "roleUpdate",
  ROLE_PERMISSIONS_UPDATE: "rolePermissionsUpdate",
  CUSTOMER_CREATE: "customerCreate",
  QUOTATION_CREATE: "quotationCreate",
  QUOTATION_CONVERT_TO_ORDER: "quotationConvertToOrder",
  CRM_LEAD_CREATE: "crmLeadCreate",
  CRM_LEAD_UPDATE: "crmLeadUpdate",
  CRM_LEAD_STATUS_CHANGE: "crmLeadStatusChange",
  CRM_LEAD_CONVERT: "crmLeadConvert",
  CRM_LEAD_DELETE: "crmLeadDelete",
  CRM_OPPORTUNITY_CREATE: "crmOpportunityCreate",
  CRM_OPPORTUNITY_UPDATE: "crmOpportunityUpdate",
  CRM_OPPORTUNITY_STAGE_CHANGE: "crmOpportunityStageChange",
  CRM_ACTIVITY_CREATE: "crmActivityCreate",
  LOGIN_SUCCESS: "loginSuccess",
  LOGIN_FAILED: "loginFailed",
  LOGIN_RATE_LIMITED: "loginRateLimited",
  LOGOUT: "logout",
};

const DANGER_ACTIONS = new Set([
  "LOGIN_FAILED",
  "LOGIN_RATE_LIMITED",
  "CRM_LEAD_DELETE",
]);
const WARNING_ACTIONS = new Set([
  "USER_DEACTIVATE",
  "USER_PASSWORD_RESET",
  "CRM_LEAD_STATUS_CHANGE",
  "CRM_OPPORTUNITY_STAGE_CHANGE",
]);
const SUCCESS_ACTIONS = new Set([
  "USER_CREATE",
  "USER_ACTIVATE",
  "ROLE_CREATE",
  "LOGIN_SUCCESS",
  "CUSTOMER_CREATE",
  "CRM_LEAD_CONVERT",
  "QUOTATION_CONVERT_TO_ORDER",
]);

/** Message key under the `audit.actions` namespace, or null for unknown codes. */
export function auditActionMessageKey(action: string): string | null {
  return ACTION_MESSAGE_KEYS[action] ?? null;
}

/** Readable fallback for action codes we have no translation for. */
export function humanizeAuditAction(action: string): string {
  const words = action
    .toLowerCase()
    .split("_")
    .map((word) => word.trim())
    .filter(Boolean);

  if (words.length === 0) return action;

  const sentence = words.join(" ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** Colour hint for the action badge. */
export function auditActionTone(action: string): AuditActionTone {
  if (DANGER_ACTIONS.has(action)) return "danger";
  if (WARNING_ACTIONS.has(action)) return "warning";
  if (SUCCESS_ACTIONS.has(action)) return "success";
  return "neutral";
}

/**
 * Entity ids in the audit trail are cuids for users and roles. Login events use
 * the email address instead, so both need looking up.
 */
export function auditEntityLookupType(entity: string): "user" | "role" | null {
  if (entity === "User") return "user";
  if (entity === "Role") return "role";
  return null;
}
