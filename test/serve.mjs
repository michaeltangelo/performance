// A static server for the tests that answers Range requests, as GitHub Pages and Firebase Hosting do (python's
// http.server does not, so a streamed song cannot seek there).   node test/serve.mjs [port]   (serves the repo folder)
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4" };
const root = process.cwd(), port = +process.argv[2] || 8931;
createServer((req, res) => {
  try {
    let file = join(root, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!file.startsWith(root)) throw 0;
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    const size = statSync(file).size, head = { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (!m || (!m[1] && !m[2])) { res.writeHead(200, { ...head, "Content-Length": size }); return createReadStream(file).pipe(res); }
    const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (start > end) { res.writeHead(416, { "Content-Range": `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
  } catch { res.writeHead(404); res.end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/`));
