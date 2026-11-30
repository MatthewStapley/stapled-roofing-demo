// Demo quote flow. Everything stays in this tab's memory: no fetch, no form
// action, no localStorage. The form is never actually submitted.
import { area, jobTypes } from "../data/site";

const POSTCODE_FULL = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})$/;
const POSTCODE_OUT = /^([A-Z]{1,2}\d[A-Z\d]?)$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initQuote() {
  const found = document.querySelector<HTMLElement>("[data-quote]");
  if (!found) return;
  const card: HTMLElement = found;
  const form = card.querySelector<HTMLFormElement>("[data-form]")!;
  const steps = [...card.querySelectorAll<HTMLFieldSetElement>("[data-qstep]")];
  const done = card.querySelector<HTMLElement>("[data-done]")!;
  const pbar = card.querySelector<HTMLElement>("[data-pbar]")!;
  const countLabel = card.querySelector<HTMLElement>("[data-count-label]")!;
  const summary = card.querySelector<HTMLElement>("[data-summary]")!;
  const cleared = card.querySelector<HTMLElement>("[data-cleared]")!;
  const f = form.elements as HTMLFormControlsCollection & Record<string, any>;
  const postcode = form.querySelector<HTMLInputElement>("#q-postcode")!;
  let step = 1;

  const msg = (key: string, text: string, tone: "error" | "ok" | "info" = "error") => {
    const el = card.querySelector<HTMLElement>(`[data-msg="${key}"]`)!;
    el.textContent = text;
    el.dataset.tone = tone;
  };
  const invalid = (el: HTMLElement | null, bad: boolean) => el?.setAttribute("aria-invalid", String(bad));

  function show(n: number, focus = true) {
    step = n;
    steps.forEach((s) => (s.hidden = Number(s.dataset.qstep) !== n));
    done.hidden = n !== 4;
    form.hidden = n === 4;
    pbar.style.transform = `scaleX(${Math.min(n, 3) / 3})`;
    countLabel.textContent = n === 4 ? "Done" : `Step ${n} of 3`;
    if (!focus) return;
    const title = n === 4 ? done.querySelector<HTMLElement>("[data-done-title]") : steps[n - 1].querySelector<HTMLElement>("legend");
    title?.focus({ preventScroll: true });
    const top = card.getBoundingClientRect().top;
    if (top < 80 || top > window.innerHeight * 0.6) card.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  function checkPostcode(final: boolean) {
    const raw = postcode.value.trim().toUpperCase().replace(/\s+/g, " ");
    if (!raw) {
      if (final) msg("postcode", "Enter the property’s postcode, or just the first part like LS6.");
      invalid(postcode, final);
      return false;
    }
    const full = raw.match(POSTCODE_FULL);
    const out = full ? full[1] : raw.match(POSTCODE_OUT)?.[1];
    if (!out) {
      if (final) msg("postcode", "That doesn’t look like a UK postcode. Check it and try again, for example LS6 2AB.");
      invalid(postcode, final);
      return false;
    }
    if (full) postcode.value = `${full[1]} ${full[2]}`;
    invalid(postcode, false);
    const letters = out.match(/^[A-Z]+/)![0];
    if (area.postcodes.includes(letters)) msg("postcode", `${out} is inside our usual area.`, "ok");
    else msg("postcode", `${out} is outside our usual area. You can still send it and we’ll say if we can help.`, "info");
    return true;
  }

  function checkJob() {
    const ok = !!form.querySelector<HTMLInputElement>('input[name="job"]:checked');
    msg("job", ok ? "" : "Choose the closest match. “Not sure yet” is fine.");
    return ok;
  }

  function checkContact() {
    const name = f.namedItem("name") as HTMLInputElement;
    const phone = f.namedItem("phone") as HTMLInputElement;
    const email = f.namedItem("email") as HTMLInputElement;
    let first: HTMLElement | null = null;
    const nameOk = name.value.trim().length > 1;
    msg("name", nameOk ? "" : "Enter your name so we know who to ask for.");
    invalid(name, !nameOk);
    if (!nameOk) first = name;

    const p = phone.value.replace(/[\s()-]/g, "");
    const phoneOk = /^(\+44|0)\d{9,10}$/.test(p);
    const emailOk = EMAIL.test(email.value.trim());
    let contactMsg = "";
    if (!phone.value.trim() && !email.value.trim()) contactMsg = "Add a phone number or an email address.";
    else if (phone.value.trim() && !phoneOk) contactMsg = "Check the phone number: a UK number with 10 or 11 digits.";
    else if (email.value.trim() && !emailOk) contactMsg = "Check the email address, for example name@example.co.uk.";
    msg("contact", contactMsg);
    invalid(phone, !!phone.value.trim() && !phoneOk);
    invalid(email, !!email.value.trim() && !emailOk);
    if (contactMsg && !first) first = phone.value.trim() && !phoneOk ? phone : email.value.trim() && !emailOk ? email : phone;
    first?.focus();
    return !first;
  }

  // Give the area result as soon as a full postcode is typed. Not on blur: a
  // message appearing on blur pushes the Continue button down mid-click.
  postcode.addEventListener("input", () => {
    const v = postcode.value.trim().toUpperCase().replace(/\s+/g, " ");
    if (POSTCODE_FULL.test(v)) {
      checkPostcode(true);
    } else {
      msg("postcode", "");
      invalid(postcode, false);
    }
  });
  form.addEventListener("change", (e) => {
    if ((e.target as HTMLInputElement).name === "job") msg("job", "");
  });

  card.querySelectorAll("[data-next]").forEach((b) =>
    b.addEventListener("click", () => {
      if (step === 1) {
        if (!checkPostcode(true)) return postcode.focus();
        show(2);
      } else if (step === 2) {
        if (!checkJob()) return form.querySelector<HTMLInputElement>('input[name="job"]')!.focus();
        show(3);
      }
    }),
  );
  card.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => show(step - 1)));

  // Enter in a text field advances instead of submitting early.
  form.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement;
    if (e.key === "Enter" && t.tagName === "INPUT" && step < 3) {
      e.preventDefault();
      card.querySelector<HTMLButtonElement>(`[data-qstep="${step}"] [data-next]`)?.click();
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault(); // never leaves the page
    if (!checkContact()) return;
    const data = new FormData(form);
    const job = jobTypes.find((j) => j.id === data.get("job"))?.label ?? "";
    const rows: [string, string][] = [
      ["Postcode", String(data.get("postcode") ?? "").toUpperCase()],
      ["Job", job],
      ["Property", String(data.get("property") || "Not given")],
      ["Notes", String(data.get("notes") || "None")],
      ["Name", String(data.get("name") ?? "")],
      ["Phone", String(data.get("phone") || "Not given")],
      ["Email", String(data.get("email") || "Not given")],
    ];
    summary.replaceChildren(
      ...rows.map(([k, v]) => {
        const d = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = k;
        dd.textContent = v;
        d.append(dt, dd);
        return d;
      }),
    );
    cleared.textContent = "";
    show(4);
  });

  card.querySelector("[data-edit]")!.addEventListener("click", () => show(3));
  card.querySelector("[data-clear]")!.addEventListener("click", () => {
    form.reset();
    summary.replaceChildren();
    card.querySelectorAll<HTMLElement>("[data-msg]").forEach((m) => (m.textContent = ""));
    card.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    show(1, false);
    postcode.focus({ preventScroll: true });
    // announce in step 1 so screen reader users know it worked
    msg("postcode", "Your details have been cleared from this page.", "info");
  });

  // "Request a quote" links elsewhere can pre-select a job type or focus the postcode.
  document.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-quote-link]");
    if (!a) return;
    const job = a.dataset.job;
    if (job) {
      const radio = form.querySelector<HTMLInputElement>(`input[name="job"][value="${job}"]`);
      if (radio) radio.checked = true;
    }
    if (step === 4) return;
    // after the anchor jump, put the cursor in the first empty field of the current step
    setTimeout(() => {
      if (step === 1) postcode.focus({ preventScroll: true });
    }, 450);
  });

  show(1, false);
}
