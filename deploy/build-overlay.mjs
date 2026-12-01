// Arma el overlay del frontend sobre los assets p1125e publicados.
// No corre vite build. No toca Catalog. No escribe secretos.
import esbuild from "esbuild";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const liveDir = process.env.LIVE_DIST || "/tmp/live-dist";
const outAssets = process.argv[2];
if (!outAssets) {
  console.error("uso: node deploy/build-overlay.mjs <dir-assets-salida>");
  process.exit(1);
}

const shims = path.join(root, "deploy/frontend/shims");
const liveFiles = [
  "react-GMLsTzuQ.js",
  "motion-aEBajBwB.js",
  "index-nVYvMmVn-p1125e.js",
  "supabase-D14quYZe.js",
  "supabase-kPbh7bwL.js",
  "shield-check-DqKlStQ7.js",
  "circle-check-6USKchcQ.js",
  "arrow-left-DGiX4odQ.js",
  "upload-hD20wNfy.js",
];

const alias = {
  react: path.join(shims, "react-runtime.js"),
  "react/jsx-runtime": path.join(shims, "react-runtime.js"),
  "react-router-dom": path.join(shims, "react-runtime.js"),
  "motion/react": path.join(shims, "motion-react.js"),
  "lucide-react": path.join(shims, "lucide-react.js"),
  [path.join(root, "src/lib/supabase.ts")]: path.join(shims, "supabase.js"),
  [path.join(root, "src/lib/analytics.ts")]: path.join(shims, "analytics.js"),
  [path.join(root, "src/config/site.ts")]: path.join(shims, "site.js"),
};

function livePlugin() {
  return {
    name: "p1125e-live-assets",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path === "react/jsx-dev-runtime") return { path: alias.react };
        if (alias[args.path]) return { path: alias[args.path] };
        const base = path.basename(args.path);
        if (liveFiles.includes(base)) return { path: `./${base}`, external: true };
        const resolved = path.normalize(path.resolve(args.resolveDir || root, args.path));
        if (resolved.endsWith(`${path.sep}src${path.sep}lib${path.sep}supabase`) || resolved.endsWith(`${path.sep}src${path.sep}lib${path.sep}supabase.ts`)) {
          return { path: alias[path.join(root, "src/lib/supabase.ts")] };
        }
        if (resolved.endsWith(`${path.sep}src${path.sep}lib${path.sep}analytics`) || resolved.endsWith(`${path.sep}src${path.sep}lib${path.sep}analytics.ts`)) {
          return { path: alias[path.join(root, "src/lib/analytics.ts")] };
        }
        if (resolved.endsWith(`${path.sep}src${path.sep}config${path.sep}site`) || resolved.endsWith(`${path.sep}src${path.sep}config${path.sep}site.ts`)) {
          return { path: alias[path.join(root, "src/config/site.ts")] };
        }
        return null;
      });
    },
  };
}

fs.mkdirSync(outAssets, { recursive: true });

const common = {
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  jsx: "automatic",
  minify: false,
  sourcemap: false,
  plugins: [livePlugin()],
  outdir: outAssets,
  entryNames: "[name]",
};

await esbuild.build({
  ...common,
  entryPoints: {
    "Checkout-tgzT-B32-p1125e": path.join(root, "src/pages/Checkout.tsx"),
  },
});

await esbuild.build({
  ...common,
  entryPoints: {
    "IzipayRenewal-p1125e": path.join(root, "deploy/entries/IzipayRenewal.tsx"),
  },
});

const dashboardSrc = path.join(liveDir, "assets/Dashboard-BmvQ0toG-p1125e.js");
const dashboard = fs.readFileSync(dashboardSrc, "utf8");
const importNeedle = 'import"./supabase-kPbh7bwL.js";';
const spliceNeedle = 'k.name))}),e.jsxs("div",{className:"text-sm text-slate-600 mb-3",children:["1) Yapea "';
if (!dashboard.includes(importNeedle)) throw new Error("No encontré el import de supabase en el Dashboard en vivo");
if (dashboard.split(spliceNeedle).length !== 2) throw new Error("El punto de inserción de Renovar no es único");
const patched = dashboard
  .replace(importNeedle, `${importNeedle}import{R as ZR}from"./IzipayRenewal-p1125e.js";`)
  .replace(
    spliceNeedle,
    'k.name))}),e.jsx(ZR,{plan:j,billing:b,businessName:c.company.name,onMessage:O}),e.jsxs("div",{className:"text-sm text-slate-600 mb-3",children:["1) Yapea "',
  );
if (!patched.includes("Renovar en un clic") || !patched.includes("1) Yapea ") || !patched.includes('import{R as ZR}from"./IzipayRenewal-p1125e.js"')) {
  throw new Error("El Dashboard parcheado perdió Yape o el import de la tarjeta");
}
fs.writeFileSync(path.join(outAssets, "Dashboard-BmvQ0toG-p1125e.js"), patched);

for (const file of ["Checkout-tgzT-B32-p1125e.js", "IzipayRenewal-p1125e.js"]) {
  const text = fs.readFileSync(path.join(outAssets, file), "utf8");
  if (text.includes("pw-test") || /IZIPAY_PASSWORD\s*=/.test(text)) throw new Error(`${file} parece contener un secreto`);
  if (!text.includes("/api/izipay")) throw new Error(`${file} no llama a la API de Izipay`);
  const bad = [...text.matchAll(/from"([^"]+)"/g)].map((m) => m[1]).filter((spec) => !spec.startsWith("./"));
  if (bad.length) throw new Error(`${file} importa fuera de los chunks vivos: ${bad.join(", ")}`);
}

await esbuild.build({
  stdin: { contents: patched, loader: "js", sourcefile: "Dashboard-BmvQ0toG-p1125e.js" },
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
  plugins: [{
    name: "external-all",
    setup(build) {
      build.onResolve({ filter: /.*/ }, () => ({ path: "external", external: true }));
    },
  }],
});

console.log("overlay listo en", outAssets);
