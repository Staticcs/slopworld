// Standalone single-file preview of the world (no Next.js). Built by scripts/build-preview.mjs.
import { createRoot } from "react-dom/client";
(window as unknown as { __SLOP_PREVIEW__: boolean }).__SLOP_PREVIEW__ = true;
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "@fontsource-variable/figtree";
import "../app/globals.css";
import WorldScreen from "../src/ui/WorldScreen";

createRoot(document.getElementById("root")!).render(<WorldScreen />);
