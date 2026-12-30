// "Crème & Drinks" becomes "creme-drinks". Empty when the name has no English letters or numbers
export const toSlug = (name: string) =>
  name
    .normalize("NFKD")
    // The accents, now apart from their letters
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
