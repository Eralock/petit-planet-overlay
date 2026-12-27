import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { PetWindow } from "./components/pet/PetWindow";
import "./index.css";

const windowParam = new URLSearchParams(window.location.search).get("window");
const isPetWindow = windowParam === "pet";

if (isPetWindow) {
  document.documentElement.dataset.window = "pet";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isPetWindow ? <PetWindow /> : <App />}</StrictMode>,
);
