// Scroll controller for the roof assembly. Page scrolling stays native; the
// scroll position is read, eased a little, and handed to the 3D scene as a
// 0–1 progress value, so scrolling back up simply un-builds the roof.
import { PHASES } from "./roof-phases";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const fmt = new Intl.NumberFormat("en-GB");

export function initAssembly() {
  const root = document.querySelector<HTMLElement>("[data-asm]");
  if (!root) return;
  const canvas = root.querySelector<HTMLCanvasElement>("[data-canvas]")!;
  const visual = root.querySelector<HTMLElement>("[data-visual]")!;
  const hero = root.querySelector<HTMLElement>("[data-hero]")!;
  const build = root.querySelector<HTMLElement>("[data-build]")!;
  const hint = root.querySelector<HTMLElement>("[data-hint]")!;
  const shade = root.querySelector<HTMLElement>("[data-shade]")!;
  const count = root.querySelector<HTMLElement>("[data-count]")!;
  const total = root.querySelector<HTMLElement>("[data-total]")!;
  const steps = [...root.querySelectorAll<HTMLElement>("[data-step]")];

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => {
    root.classList.add("is-still");
    document.documentElement.classList.add("asm-still");
    hero.style.opacity = "";
    hero.style.transform = "";
    hero.inert = false;
  };
  if (reduce.matches) {
    still();
    return;
  }

  type Scene = import("./roof-scene").RoofScene;
  let scene: Scene | null = null;
  let target = 0;
  let current = 0;
  let overlay = 0;
  let lastRendered = -1;
  let raf = 0;
  let last = performance.now();
  let visible = true;
  let laidTotal = 0;

  const portrait = () => window.innerWidth / window.innerHeight <= 1;

  function measure() {
    const rect = root!.getBoundingClientRect();
    const vh = window.innerHeight;
    const scrub = Math.max(1, root!.offsetHeight - vh * 2);
    const y = -rect.top;
    target = clamp01(y / scrub);
    overlay = clamp01((y - scrub) / vh);
  }

  function stepState(p: number) {
    // which build step is current, and how full its underline is
    const ranges: [number, number][] = [
      [0, PHASES.underlay[0]],
      [PHASES.underlay[0], PHASES.underlay[1]],
      [PHASES.battens[0] + 0.02, PHASES.battens[1]],
      [PHASES.slates[0], PHASES.slates[1]],
      [PHASES.ridge[0], PHASES.ridge[1]],
    ];
    let active = 0;
    ranges.forEach(([a], i) => {
      if (p >= a) active = i;
    });
    steps.forEach((el, i) => {
      const [a, b] = ranges[i];
      const fill = i === 0 ? 1 : span(p, a, b);
      el.style.setProperty("--fill", fill.toFixed(3));
      el.classList.toggle("is-active", i === active);
      el.classList.toggle("is-done", i < active);
    });
  }

  function paint(p: number) {
    // hero copy hands over to the build panel early in the scroll
    const heroOut = span(p, 0.035, 0.1);
    hero.style.opacity = String(1 - heroOut);
    hero.style.transform = `translate3d(0, ${-heroOut * 24}px, 0)`;
    hero.inert = heroOut > 0.6;
    const buildIn = span(p, 0.085, 0.13);
    build.style.opacity = String(buildIn);
    build.style.visibility = buildIn > 0.01 ? "visible" : "hidden";
    build.inert = buildIn < 0.5;
    hint.style.opacity = String(1 - span(p, 0.005, 0.03));
    root!.classList.toggle("is-finished", p >= PHASES.breathe[0]);
    stepState(p);

    if (scene) {
      const laid = scene.setProgress(p);
      if (laid !== laidTotal) {
        laidTotal = laid;
        count.textContent = fmt.format(laid);
      }
      scene.render();
    }
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // critically damped ease towards the scroll position
    const k = 1 - Math.exp(-dt * 9);
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.0004) current = target;

    shade.style.opacity = String(overlay * 0.8);
    visual.style.transform = overlay > 0 ? `scale(${1 - overlay * 0.05})` : "";

    if (current !== lastRendered) {
      paint(current);
      lastRendered = current;
    }
    if (current !== target) raf = requestAnimationFrame(frame);
  }

  const kick = () => {
    measure();
    if (!raf && visible) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", () => {
    scene?.resize();
    lastRendered = -1;
    kick();
  });
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) kick();
  }).observe(root);

  // Landing mid-page (reload or anchor link): start at the right frame, no easing.
  measure();
  current = target;
  paint(current);
  lastRendered = current;

  reduce.addEventListener("change", (e) => {
    if (e.matches) {
      still();
      cancelAnimationFrame(raf);
    }
  });

  // Load Three.js after first paint so the poster and copy appear immediately.
  const start = async () => {
    try {
      const probe = document.createElement("canvas");
      if (!(probe.getContext("webgl2") || probe.getContext("webgl"))) throw new Error("no webgl");
      const { createRoofScene } = await import("./roof-scene");
      scene = createRoofScene(canvas, { mobile: portrait() || window.innerWidth < 760 });
      total.textContent = fmt.format(scene.totalSlates);
      measure();
      current = target;
      paint(current);
      lastRendered = current;
      requestAnimationFrame(() => root.classList.add("is-live"));
    } catch {
      // No WebGL: fall back to the composed still and keep the page usable.
      still();
    }
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 600 });
  else setTimeout(start, 60);
}
