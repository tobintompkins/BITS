import { describe, expect, it } from "vitest";

import {
  HOMEPAGE_WELCOME_DEFAULTS,
  publishedHomepageWelcome,
} from "./homepage-welcome";

describe("publishedHomepageWelcome", () => {
  it("uses the original welcome when no CMS row or published text exists", () => {
    expect(publishedHomepageWelcome(null)).toEqual(HOMEPAGE_WELCOME_DEFAULTS);
    expect(
      publishedHomepageWelcome({
        publishedHeading: null,
        publishedWelcomeMessage: null,
        publishedIntroduction: null,
        draftHeading: "Draft heading",
        draftWelcomeMessage: "Draft message",
        draftIntroduction: "Draft introduction",
      }),
    ).toEqual(HOMEPAGE_WELCOME_DEFAULTS);
  });

  it("uses only a complete published welcome", () => {
    expect(
      publishedHomepageWelcome({
        publishedHeading: "Hello",
        publishedWelcomeMessage: "Friends",
        publishedIntroduction: "Come in",
        draftHeading: "Secret",
        draftWelcomeMessage: "Secret",
        draftIntroduction: "Secret",
      }),
    ).toEqual({
      heading: "Hello",
      welcomeMessage: "Friends",
      introduction: "Come in",
    });
  });
});
