import { createContext, useContext, useState, type ReactNode } from "react";
import type { AuthResponse } from "@lost-found/shared";
import { loadStoredAuth, saveStoredAuth } from "../api/client.js";

interface AuthContextValue {
  auth: AuthResponse | null;
  setAuth: (next: AuthResponse | null) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialAuth,
}: {
  children: ReactNode;
  initialAuth?: AuthResponse | null;
}) {
  const [auth, setAuthState] = useState<AuthResponse | null>(() =>
    initialAuth !== undefined ? initialAuth : loadStoredAuth()
  );

  const setAuth = (next: AuthResponse | null) => {
    saveStoredAuth(next);
    setAuthState(next);
  };

  const logout = () => setAuth(null);

  return <AuthContext.Provider value={{ auth, setAuth, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
