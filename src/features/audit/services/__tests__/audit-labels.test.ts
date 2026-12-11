import { describe, it, expect } from "vitest";
import {
  auditActionMessageKey,
  humanizeAuditAction,
  auditActionTone,
  auditEntityLookupType,
} from "../audit-labels";

describe("Audit trail readability", () => {
  it("maps the user and role management actions to message keys", () => {
    expect(auditActionMessageKey("USER_CREATE")).toBe("userCreate");
    expect(auditActionMessageKey("USER_DEACTIVATE")).toBe("userDeactivate");
    expect(auditActionMessageKey("ROLE_PERMISSIONS_UPDATE")).toBe(
      "rolePermissionsUpdate"
    );
    expect(auditActionMessageKey("USER_PASSWORD_RESET")).toBe(
      "userPasswordReset"
    );
  });

  it("returns null for actions without a translation", () => {
    expect(auditActionMessageKey("SOMETHING_ELSE")).toBeNull();
  });

  it("humanises unknown action codes instead of showing raw enums", () => {
    expect(humanizeAuditAction("STOCK_ADJUSTMENT_CREATE")).toBe(
      "Stock adjustment create"
    );
    expect(humanizeAuditAction("LOGOUT")).toBe("Logout");
    expect(humanizeAuditAction("")).toBe("");
  });

  it("tones failed logins as danger and destructive changes as warning", () => {
    expect(auditActionTone("LOGIN_FAILED")).toBe("danger");
    expect(auditActionTone("LOGIN_RATE_LIMITED")).toBe("danger");
    expect(auditActionTone("USER_DEACTIVATE")).toBe("warning");
    expect(auditActionTone("USER_PASSWORD_RESET")).toBe("warning");
    expect(auditActionTone("USER_CREATE")).toBe("success");
    expect(auditActionTone("ROLE_UPDATE")).toBe("neutral");
  });

  it("knows which entities need a name lookup", () => {
    expect(auditEntityLookupType("User")).toBe("user");
    expect(auditEntityLookupType("Role")).toBe("role");
    expect(auditEntityLookupType("SalesInvoice")).toBeNull();
  });
});
