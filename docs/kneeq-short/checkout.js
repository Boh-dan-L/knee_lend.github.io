const buildKneeShortAttribution = (function () {
  const UTM_FIELDS = ["utm_source", "utm_medium", "utm_campaign", "utm_adset", "utm_content", "utm_term"];
  // Scope these records to this landing. Do not migrate independent v1 keys:
  // they can already contain fields from multiple unrelated visits.
  const STATE_KEY = "knee_short_attribution_v2";
  const TTL_MS = 90 * 24 * 60 * 60 * 1000;

  function getCookie(name) {
    try {
      const part = document.cookie.split(";").map(s => s.trim()).find(s => s.startsWith(name + "="));
      return part ? decodeURIComponent(part.slice(name.length + 1)) : null;
    } catch (_) {
      return null;
    }
  }

  function getStorage(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }

  function setStorage(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }

  function cleanParam(input) {
    if (typeof input !== "string") return null;
    const value = input.trim();
    if (!value || value.length > 256 || /[\u0000-\u001f\u007f{}<>]/.test(value)) return null;
    // Also reject a literal macro encoded one extra time by an ad template.
    if (/%7b|%7d|%257b|%257d/i.test(value)) return null;
    return value;
  }

  function cleanClick(input) {
    const value = cleanParam(input);
    return value && /^[A-Za-z0-9_-]{1,255}$/.test(value) ? value : null;
  }

  function cleanTime(input, now) {
    const value = Number(input);
    return Number.isSafeInteger(value) && value > 0 && value <= now && now - value < TTL_MS ? value : null;
  }

  function cleanFbc(input, click, now) {
    if (!input || !click) return null;
    const match = /^fb\.\d+\.(\d{13})\.([A-Za-z0-9_-]{1,255})$/.exec(input);
    return match && match[2] === click && cleanTime(match[1], now) ? input : null;
  }

  function cleanTouch(raw, now) {
    if (!raw || typeof raw !== "object") return null;
    const seenAt = cleanTime(raw.seen_at, now);
    if (!seenAt) return null;
    const utm = Object.fromEntries(UTM_FIELDS.map(key => [key, cleanParam(raw[key])]));
    const click = cleanClick(raw.fbclid);
    if (!click && !Object.values(utm).some(Boolean)) return null;
    const clickAt = click ? (cleanTime(raw.fbclid_seen_at, now) || seenAt) : null;
    return {
      ...utm,
      fbclid: click,
      fbclid_seen_at: clickAt,
      fbc: cleanFbc(raw.fbc, click, now),
      seen_at: seenAt
    };
  }

  function getState(now) {
    let parsed;
    try { parsed = JSON.parse(getStorage(STATE_KEY)); } catch (_) {}
    return { first: cleanTouch(parsed?.first, now), last: cleanTouch(parsed?.last, now) };
  }

  // An ad ID identifies the ad, not an individual click. Reuse an earlier
  // click only for a recent, explicitly tagged return to the same paid ad.
  const CLICK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  const PAID_META_SOURCES = new Set(["meta", "facebook", "fb", "instagram", "ig"]);
  const PAID_MEDIA = new Set(["paid", "cpc", "paid_social", "paidsocial"]);
  const META_CONTEXT = ["utm_campaign", "utm_adset", "utm_content"];
  function isSamePaidMetaAd(previous, next) {
    const source = next.utm_source?.toLowerCase();
    const medium = next.utm_medium?.toLowerCase();
    return !!previous?.fbclid &&
      PAID_META_SOURCES.has(source) && PAID_MEDIA.has(medium) &&
      previous.utm_source?.toLowerCase() === source &&
      previous.utm_medium?.toLowerCase() === medium &&
      /^[1-9][0-9]+$/.test(next.utm_content || "") &&
      next.utm_content === previous.utm_content &&
      META_CONTEXT.every(key => !next[key] || !previous[key] || next[key] === previous[key]);
  }

  function unexpired(touch, now) {
    return !!touch?.fbclid &&
      now - touch.fbclid_seen_at < CLICK_MAX_AGE_MS;
  }

  const params = new URLSearchParams(window.location.search);
  const now = Date.now();
  const saved = getState(now);
  const urlUtm = Object.fromEntries(UTM_FIELDS.map(key => [key, cleanParam(params.get(key))]));
  const urlClick = cleanClick(params.get("fbclid"));
  const sameClick = urlClick && [saved.last, saved.first].find(touch => touch?.fbclid === urlClick);
  const hasNonMetaClick = ["gclid", "dclid", "ttclid", "msclkid", "gbraid", "wbraid"].some(key => params.has(key));
  const nonMetaSource = !!urlUtm.utm_source && !PAID_META_SOURCES.has(urlUtm.utm_source.toLowerCase());
  const conflictingIdentity = sameClick && UTM_FIELDS.some(key =>
    key !== "utm_term" && urlUtm[key] && sameClick[key] && urlUtm[key] !== sameClick[key]
  );
  const sameAdReturn = !params.has("fbclid") && !hasNonMetaClick &&
    unexpired(saved.last, now) && isSamePaidMetaAd(saved.last, urlUtm) ? saved.last : null;
  const previousClick = (!conflictingIdentity && !hasNonMetaClick && !nonMetaSource && sameClick) || sameAdReturn;
  // Keep first-seen time for an existing click even when new UTM values differ.
  const click = hasNonMetaClick || nonMetaSource || conflictingIdentity ? null : urlClick || sameAdReturn?.fbclid;
  const currentTouch = cleanTouch({
    ...Object.fromEntries(UTM_FIELDS.map(key => [key, urlUtm[key] || previousClick?.[key] || null])),
    fbclid: click,
    fbclid_seen_at: sameClick?.fbclid_seen_at || sameAdReturn?.fbclid_seen_at || now,
    fbc: cleanFbc(getCookie("_fbc"), click, now) || previousClick?.fbc,
    seen_at: now
  }, now);
  let state = {
    first: saved.first || saved.last || currentTouch,
    last: currentTouch || (hasNonMetaClick ? null : saved.last)
  };
  let externalId = getStorage("meta_external_id");
  if (!externalId) {
    externalId = window.crypto?.randomUUID?.() ||
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
      });
    setStorage("meta_external_id", externalId);
  }
  if (currentTouch || hasNonMetaClick) setStorage(STATE_KEY, JSON.stringify(state));

  return function () {
    const now = Date.now();
    const recent = getState(now);
    // Don't attribute a checkout in an already-open tab to a different tab.
    const observed = getCookie("_fbc");
    const last = cleanTouch(state.last, now);
    const first = cleanTouch(state.first, now);
    // A cookie created asynchronously by Pixel is accepted only if it matches
    // the click in that very snapshot. Never derive _fbc from the raw click ID.
    function withCookie(touch) {
      if (!touch) return null;
      const fbc = cleanFbc(observed, touch.fbclid, now);
      return fbc ? { ...touch, fbc } : touch;
    }
    const firstTouch = withCookie(first);
    const lastTouch = withCookie(last);
    if ((firstTouch?.fbc !== first?.fbc) || (lastTouch?.fbc !== last?.fbc)) {
      state = { first: firstTouch, last: lastTouch };
      if (recent.last?.seen_at === last?.seen_at &&
          recent.last?.fbclid === last?.fbclid &&
          recent.last?.utm_content === last?.utm_content) {
        setStorage(STATE_KEY, JSON.stringify(state));
      }
    }
    const clickForMeta = unexpired(lastTouch, now) ? lastTouch : null;
    const fbp = getCookie("_fbp");
    return {
      external_id: externalId,
      fbp: fbp && /^fb\.\d+\.\d{13}\.\d+$/.test(fbp) ? fbp : null,
      fbc: clickForMeta?.fbc || null,
      fbclid: clickForMeta?.fbclid || null,
      fbclid_seen_at: clickForMeta?.fbclid_seen_at || null,
      ...Object.fromEntries(UTM_FIELDS.map(key => [key, lastTouch?.[key] || null])),
      first_seen_at: firstTouch?.seen_at || null,
      last_seen_at: lastTouch?.seen_at || null,
      first_touch: firstTouch,
      last_touch: lastTouch
    };
  };
})();

