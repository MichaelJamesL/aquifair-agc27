// PROTOTYPE, throwaway. Builds one self-contained index.html.
// npm i --no-save --prefix . three@0.170 esbuild @fontsource/plus-jakarta-sans @fontsource/newsreader @fontsource/ibm-plex-mono && node build.mjs
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const out = await build({
  entryPoints: [new URL("src/main.js", here).pathname.replace(/^\/([A-Z]:)/i, "$1")],
  bundle: true, minify: true, format: "iife", write: false, outdir: "out", target: "es2022",
  loader: { ".png": "dataurl", ".jpg": "dataurl", ".woff2": "dataurl", ".woff": "empty" },
});
const text = (ext) => out.outputFiles.find((f) => f.path.endsWith(ext)).text;
const html = readFileSync(new URL("src/shell.html", here), "utf8")
  .replace("/*CSS*/", () => text(".css"))
  .replace("/*JS*/", () => text(".js").replaceAll("</script", "<\\/script"));
writeFileSync(new URL("index.html", here), html);
console.log("index.html", Math.round(html.length / 1024), "KB");
