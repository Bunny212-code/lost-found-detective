import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { UserRole } from "@lost-found/shared";
import { Layout } from "./components/Layout.js";
import { AuthProvider, useAuth } from "./context/AuthContext.js";
import { HomePage } from "./pages/HomePage.js";
import { LoginPage } from "./pages/LoginPage.js";
import { MyReportsPage } from "./pages/MyReportsPage.js";
import { NotificationsPage } from "./pages/NotificationsPage.js";
import { RegisterPage } from "./pages/RegisterPage.js";
import { ReportItemPage } from "./pages/ReportItemPage.js";
import { StaffPage } from "./pages/StaffPage.js";
import { VerificationPage } from "./pages/VerificationPage.js";

const queryClient = new QueryClient();

function RequireRole({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const { auth } = useAuth();
  if (!auth) return <Navigate to="/login" replace />;
  if (!roles.includes(auth.user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/report/lost"
                element={
                  <RequireRole roles={["owner"]}>
                    <ReportItemPage type="lost" />
                  </RequireRole>
                }
              />
              <Route
                path="/report/found"
                element={
                  <RequireRole roles={["finder"]}>
                    <ReportItemPage type="found" />
                  </RequireRole>
                }
              />
              <Route
                path="/my-reports"
                element={
                  <RequireRole roles={["owner", "finder"]}>
                    <MyReportsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/verify/:matchId"
                element={
                  <RequireRole roles={["owner"]}>
                    <VerificationPage />
                  </RequireRole>
                }
              />
              <Route
                path="/notifications"
                element={
                  <RequireRole roles={["owner", "finder", "staff"]}>
                    <NotificationsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/staff"
                element={
                  <RequireRole roles={["staff"]}>
                    <StaffPage />
                  </RequireRole>
                }
              />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
