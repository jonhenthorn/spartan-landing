// Local-only event contract: run with Node 22+. All requests, tags, storage,
// and form controls are synthetic. Neither a browser nor a real post is used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const script = new vm.Script(await readFile(new URL("../assets/site.js", import.meta.url), "utf8"));
const tracked = new Set(["coupon_open", "coupon_submit", "coupon_confirmed",
  "email_signup_submit", "email_doi_requested", "email_confirmation_return"]);
const version = "spartan-forms-v3.2-2026-08-15";
const testId = "fixture-only-synthetic-1";
const testCode = "NO-VALUE-TEST";
function storage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

function page({ query = "", preview = false, session = storage(), broken = "" } = {}) {
  const events = [], ids = [], sentTags = [], responses = [];
  const meta = [], layer = [], result = {}, updatesStatus = {}, fallback = { hidden: true };
  let generatedIds = 0;
  function record(sink, args) {
    if (broken === sink || broken === "all") throw new Error("Synthetic tag failure: " + sink);
    sentTags.push(args);
  }
  const button = { addEventListener(key, handler) { this[key] = handler; } };
  function form() {
    const fields = new Map();
    return {
      fields, setAttribute() {}, addEventListener(key, handler) { this[key] = handler; },
      querySelector(key) {
        if (key === "[data-native-submit]") return fallback;
        const name = key.match(/^input\[name="([^"]+)"\]$/)?.[1];
        if (!name) return null;
        if (!fields.has(name)) fields.set(name, { value: "" });
        return fields.get(name);
      }
    };
  }
  const coupon = form(), updates = form();
  const dialog = { open: false, addEventListener() {}, setAttribute() {}, showModal() { this.open = true; } };
  const document = {
    title: "Offline test",
    getElementById: id => ({ "coupon-form": coupon, "coupon-dialog": dialog, "updates-form": updates, "updates-status": updatesStatus })[id] ?? null,
    querySelector: key => {
      if (key === "[data-coupon-code]") return result;
      if (key === "[data-updates-confirmation]") return { closest() {}, removeAttribute() {} };
      return null;
    },
    querySelectorAll: key => key === "[data-open-coupon]" ? [button] : [],
    addEventListener() {},
    body: { classList: { add() {}, remove() {} } }
  };
  const window = {
    location: new URL(query, preview ? "https://offline.invalid/" : "https://spartandrink.com/"),
    addEventListener() {}, crypto: { randomUUID: () => "fixture-only-synthetic-" + (++generatedIds) },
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
  const env = { document, window, localStorage: storage(), sessionStorage: session,
    URL, URLSearchParams, AbortController,
    FormData: class extends Map {
      constructor(form) { super([...form.fields].map(([key, field]) => [key, field.value])); }
    },
    async fetch(url, request) {
      assert.equal(url, "/api/forms");
      const { submission_id } = JSON.parse(request.body);
      ids.push(submission_id);
      const result = responses.shift();
      if (!result) throw new Error("Simulated missing response");
      return { ok: true, json: async () => ({
        ok: true, submission_id, handler_version: version,
        worker_form_contract_version: "spartan-worker-form-v1-2026-08-15",
        ...result
      }) };
    }
  };
  script.runInNewContext(env);
  return {
    open() { dialog.open = false; button.click(); },
    coupon(result = {}) {
      responses.push(result && { record_type: "coupon_claim", coupon_code: testCode, ...result });
      return coupon.submit({ preventDefault() {} });
    },
    updates(status) {
      responses.push({ record_type: "email_signup", updates_result: status });
      return updates.submit({ preventDefault() {} });
    },
    ids, session, meta, layer, result, updatesStatus, fallback,
    expect(...expected) {
      assert.deepEqual(events, expected);
      const payload = JSON.stringify(sentTags);
      assert(!payload.includes(testCode) && !payload.includes("fixture-only-synthetic-"),
        "Analytics must not receive the synthetic coupon or submission identifier");
    }
  };
}

const fresh = page({ query: "?claim=first-drink" });
await fresh.coupon({ coupon_result: "success", updates_result: "requested" });
fresh.open(); // Saved coupon is shown on reopen, not another claim.
fresh.expect("coupon_open", "coupon_submit", "coupon_confirmed", "email_doi_requested", "coupon_open");
assert.deepEqual(fresh.ids, [testId]);

const existing = page();
existing.open();
await existing.coupon({ coupon_result: "duplicate", updates_result: "requested" });
existing.expect("coupon_open", "coupon_submit", "email_doi_requested");

const retry = page();
retry.open();
await retry.coupon(null); // Unknown whether the server saved the row.
await retry.coupon({ coupon_result: "duplicate" });
assert.deepEqual(retry.ids, [testId, testId]);
retry.expect("coupon_open", "coupon_submit", "coupon_submit");

for (const result of [null, { filtered: true }, { coupon_result: "success", submission_id: "wrong-fixture" }]) {
  const p = page();
  await p.coupon(result);
  p.expect("coupon_submit");
  assert.equal(p.ids.length, 1);
}

const fallback = page();
await fallback.coupon(null);
const query = "?coupon=success&handler_version=" + version + "&submission_id=" + testId + "&code=" + testCode;
page({ query, session: fallback.session }).expect("coupon_confirmed");
page({ query, session: fallback.session }).expect(); // replay after pending match consumed
page({ query }).expect(); // no pending submission
for (const status of ["pending", "blocked", "duplicate", "requested"]) {
  const u = page();
  await u.updates(status);
  u.expect("email_signup_submit", ...(status === "requested" ? ["email_doi_requested"] : []));
}
page({ query: "?updates=confirmed" }).expect("email_confirmation_return");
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
  const sequence = ["coupon_open", "coupon_submit", "coupon_confirmed", "email_doi_requested"];
  p.expect(...(broken === "gtag" || broken === "all" ? [] : sequence));
  assert.deepEqual(p.layer, broken === "dataLayer" || broken === "all" ? [] : sequence);
  assert.deepEqual(p.meta, broken === "fbq" || broken === "all" ? [] :
    ["PageView", "coupon_open", "coupon_submit", "Lead", "coupon_confirmed", "email_doi_requested"]);

  const signup = page({ broken });
  await signup.updates("requested");
  assert.deepEqual(signup.ids, [testId]);
  assert.match(signup.updatesStatus.textContent, /Check your inbox/);
  assert.equal(signup.fallback.hidden, true);
  const native = page({ broken });
  await native.coupon(null);
  assert.equal(native.fallback.hidden, false, "An actual transport error must still offer a retry");
  const returned = page({ broken, query, session: native.session });
  assert.equal(returned.result.textContent, testCode);
}
console.log("Coupon/DOI event and analytics failure-isolation tests passed.");
