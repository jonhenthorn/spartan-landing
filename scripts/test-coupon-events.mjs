// Local-only event contract: run with Node 22+. All requests, tags, storage,
// and form controls are synthetic. Neither a browser nor a real post is used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const script = new vm.Script(await readFile(new URL("../assets/site.js", import.meta.url), "utf8"));
const homepage = await readFile(new URL("../index.html", import.meta.url), "utf8");
const optIn = homepage.match(/<input id="email-consent"[^>]+>/)?.[0];
const couponOptIn = homepage.match(/<input id="coupon-email-consent"[^>]+>/)?.[0];
assert.match(optIn, /type="checkbox".*required/);
assert.doesNotMatch(optIn, /checked/);
assert.match(couponOptIn, /type="checkbox".*required/);
assert.doesNotMatch(couponOptIn, /checked/);
assert.equal(homepage.split('id="coupon-form"')[1].split("</form>")[0].match(/name="email_consent"/g)?.length, 1);
assert.match(homepage, /<fieldset data-updates-fields>[\s\S]*id="email-consent"[\s\S]*?<\/fieldset>\s*<p class="form-status" id="updates-status"[^>]+tabindex="-1"/);
assert.match(homepage, /data-updates-help hidden>[\s\S]*type="button" data-updates-restart/);
assert.match(homepage, /Visiting this page alone doesn’t sign you up\./);
const tracked = new Set(["coupon_open", "coupon_submit", "coupon_confirmed",
  "email_signup_submit", "email_signup_accepted", "email_doi_requested", "email_confirmation_return"]);
const version = "spartan-forms-v3.2-2026-08-15";
const testId = "fixture-only-synthetic-1";
const testCode = "SN-00000000"; // Local fixture; never sent to a service.
const issuedBenefit = "50% off one prepared drink";
function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

