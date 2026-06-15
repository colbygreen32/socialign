import { BrowserRouter, Route, Routes } from "react-router-dom";
import App from "./App";
import CreateScenarioPage from "./CreateScenarioPage";
import HomePage from "./HomePage";

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/scenarios/:scenarioId" element={<App />} />
        <Route path="/create" element={<CreateScenarioPage />} />
      </Routes>
    </BrowserRouter>
  );
}
