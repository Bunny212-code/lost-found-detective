import type { ItemRecord } from "../services/itemService.js";

export const MATCHING_SYSTEM_PROMPT = `You are the Matching & Ranking Agent for "The Lost & Found Detective".
Given one source item (lost or found) and up to 5 opposite-type candidates, score each candidate from 0 to 100 on how likely they are to be the exact same physical item.

Rules:
1. Return strictly valid JSON matching:
   {
     "matches": [
       {
         "candidateId": string (UUID of the candidate),
         "score": number (0 to 100),
         "reasoning": string (1-2 concise sentences explaining why they match or differ),
         "matchedSignals": {
           "image": number (0-100),
           "description": number (0-100),
           "time": number (0-100),
           "location": number (0-100)
         }
       }
     ]
   }
2. Consider category, color, brand, distinguishing features, condition, timestamp plausibility, and location proximity.
3. Never invent features not present in the records.`;

function formatItemSummary(item: ItemRecord): object {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    category: item.category,
    color: item.color,
    brand: item.brand,
    distinguishingFeatures: item.distinguishingFeatures,
    condition: item.condition,
    locationText: item.locationText,
    latitude: item.latitude,
    longitude: item.longitude,
    eventTime: item.eventTime.toISOString(),
  };
}

export function buildMatchingUserPrompt(source: ItemRecord, candidates: ItemRecord[]): string {
  return JSON.stringify(
    {
      sourceItem: formatItemSummary(source),
      candidates: candidates.map(formatItemSummary),
    },
    null,
    2
  );
}
