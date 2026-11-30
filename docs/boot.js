// SPDX-License-Identifier: MPL-2.0
// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not
// distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.
// Loading screen, after the MM SOUNDS manager's boot animation (originally by Michael P Jones / Quixotic7, with
// changes by saulofilho). Adapted for GERMINATE by saulofilho: C64 colours (Colodore, as the emulator draws them),
// GERMINATE's own lines, no title screen, and it lasts exactly as long as the real download of the emulator, the ROMs
// and the program. It only prints loading lines: the emulator shows the machine's real start-up when you press PLANT.
// Any key or a click skips it; it plays once a session (sessionStorage) and not at all with ?noboot (the tests).
// With reduced motion the raster stripes stand still and the lines appear at once.
//   const boot = GerminateBoot.start();   ...downloads...   await boot.done(ok);
(function () {
  const LINES = [
    "GERMINATE   A 256-BYTE INTRO",
    "",
    'LOAD"GERMINATE",8,1',
    "",
    "SEARCHING FOR GERMINATE",
    "LOADING",
  ];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function start() {
    const none = { done: async () => {} };
    let seen = false;
    try { seen = sessionStorage.getItem("germinate-booted") === "1"; } catch (_) { /* (no storage: play it) */ }
    if (seen || new URLSearchParams(location.search).has("noboot")) return none;
    try { sessionStorage.setItem("germinate-booted", "1"); } catch (_) { /* (none) */ }
    const boot = document.getElementById("boot"), lines = document.getElementById("boot-lines");
    if (!boot || !lines) return none;
    const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      boot.hidden = true;
      document.removeEventListener("keydown", keys, true);
    };
    const keys = (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); close(); } };
    document.addEventListener("keydown", keys, true);
    boot.addEventListener("click", close);
    boot.hidden = false;

    const add = (text) => { const p = document.createElement("p"); p.textContent = text; lines.append(p); return p; };
    const typing = (async () => {
      for (const l of LINES) {
        if (closed) return;
        add(l);
        if (!still) await wait(l.startsWith("LOAD") ? 420 : l ? 160 : 60);
      }
    })();

    return {
      // the downloads are over: finish the lines, say so, and give way to the page
      async done(ok = true) {
        await typing;
        if (closed) return;
        const p = add(ok ? "READY." : "LOAD ERROR");
        if (ok) p.insertAdjacentHTML("beforeend", '<br><span class="cur"></span>');
        await wait(still ? 300 : 600);
        close();
      },
    };
  }

  window.GerminateBoot = { start };
})();
