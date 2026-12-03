const MARKUP = /[<>]/;

export function folderName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80 || MARKUP.test(name)) return null;
  return name;
}

export function folderDescription(value: string) {
  const description = value.trim().replace(/\s+/g, " ");
  if (description.length > 240 || MARKUP.test(description)) return null;
  return description;
}

export function folderSlug(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return slug || "folder";
}
