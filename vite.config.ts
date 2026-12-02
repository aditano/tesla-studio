import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const root = dirname(fileURLToPath(import.meta.url));

/** Swap three's deprecated Clock for a Timer-backed twin with the same API. */
function threeTimerClock(): Plugin {
  const source = readFileSync(resolve(root, "src/studio/timerClock.ts"), "utf8");
  const marker = "export const TIMER_CLOCK_BUNDLE_REPLACEMENT = `";
  const start = source.indexOf(marker);
  const end = source.indexOf("`;", start);
  if (start < 0 || end < 0) {
    throw new Error("TIMER_CLOCK_BUNDLE_REPLACEMENT missing from timerClock.ts");
  }
  const replacement = source.slice(start + marker.length, end);
  return {
    name: "three-timer-clock",
    transform(code, id) {
      const path = id.replace(/\\/g, "/");
      if (!path.includes("/three/build/three.core") && !path.includes("/three/src/core/Clock"))
        return null;
      if (!code.includes("Clock: This module has been deprecated")) return null;
      const next = code.replace(/class Clock \{[\s\S]*?\n\}/, replacement.trim());
      if (next === code) return null;
      return { code: next, map: null };
    },
  };
}

export default defineConfig({
  base: process.env.STUDIO_BASE || "/tesla-studio/",
  plugins: [threeTimerClock(), react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: Number(process.env.PORT || 5173),
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.PORT || 4173),
    allowedHosts: true,
  },
});
