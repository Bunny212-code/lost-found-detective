import { useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { submitItemApi } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function ReportItemPage({ type }: { type: "lost" | "found" }) {
  const { auth } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [locationText, setLocationText] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [eventTime, setEventTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [custodyLocation, setCustodyLocation] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!auth) return;
    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("locationText", locationText);
      formData.append("eventTime", new Date(eventTime).toISOString());
      if (latitude.trim()) formData.append("latitude", latitude.trim());
      if (longitude.trim()) formData.append("longitude", longitude.trim());
      if (type === "found" && custodyLocation.trim()) {
        formData.append("custodyLocation", custodyLocation.trim());
      }
      if (file) {
        formData.append("photo", file);
      }

      await submitItemApi(type, formData, auth.token);
      navigate("/my-reports");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit report");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      <h1 className="text-2xl font-bold">
        {type === "lost" ? "Report Lost Item" : "Report Found Item"}
      </h1>

      {error && (
        <p role="alert" className="rounded bg-rose-500/15 p-3 text-sm text-rose-300">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="report-title" className="block text-sm text-slate-300">
            Title
          </label>
          <input
            id="report-title"
            type="text"
            required
            minLength={2}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === "lost" ? "Black leather wallet" : "Silver MacBook charger"}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="report-description" className="block text-sm text-slate-300">
            Description
          </label>
          <textarea
            id="report-description"
            required
            minLength={5}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="report-location" className="block text-sm text-slate-300">
              Location
            </label>
            <input
              id="report-location"
              type="text"
              required
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="Main Library 2nd Floor"
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="report-time" className="block text-sm text-slate-300">
              Event Time
            </label>
            <input
              id="report-time"
              type="datetime-local"
              required
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="report-lat" className="block text-sm text-slate-300">
              Latitude (optional)
            </label>
            <input
              id="report-lat"
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="report-lng" className="block text-sm text-slate-300">
              Longitude (optional)
            </label>
            <input
              id="report-lng"
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {type === "found" && (
          <div>
            <label htmlFor="report-custody" className="block text-sm text-slate-300">
              Custody Location (where held)
            </label>
            <input
              id="report-custody"
              type="text"
              value={custodyLocation}
              onChange={(e) => setCustodyLocation(e.target.value)}
              placeholder="Campus Security Desk B"
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div>
          <label htmlFor="report-photo" className="block text-sm text-slate-300">
            Photo (JPEG, PNG, WebP, max 5 MB)
          </label>
          <input
            id="report-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="mt-1 block w-full text-sm text-slate-300"
          />
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Preview"
              className="mt-3 max-h-48 rounded border border-slate-700 object-contain"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {submitting ? "Analysing photo..." : "Submit Report"}
        </button>
      </form>
    </section>
  );
}
