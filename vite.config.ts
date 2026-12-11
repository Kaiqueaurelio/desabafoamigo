import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";
import { liveVoiceDev } from "./live-vite-plugin.ts";

// Na Vercel, o TanStack Start usa o plugin Nitro; nos demais ambientes
// (Lovable/Cloudflare e dev local), mantém o plugin da Cloudflare.
const isVercel = !!process.env.VERCEL;

// Dev-only: forward server secrets from the sandbox environment into the
// local Worker runtime, which does not inherit process.env. Never applied to
// production builds, so secrets are not written into build output.
const DEV_SECRET_NAMES = ["NVIDIA_API_KEY", "NVIDIA_API_KEY_ASR", "LOVABLE_API_KEY"];

export default defineConfig(({ command }) => ({
  build: {
    // Production source maps expose implementation details and inflate deploys.
    sourcemap: false,
  },
  resolve: {
    alias: [
      // jsPDF só é usado para PDF de texto (dynamic import em
      // transcriptExport.ts). As opcionais dele (HTML→PDF/SVG→PDF)
      // viram stub para não emitir ~379 KB de chunks mortos.
      // Ver src/lib/jspdf-optional-dep-stub.ts.
      ...["html2canvas", "dompurify", "canvg"].map((name) => ({
        find: new RegExp(`^${name}$`),
        replacement: new URL("./src/lib/jspdf-optional-dep-stub.ts", import.meta.url).pathname,
      })),
      ...(isVercel
        ? [
            {
              find: "cloudflare:workers",
              replacement: new URL("./src/lib/cloudflare-workers-stub.ts", import.meta.url)
                .pathname,
            },
          ]
        : []),
    ],
  },
  plugins: [
    ...(isVercel ? [nitro()] : [liveVoiceDev()]),
    ...(isVercel
      ? []
      : [
          cloudflare({
            viteEnvironment: { name: "ssr" },
            ...(command === "serve"
              ? {
                  config: {
                    vars: Object.fromEntries(
                      DEV_SECRET_NAMES.filter((n) => process.env[n]).map((n) => [
                        n,
                        process.env[n]!,
                      ]),
                    ),
                  },
                }
              : {}),
          }),
        ]),
    tanstackStart({ server: { entry: "server" } }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
  ],
}));
