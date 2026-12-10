/* RL | O.P.S — design layer V4 runtime helpers (layout only, no data or API calls). */
(() => {
  "use strict";
  if (window.__redlineDesignV4) return;
  window.__redlineDesignV4 = true;

  // Pages added at runtime (OPS AI, sheriff points) are appended after the footer.
  // Keep the footer and credit line at the end of the content column.
  function keepFooterLast() {
    const content = document.querySelector(".main > .content") || document.querySelector(".content");
    if (!content) return false;
    const tail = [content.querySelector(":scope > .footer"), content.querySelector(":scope > .creator-credit")].filter(Boolean);
    if (!tail.length) return true;
    const place = () => {
      const last = content.lastElementChild;
      if (last && tail.includes(last) && tail.every((node, index) => node === content.children[content.children.length - tail.length + index])) return;
      tail.forEach(node => content.appendChild(node));
    };
    place();
    new MutationObserver(place).observe(content, { childList: true });
    return true;
  }

  // On phones the side menu becomes a horizontal strip: keep the active item in view.
  function revealActiveNav() {
    const nav = document.getElementById("nav");
    if (!nav) return false;
    const reveal = () => {
      if (nav.scrollWidth <= nav.clientWidth + 4) return;
      const active = nav.querySelector("button.active");
      if (active) active.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    };
    new MutationObserver(reveal).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
    reveal();
    return true;
  }

  function start() {
    let footerReady = keepFooterLast();
    let navReady = revealActiveNav();
    if (footerReady && navReady) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (!footerReady) footerReady = keepFooterLast();
      if (!navReady) navReady = revealActiveNav();
      if ((footerReady && navReady) || ++tries > 30) clearInterval(timer);
    }, 500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