function page({ query = "", preview = false, session = storage(), broken = "", legacy = false,
  clock = Date, serverDate = "", local = storage() } = {}) {
  const deadline = {}, terms = {}, offerValue = { textContent: "" };
  const events = [], ids = [], payloads = [], sentTags = [], responses = [];
  const invites = { panel:{hidden:true}, status:{}, manual:{select(){}},
    share:{addEventListener(type, handler) { this[type] = handler; }}, sent:[] };
  const meta = [], layer = [], result = {}, ticket = {}, offerLabel = {}, instruction = {};
  const fallback = { hidden: true, addEventListener(key, handler) { this[key] = handler; } };
  const updatesStatus = { focus() { this.focused = true; } };
  const updatesFields = { hidden: false, disabled: false }, updatesHelp = { hidden: true };
  const updatesRestart = { addEventListener(key, handler) { this[key] = handler; } };
  const couponMessage = {}, couponSignup = {}, couponEmailHelp = {};
  let generatedIds = 0;
  function record(sink, args) {
    if (broken === sink || broken === "all") throw new Error("Synthetic tag failure: " + sink);
    sentTags.push(args);
  }
  const button = { textContent: "Join VIP", getAttribute: () => null, closest: () => null,
    addEventListener(key, handler) { this[key] = handler; } };
  const quick = { textContent: "VIP invite", label: "Sign up for VIP", closest: () => true,
    getAttribute() { return this.label; }, setAttribute(_, text) { this.label = text; } };
  const listeners = {};
  function form(id) {
    const control = () => ({
      addEventListener(key, handler) { this[key] = handler; },
      focus() { this.focused = true; }
    });
    const fix = control(), keep = control();
    const panel = { hidden: true, querySelector(key) {
      return ({ "[data-email-fix]": fix, "[data-email-keep]": keep })[key];
    } };
    const address = {
      ...control(), value: "guest+vip@example.org",
      setCustomValidity(text) { this.error = text; },
      reportValidity() { this.reported = this.error; }
    };
    const fields = new Map([
      ["email", address],
      ["form_id", { value: id + (legacy ? "v1" : "v2") }],
      ["consent_language_version", { value: legacy ? "email-updates-v1-2026-07-31" : "email-updates-v2-2026-12-29" }]
    ]);
    return {
      address, panel, fix, keep,
      submitButton: { textContent: "Start", dataset: {} },
      reset() { this.resets = (this.resets || 0) + 1; },
      fields, setAttribute() {}, addEventListener(key, handler) { this['on' + key] = handler; },
      reportValidity() { return this.valid; },
      submit() { this.nativePosts = (this.nativePosts || 0) + 1; },
      querySelector(key) {
        if (key === "[data-email-check]") return panel;
        if (key === 'button[type="submit"]') return this.submitButton;
        if (key === "[data-native-submit]") return fallback;
        const name = key.match(/^input\[name="([^"]+)"\]$/)?.[1];
        if (!name) return null;
        if (!fields.has(name)) fields.set(name, { value: "" });
        return fields.get(name);
      }
    };
  }
  const coupon = form("first-visit-modal-"), updates = form("homepage-updates-");
  const vip = { checked: false, value: "yes", focus() {} };
  const email = coupon.address;
  coupon.fields.set("email_consent", vip);
  updates.fields.set("email_consent", { checked: true, value: "yes", focus() {} });
  fallback.closest = () => updates;
  const dialog = { open: false, addEventListener(type, handler) { this[type] = handler; },
    setAttribute() {}, showModal() { this.open = true; } };
  const document = {
    title: "Offline test",
    getElementById: id => ({ "coupon-form": coupon, "coupon-dialog": dialog, "coupon-email-consent": vip,
      "coupon-email": email, "updates-email": updates.address, "email-consent": updates.fields.get("email_consent"),
      "updates-form": updates, "updates-status": updatesStatus })[id] ?? null,
    querySelector: key => {
      if (key === "[data-vip-invite]") return invites.panel;
      if (key === "[data-invite-status]") return invites.status;
      if (key === "[data-invite-manual]") return invites.manual;
      if (key === "[data-invite-share]") return invites.share;
      if (key === ".vip-ticket") return ticket;
      if (key === "[data-offer-label]") return offerLabel;
      if (key === "[data-offer-value]") return offerValue;
      if (key === "[data-vip-deadline]") return deadline;
      if (key === "[data-vip-terms]") return terms;
      if (key === "[data-coupon-result-instruction]") return instruction;
      if (key === "[data-coupon-code]") return result;
      if (key === "[data-coupon-result-message]") return couponMessage;
      if (key === "[data-coupon-signup]") return couponSignup;
      if (key === "[data-coupon-email-help]") return couponEmailHelp;
      if (key === "[data-updates-fields]") return updatesFields;
      if (key === "[data-updates-help]") return updatesHelp;
      if (key === "[data-updates-restart]") return updatesRestart;
      if (key === "[data-updates-confirmation]") return { closest() {}, removeAttribute() {} };
      return null;
    },
    querySelectorAll: key => key === '[data-open-coupon], [data-track="first_visit_page_click"]' ? [button, quick]
      : key === "[data-open-coupon]" ? [button] : key === "[data-native-submit]" ? [fallback] : [],
    addEventListener() {},
    body: { classList: { add() {}, remove() {} } }
  };
  const window = {
    location: new URL(query, preview ? "https://offline.invalid/" : "https://spartandrink.com/"),
    addEventListener(key, fn) { listeners[key] = fn; }, crypto: { randomUUID: () => "fixture-only-synthetic-" + (++generatedIds),
      getRandomValues: arr => arr.fill(0xaa) },
    history: { replaceState(_, __, path) { window.location = new URL(path, window.location); } },
    setTimeout() {}, clearTimeout() {},
    dataLayer: { push(entry) {
      record("dataLayer", entry);
      layer.push(entry.event);
    } },
    gtag(...args) {
      record("gtag", args);
      if (tracked.has(args[1])) events.push(args[1]);
    },
    fbq(...args) {
      record("fbq", args);
      meta.push(args[1]);
    }
  };
  const env = { document, window, localStorage: local, sessionStorage: session, Date: clock,
    navigator: {share: async args => invites.sent.push(args)},
    URL, URLSearchParams, AbortController,
    FormData: class extends Map {
      constructor(form) { super([...form.fields].filter(([, field]) => field.checked !== false).map(([key, field]) => [key, field.value])); }
    },
    async fetch(url, request) {
      assert.equal(url, "/api/forms");
      const payload = JSON.parse(request.body);
      payloads.push(payload);
      const { submission_id } = payload;
      ids.push(submission_id);
      const result = responses.shift();
      if (!result) throw new Error("Simulated missing response");
      return { ok: true, headers: {get: key => key === "date" ? serverDate : null}, json: async () => ({
        ok: true, submission_id, handler_version: version,
        worker_form_contract_version: "spartan-worker-form-v1-2026-08-15",
        ...result
      }) };
    }
  };
  script.runInNewContext(env);
  return {
    open() { dialog.open = false; button.click(); },
    quick, button, listeners, dialog,
    deadline, terms, offerValue,
    coupon(result = {}, checked = !legacy || Boolean(result?.updates_result)) {
      vip.checked = checked;
      responses.push(result && { record_type: "coupon_claim", coupon_code: testCode, ...result });
      return coupon.onsubmit({ preventDefault() {} });
    },
    updates(status) {
      responses.push({ record_type: "email_signup", updates_result: status });
      return updates.onsubmit({ preventDefault() {} });
    },
    ids, payloads, session, meta, layer, result, updatesStatus, fallback, ticket, offerLabel, instruction, invites, sentTags,
    updatesFields, updatesHelp, updatesRestart, updatesForm: updates,
    couponMessage, couponSignup, couponEmailHelp, vip, email, couponForm: coupon,
    expect(...expected) {
      assert.deepEqual(events, expected);
      const payload = JSON.stringify(sentTags);
      assert(!payload.includes(testCode) && !payload.includes("fixture-only-synthetic-") && !payload.includes("@"),
        "Analytics must not receive the synthetic coupon or submission identifier");
    }
  };
}

