import { describe, expect, it } from "vitest";
import { claimsFromPayload } from "./auth";

describe("claimsFromPayload", () => {
  it("maps cognito token claims to auth claims", () => {
    expect(
      claimsFromPayload({
        sub: "abc-123",
        email: "colby@example.com",
        given_name: "Colby",
        family_name: "Green"
      } as never)
    ).toEqual({
      sub: "abc-123",
      email: "colby@example.com",
      givenName: "Colby",
      familyName: "Green"
    });
  });
});