document.addEventListener("DOMContentLoaded", function () {
  const localPreview = window.APP_CONFIG.localPreview;
  const API_URL = localPreview
    ? new URL("./__preview_checkout", window.location.href).href
    : "https://bayer-1078313683185.europe-west1.run.app";
  const buttons = document.querySelectorAll(".pay-btn");
  const PAGE_LOADED_AT_MS = Date.now();

  if (!buttons.length) return;

  function uuidv4() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      const v = c === "x" ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function getNavigationMetrics() {
    const nav = performance.getEntriesByType?.("navigation")?.[0];
    if (!nav) return null;

    return {
      dom_content_loaded_ms: Math.round(nav.domContentLoadedEventEnd),
      load_event_ms: Math.round(nav.loadEventEnd),
      response_end_ms: Math.round(nav.responseEnd)
    };
  }

  function trackDiagnostic(eventName, details) {
    const attribution = buildKneeShortAttribution();
    const payload = {
      event_name: eventName,
      session_id: attribution.external_id,
      landing_id: window.APP_CONFIG?.landing_id || null,
      pixel_key: window.APP_CONFIG?.pixel_key || null,
      page_url: window.location.origin + window.location.pathname,
      client_event_time_ms: Date.now(),
      attribution,
      details: details || {}
    };

    try {
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(API_URL + "/track", blob);
        return;
      }
    } catch (error) {
      console.warn("sendBeacon unavailable:", error);
    }

    fetch(API_URL + "/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true
    }).catch(function () {});
  }

  let warmupStarted = false;

  function warmPaymentService(reason) {
    if (warmupStarted) return;
    warmupStarted = true;

    const startedAt = performance.now();

    fetch(API_URL + "/health", {
      method: "GET",
      cache: "no-store",
      mode: "cors"
    })
      .then(function (response) {
        console.log("payment service warm-up:", reason, Math.round(performance.now() - startedAt), "ms", response.status);
      })
      .catch(function (error) {
        console.warn("payment service warm-up failed:", error);
        warmupStarted = false;
      });
  }

  window.setTimeout(function () {
    warmPaymentService("page-load");
  }, 800);

  buttons.forEach(function (button) {
    ["pointerenter", "touchstart", "focus"].forEach(function (eventName) {
      button.addEventListener(eventName, function () {
        warmPaymentService(eventName);
      }, { once: true, passive: true });
    });
  });

  function pushBrowserCheckoutEvent(checkoutEventId, orderReference, value, currency) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "meta_initiate_checkout",
      checkout: {
        event_id: checkoutEventId,
        order_ref: orderReference,
        value: Number(value) || 0,
        currency: currency || "UAH"
      }
    });
  }

  const paymentAttempts = new Map();
  let paymentInProgress = false;
  let restorePaymentButton = null;

  window.addEventListener("pageshow", function (event) {
    if (event.persisted) restorePaymentButton?.();
  });

  buttons.forEach(function (btn) {
    btn.addEventListener("click", async function (e) {
      e.preventDefault();
      if (paymentInProgress) return;
      paymentInProgress = true;

      const originalText = btn.textContent;
      restorePaymentButton = function () {
        paymentInProgress = false;
        restorePaymentButton = null;
        btn.textContent = originalText;
        btn.disabled = false;
        btn.classList.remove("is-loading");
        btn.style.pointerEvents = "";
      };
      const productId = btn.dataset.productId;
      const attempt = paymentAttempts.get(productId) || {
        purchaseEventId: uuidv4(),
        checkoutEventId: uuidv4(),
        clickedAtMs: Date.now()
      };
      paymentAttempts.set(productId, attempt);
      const { purchaseEventId, checkoutEventId, clickedAtMs } = attempt;

      trackDiagnostic("payment_button_clicked", {
        product_id: productId,
        checkout_event_id: checkoutEventId,
        purchase_event_id: purchaseEventId,
        page_loaded_at_ms: PAGE_LOADED_AT_MS,
        time_on_page_before_click_ms: clickedAtMs - PAGE_LOADED_AT_MS,
        navigation: getNavigationMetrics()
      });

      const payload = {
        event_id: purchaseEventId,
        purchase_event_id: purchaseEventId,
        checkout_event_id: checkoutEventId,
        landing_id: window.APP_CONFIG?.landing_id || null,
        pixel_key: window.APP_CONFIG?.pixel_key || null,
        product_id: productId,
        event_source_url: window.location.origin + window.location.pathname,
        client_clicked_at_ms: clickedAtMs,
        page_loaded_at_ms: PAGE_LOADED_AT_MS,
        navigation: getNavigationMetrics(),
        attribution: buildKneeShortAttribution()
      };

      try {
        btn.textContent = "Формуємо платіж...";
        btn.disabled = true;
        btn.classList.add("is-loading");
        btn.style.pointerEvents = "none";

        const startedAt = performance.now();

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        let res, data;
        try {
          res = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          if (res.status >= 400 && res.status < 500) paymentAttempts.delete(productId);
          data = await res.json();
        } finally {
          clearTimeout(timeout);
        }

        if (res.ok && data.ok && data.return_url) {
          window.location.assign(data.return_url);
          return;
        }
        if (!res.ok || !data.ok || !data.payment) {
          throw new Error(data.error || "Не вдалося створити оплату");
        }

        const createOrderMs = Math.round(performance.now() - startedAt);

        trackDiagnostic("payment_order_created", {
          product_id: productId,
          order_reference: data.orderReference,
          checkout_event_id: checkoutEventId,
          purchase_event_id: purchaseEventId,
          create_order_client_ms: createOrderMs,
          server_timings: data.diagnostics || null,
          meta_checkout_sent: data.meta_checkout?.ok === true
        });

        // Старий GTM очікує custom event meta_initiate_checkout.
        // Той самий checkout_event_id передається і в браузерний Pixel, і в CAPI для дедуплікації.
        pushBrowserCheckoutEvent(
          checkoutEventId,
          data.orderReference,
          data.value,
          data.currency
        );

        // Server-side InitiateCheckout через CAPI.
        fetch(API_URL + "/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            order_reference: data.orderReference
          }),
          keepalive: true
        })
          .then(async function (response) {
            const result = await response.json();

            console.log("Meta InitiateCheckout CAPI:", {
              status: response.status,
              result: result
            });

            return result;
          })
          .catch(function (error) {
            console.error("Meta InitiateCheckout CAPI error:", error);

            return {
              ok: false,
              error: String(error)
            };
          });

        const payment = data.payment;
        const form = document.createElement("form");
        form.method = "POST";
        form.action = "https://secure.wayforpay.com/pay";

        Object.keys(payment).forEach(function (key) {
          const value = payment[key];

          if (Array.isArray(value)) {
            value.forEach(function (item) {
              const input = document.createElement("input");
              input.type = "hidden";
              input.name = key + "[]";
              input.value = item;
              form.appendChild(input);
            });
          } else {
            const input = document.createElement("input");
            input.type = "hidden";
            input.name = key;
            input.value = value;
            form.appendChild(input);
          }
        });

        form.hidden = true;
        form.setAttribute("data-clarity-mask", "true");
        document.body.appendChild(form);

        trackDiagnostic("payment_form_submitted", {
          product_id: productId,
          order_reference: data.orderReference,
          checkout_event_id: checkoutEventId,
          purchase_event_id: purchaseEventId,
          total_client_ms_from_click: Date.now() - clickedAtMs
        });

        // A short delay gives the diagnostic beacon and dataLayer event time to leave the page.
        window.setTimeout(function () {
          trackDiagnostic("payment_redirect_started", {
            product_id: productId,
            order_reference: data.orderReference,
            checkout_event_id: checkoutEventId,
            purchase_event_id: purchaseEventId,
            total_client_ms_from_click: Date.now() - clickedAtMs
          });
          form.submit();
        }, 100);

      } catch (error) {
        console.error("Помилка create-order/payment:", error);

        trackDiagnostic("payment_error", {
          product_id: productId,
          checkout_event_id: checkoutEventId,
          purchase_event_id: purchaseEventId,
          message: String(error?.message || error)
        });

        restorePaymentButton?.();
        alert(localPreview
          ? "Локальний перегляд. Для перевірки оплати потрібна тестова відповідь."
          : "Не вдалося створити оплату. Спробуйте ще раз.");
      }
    });
  });
});
