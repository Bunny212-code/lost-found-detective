import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { PublicRegisterRole } from "@lost-found/shared";
import { registerApi } from "../api/client.js";
import { useAuth } from "../context/AuthContext.js";

export function RegisterPage() {
  const { setAuth } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole: PublicRegisterRole = params.get("role") === "finder" ? "finder" : "owner";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<PublicRegisterRole>(initialRole);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth = await registerApi({ name, email, password, role });
      setAuth(auth);
      navigate(role === "finder" ? "/report/found" : "/report/lost");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
      <h1 className="text-2xl font-bold">Create Account</h1>
      {error && (
        <p role="alert" className="rounded bg-rose-500/15 p-3 text-sm text-rose-300">
          {error}
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="block text-sm text-slate-300">
            Name
          </label>
          <input
            id="reg-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reg-email" className="block text-sm text-slate-300">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reg-password" className="block text-sm text-slate-300">
            Password (8+ chars)
          </label>
          <input
            id="reg-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reg-role" className="block text-sm text-slate-300">
            I am a...
          </label>
          <select
            id="reg-role"
            value={role}
            onChange={(e) => setRole(e.target.value as PublicRegisterRole)}
            className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="owner">Owner (I lost an item)</option>
            <option value="finder">Finder (I found an item)</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Register"}
        </button>
      </form>
    </section>
  );
}
