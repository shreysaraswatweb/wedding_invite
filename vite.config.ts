import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

function resolveSiteOrigin() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "";
  return host ? `https://${host}` : "https://vaibhav-weds-sanskruti.vercel.app";
}

/** Injects absolute production origin into index.html, robots.txt, and sitemap.xml during builds. */
function siteOrigin(): Plugin {
  const origin = resolveSiteOrigin();
  let outDir = "dist";

  return {
    name: "site-origin",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    transformIndexHtml(html) {
      return html.replaceAll("%SITE_ORIGIN%", origin);
    },
    closeBundle() {
      for (const file of ["robots.txt", "sitemap.xml"]) {
        const filePath = path.resolve(outDir, file);
        if (fs.existsSync(filePath)) {
          const text = fs.readFileSync(filePath, "utf8");
          fs.writeFileSync(filePath, text.replaceAll("%SITE_ORIGIN%", origin), "utf8");
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), siteOrigin()],
});
