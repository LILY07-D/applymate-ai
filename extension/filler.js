/*
 * ApplyMate form filler. Injected into the current tab ONLY when the user clicks
 * "Fill this form" in the extension popup.
 *
 * What it does: types the user's APPROVED values into matching EMPTY fields, attaches the
 * tailored CV / cover letter to matching file inputs, and highlights everything it touched.
 * What it never does: click buttons, submit forms, touch CAPTCHAs, or overwrite what the
 * user already typed.
 */
(function () {
  "use strict";

  var PATTERNS = {
    first_name: ["first name", "firstname", "first_name", "given-name", "given name", "fname"],
    last_name: ["last name", "lastname", "last_name", "family-name", "surname", "lname"],
    full_name: ["full name", "fullname", "your name", "name"],
    email: ["email", "e-mail"],
    phone: ["phone", "mobile", "tel", "contact number", "whatsapp"],
    location: ["location", "city", "current location", "address-level2", "where are you based"],
    linkedin: ["linkedin"],
    website: ["website", "portfolio", "github", "personal site", "personal url"],
    current_title: ["current title", "job title", "current role", "designation"],
    current_company: ["current company", "current employer", "company name", "organization", "organisation"],
    years_experience: ["years of experience", "total experience", "experience (years)", "experience in years"],
    cover_letter: ["cover letter", "coverletter", "cover_letter", "message to the hiring", "why do you want", "additional information"]
  };
  var ORDER = ["first_name", "last_name", "email", "phone", "linkedin", "website", "current_title", "current_company", "years_experience", "cover_letter", "location", "full_name"];
  var STOP = { the: 1, a: 1, an: 1, and: 1, or: 1, of: 1, to: 1, in: 1, for: 1, you: 1, your: 1, are: 1, is: 1, do: 1, what: 1, please: 1, with: 1, on: 1, this: 1, be: 1, have: 1, we: 1, our: 1, if: 1, any: 1 };
  var BLOCKED = /(^|\.)(linkedin\.com|naukri\.com|indeed\.com|indeed\.co\.in)$/i;

  function labelText(el) {
    var t = [el.name, el.id, el.placeholder, el.getAttribute("aria-label"), el.getAttribute("autocomplete"), el.getAttribute("data-qa")];
    if (el.id) {
      try { var l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t.push(l.textContent); } catch { /* ignore */ }
    }
    var lb = el.getAttribute("aria-labelledby");
    if (lb) lb.split(/\s+/).forEach(function (id) { var n = document.getElementById(id); if (n) t.push(n.textContent); });
    var p = el.closest("label"); if (p) t.push(p.textContent);
    var w = el.closest("div,li,fieldset,section");
    if (w) { var q = w.querySelector("label,legend,h3,h4,.label,.question"); if (q) t.push(q.textContent); }
    return t.filter(Boolean).join(" ").replace(/\s+/g, " ").toLowerCase();
  }

  function words(s) {
    return (s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(function (w) { return w.length > 2 && !STOP[w]; });
  }

  /** Best approved answer for a free-text question, by word overlap with its label. */
  function answerFor(label, answers) {
    var lw = words(label);
    if (lw.length < 2) return null;
    var best = null, bestScore = 0;
    answers.forEach(function (a) {
      var qw = words(a.question);
      if (!qw.length || !a.answer) return;
      var hit = qw.filter(function (w) { return lw.indexOf(w) >= 0; }).length;
      var score = hit / qw.length;
      if (score > bestScore) { bestScore = score; best = a; }
    });
    return bestScore >= 0.6 ? best.answer : null;
  }

  function mark(el) {
    el.style.outline = "2px solid #7c5cf5";
    el.style.outlineOffset = "1px";
    el.style.background = "#f5f3ff";
  }

  function setValue(el, v) {
    var proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    setter.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    mark(el);
  }

  function setSelect(el, v) {
    var target = String(v).toLowerCase().trim();
    for (var i = 0; i < el.options.length; i++) {
      var o = el.options[i];
      var txt = (o.textContent || "").toLowerCase().trim();
      if (txt && (txt === target || (target.length > 2 && txt.indexOf(target) === 0))) {
        var setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
        setter.call(el, o.value);
        el.dispatchEvent(new Event("change", { bubbles: true }));
        mark(el);
        return true;
      }
    }
    return false;
  }

  function toFile(f) {
    var bin = atob(f.base64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], f.name, { type: f.type || "application/pdf" });
  }

  function attach(input, f) {
    var dt = new DataTransfer();
    dt.items.add(toFile(f));
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    var target = input.offsetParent ? input : input.closest("div,label,section") || input;
    mark(target);
  }

  function fieldKey(label, el) {
    for (var i = 0; i < ORDER.length; i++) {
      var k = ORDER[i];
      if (k === "cover_letter" && el.tagName !== "TEXTAREA") continue;
      var hit = PATTERNS[k].some(function (w) { return label.indexOf(w) >= 0; });
      if (!hit) continue;
      if (k === "full_name" && /first|last|company|user|employer|school|referr/.test(label)) continue;
      return k;
    }
    return null;
  }

  /**
   * @param {{fields: Record<string,string>, answers: {question:string,answer:string}[],
   *          files?: {resume?: {name,type,base64}, cover_letter?: {name,type,base64}}}} pkg
   * @returns {{filled:number, attached:string[], skipped:number, blocked?:boolean}}
   */
  function fill(pkg) {
    if (BLOCKED.test(location.hostname)) return { filled: 0, attached: [], skipped: 0, blocked: true };
    var fields = pkg.fields || {};
    var answers = pkg.answers || [];
    var filled = 0, skipped = 0, attached = [];

    var els = [].slice.call(document.querySelectorAll("input, textarea, select"));
    els.forEach(function (el) {
      var type = (el.type || "text").toLowerCase();
      if (el.disabled || el.readOnly) return;
      if (["hidden", "submit", "button", "reset", "checkbox", "radio", "password", "search", "image", "file"].indexOf(type) >= 0) return;
      var label = labelText(el);
      if (el.tagName === "SELECT") {
        if (el.value && el.selectedIndex > 0) return;
        var k1 = fieldKey(label, el);
        var v1 = k1 ? fields[k1] : answerFor(label, answers);
        if (v1 && setSelect(el, v1)) filled++;
        return;
      }
      if (el.value) { skipped++; return; } // never overwrite what's already there
      var k = fieldKey(label, el);
      var v = k ? fields[k] : null;
      if (!v && (el.tagName === "TEXTAREA" || type === "text")) v = answerFor(label, answers);
      if (v) { setValue(el, v); filled++; }
    });

    // File inputs: cover letter where the label says so, otherwise the CV (once).
    var files = pkg.files || {};
    var resumeUsed = false, letterUsed = false;
    [].slice.call(document.querySelectorAll('input[type="file"]')).forEach(function (input) {
      if (input.disabled || (input.files && input.files.length)) return;
      var label = labelText(input);
      var isLetter = /cover/.test(label);
      try {
        if (isLetter && files.cover_letter && !letterUsed) { attach(input, files.cover_letter); letterUsed = true; attached.push("cover letter"); }
        else if (!isLetter && files.resume && !resumeUsed && (/resume|cv|curriculum|attach|upload|document/.test(label) || !label)) { attach(input, files.resume); resumeUsed = true; attached.push("CV"); }
      } catch { /* some sites block programmatic files; the user can attach manually */ }
    });

    return { filled: filled, attached: attached, skipped: skipped };
  }

  // Exposed for the popup (and tests). Re-defining on re-injection is harmless.
  window.__applymateFill = fill;
})();
