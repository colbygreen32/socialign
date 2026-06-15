import { BrowserRouter, Route, Routes } from "react-router-dom";
import App from "./App";
import RequireAuth from "./auth/RequireAuth";
import CreateScenarioPage from "./CreateScenarioPage";
import HomePage from "./HomePage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import LoginPage from "./pages/LoginPage";

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <HomePage />
            </RequireAuth>
          }
        />
        <Route
          path="/scenarios/:scenarioId"
          element={
            <RequireAuth>
              <App />
            </RequireAuth>
          }
        />
        <Route
          path="/create"
          element={
            <RequireAuth>
              <CreateScenarioPage />
            </RequireAuth>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