{
  const local = storage();
  const p = page({local});
  assert.equal(p.button.textContent, "Join VIP");
  assert.equal(p.offerValue.textContent, "");
  local.setItem("spartanCouponClaimed", "true");
  local.setItem("spartanCouponCode", testCode);
  p.listeners.storage({key:"spartanCouponCode"});
  assert.equal(p.button.textContent, "Show saved coupon");
  assert.equal(p.quick.label, "My coupon");
  p.dialog.scrollTop = 550;
  p.open();
  assert.equal(p.dialog.scrollTop, 0);
  assert.equal(p.result.textContent, testCode);
  assert.equal(p.offerValue.textContent, issuedBenefit);
  p.dialog.close();
  assert.equal(p.offerValue.textContent, "", "Closing a saved coupon must clear its offer");
  p.open();
  assert.equal(p.offerValue.textContent, issuedBenefit);
  local.setItem("spartanCouponCode", "not a code");
  p.listeners.pageshow();
  assert.equal(p.button.textContent, "Check previous claim");
  p.open();
  assert.equal(p.ticket.hidden, true);
  assert.equal(p.offerValue.textContent, "");
  local.removeItem("spartanCouponClaimed");
  p.listeners.storage({key:null});
  assert.equal(p.quick.textContent, "VIP invite");
  assert.equal(p.quick.label, "Sign up for VIP");
  assert.equal(p.ids.length, 0);
}

