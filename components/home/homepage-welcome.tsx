import {
  welcomeMessageLines,
  type HomepageWelcomeText,
} from "@/lib/church/homepage-welcome";

export function HomepageWelcomeCopy({
  heading,
  welcomeMessage,
  introduction,
  headingLevel = "h1",
}: HomepageWelcomeText & { headingLevel?: "h1" | "h2" }) {
  const lines = welcomeMessageLines(welcomeMessage);
  const HeadingTag = headingLevel;
  return (
    <div>
      <HeadingTag className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{heading}</HeadingTag>
      <p className="mt-2 text-sm leading-6 text-white/85 sm:text-base">
        {lines.map((line, index) => (
          <span key={`${index}-${line}`} className={index > 0 ? "block" : undefined}>
            {line}
          </span>
        ))}
      </p>
      <p className="mt-2 text-sm leading-5 text-white/65">{introduction}</p>
    </div>
  );
}
