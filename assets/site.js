(() => {
  "use strict";

  const navToggle = document.querySelector("[data-nav-toggle]");
  const nav = document.querySelector("[data-nav]");
  const couponDialog = document.getElementById("coupon-dialog");
  const couponFormStep = document.querySelector("[data-coupon-form-step]");
  const couponResult = document.querySelector("[data-coupon-result]");
  const couponCode = document.querySelector("[data-coupon-code]");
  const couponTicket = document.querySelector(".vip-ticket");
  const offerLabel = document.querySelector("[data-offer-label]");
  const offerValue = document.querySelector("[data-offer-value]");
  const deadlineLabel = document.querySelector("[data-vip-deadline]");
  const couponTerms = document.querySelector("[data-vip-terms]");
  const invitePanel = document.querySelector("[data-vip-invite]");
  const inviteButton = document.querySelector("[data-invite-share]");
  const inviteStatus = document.querySelector("[data-invite-status]");
  const inviteManual = document.querySelector("[data-invite-manual]");
  const couponResultEyebrow = document.querySelector("[data-coupon-result-eyebrow]");
  const couponResultTitle = document.querySelector("[data-coupon-result-title]");
  const couponStateNotice = document.querySelector("[data-coupon-state-notice]");
  const couponResultInstruction = document.querySelector("[data-coupon-result-instruction]");
  const couponResultMessage = document.querySelector("[data-coupon-result-message]");
  const couponSignup = document.querySelector("[data-coupon-signup]");
  const couponEmailHelp = document.querySelector("[data-coupon-email-help]");
  const couponDiscoveryForm = document.querySelector("[data-coupon-discovery]");
  const couponDiscoveryStatus = document.querySelector("[data-discovery-status]");
  const couponDiscoverySkip = document.querySelector("[data-discovery-skip]");
  const squareOffer = document.querySelector("[data-square-offer]");
  const squareOfferForm = document.querySelector("[data-square-offer-form]");
  const squareOfferConsent = squareOfferForm?.querySelector('input[name="square_profile_consent"]');
  const squareOfferChallenge = document.querySelector("[data-square-offer-challenge]");
  const squareOfferStatus = document.querySelector("[data-square-offer-status]");
  const squareOfferPass = document.querySelector("[data-square-offer-pass]");
  const couponResultNextAction = document.querySelector(".coupon-next-actions a");
  const couponForm = document.getElementById("coupon-form");
  const couponOptIn = document.getElementById("coupon-email-consent");
  const clearCouponOptIn = () => {
    if (couponOptIn) couponOptIn.checked = false;
  };
  const updatesForm = document.getElementById("updates-form");
  const updatesStatus = document.getElementById("updates-status");
  const updatesFields = document.querySelector("[data-updates-fields]");
  const updatesHelp = document.querySelector("[data-updates-help]");
  const updatesRestart = document.querySelector("[data-updates-restart]");
  const updatesConfirmation = document.querySelector("[data-updates-confirmation]");
  const updatesConfirmationTitle = document.querySelector("[data-updates-confirmation-title]");
  const updatesGrid = updatesConfirmation?.closest(".updates-grid");
  const year = document.getElementById("current-year");
  const productionHosts = ["spartandrink.com", "www.spartandrink.com"];
  const isPreviewMode = !productionHosts.includes(window.location.hostname);
  const expectedHandlerVersion = "spartan-forms-v3.2-2026-08-15";
  const expectedWorkerContractVersion = "spartan-worker-form-v1-2026-08-15";
  const acceptedNativeHandlerVersions = new Set([
    "spartan-forms-v3.1-2026-08-10",
    expectedHandlerVersion
  ]);
  const confirmationEndpoint = "/api/forms";
  const discoveryEndpoint = "/api/forms/discovery";
  const discoveryContractVersion = "spartan-discovery-v1-2026-08-16";
  const squareOfferConfigEndpoint = "/api/square/config";
  const squareOfferEndpoint = "/api/square/offer";
  const squareOfferContractVersion = "spartan-square-offer-v1-2026-08-17";
  const confirmationTimeoutMs = 30000;
  const squareOfferTimeoutMs = 45000;
  const pendingSubmissionMaxAge = 30 * 60 * 1000;
  const pendingKeys = {
    coupon: "spartanPendingCouponSubmission",
    updates: "spartanPendingUpdatesSubmission"
  };
  const resultParameterNames = [
    "coupon",
    "code",
    "updates",
    "submission_id",
    "handler_version",
    "filtered"
  ];
  const campaignParameterNames = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "utm_id",
    "utm_source_platform",
    "gclid",
    "dclid",
    "gbraid",
    "wbraid",
    "gad_source",
    "gad_campaignid",
    "fbclid",
    "msclkid"
  ];
  const clickIdentifierParameterNames = new Set([
    "gclid",
    "dclid",
    "gbraid",
    "wbraid",
    "gad_source",
    "gad_campaignid",
    "fbclid",
    "msclkid"
  ]);
  const formPayloadFieldNames = [
    "record_type",
    "submission_id",
    "form_id",
    "source_page",
    "referrer",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "company",
    "name",
    "phone",
    "email",
    "email_consent"
  ];
  const metaBlockedEvents = new Set([
    "discovery_source_saved",
    "square_offer_ready",
    "square_offer_fallback",
    "square_offer_pass_opened",
    "home_products_view",
    "home_delivery_click",
    "member_savings_click",
    "home_shipping_page_click",
    "product_interest_click"
  ]);
  const discoverySources = new Set([
    "google_search",
    "google_maps",
    "facebook",
    "instagram",
    "tiktok",
    "other_social_media",
    "friend_family",
    "drive_by_nearby",
    "community_event_local_group",
    "other"
  ]);
  let activeDiscoverySubmissionId = "";
  let activeSquareOfferSubmissionId = "";
  let activeSquareOfferCouponCode = "";
  let squareOfferTurnstileToken = "";
  let squareOfferTurnstileWidgetId = null;
  let squareOfferConfigPromise = null;
  let squareOfferConfigSubmissionId = "";
  let squareOfferGeneration = 0;

  const sanitizeCampaignValue = (name, value) => {
    const candidate = String(value || "").trim().slice(0, 180);
    if (!candidate || candidate.includes("@") || /spartanInvite|I[0-9a-f]{32}/i.test(candidate)) return "";
    if (!clickIdentifierParameterNames.has(name) && (candidate.match(/\d/g) || []).length >= 10) return "";
    return /^[a-zA-Z0-9._~-]+$/.test(candidate) ? candidate : "";
  };

  const analyticsPageLocation = () => {
    const current = new URL(window.location.href);
    const safe = new URL(`${current.origin}${current.pathname}`);
    campaignParameterNames.forEach((name) => {
      const value = sanitizeCampaignValue(name, current.searchParams.get(name));
      if (value) safe.searchParams.set(name, value);
    });
    if (/^#[a-z][a-z0-9-]{0,39}$/i.test(current.hash) && !/I[0-9a-f]{32}/i.test(current.hash)) safe.hash = current.hash;
    return safe.toString();
  };

  const attributionReferrer = () => {
    try {
      const referrer = new URL(document.referrer);
      if (!/^https?:$/.test(referrer.protocol)) return "";
      return `${referrer.origin}${referrer.pathname}`.slice(0, 500);
    } catch (error) {
      return "";
    }
  };

  const tryAnalytics = (send) => {
    try {
      send();
    } catch {
      // Optional tags must never block a form or turn a saved result into a retry.
    }
  };

  const track = (eventName, details = {}) => {
    tryAnalytics(() => {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: eventName, ...details });
    });
    tryAnalytics(() => {
      if (typeof window.gtag === "function") {
        window.gtag("event", eventName, details);
      }
    });
    tryAnalytics(() => {
      if (typeof window.fbq === "function" && !metaBlockedEvents.has(eventName)) {
        window.fbq("trackCustom", eventName, details);
      }
    });
  };

  const setNavOpen = (open) => {
    if (!navToggle || !nav) return;
    navToggle.setAttribute("aria-expanded", String(open));
    navToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    nav.dataset.open = String(open);
  };

  navToggle?.addEventListener("click", () => {
    setNavOpen(navToggle.getAttribute("aria-expanded") !== "true");
  });

  nav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setNavOpen(false));
  });

  document.addEventListener("click", (event) => {
    if (!nav || !navToggle || nav.dataset.open !== "true") return;
    if (!nav.contains(event.target) && !navToggle.contains(event.target)) {
      setNavOpen(false);
    }
  });

  const couponResultContent = {
    review: {
      eyebrow: "Original offer",
      title: "Ask us to check your claim.",
      notice: "No new coupon was created.",
      instruction: "We couldn’t find an individual code. Bring your original offer to the counter before you pay. We’ll check its original terms and prior use."
    },
    success: {
      eyebrow: "Claim confirmed",
      title: "Your coupon is ready.",
      notice: "",
      instruction: "Show staff this coupon before you pay. Valid for 30 days from signup. Staff will verify your claim."
    },
    duplicate: {
      eyebrow: "Existing claim found",
      title: "You already claimed this offer.",
      notice: "No new coupon was created.",
      instruction: "Show staff your original claim before you pay. They’ll check its date and whether it’s been used. Reopening it doesn’t extend the offer."
    },
    expired: {
      eyebrow: "Spartan VIP",
      title: "Your welcome coupon has expired.",
      notice: "The 30-day window has ended.",
      instruction: "You’re still a VIP. Reopening the coupon or signing up again won’t renew it. If the date looks wrong, ask us to check the original signup."
    },
    remembered: {
      eyebrow: "Saved VIP coupon",
      title: "Show before paying.",
      notice: "This is your original saved claim—not a new coupon.",
      instruction: "One per person. Valid only if you haven’t used it."
    }
  };

  const resetDiscoveryPrompt = () => {
    activeDiscoverySubmissionId = "";
    if (!couponDiscoveryForm) return;
    couponDiscoveryForm.reset();
    couponDiscoveryForm.hidden = true;
    couponDiscoveryForm.removeAttribute("aria-busy");
    delete couponDiscoveryForm.dataset.complete;
    couponDiscoveryForm.querySelectorAll("input, button").forEach((control) => {
      control.disabled = false;
    });
    if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "";
  };

  const setSquareOfferButtonState = () => {
    const button = squareOfferForm?.querySelector('button[type="submit"]');
    if (!button) return;
    button.disabled = !(squareOfferConsent?.checked && squareOfferTurnstileToken);
  };

  const resetSquareOffer = () => {
    squareOfferGeneration += 1;
    activeSquareOfferSubmissionId = "";
    activeSquareOfferCouponCode = "";
    squareOfferTurnstileToken = "";
    squareOffer?.setAttribute("hidden", "");
    squareOfferForm?.removeAttribute("aria-busy");
    squareOfferForm?.removeAttribute("hidden");
    if (squareOfferConsent) squareOfferConsent.checked = false;
    if (squareOfferStatus) squareOfferStatus.textContent = "";
    if (squareOfferPass) squareOfferPass.hidden = true;
    if (squareOfferTurnstileWidgetId !== null && window.turnstile?.reset) {
      window.turnstile.reset(squareOfferTurnstileWidgetId);
    }
    setSquareOfferButtonState();
  };

  const loadTurnstile = () => {
    if (window.turnstile?.render) return Promise.resolve(window.turnstile);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-spartan-turnstile]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.turnstile), { once: true });
        existing.addEventListener("error", reject, { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.spartanTurnstile = "true";
      script.addEventListener("load", () => resolve(window.turnstile), { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.appendChild(script);
    });
  };

  const loadSquareOfferConfig = (submissionId) => {
    if (squareOfferConfigPromise && squareOfferConfigSubmissionId === submissionId) {
      return squareOfferConfigPromise;
    }
    squareOfferConfigSubmissionId = submissionId;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), squareOfferTimeoutMs);
    squareOfferConfigPromise = fetch(squareOfferConfigEndpoint, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "X-Spartan-Submission-Id": submissionId
      },
      signal: controller.signal
    }).then(async (response) => {
      const result = await response.json();
      const expectedKeys = [
        "enabled",
        "ok",
        "square_offer_contract_version",
        "turnstile_site_key"
      ];
      const actualKeys = result && typeof result === "object" && !Array.isArray(result)
        ? Object.keys(result).sort()
        : [];
      if (!response.ok
        || actualKeys.length !== expectedKeys.length
        || !expectedKeys.every((key, index) => actualKeys[index] === key)
        || result.ok !== true
        || typeof result.enabled !== "boolean"
        || typeof result.turnstile_site_key !== "string"
        || result.square_offer_contract_version !== squareOfferContractVersion) {
        throw new Error("Invalid Square offer configuration");
      }
      return result;
    }).catch(() => ({ enabled: false, turnstile_site_key: "" }))
      .finally(() => window.clearTimeout(timeout));
    return squareOfferConfigPromise;
  };

  const showSquareOfferOption = async (submissionId, code) => {
    if (!squareOffer || !squareOfferForm || !squareOfferChallenge) return;
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{7,79}$/.test(submissionId)) return;
    if (!/^[A-Za-z0-9-]{2,40}$/.test(code)) return;

    const requestGeneration = squareOfferGeneration;
    const config = await loadSquareOfferConfig(submissionId);
    if (requestGeneration !== squareOfferGeneration) return;
    if (!config.enabled || !config.turnstile_site_key) return;

    try {
      await loadTurnstile();
      if (requestGeneration !== squareOfferGeneration) return;
      if (!window.turnstile?.render) throw new Error("Turnstile unavailable");
      activeSquareOfferSubmissionId = submissionId;
      activeSquareOfferCouponCode = code;
      squareOffer.removeAttribute("hidden");
      if (squareOfferTurnstileWidgetId === null) {
        squareOfferTurnstileWidgetId = window.turnstile.render(squareOfferChallenge, {
          sitekey: config.turnstile_site_key,
          action: "square_offer",
          callback: (token) => {
            squareOfferTurnstileToken = String(token || "");
            setSquareOfferButtonState();
          },
          "expired-callback": () => {
            squareOfferTurnstileToken = "";
            setSquareOfferButtonState();
          },
          "error-callback": () => {
            squareOfferTurnstileToken = "";
            if (squareOfferStatus) squareOfferStatus.textContent = "The checkout-code check is unavailable. Your coupon still works; staff can find you by phone.";
            setSquareOfferButtonState();
          }
        });
      } else {
        window.turnstile.reset(squareOfferTurnstileWidgetId);
      }
      setSquareOfferButtonState();
    } catch (error) {
      resetSquareOffer();
    }
  };

  const showDiscoveryPrompt = (submissionId) => {
    if (!couponDiscoveryForm || !/^[A-Za-z0-9][A-Za-z0-9-]{7,79}$/.test(submissionId)) return;
    couponDiscoveryForm.reset();
    couponDiscoveryForm.hidden = false;
    couponDiscoveryForm.removeAttribute("aria-busy");
    delete couponDiscoveryForm.dataset.complete;
    couponDiscoveryForm.querySelectorAll("input, button").forEach((control) => {
      control.disabled = false;
    });
    if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "";
    activeDiscoverySubmissionId = submissionId;
  };

  // Format only, never proof of redemption or eligibility. The historic
  // FIRST-VISIT label is shared, and must never look like a new ticket.
  const individualCode = value => typeof value === "string" && /^(?:[1-9][0-9]{5}|SN-[0-9A-F]{8})$/.test(value);
  // This is attribution only. Never share a redeemable code or convert a
  // browser-supplied invitation, click, or signup into a benefit.
  const isInvite = value => typeof value === "string" && /^I[0-9a-f]{32}$/.test(value);
  const newInvite = () => {
    try {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      return "I" + Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
    } catch { return ""; }
  };
  const incomingInvite = (() => {
    try {
      const item = JSON.parse(sessionStorage.getItem("spartanFriendClick") || "null");
      sessionStorage.removeItem("spartanFriendClick");
      if (!item || !isInvite(item.ref) || !Number.isSafeInteger(item.at)) return "";
      const age = Date.now() - item.at;
      const params = new URLSearchParams(window.location.search);
      const expected = {claim:"first-drink", utm_source:"spartan", utm_medium:"friend", utm_campaign:"vip"};
      const match = Object.entries(expected).every(([key,value]) =>
        params.getAll(key).length === 1 && params.get(key) === value);
      return match && age >= 0 && age <= 60000 ? item.ref : "";
    } catch { return ""; }
  })();
  let activeInvite = "";
  const presentInvite = ref => {
    activeInvite = isInvite(ref) ? ref : "";
    if (!invitePanel || !inviteManual || !inviteStatus) return;
    invitePanel.hidden = !activeInvite;
    inviteManual.hidden = inviteStatus.hidden = true;
    inviteManual.value = inviteStatus.textContent = "";
  };
  inviteButton?.addEventListener("click", async () => {
    const ref = activeInvite;
    if (!ref || invitePanel.hidden) return;
    const url = "https://spartandrink.com/rewards/#invite=" + ref;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({title:"Spartan VIP", text:"I’m inviting you to Spartan VIP! Request your own offer for a prepared drink in Bixby. I may earn a reward if you use yours. One per person. Offer terms apply.", url});
        return;
      } catch (error) {
        if (error?.name === "AbortError" || ref !== activeInvite) return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if (ref !== activeInvite) return;
      inviteStatus.textContent = "Invitation link copied. Send it to a friend.";
    } catch {
      if (ref !== activeInvite) return;
      inviteStatus.textContent = "Select and copy your invitation link below.";
      inviteManual.value = url;
      inviteManual.hidden = false;
      inviteManual.select();
    }
    inviteStatus.hidden = false;
  });
  // Display hint only. Neither a browser clock nor a stored claim authorizes
  // a discount. Count from the first direct confirmation, never a retry,
  // redirect, duplicate or reopen. Earlier offers keep their original terms.
  const welcomeDuration = 30 * 86400000;
  const directDates = new WeakMap();
  let activeDeadline = 0;
  let deadlineTimer;
  const readDeadline = (code, firstConfirmation = 0) => {
    if (!individualCode(code)) return 0;
    let issued = firstConfirmation;
    try {
      const saved = JSON.parse(localStorage.getItem("spartanWelcomeTime") || "null");
      if (saved?.code === code) issued = saved.issued;
    } catch { /* Still show the confirmation if storage is unavailable. */ }
    if (!Number.isSafeInteger(issued) || issued < Date.parse("2026-12-29T23:44:01Z") ||
        issued > Date.now() + 300000) return 0;
    if (firstConfirmation && issued === firstConfirmation) {
      try {
        localStorage.setItem("spartanWelcomeTime", JSON.stringify({code, issued}));
      } catch { /* Display only for this visit. */ }
    }
    return issued + welcomeDuration;
  };
  const deadlineText = (timestamp) => {
    try {
      return new Date(timestamp).toLocaleString("en-US", {
        timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric",
        hour: "numeric", minute: "2-digit", timeZoneName: "short"
      });
    } catch { return new Date(timestamp).toUTCString(); }
  };
  const savedCoupon = () => {
    try {
      if (localStorage.getItem("spartanCouponClaimed") === "true") {
        return localStorage.getItem("spartanCouponCode") || "FIRST-VISIT";
      }
    } catch { /* Storage is optional; the signup form still works without it. */ }
    return "";
  };
  // Like /rewards/, remember the way back to the offer, not proof of eligibility.
  // Never copy a code into the navigation, a referral link or an analytics event.
  const couponLinks = Array.from(document.querySelectorAll('[data-open-coupon], [data-track="first_visit_page_click"]'),
    element => ({
      element, original: element.textContent, label: element.getAttribute("aria-label"),
      compact: Boolean(element.closest("header, .mobile-actions"))
    }));
  const refreshCouponLinks = () => {
    const code = savedCoupon();
    const cutoff = readDeadline(code);
    const expired = cutoff > 0 && cutoff <= Date.now();
    for (const {element, original, label, compact} of couponLinks) {
      const text = !code ? original : expired ? (compact ? "View offer" : "View expired offer")
        : individualCode(code) ? (compact ? "My coupon" : "Show saved coupon")
        : (compact ? "My VIP offer" : "Check previous claim");
      if (element.textContent !== text) element.textContent = text;
      if (label !== null) element.setAttribute("aria-label", code ? text : label);
    }
  };
  refreshCouponLinks();
  window.addEventListener?.("storage", event => {
    if (!event.key || ["spartanCouponClaimed", "spartanCouponCode", "spartanWelcomeTime"].includes(event.key)) {
      refreshCouponLinks();
    }
  });
  const refreshDeadline = () => {
    window.clearTimeout(deadlineTimer);
    refreshCouponLinks();
    if (!activeDeadline) return;
    const remaining = activeDeadline - Date.now();
    if (remaining > 0) {
      deadlineTimer = window.setTimeout(refreshDeadline, Math.min(remaining, 3600000));
      return;
    }
    resetSquareOffer();
    presentInvite("");
    if (couponTicket) couponTicket.hidden = true;
    if (offerLabel) offerLabel.textContent = "";
    if (offerValue) offerValue.textContent = "";
    if (couponCode) couponCode.textContent = "";
    if (deadlineLabel) deadlineLabel.textContent = "";
    couponResult?.setAttribute("data-coupon-state", "expired");
    const expired = couponResultContent.expired;
    if (couponResultEyebrow) couponResultEyebrow.textContent = expired.eyebrow;
    if (couponResultTitle) couponResultTitle.textContent = expired.title;
    if (couponStateNotice) {
      couponStateNotice.textContent = expired.notice + " Estimated cutoff: " + deadlineText(activeDeadline) + ".";
      couponStateNotice.hidden = false;
    }
    if (couponResultInstruction) couponResultInstruction.textContent = expired.instruction;
    activeDeadline = 0;
  };
  document.addEventListener("visibilitychange", refreshDeadline);
  window.addEventListener?.("pageshow", refreshDeadline);

  const showCouponResult = (code = "", message = "", state = "success", confirmed = 0) => {
    resetDiscoveryPrompt();
    resetSquareOffer();
    if (!individualCode(code)) state = "review";
    presentInvite("");
    if (couponTicket) couponTicket.hidden = state === "review";
    // Name the offer, not the traffic source. A TEA link can lead to a VIP claim.
    if (offerLabel) offerLabel.textContent = state === "review" ? "" :
      code.startsWith("SN-") ? "Original VIP offer" : "New VIP Join";
    // Keep the value on the individual ticket, never in public page or share copy.
    if (offerValue) offerValue.textContent = state === "review" ? "" : "50% off one prepared drink";
    const content = couponResultContent[state] || couponResultContent.success;
    couponFormStep?.setAttribute("hidden", "");
    couponResult?.removeAttribute("hidden");
    couponResult?.setAttribute("data-coupon-state", state);
    couponDialog?.setAttribute("aria-labelledby", "coupon-result-title");
    if (couponCode) couponCode.textContent = state === "review" ? "" : code;
    if (couponResultEyebrow) couponResultEyebrow.textContent = content.eyebrow;
    if (couponResultTitle) couponResultTitle.textContent = content.title;
    if (couponStateNotice) {
      couponStateNotice.textContent = content.notice;
      couponStateNotice.hidden = !content.notice;
    }
    if (couponResultInstruction) couponResultInstruction.textContent = content.instruction;
    if (couponResultMessage) {
      couponResultMessage.textContent = message;
      couponResultMessage.hidden = !message;
    }
    if (couponSignup) couponSignup.hidden = Boolean(message);
    if (couponEmailHelp) couponEmailHelp.hidden = !message;
    activeDeadline = readDeadline(code, confirmed);
    if (deadlineLabel) deadlineLabel.textContent = state === "review" ? "" :
      activeDeadline ? deadlineText(activeDeadline) : "Check original date with staff";
    if (couponTerms) couponTerms.textContent = activeDeadline
      ? "Estimated from signup · 30 days"
      : "Earlier unused offers keep their original terms.";
    refreshDeadline();
  };

  const showCouponForm = () => {
    activeDeadline = 0;
    window.clearTimeout(deadlineTimer);
    if (offerValue) offerValue.textContent = "";
    clearCouponOptIn();
    couponResult?.setAttribute("hidden", "");
    couponFormStep?.removeAttribute("hidden");
    couponDialog?.setAttribute("aria-labelledby", "coupon-title");
  };

  const focusCouponResult = () => {
    couponResult?.querySelector("[data-coupon-result-title]")?.focus({ preventScroll: true });
    if (couponDialog) couponDialog.scrollTop = 0;
  };

  const showUpdatesConfirmation = () => {
    updatesForm?.setAttribute("hidden", "");
    updatesConfirmation?.removeAttribute("hidden");
    updatesGrid?.setAttribute("data-updates-confirmed", "true");
    const focusConfirmation = () => window.requestAnimationFrame(() => {
      updatesConfirmation?.scrollIntoView({ block: "start", behavior: "instant" });
      updatesConfirmationTitle?.focus({ preventScroll: true });
    });
    if (document.readyState === "complete") {
      focusConfirmation();
    } else {
      window.addEventListener("load", focusConfirmation, { once: true });
    }
  };

  const openCoupon = () => {
    if (!couponDialog) return;

    const rememberedCode = savedCoupon();

    if (rememberedCode) {
      showCouponResult(rememberedCode, "", "remembered");
      if (individualCode(rememberedCode) && !couponTicket?.hidden) {
        try {
          const saved = JSON.parse(localStorage.getItem("spartanInvitation") || "null");
          if (saved?.code === rememberedCode) presentInvite(saved.ref);
        } catch { /* A broken invite must never hide a valid saved claim. */ }
      }
    } else {
      showCouponForm();
    }

    if (!couponDialog.open) couponDialog.showModal();
    if (rememberedCode) focusCouponResult();
    document.body.classList.add("dialog-open");
    track("coupon_open");
  };

  const closeCoupon = () => {
    couponDialog?.close();
    document.body.classList.remove("dialog-open");
  };

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    setNavOpen(false);
    if (couponDialog?.open) closeCoupon();
  });

  document.querySelectorAll("[data-open-coupon]").forEach((button) => {
    button.addEventListener("click", openCoupon);
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", closeCoupon);
  });

  couponDialog?.addEventListener("click", (event) => {
    if (event.target === couponDialog) closeCoupon();
  });

  couponDialog?.addEventListener("close", () => {
    window.clearTimeout(deadlineTimer);
    activeDeadline = 0;
    if (offerValue) offerValue.textContent = "";
    document.body.classList.remove("dialog-open");
  });

  const setReturnUrl = (form, resultKey) => {
    if (!form) return;
    const returnField = form.querySelector('input[name="return_url"]');
    if (!returnField) return;

    const url = new URL(window.location.href);
    url.search = "";
    url.hash = resultKey === "coupon" ? "first-visit" : "updates";
    returnField.value = url.toString();
  };

  const setAttributionFields = (form) => {
    if (!form) return;
    const params = new URLSearchParams(window.location.search);
    const values = {
      referrer: attributionReferrer(),
      utm_source: sanitizeCampaignValue("utm_source", params.get("utm_source")),
      utm_medium: sanitizeCampaignValue("utm_medium", params.get("utm_medium")),
      utm_campaign: sanitizeCampaignValue("utm_campaign", params.get("utm_campaign")),
      utm_content: sanitizeCampaignValue("utm_content", params.get("utm_content")),
      utm_term: sanitizeCampaignValue("utm_term", params.get("utm_term"))
    };

    Object.entries(values).forEach(([name, value]) => {
      let field = form.querySelector(`input[name="${name}"]`);
      if (!field) {
        field = document.createElement("input");
        field.type = "hidden";
        field.name = name;
        form.appendChild(field);
      }
      field.value = String(value).slice(0, 500);
    });
  };

  const ensureHiddenField = (form, name) => {
    let field = form?.querySelector(`input[name="${name}"]`);
    if (!field && form) {
      field = document.createElement("input");
      field.type = "hidden";
      field.name = name;
      form.appendChild(field);
    }
    return field;
  };

  const createSubmissionId = () => {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();

    if (window.crypto?.getRandomValues) {
      const values = new Uint32Array(4);
      window.crypto.getRandomValues(values);
      return `sn-${Array.from(values, (value) => value.toString(16).padStart(8, "0")).join("")}`;
    }

    return `sn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
  };

  // The Worker retains its existing response vocabulary. An old page can
  // still submit a two-step request, even after a new page is deployed.
  const singleOptIn = (form) => {
    const id = form?.querySelector('input[name="form_id"]')?.value;
    const version = form?.querySelector('input[name="consent_language_version"]')?.value;
    return id === (form === couponForm ? "first-visit-modal-v2" : "homepage-updates-v2")
      && version === "email-updates-v2-2026-12-29";
  };

  let pendingInvite = null;
  const storePendingSubmission = (kind, submissionId, oneStep) => {
    try {
      sessionStorage.setItem(pendingKeys[kind], JSON.stringify({
        id: submissionId,
        oneStep,
        ...(kind === "coupon" && pendingInvite?.id === submissionId ? { invite: pendingInvite } : {}),
        createdAt: Date.now()
      }));
    } catch (error) {
      // The form can still submit if a browser blocks session storage. The
      // returned conversion simply will not be trusted or measured.
    }
  };

  const readPendingSubmission = (kind) => {
    try {
      const pending = JSON.parse(sessionStorage.getItem(pendingKeys[kind]) || "null");
      if (!pending || typeof pending.id !== "string" || !Number.isFinite(pending.createdAt)) return null;
      if (Date.now() - pending.createdAt > pendingSubmissionMaxAge) return null;
      return pending;
    } catch (error) {
      return null;
    }
  };

  const clearPendingSubmission = (kind) => {
    try {
      sessionStorage.removeItem(pendingKeys[kind]);
    } catch (error) {
      // Nothing else is required when storage is unavailable.
    }
  };

  const prepareId = (form, kind) => {
    const field = ensureHiddenField(form, "submission_id");
    const existingId = String(field?.value || "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 80);
    const oneStep = singleOptIn(form);
    const pending = readPendingSubmission(kind);
    const compatible = !pending || Boolean(pending.oneStep) === oneStep;
    if (compatible && existingId && (!pending || pending.id === existingId)) {
      storePendingSubmission(kind, existingId, oneStep);
      return existingId;
    }
    if (compatible && !existingId && pending) {
      if (field) field.value = pending.id;
      return pending.id;
    }

    const submissionId = createSubmissionId();
    if (field) field.value = submissionId;
    storePendingSubmission(kind, submissionId, oneStep);
    return submissionId;
  };

  const prepareSubmission = (form, kind) => {
    const previous = readPendingSubmission(kind);
    const id = prepareId(form, kind);
    if (kind !== "coupon" || !singleOptIn(form)) return id;
    const saved = pendingInvite?.id === id ? pendingInvite : previous?.invite;
    const term = ensureHiddenField(form, "utm_term");
    // A retry of an ambiguous submission must keep its original attribution,
    // including the absence of an invitation, across page and campaign changes.
    const resumed = saved?.id === id || previous?.id === id;
    const original = sanitizeCampaignValue("utm_term", resumed ? saved?.original : term.value);
    const ref = original ? "" : resumed ? saved?.ref : newInvite();
    const via = resumed ? saved?.via : incomingInvite;
    pendingInvite = {id,original,ref:isInvite(ref) ? ref : "",via:isInvite(via) && via !== ref ? via : ""};
    term.value = pendingInvite.ref ? ["spartanInvite",ref,pendingInvite.via].filter(Boolean).join(".") : original;
    storePendingSubmission(kind, id, true);
    return id;
  };

  const trackConfirmedOnce = (kind, submissionId, callback) => {
    const key = `spartanTracked:${kind}:${submissionId}`;
    let alreadyTracked = false;
    try {
      alreadyTracked = sessionStorage.getItem(key) === "true";
    } catch (error) {
      // A blocked storage read should not prevent this confirmed event.
    }

    if (alreadyTracked) return;
    callback();

    try {
      sessionStorage.setItem(key, "true");
    } catch (error) {
      // The callback has already run; do not call it twice when storage fails.
    }
  };

  setReturnUrl(couponForm, "coupon");
  setReturnUrl(updatesForm, "updates");
  setAttributionFields(couponForm);
  setAttributionFields(updatesForm);

  const setFormBusy = (form, busy, busyLabel) => {
    const button = form?.querySelector('button[type="submit"]');
    if (!button) return;
    // Read-only keeps the address in FormData while the request is in flight.
    const address = form.querySelector('input[name="email"]');
    if (address) address.readOnly = busy;
    if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? busyLabel : button.dataset.defaultLabel;
  };

  const setFallbackAvailable = (form, available) => {
    const fallback = form?.querySelector("[data-native-submit]");
    if (fallback) fallback.hidden = !available;
  };

  const vipConsentMissing = (form) => form === couponForm && singleOptIn(form)
    && (!couponOptIn?.checked || couponOptIn.value !== "yes" || couponOptIn.disabled);

  // Reject malformed addresses before either route allocates a submission ID.
  // A plausible misspelling is a choice, not proof that a mailbox is invalid.
  const validSignupEmail = (email) => {
    if (!email || email.length > 254 || /[\x00-\x1f\x7f]/.test(email)) return false;
    const [local, domain, extra] = email.trim().split("@");
    if (!domain || extra !== undefined || local.length > 64 ||
        !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
        local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
    const labels = domain.split(".");
    return labels.length >= 2 && !/^\d+$/.test(labels[labels.length - 1]) &&
      labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
  };
  const commonTypos = new Map([
    ["gmial.com", "gmail.com"], ["gmai.com", "gmail.com"], ["gmal.com", "gmail.com"],
    ["gamil.com", "gmail.com"], ["gmail.con", "gmail.com"], ["gmail.co", "gmail.com"],
    ["gmail.cmo", "gmail.com"], ["gmail.cm", "gmail.com"], ["gmail.om", "gmail.com"],
    ["yaho.com", "yahoo.com"], ["yahoo.con", "yahoo.com"], ["yahoo.co", "yahoo.com"],
    ["hotmal.com", "hotmail.com"], ["hotmial.com", "hotmail.com"], ["hotmail.con", "hotmail.com"],
    ["outlok.com", "outlook.com"], ["outlook.con", "outlook.com"], ["icloud.con", "icloud.com"]
  ]);
  const emailChecks = new Map();
  function setupEmailCheck(form, inputId, consent) {
    const input = document.getElementById(inputId);
    if (!input || !form) return;
    const panel = form.querySelector("[data-email-check]");
    const fix = panel?.querySelector("[data-email-fix]");
    const keep = panel?.querySelector("[data-email-keep]");
    let accepted = "";
    const suggestion = () => validSignupEmail(input.value) && input.value !== accepted
      ? commonTypos.get(input.value.split("@")[1].toLowerCase()) : null;
    const refresh = () => {
      if (!panel || !fix || !keep) return;
      const domain = suggestion();
      panel.hidden = !domain;
      fix.textContent = domain ? "Use @" + domain : "";
    };
    const edited = () => {
      accepted = "";
      if (consent) consent.checked = false;
      refresh();
    };
    input.addEventListener("input", edited);
    form.addEventListener("reset", () => {
      accepted = "";
      if (panel) panel.hidden = true;
    });
    fix?.addEventListener("click", () => {
      if (input.readOnly) return;
      const domain = suggestion();
      if (!domain) return refresh();
      input.value = input.value.split("@")[0] + "@" + domain;
      edited();
      (consent || input).focus();
    });
    keep?.addEventListener("click", () => {
      if (input.readOnly) return;
      accepted = input.value;
      refresh();
      (consent || input).focus();
    });
    emailChecks.set(form, () => {
      if (input.readOnly) return false;
      if (!validSignupEmail(input.value)) {
        input.setCustomValidity("Check your email address. Use a format like name@example.com.");
        input.reportValidity();
        input.setCustomValidity("");
        return false;
      }
      refresh();
      if (panel && !panel.hidden) {
        fix.focus();
        return false;
      }
      return true;
    });
  }
  setupEmailCheck(couponForm, "coupon-email", couponOptIn);
  setupEmailCheck(updatesForm, "updates-email", document.getElementById("email-consent"));

  const nativeFallback = (form, kind) => {
    if (!form || !form.reportValidity() || vipConsentMissing(form) || !emailChecks.get(form)?.()) return;
    setReturnUrl(form, kind);
    setAttributionFields(form);
    prepareSubmission(form, kind);
    form.submit();
  };

  document.querySelectorAll("[data-native-submit]").forEach((button) => {
    button.addEventListener("click", () => {
      const form = button.closest("form");
      const kind = form === couponForm ? "coupon" : "updates";
      nativeFallback(form, kind);
    });
  });

  const formPayload = (form) => {
    const data = new FormData(form);
    return Object.fromEntries(formPayloadFieldNames
      .filter((name) => data.has(name))
      .map((name) => [name, String(data.get(name))]));
  };

  const requestConfirmation = async (form) => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), confirmationTimeoutMs);
    try {
      const response = await fetch(confirmationEndpoint, {
        method: "POST",
        cache: "no-store",
        credentials: form === couponForm ? "same-origin" : "omit",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(formPayload(form)),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !result || result.ok !== true) throw new Error("Unconfirmed form response");
      if (form === couponForm && !response.redirected && response.headers?.get) {
        const issued = Date.parse(response.headers.get("date") || "");
        if (Math.abs(issued - Date.now()) <= 300000) directDates.set(result, issued);
      }
      return result;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const responseMatches = (result, submissionId, recordType) => Boolean(
    result
    && result.handler_version === expectedHandlerVersion
    && result.worker_form_contract_version === expectedWorkerContractVersion
    && result.submission_id === submissionId
    && result.record_type === recordType
    && result.filtered !== true
  );

  const updatesMessage = (updatesResult, oneStep) => {
    if (updatesResult === "requested") {
      return oneStep
        ? "Thanks for signing up for Spartan VIP updates."
        : "Check your inbox for Spartan Nutrition and tap the confirmation link to join Spartan Updates.";
    }
    if (updatesResult === "pending") {
      return "We saved your request, but your email signup is still pending. Contact the store if you need help.";
    }
    if (updatesResult === "blocked") {
      return "Your email preferences haven’t changed. Ask the Spartan team for help if you want to rejoin.";
    }
    if (updatesResult === "duplicate") {
      return "We already have a request for this address. Your email preferences haven’t changed.";
    }
    return "";
  };

  const trackSignupResult = (updatesResult, submissionId, oneStep) => {
    if (updatesResult === "requested") {
      trackConfirmedOnce("email", submissionId, () => track(oneStep ? "email_signup_accepted" : "email_doi_requested"));
    }
  };

  const acceptCouponConfirmation = ({ couponStatus, code, updatesResult = "", submissionId, oneStep, confirmed }) => {
    const invite = pendingInvite || readPendingSubmission("coupon")?.invite;
    pendingInvite = null;
    const safeCode = individualCode(code) ? code : "FIRST-VISIT";
    if (!individualCode(safeCode)) couponStatus = "review";
    try {
      localStorage.setItem("spartanCouponClaimed", "true");
      localStorage.setItem("spartanCouponCode", safeCode);
    } catch (error) {
      // A confirmed coupon must remain visible even when storage is blocked.
    }
    const nextStep = oneStep && updatesResult === "requested"
      ? "You’re signed up for Spartan VIP updates."
      : updatesMessage(updatesResult, oneStep);
    showCouponResult(
      safeCode,
      nextStep,
      couponStatus === "duplicate" ? "duplicate" : "success",
      couponStatus === "success" && oneStep ? confirmed : 0
    );
    if (!couponDialog?.open) couponDialog?.showModal();
    focusCouponResult();
    document.body.classList.add("dialog-open");
    clearPendingSubmission("coupon");

    if (couponStatus === "success") {
      if (oneStep && invite?.id === submissionId && isInvite(invite.ref)) {
        presentInvite(invite.ref);
        try {
          localStorage.setItem("spartanInvitation", JSON.stringify({code:safeCode, ref:invite.ref}));
        } catch { /* The current screen can still share the invitation. */ }
      }
      trackConfirmedOnce("coupon", submissionId, () => {
        tryAnalytics(() => {
          if (typeof window.fbq === "function") {
            window.fbq("track", "Lead", { source: "coupon_confirmed" });
          }
        });
        track("coupon_confirmed");
      });
      showDiscoveryPrompt(submissionId);
      showSquareOfferOption(submissionId, safeCode);
    }

    trackSignupResult(updatesResult, submissionId, oneStep);
  };

  const acceptUpdatesConfirmation = (updatesResult, submissionId, oneStep) => {
    // A matched result ends this attempt, even if email delivery is uncertain.
    // Never reuse consent for a different address or replay a pending request.
    clearPendingSubmission("updates");
    setFormBusy(updatesForm, false, "");
    if (updatesFields) {
      updatesFields.hidden = true;
      updatesFields.disabled = true;
    }
    if (updatesHelp) updatesHelp.hidden = false;
    if (updatesStatus) {
      updatesStatus.textContent = updatesMessage(updatesResult, oneStep);
      updatesStatus.focus?.();
    }
    trackSignupResult(updatesResult, submissionId, oneStep);
  };

  updatesRestart?.addEventListener("click", () => {
    if (!updatesForm || !updatesFields || !updatesHelp || !updatesStatus) return;
    updatesForm.reset();
    ensureHiddenField(updatesForm, "submission_id").value = "";
    updatesHelp.hidden = true;
    updatesStatus.textContent = "";
    updatesFields.disabled = false;
    updatesFields.hidden = false;
    document.getElementById("updates-name")?.focus();
  });

  const discoveryResponseMatches = (result, submissionId) => {
    if (!result || typeof result !== "object" || Array.isArray(result)) return false;
    const expectedKeys = [
      "discovery_contract_version",
      "discovery_result",
      "ok",
      "record_type",
      "submission_id"
    ];
    const actualKeys = Object.keys(result).sort();
    return actualKeys.length === expectedKeys.length
      && expectedKeys.every((key, index) => actualKeys[index] === key)
      && result.ok === true
      && result.record_type === "discovery_source"
      && result.submission_id === submissionId
      && ["saved", "already_saved"].includes(result.discovery_result)
      && result.discovery_contract_version === discoveryContractVersion;
  };

  const requestDiscoverySave = async (submissionId, discoverySource) => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), confirmationTimeoutMs);
    try {
      const response = await fetch(discoveryEndpoint, {
        method: "POST",
        credentials: "omit",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          submission_id: submissionId,
          discovery_source: discoverySource
        }),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !discoveryResponseMatches(result, submissionId)) {
        throw new Error("Unconfirmed discovery response");
      }
      return result;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  couponDiscoveryForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const selectedSource = String(new FormData(couponDiscoveryForm).get("discovery_source") || "");
    const submissionId = activeDiscoverySubmissionId;
    if (!discoverySources.has(selectedSource)) {
      if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "Choose one answer, or select No thanks.";
      couponDiscoveryForm.querySelector('input[name="discovery_source"]')?.focus();
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{7,79}$/.test(submissionId)) {
      if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "We couldn’t save this answer. Your coupon is still ready to use.";
      return;
    }

    couponDiscoveryForm.setAttribute("aria-busy", "true");
    couponDiscoveryForm.querySelectorAll("input, button").forEach((control) => {
      control.disabled = true;
    });
    if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "Saving your answer…";

    try {
      const result = await requestDiscoverySave(submissionId, selectedSource);
      couponDiscoveryForm.removeAttribute("aria-busy");
      couponDiscoveryForm.dataset.complete = "true";
      if (couponDiscoveryStatus) couponDiscoveryStatus.textContent = "Thanks—your answer is saved.";
      activeDiscoverySubmissionId = "";
      if (result.discovery_result === "saved") track("discovery_source_saved");
      couponDiscoveryStatus?.focus({ preventScroll: true });
    } catch (error) {
      couponDiscoveryForm.removeAttribute("aria-busy");
      couponDiscoveryForm.querySelectorAll("input, button").forEach((control) => {
        control.disabled = false;
      });
      if (couponDiscoveryStatus) {
        couponDiscoveryStatus.textContent = "We couldn’t save this answer. Your coupon is still ready to use—you can try again or choose No thanks.";
      }
    }
  });

  couponDiscoverySkip?.addEventListener("click", () => {
    resetDiscoveryPrompt();
    couponResultNextAction?.focus({ preventScroll: true });
  });

  squareOfferConsent?.addEventListener("change", setSquareOfferButtonState);

  const squareOfferResponseMatches = (result) => {
    if (!result || typeof result !== "object" || Array.isArray(result)) return false;
    const expectedKeys = [
      "offer_result",
      "ok",
      "pass_available",
      "pass_url",
      "square_offer_contract_version"
    ];
    const actualKeys = Object.keys(result).sort();
    return actualKeys.length === expectedKeys.length
      && expectedKeys.every((key, index) => actualKeys[index] === key)
      && result.ok === true
      && ["ready", "already_ready", "staff_lookup_required", "already_redeemed"].includes(result.offer_result)
      && typeof result.pass_available === "boolean"
      && result.pass_url === "/api/square/pass"
      && result.square_offer_contract_version === squareOfferContractVersion;
  };

  squareOfferForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!squareOfferConsent?.checked || !squareOfferTurnstileToken) {
      if (squareOfferStatus) squareOfferStatus.textContent = "Check the Square Customer Directory choice and complete the security check first.";
      return;
    }
    if (!activeSquareOfferSubmissionId || !activeSquareOfferCouponCode) {
      if (squareOfferStatus) squareOfferStatus.textContent = "Your coupon is still ready, but this scan code cannot be prepared. Staff can find you by phone.";
      return;
    }

    const button = squareOfferForm.querySelector('button[type="submit"]');
    squareOfferForm.setAttribute("aria-busy", "true");
    if (button) {
      button.disabled = true;
      button.textContent = "Preparing…";
    }
    if (squareOfferStatus) squareOfferStatus.textContent = "Preparing your checkout scan code…";

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), squareOfferTimeoutMs);
    try {
      const response = await fetch(squareOfferEndpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          submission_id: activeSquareOfferSubmissionId,
          coupon_code: activeSquareOfferCouponCode,
          square_profile_consent: "yes",
          turnstile_token: squareOfferTurnstileToken
        }),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !squareOfferResponseMatches(result)) throw new Error("Unconfirmed Square offer response");

      squareOfferForm.removeAttribute("aria-busy");
      squareOfferTurnstileToken = "";
      if (result.pass_available && ["ready", "already_ready"].includes(result.offer_result)) {
        squareOfferForm.setAttribute("hidden", "");
        if (squareOfferStatus) squareOfferStatus.textContent = "Your scan code is ready. Open it and show it to staff before they charge your order.";
        if (squareOfferPass) {
          squareOfferPass.href = result.pass_url;
          squareOfferPass.hidden = false;
        }
        track("square_offer_ready");
        squareOfferStatus?.focus({ preventScroll: true });
      } else if (result.offer_result === "already_redeemed") {
        squareOfferForm.setAttribute("hidden", "");
        if (squareOfferStatus) squareOfferStatus.textContent = "This VIP offer is already recorded as redeemed. No new scan code was created.";
        squareOfferStatus?.focus({ preventScroll: true });
      } else {
        squareOfferForm.setAttribute("hidden", "");
        if (squareOfferStatus) squareOfferStatus.textContent = "We couldn’t safely verify one eligible Square profile, so no scan code was created. Show your coupon to staff; they can confirm eligibility and find you by phone.";
        track("square_offer_fallback");
        squareOfferStatus?.focus({ preventScroll: true });
      }
    } catch (error) {
      squareOfferForm.removeAttribute("aria-busy");
      squareOfferTurnstileToken = "";
      if (squareOfferTurnstileWidgetId !== null && window.turnstile?.reset) {
        window.turnstile.reset(squareOfferTurnstileWidgetId);
      }
      if (button) button.textContent = "Prepare my scan code";
      if (squareOfferStatus) squareOfferStatus.textContent = "We couldn’t prepare the scan code. Your coupon is still ready; staff can find you by phone.";
      track("square_offer_fallback");
      setSquareOfferButtonState();
    } finally {
      window.clearTimeout(timeout);
    }
  });

  squareOfferPass?.addEventListener("click", () => track("square_offer_pass_opened"));

  const showUnconfirmedState = (form, status, kind) => {
    if (status) {
      status.textContent = kind === "coupon"
        ? "We couldn’t verify your claim. Use the secure backup form below, then tap Continue to Spartan Nutrition. If Google shows older first-visit wording, the current VIP offer is open to regulars too. Staff will check prior use."
        : "We couldn’t verify your signup. Use the secure backup form below or contact the store for help.";
    }
    setFormBusy(form, false, "");
    setFallbackAvailable(form, true);
  };

  couponForm?.addEventListener("submit", async (event) => {
    const status = couponForm.querySelector("[data-form-status]");
    event.preventDefault();
    if (!emailChecks.get(couponForm)?.()) return;
    if (isPreviewMode) {
      if (status) status.textContent = "Preview mode: no coupon data was submitted.";
      return;
    }

    if (vipConsentMissing(couponForm)) {
      if (status) status.textContent = "Check the Spartan VIP updates box to claim this welcome offer.";
      couponForm.reportValidity();
      return;
    }
    const fresh = !readPendingSubmission("coupon") && !couponForm.querySelector('input[name="submission_id"]')?.value;
    const submissionId = prepareSubmission(couponForm, "coupon");
    const oneStep = singleOptIn(couponForm);
    setFormBusy(couponForm, true, "Saving your claim…");
    setFallbackAvailable(couponForm, false);
    if (status) status.textContent = "Saving your claim and preparing your coupon…";
    track("coupon_submit");

    try {
      const result = await requestConfirmation(couponForm);
      if (!responseMatches(result, submissionId, "coupon_claim")) throw new Error("Mismatched form response");
      if (!["success", "duplicate"].includes(result.coupon_result)) throw new Error("Missing coupon result");
      acceptCouponConfirmation({
        couponStatus: result.coupon_result,
        confirmed: fresh ? directDates.get(result) : 0,
        code: result.coupon_code,
        updatesResult: result.updates_result || "",
        oneStep,
        submissionId
      });
    } catch (error) {
      showUnconfirmedState(couponForm, status, "coupon");
    }
  });

  updatesForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (updatesFields?.disabled) return;
    if (!emailChecks.get(updatesForm)?.()) return;
    if (isPreviewMode) {
      if (updatesStatus) updatesStatus.textContent = "Preview mode: no email permission was submitted.";
      return;
    }

    const submissionId = prepareSubmission(updatesForm, "updates");
    const oneStep = singleOptIn(updatesForm);
    setFormBusy(updatesForm, true, "Saving your permission…");
    setFallbackAvailable(updatesForm, false);
    if (updatesStatus) updatesStatus.textContent = "Saving your email permission…";
    track("email_signup_submit");

    try {
      const result = await requestConfirmation(updatesForm);
      if (!responseMatches(result, submissionId, "email_signup")) throw new Error("Mismatched form response");
      if (!["requested", "pending", "blocked", "duplicate"].includes(result.updates_result)) throw new Error("Missing updates result");
      acceptUpdatesConfirmation(result.updates_result, submissionId, oneStep);
    } catch (error) {
      showUnconfirmedState(updatesForm, updatesStatus, "updates");
    }
  });

  document.querySelectorAll("[data-track]").forEach((element) => {
    element.addEventListener("click", () => {
      track(element.dataset.track, {
        destination: element.getAttribute("href") || "button",
        link_location: element.dataset.trackLocation
          || element.closest("section")?.id
          || (element.closest("footer") ? "footer" : "site")
      });
    });
  });

  document.querySelectorAll("[data-mega-kit-group]").forEach((group) => {
    group.addEventListener("toggle", () => {
      if (!group.open) return;
      track("mega_tea_kit_options_expand", {
        option_group: group.dataset.megaKitGroup
      });
    });
  });

  const trackedViews = document.querySelectorAll("[data-track-view]");
  if (trackedViews.length && "IntersectionObserver" in window) {
    const viewObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        track(entry.target.dataset.trackView);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.3 });

    trackedViews.forEach((element) => viewObserver.observe(element));
  }

  const params = new URLSearchParams(window.location.search);
  const directCouponRequested = params.get("claim") === "first-drink";
  const couponStatus = params.get("coupon");
  const updatesResult = params.get("updates");
  const returnedSubmissionId = (params.get("submission_id") || "")
    .replace(/[^a-zA-Z0-9-]/g, "")
    .slice(0, 80);
  const handlerMatches = acceptedNativeHandlerVersions.has(params.get("handler_version"));
  const isFilteredReturn = params.get("filtered") === "success";
  const hasCouponResult = ["success", "duplicate"].includes(couponStatus);
  const hasUpdatesResult = ["requested", "pending", "blocked", "duplicate"].includes(updatesResult);
  const isDoiConfirmation = updatesResult === "confirmed";
  const returnKind = hasCouponResult ? "coupon" : hasUpdatesResult ? "updates" : "";
  const pendingSubmission = returnKind ? readPendingSubmission(returnKind) : null;
  // Unversioned, pre-upgrade session entries are always two-step.
  const returnedOneStep = pendingSubmission?.oneStep === true
    && params.get("handler_version") === expectedHandlerVersion;
  const returnMatches = Boolean(
    !isFilteredReturn
    && handlerMatches
    && returnedSubmissionId
    && pendingSubmission
    && returnedSubmissionId === pendingSubmission.id
  );

  // Remove one-time navigation and form-result details before analytics records
  // the page URL. This keeps the claim trigger, coupon codes and submission
  // identifiers out of analytics destinations while preserving campaign tags.
  if (directCouponRequested || resultParameterNames.some((name) => params.has(name))) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("claim");
    resultParameterNames.forEach((name) => cleanUrl.searchParams.delete(name));
    window.history.replaceState({}, "", `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }

  tryAnalytics(() => {
    if (typeof window.fbq === "function") {
      window.fbq("track", "PageView");
    }
  });

  tryAnalytics(() => {
    if (typeof window.gtag === "function") {
      window.gtag("event", "page_view", {
        page_title: document.title,
        page_location: analyticsPageLocation()
      });
    }
  });

  if (directCouponRequested && couponDialog && !returnMatches) {
    openCoupon();
  }

  if (isDoiConfirmation && updatesConfirmation) {
    showUpdatesConfirmation();
    track("email_confirmation_return", {
      source: "brevo_doi_return",
      verification: "provider_redirect"
    });
  }

  if (returnMatches && hasCouponResult) {
    const code = params.getAll("code").length === 1 ? params.get("code") : "";
    acceptCouponConfirmation({
      couponStatus,
      code,
      updatesResult,
      oneStep: returnedOneStep,
      submissionId: returnedSubmissionId
    });
  }

  if (returnMatches && hasUpdatesResult && !hasCouponResult) {
    acceptUpdatesConfirmation(updatesResult, returnedSubmissionId, returnedOneStep);
  }

  if (returnKind && isFilteredReturn) {
    clearPendingSubmission(returnKind);
  }

  if (year) year.textContent = String(new Date().getFullYear());

  // Keep the complete menu available without JS. Filtering never submits the search text.
  const finder = document.querySelector("[data-menu-finder]");
  const drinkList = document.getElementById("drink-list");
  if (finder && drinkList) {
    const input = finder.querySelector("#menu-filter");
    const status = finder.querySelector("[data-menu-status]");
    const normalize = (text) => text.toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f'’]/g, "")
      .replace(/&/g, " and ")
      .replace(/\bkids\b/g, "kid")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const panels = Array.from(drinkList.querySelectorAll(".menu-panel"), (panel) => ({
      panel,
      groups: Array.from(panel.querySelectorAll(".menu-group"), (group) => {
        const category = panel.id + " " + group.querySelector("h4").textContent;
        const items = Array.from(group.querySelectorAll("li"), (item) => {
          const terms = normalize(item.textContent + " " + (item.dataset.menuKeywords || ""));
          return { item, name: normalize(category) + " " + terms, compact: terms.replace(/ /g, "") };
        });
        return { group, items, browsingOpen: group.open };
      })
    }));

    let searching = false;
    const filterMenu = () => {
      const words = normalize(input.value).split(" ").filter(Boolean);
      let count = 0;
      let visiblePanels = 0;
      for (const { panel, groups } of panels) {
        const beforePanel = count;
        for (const section of groups) {
          const { group, items } = section;
          const beforeGroup = count;
          for (const { item, name, compact } of items) {
            item.hidden = !words.every((word) => name.includes(word) || compact.includes(word));
            if (!item.hidden) count++;
          }
          group.hidden = count === beforeGroup;
          if (!searching) section.browsingOpen = group.open;
          group.open = words.length ? !group.hidden : section.browsingOpen;
        }
        panel.hidden = count === beforePanel;
        if (!panel.hidden) visiblePanels++;
      }
      drinkList.classList.toggle("single-panel", visiblePanels === 1);
      searching = words.length > 0;
      if (!searching) status.textContent = "Search all menus or tap a category below to browse.";
      else if (!count) status.textContent = "No matches. Try a shorter name or call us about a custom drink.";
      else status.textContent = count === 1 ? "1 match" : count + " matches";
    };

    input.addEventListener("input", filterMenu);
    finder.querySelector("[data-menu-clear]").addEventListener("click", () => {
      input.value = "";
      filterMenu();
      input.focus();
    });
    filterMenu();
    finder.hidden = false;
  }
})();