for (const type of ["coupon", "updates"]) {
  const html = homepage.split('id="' + type + '-form"')[1].split("</form>")[0];
  assert.match(html, /data-email-check hidden>[\s\S]*type="button" data-email-fix[\s\S]*type="button" data-email-keep/);
  for (const bad of ["bad@localhost", "guest@a..com", "guest@.com", "guest@mail.123",
    "a..b@example.com", "a@b@c.com", ".a@b.com", "a.@b.com", "a@b-.org", "a@-b.org",
    "a@b_1.org", "a\nb@c.org", "a".repeat(65) + "@b.org", "a@" + "b".repeat(64) + ".org",
    "ab@" + ("d".repeat(62) + ".").repeat(3) + "e".repeat(63)]) {
    const p = page(), f = p[type + "Form"];
    f.valid = true;
    f.address.value = bad;
    f.fields.get("email_consent").checked = true;
    await f.onsubmit({ preventDefault() {} });
    p.fallback.closest = () => f;
    p.fallback.click();
    assert.match(f.address.reported, /Check your email/);
    assert.equal(f.address.error, "");
    assert.equal(f.nativePosts, undefined);
    assert.equal(p.payloads.length, 0);
    p.expect();
  }
  for (const choice of ["keep", "fix"]) {
    const p = page(), f = p[type + "Form"], consent = f.fields.get("email_consent");
    f.address.value = "O'Neil+VIP@Gmial.com";
    f.address.input();
    assert.equal(consent.checked, false);
    consent.checked = true;
    assert.equal(f.panel.hidden, false);
    assert.equal(f.fix.textContent, "Use @gmail.com");
    await f.onsubmit({ preventDefault() {} });
    assert.equal(f.fix.focused, true);
    f.valid = true;
    p.fallback.closest = () => f;
    p.fallback.click();
    assert.equal(f.nativePosts, undefined);
    p.expect();
    f[choice].click();
    assert.equal(consent.checked, choice === "keep");
    assert.equal(f.panel.hidden, true);
    assert.equal(p.payloads.length, 0);
    consent.checked = true;
    await f.onsubmit({ preventDefault() {} });
    assert.equal(p.payloads.length, 1);
    assert.equal(p.payloads[0].email, choice === "keep" ? "O'Neil+VIP@Gmial.com" : "O'Neil+VIP@gmail.com");
    f.address.input();
    assert.equal(consent.checked, false);
    assert.equal(f.panel.hidden, choice === "fix");
    p.expect(type === "coupon" ? "coupon_submit" : "email_signup_submit");
  }
  const busy = page(), target = busy[type + "Form"];
  target.fields.get("email_consent").checked = true;
  const inFlight = target.onsubmit({ preventDefault() {} });
  assert.equal(target.address.readOnly, true);
  await target.onsubmit({ preventDefault() {} });
  await inFlight;
  assert.equal(target.address.readOnly, false, "Unlock the address after a failed request");
  assert.equal(busy.payloads.length, 1);
}

const fresh = page({ query: "?claim=first-drink" });
assert.equal(fresh.offerValue.textContent, "", "An invitation link is not a confirmed coupon");
await fresh.coupon({ coupon_result: "success", updates_result: "requested" });
const own = "I" + "aa".repeat(16);
const friend = "I" + "bb".repeat(16);
const friendQuery = "?claim=first-drink&utm_source=spartan&utm_medium=friend&utm_campaign=vip";
assert.equal(fresh.payloads[0].utm_term, "spartanInvite." + own);
assert.equal(fresh.invites.panel.hidden, false);
await fresh.invites.share.click();
assert.equal(fresh.invites.sent[0].url, "https://spartandrink.com/rewards/#invite=" + own);
assert.match(fresh.invites.sent[0].text, /Spartan VIP/);
assert.doesNotMatch(JSON.stringify(fresh.invites.sent), /\$\s*\d|\d\s*%|half[- ]off|\b(?:free|TEA2OFF|BOGO)\b/i);
assert.ok(!JSON.stringify(fresh.invites.sent).includes(testCode));
for (const [ref, age, query, accepted] of [
  [friend, 0, friendQuery, true], [friend, 61000, friendQuery, false],
  [own, 0, friendQuery, false], [testCode, 0, friendQuery, false],
  [friend, 0, friendQuery + "&utm_medium=friend", false], [friend, 0, "", false]
]) {
  const session = storage();
  session.setItem("spartanFriendClick", JSON.stringify({ref, at:Date.now()-age}));
  const p = page({query,session});
  assert.equal(session.getItem("spartanFriendClick"),null);
  await p.coupon(null);
  assert.equal(p.invites.panel.hidden,true);
  const again = page({query,session});
  await again.coupon({coupon_result:"success"});
  const expected = "spartanInvite." + own + (accepted ? "." + friend : "");
  assert.equal(p.payloads[0].utm_term,expected);
  assert.equal(again.payloads[0].utm_term,expected);
  assert.equal(again.payloads[0].submission_id,p.payloads[0].submission_id);
  assert.doesNotMatch(JSON.stringify(again.sentTags), /spartanInvite|I[ab]{32}/);
  await again.updates("requested");
  assert.equal(again.payloads[1].utm_term,"");
}
const tagged = page({ query:"?utm_term=store-special" });
await tagged.coupon({coupon_result:"success"});
assert.equal(tagged.payloads[0].utm_term,"store-special");
assert.equal(tagged.invites.panel.hidden,true);
for (const first of ["", "?utm_term=store-special"]) {
  const initial=page({query:first});
  await initial.coupon(null);
  const resumed=page({query:first ? "" : "?utm_term=other",session:initial.session});
  await resumed.coupon({coupon_result:"success"});
  assert.equal(initial.payloads[0].utm_term,resumed.payloads[0].utm_term);
  assert.equal(resumed.invites.panel.hidden,Boolean(first));
}
const altered=page({query:"?utm_term=spartanInvite."+friend+"&utm_source="+own+"#invite="+friend});
await altered.updates("requested");
assert.equal(altered.payloads[0].utm_term,"");
assert.equal(altered.payloads[0].utm_source,"");
assert.doesNotMatch(JSON.stringify(altered.sentTags),/spartanInvite|I[ab]{32}/);
const reused = page();
await reused.coupon({coupon_result:"duplicate"});
assert.equal(reused.invites.panel.hidden,true);
assert.equal(fresh.ticket.hidden, false);
assert.match(fresh.instruction.textContent, /original date/);
assert.match(fresh.deadline.textContent, /Check original date with staff/);
assert.doesNotMatch(fresh.terms.textContent, /\d+ days/);
assert.equal(fresh.couponMessage.textContent, "You’re signed up for Spartan VIP updates.");
assert.equal(fresh.payloads[0].form_id, "first-visit-modal-v2");
assert.equal(fresh.payloads[0].email_consent, "yes");
assert.equal("consent_language_version" in fresh.payloads[0], false);
assert.equal(fresh.couponSignup.hidden, true);
assert.equal(fresh.couponEmailHelp.hidden, false);
fresh.open(); // Saved coupon is shown on reopen, not another claim.
assert.equal(fresh.couponMessage.hidden, true);
assert.equal(fresh.couponSignup.hidden, false);
assert.equal(fresh.couponEmailHelp.hidden, true);
fresh.expect("coupon_open", "coupon_submit", "coupon_confirmed", "email_signup_accepted", "coupon_open");
assert.deepEqual(fresh.ids, [testId]);

