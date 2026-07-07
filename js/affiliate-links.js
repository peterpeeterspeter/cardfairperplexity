/* =========================================================
   CardFair - Centralized Affiliate Link Manager
   ---------------------------------------------------------
   Wraps outbound credit-card "apply" links so that:

     1. Their href is rewritten to a first-party /go/[slug] URL
        (keeps the destination opaque to crawlers & competitors).
     2. rel="sponsored nofollow noopener noreferrer" is injected
        for FTC / search-engine compliance.
     3. Every click is tracked via CardFairAnalytics and (optionally)
        sent to a server-side click endpoint.
     4. The user is sent to the real destination without needing a
        backend redirect (JS resolves the slug → destination).

   Existing links are processed on load; links added later (e.g. the
   quiz recommendations rendered by app.js) are picked up by a
   MutationObserver and click delegation.

   NOTE: For no-JS visitors the /go/[slug] href requires a server-side
   redirect (a Vercel rewrite/edge function that maps slug → url using
   the REGISTRY below). JS-enabled visitors are redirected client-side.
   ========================================================= */

(function () {
  'use strict';

  // ---- Configuration --------------------------------------------------
  // Optional server endpoint that records clicks (fire-and-forget).
  // Leave as '' to disable server-side tracking; analytics still fires.
  var CLICK_TRACK_ENDPOINT = ''; // e.g. '/api/track-click'

  var REDIRECT_PREFIX = '/go/';

  // ---- Affiliate registry ---------------------------------------------
  // slug -> { url, name, issuer }
  // Slugs mirror data/cards.json apply URLs and the quiz recommendation
  // links generated in app.js.
  var REGISTRY = {
    'capital-one-platinum': {
      url: 'https://www.capitalone.com/credit-cards/platinum/',
      name: 'Capital One Platinum',
      issuer: 'Capital One'
    },
    'capital-one-quicksilverone': {
      url: 'https://www.capitalone.com/credit-cards/quicksilverone/',
      name: 'Capital One QuicksilverOne',
      issuer: 'Capital One'
    },
    'capital-one-savorone-fair': {
      url: 'https://www.capitalone.com/credit-cards/savorone-dining-rewards/',
      name: 'Capital One SavorOne for Fair Credit',
      issuer: 'Capital One'
    },
    'discover-it-secured': {
      url: 'https://www.discover.com/credit-cards/secured-credit-card/',
      name: 'Discover it Secured',
      issuer: 'Discover'
    },
    'capital-one-quicksilver-secured': {
      url: 'https://www.capitalone.com/credit-cards/quicksilver-secured/',
      name: 'Capital One Quicksilver Secured',
      issuer: 'Capital One'
    },
    'capital-one-platinum-secured': {
      url: 'https://www.capitalone.com/credit-cards/platinum-secured/',
      name: 'Capital One Platinum Secured',
      issuer: 'Capital One'
    },
    'petal-1': {
      url: 'https://www.petalcard.com/petal-1',
      name: 'Petal 1 Visa',
      issuer: 'Petal'
    },
    'avant-cashback': {
      url: 'https://www.avant.com/credit-cards',
      name: 'Avant Cashback Rewards',
      issuer: 'Avant'
    },
    'credit-one-secured': {
      url: 'https://www.creditonebank.com/credit-cards/secured',
      name: 'Credit One Bank Secured',
      issuer: 'Credit One'
    },
    'first-progress-select': {
      url: 'https://www.firstprogress.com',
      name: 'First Progress Select Secured',
      issuer: 'First Progress'
    }
  };

  // Reverse lookup: normalized destination URL -> slug
  var URL_TO_SLUG = {};
  (function buildReverse() {
    Object.keys(REGISTRY).forEach(function (slug) {
      URL_TO_SLUG[normalizeUrl(REGISTRY[slug].url)] = slug;
    });
  })();

  // ---- Helpers ---------------------------------------------------------
  function normalizeUrl(u) {
    if (!u) return '';
    var v = String(u).trim();
    // Strip trailing slash + ignore trailing query/hash noise for matching.
    return v.replace(/[/?#]+$/, '').toLowerCase();
  }

  function slugFromUrl(u) {
    return URL_TO_SLUG[normalizeUrl(u)] || null;
  }

  function resolveDestination(slug) {
    var entry = REGISTRY[slug];
    return entry ? entry.url : null;
  }

  function isValidSlug(slug) {
    return Object.prototype.hasOwnProperty.call(REGISTRY, slug);
  }

  /** Build the first-party redirect URL for a slug. */
  function getRedirectUrl(slug) {
    return REDIRECT_PREFIX + encodeURIComponent(slug);
  }

  /** Merge sponsored rel tokens, preserving any existing ones. */
  function injectRel(el) {
    var required = ['sponsored', 'nofollow', 'noopener', 'noreferrer'];
    var existing = (el.getAttribute('rel') || '').trim().split(/\s+/);
    var set = {};
    existing.forEach(function (t) { if (t) set[t.toLowerCase()] = true; });
    required.forEach(function (t) { set[t] = true; });
    el.setAttribute('rel', Object.keys(set).join(' '));
  }

  function analytics() {
    return window.CardFairAnalytics;
  }

  /** Fire-and-forget server-side click record (sendBeacon / fetch keepalive). */
  function recordClickServer(payload) {
    if (!CLICK_TRACK_ENDPOINT) return;
    try {
      var body = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: 'application/json' });
        navigator.sendBeacon(CLICK_TRACK_ENDPOINT, blob);
        return;
      }
      fetch(CLICK_TRACK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        keepalive: true,
        credentials: 'omit'
      }).catch(function () { /* ignore */ });
    } catch (e) { /* tracking must never break navigation */ }
  }

  // ---- Per-link processing --------------------------------------------
  /**
   * Determine the affiliate slug for an anchor and rewrite it.
   * Resolved slug priority:
   *   1. data-slug attribute        (explicit opt-in)
   *   2. existing href that is already /go/[slug]
   *   3. existing href matching a registry destination URL
   * Returns the slug if the link is an affiliate link, else null.
   */
  function processLink(el) {
    if (!el || el.tagName !== 'A') return null;
    if (el.getAttribute('data-affiliate-processed') === '1') {
      return el.getAttribute('data-slug') || null;
    }

    var slug = null;
    var href = el.getAttribute('href') || '';

    // 1. Explicit slug attribute
    if (!slug) {
      var explicit = el.getAttribute('data-slug');
      if (explicit && isValidSlug(explicit)) slug = explicit;
    }

    // 2. Already a /go/[slug] href
    if (!slug) {
      var m = href.match(new RegExp('^' + REDIRECT_PREFIX.replace('/', '\\/') + '([^/?#]+)'));
      if (m && isValidSlug(decodeURIComponent(m[1]))) slug = decodeURIComponent(m[1]);
    }

    // 3. Destination URL in registry
    if (!slug) {
      slug = slugFromUrl(href);
    }

    if (!slug) return null; // not an affiliate link

    // Rewrite href to first-party redirect URL + inject compliant rel.
    el.setAttribute('href', getRedirectUrl(slug));
    el.setAttribute('data-slug', slug);
    el.setAttribute('data-affiliate-link', '1');
    injectRel(el);
    if (!el.target) el.target = '_blank';
    el.setAttribute('data-affiliate-processed', '1');
    return slug;
  }

  function processAll(root) {
    var scope = root || document;
    var anchors = scope.querySelectorAll('a[href]');
    for (var i = 0; i < anchors.length; i++) {
      processLink(anchors[i]);
    }
  }

  // ---- Click tracking + resolution (delegation) -----------------------
  function handleClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('a[data-affiliate-link]') : null;
    if (!el) return;

    var slug = el.getAttribute('data-slug');
    var entry = slug ? REGISTRY[slug] : null;
    var destination = entry ? entry.url : null;

    // Determine where on the page the link sits (for analytics context).
    var location = 'card-list';
    if (el.closest('#quizResultCards')) location = 'quiz-result';
    else if (el.closest('.card-item')) location = 'card-grid';
    else if (el.closest('.cta-section')) location = 'cta';

    // 1) Analytics event
    if (analytics() && analytics().affiliateClick) {
      analytics().affiliateClick(slug, entry ? entry.name : '', location);
    }

    // 2) Server-side click record
    recordClickServer({
      slug: slug,
      card: entry ? entry.name : '',
      issuer: entry ? entry.issuer : '',
      location: location,
      path: window.location.pathname,
      ts: Date.now()
    });

    // 3) Resolve the real destination client-side so the link works
    //    without a backend redirect. Honour modifier clicks (let the
    //    browser open /go/[slug] in a new tab when requested).
    var modifier = e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1;
    if (modifier || !destination) return; // default browser behaviour

    e.preventDefault();
    if (el.target === '_blank') {
      var w = window.open(destination, '_blank', 'noopener,noreferrer');
      if (!w) window.location.href = destination; // popup blocked → same tab
    } else {
      window.location.href = destination;
    }
  }

  // ---- MutationObserver: process links added later --------------------
  function observe() {
    if (!('MutationObserver' in window)) return;
    var mo = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType !== 1) continue;
          if (node.tagName === 'A') processLink(node);
          else if (node.querySelectorAll) processAll(node);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  // ---- Public API ------------------------------------------------------
  var Links = {
    /** Resolve the destination URL for a slug. */
    resolve: resolveDestination,
    /** Get the /go/[slug] URL for a slug. */
    url: getRedirectUrl,
    /** Look up a slug from a destination URL. */
    slugFromUrl: slugFromUrl,
    /** Register a new affiliate link at runtime. */
    register: function (slug, url, meta) {
      if (!slug || !url) return false;
      REGISTRY[slug] = Object.assign({ url: url }, meta || {});
      URL_TO_SLUG[normalizeUrl(url)] = slug;
      return true;
    },
    /** Programmatic go: track + navigate to a slug's destination. */
    go: function (slug, newTab) {
      var entry = REGISTRY[slug];
      if (!entry) return false;
      var location = 'programmatic';
      if (analytics() && analytics().affiliateClick) {
        analytics().affiliateClick(slug, entry.name, location);
      }
      recordClickServer({
        slug: slug, card: entry.name, issuer: entry.issuer,
        location: location, path: window.location.pathname, ts: Date.now()
      });
      var dest = entry.url;
      if (newTab) window.open(dest, '_blank', 'noopener,noreferrer');
      else window.location.href = dest;
      return true;
    },
    /** Re-scan the document (or a subtree) for affiliate links. */
    refresh: processAll,
    /** Expose the registry (read-only copy) for debugging. */
    registry: function () {
      var copy = {};
      Object.keys(REGISTRY).forEach(function (k) { copy[k] = REGISTRY[k]; });
      return copy;
    }
  };

  // ---- Boot ------------------------------------------------------------
  function boot() {
    processAll(document);
    observe();
    document.addEventListener('click', handleClick, true);
    // Re-process after window load in case late markup arrives.
    if (document.readyState === 'complete') return;
    window.addEventListener('load', function () { processAll(document); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.CardFairLinks = Links;
})();
