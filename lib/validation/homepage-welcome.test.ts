import { describe, expect, it } from "vitest";

import { homepageWelcomeSchema } from "./homepage-welcome";

const valid = {
  heading: "Welcome Home",
  welcomeMessage: "Where Everybody is Somebody\nand Jesus Christ is Lord",
  introduction: "We’re glad you’re here. How can we help you today?",
  expectedRevision: "0",
};

describe("homepage welcome validation", () => {
  it("accepts the original plain-text welcome", () => {
    expect(homepageWelcomeSchema.parse(valid).welcomeMessage).toBe(
      "Where Everybody is Somebody\nand Jesus Christ is Lord",
    );
  });

  it("rejects HTML, script, and extra lines", () => {
    expect(
      homepageWelcomeSchema.safeParse({
        ...valid,
        heading: "<script>alert(1)</script>",
      }).success,
    ).toBe(false);
    expect(
      homepageWelcomeSchema.safeParse({
        ...valid,
        introduction: "Hello <b>friend</b>",
      }).success,
    ).toBe(false);
    expect(
      homepageWelcomeSchema.safeParse({
        ...valid,
        welcomeMessage: "One\nTwo\nThree",
      }).success,
    ).toBe(false);
  });
});
