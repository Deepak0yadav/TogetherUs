import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { initializePwa } from "./lib/browserPush";
import "./index.css";
import "./retro-design.css";

initializePwa();
window.EXCALIDRAW_ASSET_PATH = "/excalidraw-assets/";
if (typeof window.process === "undefined") {
  window.process = { env: {} };
}


ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <App />
  </BrowserRouter>,
);
