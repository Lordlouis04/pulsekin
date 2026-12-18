// PulseKin · servidor estático local para probar la web: node scripts/serve.mjs [puerto]  → http://localhost:8000
// Sustituye a "python -m http.server": con Python 3.14 en Windows la descarga de vendor/three/three.module.js se
// cortaba (ERR_CONNECTION_RESET) y la escena no cargaba. localhost cuenta como origen seguro para Web Bluetooth.
// Las Functions de Cloudflare (/api/alert) no existen aquí: la web lo detecta y usa los avisos simulados.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../web");
const port = +(process.argv[2] || process.env.PORT || 8000);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".vtt": "text/vtt; charset=utf-8",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".glb": "model/gltf-binary", ".vrm": "model/gltf-binary",
  ".csv": "text/csv; charset=utf-8", ".txt": "text/plain; charset=utf-8",
};

http.createServer((req, res) => {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
  let file = path.join(root, rel);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }          // nada fuera de web/
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) file = path.join(file, "index.html");
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, {"content-type": "text/plain; charset=utf-8"}).end("404"); return; }
      res.writeHead(200, {"content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
        "cache-control": "no-cache"});
      res.end(data);
      console.log(`${req.method} ${rel}`);
    });
  });
}).listen(port, () => console.log(`PulseKin → http://localhost:${port}`));