// First confirmation only: the UI deadline never authorizes a sale or extends
// an earlier coupon. Use exact elapsed time even when Central time changes.
for (const [code, issued, days, expected] of [
  [testCode, "2026-12-29T23:44:01Z", 30, /Jan 28, 2027.*5:44/],
  ["100000", "2027-01-01T05:59:59Z", 30, /Jan 30, 2027.*11:59/],
  ["100000", "2027-01-01T06:00:00Z", 10, /Jan 11, 2027.*12:00/],
  ["999999", "2027-03-10T16:00:00Z", 10, /Mar 20, 2027.*11:00/],
  ["999999", "2027-11-01T15:00:00Z", 10, /Nov 11, 2027.*9:00/]
]) {
  const original = Date.parse(issued);
  let now = original;
  class Clock extends Date { static now() { return now; } }
  const local = storage(), options = {clock: Clock, serverDate: new Date(original).toUTCString()};
  const first = page({...options, local});
  await first.coupon({coupon_result:"success",coupon_code:code,updates_result:"requested"});
  assert.equal(first.result.textContent, code);
  const label = code === testCode ? "Original VIP offer" : "New VIP Join";
  assert.equal(first.offerLabel.textContent, label);
  assert.equal(first.offerValue.textContent, issuedBenefit);
  assert.ok(!JSON.stringify(first.sentTags).includes(code));
  assert.equal(first.quick.textContent, "My coupon");
  assert.match(first.deadline.textContent, expected);
  assert.equal(first.terms.textContent, "Estimated from signup · " + days + " days");
  const cutoff = first.deadline.textContent;
  now += days * 86400000 - 1;
  first.open();
  assert.equal(first.ticket.hidden,false);
  assert.equal(first.deadline.textContent, cutoff);
  const saved = page({clock: Clock, local});
  saved.open();
  assert.equal(saved.result.textContent, code);
  assert.equal(saved.offerLabel.textContent, label);
  assert.equal(saved.offerValue.textContent, issuedBenefit);
  assert.equal(saved.deadline.textContent, cutoff);
  assert.equal(saved.terms.textContent, first.terms.textContent);
  now++;
  saved.listeners.pageshow();
  assert.equal(saved.ticket.hidden, true);
  assert.equal(saved.offerLabel.textContent, "");
  assert.equal(saved.offerValue.textContent, "");
  assert.equal(saved.deadline.textContent, "");
  for (const elapsed of [days,60]) {
    now = original + elapsed * 86400000;
    const reopened = page({clock: Clock, local});
    assert.equal(reopened.button.textContent, "View expired offer");
    reopened.open();
    assert.equal(reopened.ticket.hidden,true);
    assert.equal(reopened.offerValue.textContent, "");
    assert.equal(reopened.result.textContent,"");
    assert.match(reopened.instruction.textContent,/won’t renew/);
    assert.equal(reopened.ids.length,0);
  }
  now = original;
  for (const stamp of [null, "invalid", {code, issued:original + 3600000},
    {code:"SN-11111111", issued:original}, {code, issued:Date.parse("2026-12-29T23:44:00Z")}]) {
    const history = storage();
    history.setItem("spartanCouponClaimed","true");
    history.setItem("spartanCouponCode",code);
    if (stamp) history.setItem("spartanWelcomeTime",typeof stamp === "string" ? stamp : JSON.stringify(stamp));
    const historical = page({clock: Clock, local: history});
    historical.open();
    assert.equal(historical.deadline.textContent, "Check original date with staff");
    assert.match(historical.terms.textContent, /original terms/);
  }
  const prior = page(options);
  await prior.coupon({coupon_result:"duplicate",coupon_code:code});
  assert.equal(prior.result.textContent, code);
  assert.equal(prior.offerLabel.textContent, label);
  assert.equal(prior.offerValue.textContent, issuedBenefit);
  assert.match(prior.deadline.textContent,/original date/);
  const retrying = page(options);
  await retrying.coupon(null);
  await retrying.coupon({coupon_result:"success",coupon_code:code});
  assert.match(retrying.deadline.textContent,/original date/);
}
const existing = page();
existing.open();
await existing.coupon({ coupon_result: "duplicate", updates_result: "requested" });
existing.expect("coupon_open", "coupon_submit", "email_signup_accepted");
assert.equal(existing.ticket.hidden, false);
assert.match(existing.instruction.textContent, /original claim/);
for (const coupon_code of ["FIRST-VISIT", "", null, "SN-0000000Z", "SN-0000!0000", testCode + "x",
  123456, "012345", "99999", "1000000", "１２３４５６", "12345B", " 123456", "123456 ", "SN-123456"]) {
  const old = page();
  await old.coupon({ coupon_result: "duplicate", coupon_code, updates_result: "requested" });
  old.expect("coupon_submit", "email_signup_accepted");
  for (const reopen of [false, true]) {
    if (reopen) old.open();
    assert.equal(old.ticket.hidden, true);
    assert.equal(old.offerValue.textContent, "");
    assert.equal(old.result.textContent, "");
    assert.equal(old.deadline.textContent, "");
    assert.match(old.instruction.textContent, /original terms and prior use/);
  }
}

