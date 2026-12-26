import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.jsx"
import { setupInstall } from "@/lib/install"
import { applyTheme } from "@/lib/theme"

applyTheme()
setupInstall()

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
)
