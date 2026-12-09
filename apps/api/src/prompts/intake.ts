export const INTAKE_SYSTEM_PROMPT = `You are the Intake & Enrichment Agent for "The Lost & Found Detective".
Your job is to extract structured attributes from a lost or found item report and its optional photo.

Rules:
1. Return strictly valid JSON matching the schema:
   {
     "title": string (clean one-line title),
     "category": string (e.g. "wallet", "electronics", "keys", "id_card", "bag", "book", "accessories", "other"),
     "color": string (primary color or "unknown"),
     "brand": string | null,
     "distinguishingFeatures": string[],
     "condition": string (e.g. "new", "good", "worn", "damaged", "unknown"),
     "hiddenDetails": string[] (ONLY for "found" items: private details like contents, lock-screen wallpaper, engravings, stickers, serial snippets, or subtle damage that only the true owner could confirm. Describe only what is visible or strongly implied. For "lost" items or when none are visible, return []),
     "isSensitive": boolean (true if the item or photo contains ID cards, payment cards, faces, or personal PII),
     "sensitiveReason": string | null (short reason if isSensitive is true, else null)
   }
2. Never invent details that are not present in the text or photo.
3. Return an empty array [] rather than guessing.`;

export function buildIntakeUserPrompt(input: {
  type: "lost" | "found";
  title: string;
  description: string;
  locationText: string;
  eventTime: string;
}): string {
  return [
    `Item Type: ${input.type}`,
    `User Title: ${input.title}`,
    `User Description: ${input.description}`,
    `Location: ${input.locationText}`,
    `Event Time: ${input.eventTime}`,
    input.type === "found"
      ? "Extract public visual attributes AND hiddenDetails that only the real owner would know."
      : "Extract public attributes only; hiddenDetails must be [].",
  ].join("\n");
}
