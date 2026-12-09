// PulseKin · tema claro / oscuro. Se carga en <head> (sin módulo) para que no parpadee al abrir.
(() => {
  const KEY = "pulsekin.theme", root = document.documentElement;
  let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
  root.dataset.theme = saved === "dark" ? "dark" : "light";
  const label = () => {
    const b = document.getElementById("theme"); if (!b) return;
    const dark = root.dataset.theme === "dark", en = (root.lang || "es").startsWith("en");
    b.textContent = dark ? "☀️" : "🌙";
    b.title = b.ariaLabel = dark ? (en ? "Light theme" : "Tema claro") : (en ? "Dark theme" : "Tema oscuro");
  };
  document.addEventListener("DOMContentLoaded", () => {
    label();
    document.getElementById("theme")?.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, root.dataset.theme); } catch {}
      label();
    });
    for (const b of document.querySelectorAll("[data-lang]")) b.addEventListener("click", () => setTimeout(label));
  });
})();
