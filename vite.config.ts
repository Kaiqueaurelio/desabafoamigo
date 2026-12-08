import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { VitePWA } from "vite-plugin-pwa";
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
    alias: isVercel
      ? [
          {
            find: "cloudflare:workers",
            replacement: new URL("./src/lib/cloudflare-workers-stub.ts", import.meta.url).pathname,
          },
        ]
      : [],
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
    VitePWA({
      registerType: "prompt",
      injectRegister: null,
      filename: "sw.js",
      // Na Vercel, os arquivos públicos ficam em .vercel/output/static;
      // sem isso, o service worker era gerado em dist/ e não era servido.
      ...(isVercel ? { outDir: ".vercel/output/static" } : {}),
      devOptions: { enabled: false },
      includeAssets: [
        "favicon.png",
        "favicon-32.png",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
        "icon-maskable-192.png",
        "icon-maskable-512.png",
      ],
      manifest: false,
      workbox: {
        ...(isVercel ? { globDirectory: ".vercel/output/static" } : {}),
        navigateFallback: "/",
        navigateFallbackDenylist: [/^\/api\//, /^\/_serverFn\//, /^\/~oauth/],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff,woff2}"],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "app-html",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 32, maxAgeSeconds: 86400 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\.(?:js|css|woff2?)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "app-assets",
              expiration: { maxEntries: 120, maxAgeSeconds: 2592000 },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\.(?:png|svg|webp|ico|jpg|jpeg)$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "app-images",
              expiration: { maxEntries: 120, maxAgeSeconds: 2592000 },
            },
          },
        ],
      },
    }),
  ],
}));
