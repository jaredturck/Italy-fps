import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import Application from "./Application";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
    <Application />
  </BrowserRouter>
);
