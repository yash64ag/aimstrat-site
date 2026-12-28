import { describe, expect, it } from "vitest";
import { newAccountProblem } from "@/lib/access";
import { config } from "@/lib/config";
import { signInProblem } from "@/lib/sign-in-problems";

describe("who may get a new account", () => {
  const invited = "invited@example.com"; // ALLOWED_EMAILS in vitest.config.mts

  it("needs an invited address while closed", () => {
    expect(config.ACCESS_MODE).toBe("closed");
    expect(newAccountProblem({ email: "stranger@example.com", emailVerified: true })?.code).toBe("NOT_INVITED");
    expect(newAccountProblem({ email: null, emailVerified: true })?.code).toBe("NOT_INVITED");
  });

  it("needs a verified address, so an unverified Discord email can't claim an invite", () => {
    expect(newAccountProblem({ email: invited, emailVerified: false })?.code).toBe("EMAIL_NOT_VERIFIED");
    expect(newAccountProblem({ email: invited.toUpperCase(), emailVerified: true })).toBeNull();
  });
});

describe("what the sign-in page says after a failed sign-in", () => {
  it("explains Discord problems in plain words, and email-link problems as before", () => {
    expect(signInProblem(undefined, undefined)).toBeNull();
    expect(signInProblem("discord", "NOT_INVITED")).toContain("isn't invited");
    expect(signInProblem("discord", "EMAIL_NOT_VERIFIED")).toContain("Verify it in Discord");
    expect(signInProblem("discord", "access_denied")).toBe("Discord sign-in was cancelled.");
    expect(signInProblem("discord", "SIGN_UPS_PAUSED")).toContain("paused");
    expect(signInProblem("confirm", "TOKEN_EXPIRED")).toContain("confirmation link");
    expect(signInProblem("discord", "something_new")).toContain("didn't finish");
    expect(signInProblem(undefined, "INVALID_TOKEN")).toContain("expired");
    expect(signInProblem(["discord"], ["NOT_INVITED"])).toContain("isn't invited");
  });
});
