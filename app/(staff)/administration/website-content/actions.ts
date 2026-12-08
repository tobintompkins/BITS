"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  publishHomepageWelcome,
  restorePreviousHomepageWelcome,
  saveHomepageWelcomeDraft,
} from "@/server/services/homepage-welcome.service";

function noticePath(notice: string) {
  return `/administration/website-content?notice=${notice}`;
}

function readWelcome(formData: FormData) {
  return {
    heading: String(formData.get("heading") ?? ""),
    welcomeMessage: String(formData.get("welcomeMessage") ?? ""),
    introduction: String(formData.get("introduction") ?? ""),
    expectedRevision: Number(formData.get("expectedRevision") ?? "0"),
  };
}

export async function saveHomepageWelcomeAction(formData: FormData) {
  const intent = String(formData.get("intent") ?? "draft");
  const input = readWelcome(formData);
  const result =
    intent === "publish"
      ? await publishHomepageWelcome(input)
      : await saveHomepageWelcomeDraft(input);
  if (result.status === "CONFLICT") redirect(noticePath("conflict"));
  if (result.status === "INVALID") redirect(noticePath("invalid"));
  if (result.status === "UNAVAILABLE") redirect(noticePath("unavailable"));
  if (result.status === "UNAUTHORIZED" || result.status === "SIGNED_OUT" || result.status === "NO_ORGANIZATION") {
    redirect(noticePath("unauthorized"));
  }
  revalidatePath("/");
  revalidatePath("/administration/website-content");
  revalidatePath("/administration/website-content/preview");
  if (intent === "preview" && result.status === "SAVED") {
    redirect("/administration/website-content/preview");
  }
  redirect(noticePath(result.status === "PUBLISHED" ? "published" : "draft"));
}

export async function restoreHomepageWelcomeAction(formData: FormData) {
  const result = await restorePreviousHomepageWelcome(
    Number(formData.get("expectedRevision") ?? "0"),
  );
  if (result.status === "CONFLICT") redirect(noticePath("conflict"));
  if (result.status === "NOTHING_TO_RESTORE") redirect(noticePath("nothing"));
  if (result.status === "UNAVAILABLE") redirect(noticePath("unavailable"));
  if (result.status !== "RESTORED") redirect(noticePath("unauthorized"));
  revalidatePath("/");
  revalidatePath("/administration/website-content");
  revalidatePath("/administration/website-content/preview");
  redirect(noticePath("restored"));
}
