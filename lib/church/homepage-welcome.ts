export type HomepageWelcomeText = {
  heading: string;
  welcomeMessage: string;
  introduction: string;
};

/** The welcome already shown on the public homepage. Missing CMS rows use this. */
export const HOMEPAGE_WELCOME_DEFAULTS: HomepageWelcomeText = {
  heading: "Welcome Home",
  welcomeMessage: "Where Everybody is Somebody\nand Jesus Christ is Lord",
  introduction: "We’re glad you’re here. How can we help you today?",
};

export type StoredHomepageWelcome = {
  publishedHeading: string | null;
  publishedWelcomeMessage: string | null;
  publishedIntroduction: string | null;
  draftHeading?: string | null;
  draftWelcomeMessage?: string | null;
  draftIntroduction?: string | null;
};

export function publishedHomepageWelcome(
  record: StoredHomepageWelcome | null | undefined,
): HomepageWelcomeText {
  if (
    !record?.publishedHeading ||
    !record.publishedWelcomeMessage ||
    !record.publishedIntroduction
  ) {
    return HOMEPAGE_WELCOME_DEFAULTS;
  }
  return {
    heading: record.publishedHeading,
    welcomeMessage: record.publishedWelcomeMessage,
    introduction: record.publishedIntroduction,
  };
}

export function welcomeMessageLines(welcomeMessage: string) {
  return welcomeMessage
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
