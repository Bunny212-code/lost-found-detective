import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import {
  fetchQuestionsApi,
  submitVerificationApi,
  type VerifyResultResponse,
} from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function VerificationPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const { auth } = useAuth();
  const token = auth?.token ?? "";

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<VerifyResultResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const questionsQuery = useQuery({
    queryKey: ["verification-questions", matchId],
    queryFn: () => fetchQuestionsApi(matchId!, token),
    enabled: Boolean(matchId && token),
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!matchId || !questionsQuery.data) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const payload = questionsQuery.data.questions.map((q) => ({
        id: q.id,
        answer: answers[q.id] ?? "",
      }));
      const res = await submitVerificationApi(matchId, payload, token);
      setResult(res);
      void questionsQuery.refetch();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Verification submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (questionsQuery.isLoading) {
    return <p className="text-slate-300">Generating ownership verification questions...</p>;
  }

  if (questionsQuery.isError) {
    return (
      <p className="text-rose-400">
        {questionsQuery.error instanceof Error
          ? questionsQuery.error.message
          : "Failed to load questions"}
      </p>
    );
  }

  const challenge = questionsQuery.data;
  if (!challenge) return null;

  const isLocked = result?.locked ?? challenge.locked;
  const isPassed = result?.passed ?? challenge.passed;
  const remaining =
    result?.remainingAttempts ?? Math.max(0, challenge.maxAttempts - challenge.attempts);

  return (
    <section className="mx-auto max-w-xl space-y-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Ownership Verification</h1>
        <span className="font-mono text-xs text-slate-400">
          Remaining attempts: {remaining} / {challenge.maxAttempts}
        </span>
      </div>

      {isPassed && (
        <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          Ownership verified! Check your notifications for pickup and custody location details.
        </div>
      )}

      {isLocked && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          This claim is locked after 3 failed attempts and has been flagged for staff review.
        </div>
      )}

      {result && (
        <div className="rounded border border-slate-700 bg-slate-950 p-4 text-sm">
          <p className="font-semibold">
            Score: {result.score}% — {result.passed ? "Passed" : "Not verified"}
          </p>
          <p className="mt-1 text-slate-300">{result.reasoning}</p>
        </div>
      )}

      {submitError && (
        <p className="rounded bg-rose-500/15 p-3 text-sm text-rose-300">{submitError}</p>
      )}

      {!isPassed && !isLocked && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {challenge.questions.map((q, idx) => (
            <div key={q.id}>
              <label htmlFor={`q-${q.id}`} className="block text-sm font-medium text-slate-200">
                {idx + 1}. {q.question}
              </label>
              <input
                id={`q-${q.id}`}
                type="text"
                required
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          ))}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting ? "Grading answers..." : "Submit Verification Answers"}
          </button>
        </form>
      )}
    </section>
  );
}
