/* ZERAVYN docs: client-side router over docs-content.js.
   /docs → intro, /docs/<slug> → page. Sidebar and in-article /docs links use
   history.pushState; the right rail is a scroll-spied "On this page". */
import { mountShell, esc } from "/assets/js/core.js";
import { GROUPS, PAGES } from "/assets/js/pages/docs-content.js";

mountShell();

const nav = document.getElementById("docsNav");
const art = document.getElementById("doc");
const toc = document.getElementById("docsToc");

const hrefOf = (slug) => (slug ? `/docs/${slug}` : "/docs");
const slugOf = (path) => decodeURIComponent(path).replace(/\/+$/, "").replace(/^\/docs\/?/, "");

nav.innerHTML = GROUPS.map((g) => `<h5>${esc(g.label)}</h5>${g.pages.map((p) =>
  `<a href="${hrefOf(p.slug)}" data-slug="${esc(p.slug)}">${esc(p.title)}${p.soon ? "<small>SOON</small>" : ""}</a>`).join("")}`).join("");

// small screens: the sidebar folds behind a "Contents" button
const toggle = document.createElement("button");
toggle.type = "button"; toggle.className = "docs__toggle"; toggle.setAttribute("aria-expanded", "false");
nav.before(toggle);
toggle.onclick = () => { const open = nav.classList.toggle("is-open"); toggle.setAttribute("aria-expanded", String(open)); };

let spy = null;

function render(path, { hash = location.hash, scroll = true } = {}) {
  const slug = slugOf(path);
  const i = PAGES.findIndex((p) => p.slug === slug);
  const page = PAGES[i];

  nav.querySelectorAll("a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.slug === slug && !!page));
  nav.querySelectorAll("a[aria-current]").forEach((a) => a.setAttribute("aria-current", "page"));
  toggle.innerHTML = `Contents <span>${esc(page ? page.title : "Not found")} ▾</span>`;
  nav.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false");

  if (!page) {
    document.title = "Page not found · ZERAVYN docs";
    art.innerHTML = `<h1>Page not found</h1><p class="dek">There is no docs page at <code>${esc(path)}</code>.</p>
      <p>It may have moved. Start again from <a href="/docs">What ZERAVYN is</a>, or pick a topic from the list.</p>`;
    toc.innerHTML = "";
    if (scroll) scrollTo(0, 0);
    return;
  }

  document.title = `${page.title} · ZERAVYN docs`;
  const next = PAGES[i + 1];
  art.innerHTML = `<h1>${esc(page.title)}</h1><p class="dek">${esc(page.dek)}</p>${page.body}
    ${next ? `<div class="next"><a href="${hrefOf(next.slug)}"><small>NEXT →</small><span>${esc(next.title)}</span></a></div>` : ""}`;

  const heads = [...art.querySelectorAll("h2[id]")];
  const label = (h) => { const c = h.cloneNode(true); c.querySelectorAll(".status").forEach((s) => s.remove()); return c.textContent.trim(); };
  toc.innerHTML = heads.length ? `<h5>On this page</h5>${heads.map((h) => `<a href="#${h.id}" data-id="${h.id}">${esc(label(h))}</a>`).join("")}` : "";
  setupSpy(heads);

  // keep the active sidebar entry visible inside the scrollable nav
  const cur = nav.querySelector("a[aria-current]");
  if (cur) { const r = cur.offsetTop - nav.clientHeight / 2; if (cur.offsetTop < nav.scrollTop || cur.offsetTop > nav.scrollTop + nav.clientHeight - 40) nav.scrollTop = Math.max(0, r); }

  if (hash && hash.length > 1) {
    const t = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (t) { requestAnimationFrame(() => t.scrollIntoView({ block: "start" })); return; }
  }
  if (scroll) scrollTo(0, 0);
}

function setupSpy(heads) {
  if (spy) removeEventListener("scroll", spy);
  const links = [...toc.querySelectorAll("a[data-id]")];
  if (!heads.length) { spy = null; return; }
  spy = () => {
    let on = heads[0];
    for (const h of heads) if (h.getBoundingClientRect().top < 150) on = h;
    // at the very bottom, light the last section
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) on = heads[heads.length - 1];
    links.forEach((a) => a.classList.toggle("is-on", a.dataset.id === on.id));
  };
  addEventListener("scroll", spy, { passive: true });
  spy();
}

document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a[href]");
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  if (url.pathname === location.pathname && url.hash) {
    // in-page anchor (TOC): smooth scroll, keep history tidy
    const t = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (t) { e.preventDefault(); t.scrollIntoView({ behavior: "smooth", block: "start" }); history.replaceState(null, "", url.hash); }
    return;
  }
  if (!/^\/docs(\/|$)/.test(url.pathname)) return;
  e.preventDefault();
  history.pushState(null, "", url.pathname + url.hash);
  render(url.pathname, { hash: url.hash });
});

addEventListener("popstate", () => render(location.pathname, { hash: location.hash }));

render(location.pathname);
