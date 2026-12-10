/* Navigation is independent of optional animation libraries. */
(() => {
  const nav = document.getElementById("nav");
  const burger = document.getElementById("navBurger");
  const links = document.getElementById("navLinks");
  if (!nav || !burger || !links) return;
  const mobile = matchMedia("(max-width: 1023px)");
  function close(restore = false) {
    nav.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Open menu");
    if (restore && mobile.matches) burger.focus();
  }
  burger.addEventListener("click", () => {
    if (nav.classList.contains("open")) close(true);
    else { nav.classList.add("open"); burger.setAttribute("aria-expanded", "true"); burger.setAttribute("aria-label", "Close menu"); links.querySelector("a")?.focus(); }
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("open")) close(true); });
  links.addEventListener("click", e => { if (e.target.closest("a")) { close(); const target = document.getElementById(e.target.closest("a").hash.slice(1)); if (target && mobile.matches) { target.setAttribute("tabindex", "-1"); target.focus({preventScroll:true}); } } });
  document.addEventListener("focusin", e => { if (nav.classList.contains("open") && !nav.contains(e.target)) close(); });
  document.addEventListener("pointerdown", e => { if (nav.classList.contains("open") && !nav.contains(e.target)) close(); });
  mobile.addEventListener("change", () => close());
  nav.classList.add("nav-ready");
  let scrolled;
  const updateNav = () => { const next = window.scrollY > 40; if (next !== scrolled) { nav.classList.toggle("scrolled", next); scrolled = next; } };
  window.addEventListener("scroll", updateNav, { passive: true });
  updateNav();
})();

// Optional contact enhancement; direct email remains available without JS.
(() => {
 const button = document.getElementById('copyEmail');
 const status = document.getElementById('copyStatus');
 if (!button || !status || !navigator.clipboard?.writeText) return;
 button.hidden = false;
 button.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('threestack344@gmail.com'); status.textContent = 'Email address copied.'; }
  catch { status.textContent = 'Could not copy the email address. Select and copy the address above, or use the email link.'; }
 });
})();
