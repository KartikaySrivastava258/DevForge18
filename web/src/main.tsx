import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { initLocale } from "./lib/i18n.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
// The chosen language's messages load before the first render, so the page never flashes English first.
void initLocale().then(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
