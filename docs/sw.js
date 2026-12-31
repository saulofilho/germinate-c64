// Made by pwa-kit/build.mjs: do not edit by hand. Run it again after adding, removing or renaming files.
// Online, the site always wins and the stored copy is refreshed. Offline, or when a page takes over 4 s, the stored copy opens.
const PREFIX = "germinate-c64-offline-", CACHE = PREFIX + "d525f2297e0d";
const FILES = [
 "audio/germinate-6581.ogg",
 "audio/germinate-8580.ogg",
 "boot.js",
 "emu/emu.js",
 "favicon-32.png",
 "favicon.svg",
 "germinate.sid",
 "icons/180.png",
 "icons/192.png",
 "icons/512.png",
 "icons/mask.png",
 "./",
 "manifest.webmanifest",
 "open-roms/COPYING",
 "open-roms/COPYING.LESSER",
 "open-roms/basic_generic.rom",
 "open-roms/chargen_openroms.rom",
 "open-roms/kernal_generic.rom",
 "prg/germinate.prg",
 "prg/hello.prg",
 "prg/variants/A.prg",
 "prg/variants/B.prg",
 "prg/variants/C.prg",
 "prg/variants/D.prg",
 "prg/variants/E.prg",
 "prg/variants/F.prg",
 "prg/variants/G.prg",
 "prg/variants/H.prg",
 "prg/variants/I.prg",
 "prg/variants/J.prg",
 "prg/variants/K.prg",
 "prg/variants/L.prg",
 "pwa.js",
 "sim.js",
 "variants.json"
];
const ours = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
const stored = new Set(); // pages opened from the stored copy keep using it, so two versions never mix

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE)
  .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
  .then(() => self.skipWaiting())));

// Other projects share this address: only delete old copies of this one.
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), key = u.origin + u.pathname.replace(/index\.html$/, "");
  if (e.request.method === "GET" && ours.has(key)) e.respondWith(answer(e, key));
});

async function answer(e, key) {
  const cache = await caches.open(CACHE), copy = async () => piece(e.request, await cache.match(key, { ignoreVary: true }));
  if (stored.has(e.clientId)) { const r = await copy(); if (r) return r; }
  const net = fetch(e.request).then((r) => {
    if (r.status === 200) { const c = r.clone(); e.waitUntil(cache.put(key, c).catch(() => {})); }
    return r;
  });
  const page = e.request.mode === "navigate";
  try {
    return await (page ? Promise.race([net, new Promise((_, no) => setTimeout(no, 4000, new Error("slow")))]) : net);
  } catch (err) {
    const r = await copy();
    if (!r) return net;
    net.catch(() => {});
    if (page && e.resultingClientId) stored.add(e.resultingClientId);
    return r;
  }
}

// video and audio ask for a piece of the file
async function piece(request, r) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? ""); if (!r || !m) return r;
  const b = await r.arrayBuffer(), from = +m[1], to = Math.min(m[2] ? +m[2] : Infinity, b.byteLength - 1);
  if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${b.byteLength}` } });
  return new Response(b.slice(from, to + 1), { status: 206, headers: { "Content-Type": r.headers.get("content-type") ?? "", "Content-Range": `bytes ${from}-${to}/${b.byteLength}`, "Accept-Ranges": "bytes" } });
}