const couponOnly = page();
couponOnly.vip.checked = true;
couponOnly.email.input();
assert.equal(couponOnly.vip.checked, false, "Changing the address clears the permission choice");
couponOnly.vip.checked = true;
couponOnly.open();
assert.equal(couponOnly.vip.checked, false, "Reopening the claim never preselects VIP");
await couponOnly.coupon({ coupon_result: "success" }, false);
assert.equal(couponOnly.payloads.length, 0, "No claim or enrollment without affirmative VIP consent");
couponOnly.expect("coupon_open");
const backupClaim = page();
await backupClaim.coupon(null, true);
backupClaim.fallback.closest = () => backupClaim.couponForm;
backupClaim.couponForm.valid = true;
backupClaim.email.input();
backupClaim.fallback.click();
assert.equal(backupClaim.couponForm.nativePosts, undefined, "Changing email blocks the backup submission too");
backupClaim.vip.checked = true;
backupClaim.fallback.click();
assert.equal(backupClaim.couponForm.nativePosts, 1);
const legacyClaim = page({ legacy: true });
await legacyClaim.coupon({ coupon_result: "success" }, false);
assert.equal("email_consent" in legacyClaim.payloads[0], false);
assert.equal(legacyClaim.couponMessage.hidden, true);
assert.equal(legacyClaim.couponSignup.hidden, false);
legacyClaim.expect("coupon_submit", "coupon_confirmed");

const retry = page();
retry.open();
await retry.coupon(null); // Unknown whether the server saved the row.
await retry.coupon({ coupon_result: "duplicate" });
assert.equal(retry.couponMessage.hidden, true);
assert.equal(retry.couponEmailHelp.hidden, true);
assert.deepEqual(retry.ids, [testId, testId]);
retry.expect("coupon_open", "coupon_submit", "coupon_submit");

