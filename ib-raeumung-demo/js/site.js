/* I&B Räumungsservice · Demo-Website
   Bewusst klein gehalten. Drei Dinge passieren hier
   1. Kopfzeile bekommt beim Scrollen einen Hintergrund
   2. Abschnitte blenden beim Scrollen sanft ein
   3. Vorher/Nachher-Regler (Maus, Finger und Tastatur) */

(function () {
  "use strict";

  // 1. Kopfzeile
  var kopf = document.getElementById("kopf");
  function scrollStand() { kopf.classList.toggle("ist-gescrollt", window.scrollY > 12); }
  window.addEventListener("scroll", scrollStand, { passive: true });
  scrollStand();

  var jahr = document.getElementById("jahr");
  if (jahr) jahr.textContent = new Date().getFullYear();

  // 2. Einblenden
  var reinEls = document.querySelectorAll(".rein");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (eintraege) {
      eintraege.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("ist-da"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reinEls.forEach(function (el) { io.observe(el); });
  } else {
    reinEls.forEach(function (el) { el.classList.add("ist-da"); });
  }

  // 3. Regler
  document.querySelectorAll("[data-vn]").forEach(function (vn) {
    var input = vn.querySelector("input");

    function setze(wert) {
      wert = Math.max(0, Math.min(100, wert));
      vn.style.setProperty("--pos", wert + "%");
      input.value = Math.round(wert);
      input.setAttribute("aria-valuetext", Math.round(wert) + " Prozent vorher sichtbar");
      vn.setAttribute("data-rand", wert < 14 ? "links" : wert > 86 ? "rechts" : "");
    }
    function ausZeiger(e) {
      var r = vn.getBoundingClientRect();
      setze((e.clientX - r.left) / r.width * 100);
    }

    input.addEventListener("input", function () { setze(+input.value); });

    // Maus: sofort ziehen. Finger: erst wenn seitlich gewischt wird, damit
    // senkrechtes Scrollen über das Bild normal funktioniert (touch-action: pan-y).
    var aktiv = false, startX = 0, bewegt = false;
    vn.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      aktiv = true; bewegt = false; startX = e.clientX;
      vn.setPointerCapture(e.pointerId);
      vn.classList.add("zieht");
      if (e.pointerType === "mouse") { ausZeiger(e); e.preventDefault(); }
    });
    vn.addEventListener("pointermove", function (e) {
      if (!aktiv) return;
      if (e.pointerType !== "mouse" && !bewegt && Math.abs(e.clientX - startX) < 5) return;
      bewegt = true; ausZeiger(e);
    });
    function ende(e) {
      if (!aktiv) return;
      if (e.type === "pointerup" && e.pointerType !== "mouse" && !bewegt) ausZeiger(e); // Antippen springt hin
      aktiv = false; vn.classList.remove("zieht");
    }
    vn.addEventListener("pointerup", ende);
    vn.addEventListener("pointercancel", ende);

    setze(50);
  });
})();
