/* =========================================================
   CardFair - Analytics (Google Analytics 4)
   ---------------------------------------------------------
   Loads gtag.js with a placeholder measurement ID and exposes
   a small, safe event-tracking API used across the site.

   MEASUREMENT_ID is a placeholder - swap in the real GA4 ID
   before going live. Even with the placeholder, the module
   never throws: events are pushed to dataLayer regardless of
   whether the network library loads or is blocked.
   ========================================================= */

(function () {
  'use strict';

  // ---- Configuration ---------------------------------------------------
  // TODO: replace with the real GA4 Measurement ID (format G-XXXXXXXX).
  var MEASUREMENT_ID = 'G-4M48TER003';

  // ---- Bootstrap gtag / dataLayer -------------------------------------
  // Establish dataLayer + gtag BEFORE injecting the library so that
  // queued commands are replayed once (or if) the script loads.
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function () { window.dataLayer.push(arguments); };
  }

  try {
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      send_page_view: true,
      anonymize_ip: true
    });
  } catch (e) { /* gtag push is queue-only; ignore */ }

  // ---- Inject the GA4 library (async, non-blocking) -------------------
  // A bad/blocked URL simply fails to load - all local APIs still work
  // because they only push into dataLayer.
  try {
    var existing = document.querySelector(
      'script[src^="https://www.googletagmanager.com/gtag/js"]'
    );
    if (!existing) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
      s.onerror = function () { /* blocked or unreachable - fail silent */ };
      document.head.appendChild(s);
    }
  } catch (e) { /* ignore injection errors */ }

  // ---- Internal helpers ------------------------------------------------
  function safe(name, params) {
    try {
      window.gtag('event', name, params || {});
    } catch (e) { /* never let analytics break UX */ }
  }

  // Normalize a value into something GA-friendly (strings/numbers/bools).
  function clean(obj) {
    if (!obj || typeof obj !== 'object') return {};
    var out = {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var v = obj[k];
      if (v === null || v === undefined) continue;
      var t = typeof v;
      if (t === 'string' || t === 'number' || t === 'boolean') {
        out[k] = t === 'string' ? v.slice(0, 100) : v;
      } else {
        out[k] = String(v).slice(0, 100);
      }
    }
    return out;
  }

  function safeLocation(segment) {
    try {
      if (segment === 'path') return window.location.pathname;
      if (segment === 'host') return window.location.hostname;
      return window.location.pathname;
    } catch (e) { return ''; }
  }

  // ---- Public API ------------------------------------------------------
  var Analytics = {
    /** Raw GA4 event. */
    event: function (name, params) {
      safe(name, clean(params));
      return Analytics;
    },

    /** Manual / SPA page view. */
    pageView: function (path, title) {
      safe('page_view', clean({
        page_location: window.location.href,
        page_path: path || safeLocation('path'),
        page_title: title || (document.title || '')
      }));
      return Analytics;
    },

    /** Outbound / affiliate click. */
    affiliateClick: function (slug, cardName, location) {
      safe('affiliate_click', clean({
        link_slug: slug,
        card_name: cardName,
        link_location: location || 'card-list',
        page_path: safeLocation('path')
      }));
      return Analytics;
    },

    /** Generic outbound (non-affiliate) link click. */
    outboundClick: function (url) {
      safe('outbound_click', clean({ link_url: url, page_path: safeLocation('path') }));
      return Analytics;
    },

    /** Successful email capture. */
    emailCapture: function (source, method) {
      safe('email_capture', clean({
        capture_source: source || 'newsletter-form',
        capture_method: method || 'submit',
        page_path: safeLocation('path')
      }));
      return Analytics;
    },

    /** Email capture form error (invalid / rejected). */
    emailError: function (source, reason) {
      safe('email_capture_error', clean({
        capture_source: source || 'newsletter-form',
        error_reason: reason || 'invalid',
        page_path: safeLocation('path')
      }));
      return Analytics;
    },

    /** Quiz completion with the recommended cards. */
    quizComplete: function (results) {
      var slugs = [];
      var names = [];
      if (Array.isArray(results)) {
        for (var i = 0; i < results.length; i++) {
          if (results[i] && results[i].slug) slugs.push(results[i].slug);
          if (results[i] && results[i].name) names.push(results[i].name);
        }
      }
      safe('quiz_complete', clean({
        recommendation_count: slugs.length,
        recommendation_slugs: slugs.join(','),
        recommendation_names: names.join(','),
        page_path: safeLocation('path')
      }));
      return Analytics;
    },

    /** Engagement / interaction events (e.g. filter usage, FAQ open). */
    engage: function (action, label) {
      safe('engagement', clean({
        engagement_action: action,
        engagement_label: label,
        page_path: safeLocation('path')
      }));
      return Analytics;
    },

    /** Expose the configured measurement ID (read-only convenience). */
    measurementId: function () { return MEASUREMENT_ID; }
  };

  // ---- Auto: scroll-depth milestones ----------------------------------
  // Fires a single `scroll_depth` event at 25/50/75/100% of page height.
  (function () {
    var milestones = { 25: false, 50: false, 75: false, 100: false };
    var ticking = false;

    function pct() {
      var h = document.documentElement;
      var scrollTop = (window.pageYOffset || h.scrollTop || 0);
      var max = (document.body.scrollHeight || 0) - (window.innerHeight || 0);
      if (max <= 0) return 100;
      var p = Math.min(100, Math.max(0, Math.round((scrollTop / max) * 100)));
      return p;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      // rAF-free throttle via setTimeout is enough for milestone tracking.
      setTimeout(function () {
        ticking = false;
        var p = pct();
        Object.keys(milestones).forEach(function (m) {
          if (!milestones[m] && p >= parseInt(m, 10)) {
            milestones[m] = true;
            safe('scroll_depth', clean({
              depth_percent: parseInt(m, 10),
              page_path: safeLocation('path')
            }));
          }
        });
      }, 150);
    }

    try {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
    } catch (e) { /* ignore */ }
  })();

  // ---- Export ----------------------------------------------------------
  window.CardFairAnalytics = Analytics;
})();