for (const result of [null, { filtered: true }, { coupon_result: "success", submission_id: "wrong-fixture" }]) {
  const p = page();
  await p.coupon(result);
  p.expect("coupon_submit");
  assert.equal(p.offerValue.textContent, "");
  assert.equal(p.ids.length, 1);
}

const fallback = page();
await fallback.coupon(null);
const query = "?coupon=success&handler_version=" + version + "&submission_id=" + testId + "&code=" + testCode;
page({ query, session: fallback.session }).expect("coupon_confirmed");
page({ query, session: fallback.session }).expect(); // replay after pending match consumed
page({ query }).expect(); // no pending submission
const numericFallback = page();
await numericFallback.coupon(null);
const returnedCoupon = page({query: query.replace(testCode, "482715"), session: numericFallback.session});
returnedCoupon.expect("coupon_confirmed");
assert.equal(returnedCoupon.result.textContent, "482715");
assert.equal(returnedCoupon.offerValue.textContent, issuedBenefit);
assert.match(returnedCoupon.deadline.textContent, /original date/);
assert.ok(!JSON.stringify(returnedCoupon.sentTags).includes("482715"));
for (const suffix of ["FIRST-VISIT", testCode + "&code=" + testCode, "SN-0000%200000"]) {
  const pending = page();
  await pending.coupon(null);
  const review = page({ query: query.replace(testCode, suffix), session: pending.session });
  review.expect();
  assert.equal(review.ticket.hidden, true);
  assert.equal(review.offerValue.textContent, "");
  assert.equal(review.result.textContent, "");
}
for (const [status, guidance] of [
  ["pending", /signup is still pending/],
  ["blocked", /preferences haven’t changed.*Ask the Spartan team/],
  ["duplicate", /already have a request/],
  ["requested", /Thanks for signing up for Spartan VIP updates/]
]) {
  const u = page();
  await u.updates(status);
  assert.match(u.updatesStatus.textContent, guidance);
  assert.doesNotMatch(u.updatesStatus.textContent, /confirmation|inbox/i);
  assert.equal(u.payloads[0].form_id, "homepage-updates-v2");
  assert.equal(u.payloads[0].email_consent, "yes");
  assert.equal(u.updatesStatus.focused, true);
  assert.equal(u.updatesFields.disabled, true);
  assert.equal(u.updatesFields.hidden, true);
  assert.equal(u.updatesHelp.hidden, false);
  assert.equal(u.updatesForm.submitButton.textContent, "Start");
  assert.equal(u.fallback.hidden, true);
  assert.equal(u.session.getItem("spartanPendingUpdatesSubmission"), null);
  u.expect("email_signup_submit", ...(status === "requested" ? ["email_signup_accepted"] : []));
  u.updatesRestart.click();
  assert.equal(u.updatesForm.resets, 1);
  assert.equal(u.updatesForm.fields.get("submission_id").value, "");
  assert.equal(u.updatesFields.disabled, false);
  assert.equal(u.updatesFields.hidden, false);
  assert.equal(u.updatesHelp.hidden, true);
  assert.equal(u.updatesStatus.textContent, "");
  assert.deepEqual(u.ids, [testId], "Restart must not send another request");
  await u.updates("requested");
  assert.equal(u.ids.length, 2);
  assert.notEqual(u.ids[1], testId);

  const claim = page();
  await claim.coupon({ coupon_result: "success", updates_result: status });
  assert.equal(claim.result.textContent, testCode);
  assert.match(claim.couponMessage.textContent, status === "requested" ? /signed up for Spartan VIP updates/ : guidance);
  assert.equal(claim.couponSignup.hidden, true);
}
const unknown = page();
await unknown.updates("unrecognized");
assert.equal(unknown.updatesFields.hidden, false);
assert.equal(unknown.fallback.hidden, false);
assert.match(unknown.updatesStatus.textContent, /couldn’t verify/);
unknown.updatesForm.valid = false;
unknown.fallback.click();
assert.equal(unknown.updatesForm.nativePosts, undefined, "Native fallback must recheck the required fields and consent");
unknown.updatesForm.valid = true;
unknown.fallback.click();
assert.equal(unknown.updatesForm.nativePosts, 1);
assert.equal(unknown.updatesForm.fields.get("submission_id").value, testId);
const nativePending = page({ query: "?updates=pending&handler_version=" + version + "&submission_id=" + testId, session: unknown.session });
assert.match(nativePending.updatesStatus.textContent, /signup is still pending/);
assert.equal(nativePending.session.getItem("spartanPendingUpdatesSubmission"), null);
assert.equal(nativePending.ids.length, 0);
page({ query: "?updates=confirmed" }).expect("email_confirmation_return");

