import { z } from "zod";

const MARKUP_PATTERN = /[<>]|<\/?[a-zA-Z][^>]*>/;

function plainLine(max: number, label: string) {
  return z
    .string()
    .trim()
    .min(1, { error: `Enter the ${label}.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` })
    .refine((value) => !value.includes("\n") && !value.includes("\r"), {
      error: `${label} must stay on one line.`,
    })
    .refine((value) => !MARKUP_PATTERN.test(value), {
      error: "Use plain text only. HTML and script are not allowed.",
    });
}

export const homepageWelcomeSchema = z.object({
  heading: plainLine(80, "welcome heading"),
  welcomeMessage: z
    .string()
    .trim()
    .min(1, { error: "Enter the welcome message." })
    .max(180, { error: "The welcome message must be 180 characters or fewer." })
    .transform((value) => value.replace(/\r\n/g, "\n"))
    .refine((value) => value.split("\n").length <= 2, {
      error: "The welcome message can use at most two lines.",
    })
    .refine((value) => value.split("\n").every((line) => line.trim().length > 0), {
      error: "Each welcome line needs text.",
    })
    .refine((value) => !MARKUP_PATTERN.test(value), {
      error: "Use plain text only. HTML and script are not allowed.",
    })
    .transform((value) =>
      value
        .split("\n")
        .map((line) => line.trim())
        .join("\n"),
    ),
  introduction: plainLine(240, "introductory text"),
  expectedRevision: z.coerce.number().int().min(0),
});

export type HomepageWelcomeInput = z.infer<typeof homepageWelcomeSchema>;

export function homepageWelcomeFieldError(
  error: z.ZodError,
  field: "heading" | "welcomeMessage" | "introduction",
) {
  return error.issues.find((issue) => issue.path[0] === field)?.message ?? null;
}
