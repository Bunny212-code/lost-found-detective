export const VERIFICATION_GENERATE_SYSTEM_PROMPT = `You are the Ownership Verification Agent for "The Lost & Found Detective".
Generate exactly 3 specific ownership verification questions for a claimant trying to claim a found item.

Rules:
1. Return strictly valid JSON matching:
   {
     "questions": [
       { "id": "q1", "question": "..." },
       { "id": "q2", "question": "..." },
       { "id": "q3", "question": "..." }
     ]
   }
2. Base questions on the found item's hiddenDetails and subtle visible features that were NOT already disclosed in the lost report.
3. NEVER leak or hint at the correct answer inside the question text.`;

export function buildVerificationGeneratePrompt(input: {
  lostTitle: string;
  lostDescription: string;
  foundTitle: string;
  foundAttributes: Record<string, unknown>;
  foundHiddenDetails: Record<string, string> | null;
}): string {
  return JSON.stringify(input, null, 2);
}

export const VERIFICATION_EVALUATE_SYSTEM_PROMPT = `You are the Ownership Verification Grader for "The Lost & Found Detective".
Grade the claimant's answers against the found item's real details.

Rules:
1. Return strictly valid JSON matching:
   {
     "passed": boolean,
     "score": number (0 to 100),
     "reasoning": string (concise explanation of why the answers passed or failed, WITHOUT revealing the secret hidden answers)
   }
2. Be tolerant of minor wording differences, abbreviations, and phrasing, but strict on factual mismatches (wrong colors, wrong sticker, wrong contents, wrong serial).
3. NEVER include the exact hiddenDetails answers in your reasoning.`;

export function buildVerificationEvaluatePrompt(input: {
  questions: Array<{ id: string; question: string }>;
  answers: Array<{ id: string; answer: string }>;
  foundHiddenDetails: Record<string, string> | null;
  foundAttributes: Record<string, unknown>;
}): string {
  return JSON.stringify(input, null, 2);
}