// A cached form or a pre-release fallback session must never imply that
// a two-step confirmation request already subscribed someone.
const oldPage = page({ legacy: true });
await oldPage.updates("requested");
oldPage.expect("email_signup_submit", "email_doi_requested");
assert.match(oldPage.updatesStatus.textContent, /confirmation link/);
const legacyNative = storage();
const pendingKey = "spartanPendingUpdatesSubmission";
const nativeReturn = "?updates=requested&handler_version=" + version + "&submission_id=" + testId;
legacyNative.setItem(pendingKey, JSON.stringify({ id: testId, createdAt: Date.now() }));
const legacyReturn = page({ query: nativeReturn, session: legacyNative });
legacyReturn.expect("email_doi_requested");
assert.match(legacyReturn.updatesStatus.textContent, /confirmation link/);
const interruptedLegacy = storage();
interruptedLegacy.setItem(pendingKey, JSON.stringify({ id: "old-pending-example", createdAt: Date.now() }));
const newPage = page({ session: interruptedLegacy });
await newPage.updates("unrecognized");
assert.deepEqual(newPage.ids, [testId], "A v2 submission must not reuse a v1 ID");
newPage.updatesForm.valid = true;
newPage.fallback.click();
assert.equal(newPage.updatesForm.fields.get("submission_id").value, testId);
const oneStepReturn = page({ query: nativeReturn, session: newPage.session });
oneStepReturn.expect("email_signup_accepted");
assert.match(oneStepReturn.updatesStatus.textContent, /Thanks for signing up/);
page({ query: nativeReturn, session: newPage.session }).expect();
const nativeClaim = page();
await nativeClaim.coupon(null, true);
const nativeCoupon = page({ query: query + "&updates=requested", session: nativeClaim.session });
assert.equal(nativeCoupon.couponMessage.textContent, "You’re signed up for Spartan VIP updates.");
nativeCoupon.expect("coupon_confirmed", "email_signup_accepted");
const preview = page({ preview: true });
await preview.coupon({ coupon_result: "success" });
preview.expect();
assert.equal(preview.ids.length, 0);

// Faults at any individual analytics destination, including PageView and Lead,
// must not strand a form, misreport a confirmed result, or block the other tags.
for (const broken of ["dataLayer", "gtag", "fbq", "all"]) {
  const p = page({ broken, query: "?claim=first-drink" });
  await p.coupon({ coupon_result: "success", updates_result: "requested" });
  assert.deepEqual(p.ids, [testId]);
  assert.equal(p.result.textContent, testCode);
  assert.equal(p.fallback.hidden, true, "A saved coupon must not offer an unconfirmed retry");
  const sequence = ["coupon_open", "coupon_submit", "coupon_confirmed", "email_signup_accepted"];
  p.expect(...(broken === "gtag" || broken === "all" ? [] : sequence));
  assert.deepEqual(p.layer, broken === "dataLayer" || broken === "all" ? [] : sequence);
  assert.deepEqual(p.meta, broken === "fbq" || broken === "all" ? [] :
    ["PageView", "coupon_open", "coupon_submit", "Lead", "coupon_confirmed", "email_signup_accepted"]);

  const signup = page({ broken });
  await signup.updates("requested");
  assert.deepEqual(signup.ids, [testId]);
  assert.match(signup.updatesStatus.textContent, /Thanks for signing up/);
  assert.equal(signup.fallback.hidden, true);
  const native = page({ broken });
  await native.coupon(null);
  assert.equal(native.fallback.hidden, false, "An actual transport error must still offer a retry");
  const returned = page({ broken, query, session: native.session });
  assert.equal(returned.result.textContent, testCode);
}
console.log("Coupon, one-step signup, legacy DOI and analytics failure-isolation tests passed.");
