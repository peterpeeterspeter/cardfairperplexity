/* =========================================================
   CardFair — Email Capture (Newsletter + Quiz Gate)
   ---------------------------------------------------------
   Replaces the stub `handleSubscribe` in app.js with a real
   handler that:

     1. Validates the email address.
     2. Persists the address + subscription state to localStorage
        so returning visitors are recognised and not re-prompted.
     3. POSTs the subscription to a webhook (placeholder URL) using
        sendBeacon / fetch keepalive so it survives navigation.
     4. Fires CardFairAnalytics events (success + errors).
     5. Gates the quiz results behind an email capture for users who
        have not yet subscribed (self-contained, no app.js edits).

   Exposes window.CardFairEmail and (re)defines window.handleSubscribe
   so the existing inline `onsubmit="... handleSubscribe(this) ..."`
   markup keeps working unchanged.
   ========================================================= */

(function () {
  'use strict';

  // ---- Configuration --------------------------------------------------
  // TODO: replace with the real newsletter webhook (ConvertKit, Mailchimp,
  // Zapier, or a serverless function). Leave as '' to run in offline/demo
  // mode (local-only, no network call).
  var WEBHOOK_URL = ''; // e.g. 'https://hooks.zapier.com/hooks/catch/XXXXX/yyyyy'

  var SOURCE_NEWSLETTER = 'newsletter-form';
  var SOURCE_QUIZ_GATE = 'quiz-gate';

  // localStorage keys (namespaced to avoid collisions).
  var LS_EMAIL = 'cf_subscriber_email';
  var LS_STATUS = 'cf_subscriber_status';   // 'subscribed'
  var LS_AT = 'cf_subscribed_at';           // ISO timestamp
  var LS_SOURCE = 'cf_subscriber_source';

  // ---- Storage helpers (private-mode safe) ----------------------------
  var store = {
    get: function (key) {
      try { return window.localStorage.getItem(key); } catch (e) { return null; }
    },
    set: function (key, val) {
      try { window.localStorage.setItem(key, val); return true; } catch (e) { return false; }
    }
  };

  // ---- Validation ------------------------------------------------------
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function isValidEmail(email) {
    return typeof email === 'string' && EMAIL_RE.test(email.trim());
  }

  // ---- Webhook delivery (fire-and-forget) -----------------------------
  function postToWebhook(payload, onSuccess, onError) {
    if (!WEBHOOK_URL) {
      // Offline/demo mode: succeed locally without a network call.
      if (onSuccess) onSuccess({ ok: true, offline: true });
      return;
    }
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        // sendBeacon can't report failure cleanly; treat send as best-effort.
        var blob = new Blob([body], { type: 'application/json' });
        var queued = navigator.sendBeacon(WEBHOOK_URL, blob);
        if (queued) { if (onSuccess) onSuccess({ ok: true, queued: true }); return; }
      }
      fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body,
        keepalive: true,
        credentials: 'omit'
      }).then(function (res) {
        if (res.ok) { if (onSuccess) onSuccess({ ok: true, status: res.status }); }
        else { if (onError) onError(new Error('HTTP ' + res.status)); }
      }).catch(function (err) { if (onError) onError(err); });
    } catch (e) {
      if (onError) onError(e);
    }
  }

  // ---- Core subscribe flow --------------------------------------------
  function analytics() { return window.CardFairAnalytics; }

  /**
   * Subscribe an email address.
   * @param {string} email
   * @param {object} [opts] { source, onDone, onError }
   * @returns {boolean} true if a (re)subscribe was attempted.
   */
  function subscribe(email, opts) {
    opts = opts || {};
    var source = opts.source || SOURCE_NEWSLETTER;
    var onDone = opts.onDone;
    var onError = opts.onError;

    email = (email || '').trim();
    if (!isValidEmail(email)) {
      if (analytics() && analytics().emailError) analytics().emailError(source, 'invalid');
      if (onError) onError(new Error('invalid-email'));
      return false;
    }

    var already = store.get(LS_EMAIL) === email && store.get(LS_STATUS) === 'subscribed';
    var payload = {
      email: email,
      source: source,
      path: window.location.pathname,
      ts: new Date().toISOString(),
      returning: already ? 1 : 0
    };

    // Optimistic local persistence — the UI reflects success immediately.
    store.set(LS_EMAIL, email);
    store.set(LS_STATUS, 'subscribed');
    store.set(LS_AT, payload.ts);
    store.set(LS_SOURCE, source);

    postToWebhook(payload,
      function () {
        if (analytics() && analytics().emailCapture) {
          analytics().emailCapture(source, already ? 'resubscribe' : 'submit');
        }
        if (onDone) onDone({ email: email, returning: already });
      },
      function (err) {
        // Network failure: we still stored locally, but flag the error.
        if (analytics() && analytics().emailError) analytics().emailError(source, 'network');
        if (onError) onError(err);
      }
    );
    return true;
  }

  function getEmail() { return store.get(LS_EMAIL) || ''; }
  function isSubscribed() { return store.get(LS_STATUS) === 'subscribed'; }
  function subscribedAt() { return store.get(LS_AT) || null; }

  // ---- Form wiring -----------------------------------------------------
  /**
   * Replacement for the legacy handleSubscribe(form). Called from the
   * inline onsubmit handler on .cta-form. Validates, subscribes, and
   * swaps the form for a confirmation message.
   */
  function handleForm(form) {
    if (!form) return;
    var input = form.querySelector('input[type="email"]');
    var email = input ? input.value : '';
    var button = form.querySelector('button[type="submit"], button');

    if (!isValidEmail(email)) {
      showMessage(form, 'Please enter a valid email address.', 'error');
      if (analytics() && analytics().emailError) analytics().emailError(SOURCE_NEWSLETTER, 'invalid');
      if (input) { try { input.focus(); input.select(); } catch (e) {} }
      return false;
    }

    if (button) button.disabled = true;

    subscribe(email, {
      source: SOURCE_NEWSLETTER,
      onDone: function () {
        showMessage(form,
          isReturningMessage(email),
          'success'
        );
      },
      onError: function () {
        if (button) button.disabled = false;
        // Still locally stored — reassure the user.
        showMessage(form,
          "You're on the list! If you don't get a confirmation, try again later.",
          'success'
        );
      }
    });
    return false;
  }

  function isReturningMessage(email) {
    return '✓ Thank you' + (isSubscribed() && getEmail() === email ? ' — check your inbox to confirm.' : '! Check your inbox to confirm.');
  }

  /** Swap a form's inner content for a status message. */
  function showMessage(form, text, type) {
    var color = type === 'error' ? '#ff6b6b' : '#ffffff';
    var html =
      '<p role="status" style="color:' + color + ';font-size:var(--text-base,1rem);' +
      'font-weight:600;margin:0;">' + escapeHtml(text) + '</p>';
    try {
      form.innerHTML = html;
    } catch (e) { /* ignore */ }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Wire all newsletter forms (progressive enhancement; the inline
  // onsubmit remains the primary handler, this is a resilient backup).
  function wireForms() {
    var forms = document.querySelectorAll('form.cta-form');
    for (var i = 0; i < forms.length; i++) {
      (function (f) {
        if (f.getAttribute('data-cf-wired') === '1') return;
        f.setAttribute('data-cf-wired', '1');
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          handleForm(f);
        });
      })(forms[i]);
    }
  }

  // ---- Quiz email gate ------------------------------------------------
  /**
   * When the quiz results (#quizResultCards) are populated by app.js and
   * the visitor has not yet subscribed, overlay an email gate over the
   * recommendations. Once subscribed (or if already subscribed), reveal
   * the results. Self-contained — no edits to app.js required.
   */
  var gateActive = false;

  function shouldGate() {
    return !isSubscribed();
  }

  function createGate(targetEl) {
    var card = document.createElement('div');
    card.className = 'quiz__email-gate';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Enter your email to see your matches');
    card.style.cssText = [
      'position:absolute', 'inset:0', 'display:flex',
      'align-items:center', 'justify-content:center',
      'background:rgba(27,79,114,0.97)', 'padding:24px', 'z-index:20',
      'border-radius:var(--radius-md,12px)'
    ].join(';');

    var inner = document.createElement('div');
    inner.style.cssText = 'max-width:380px;width:100%;text-align:center;color:#fff;';
    inner.innerHTML =
      '<h4 style="font-size:1.25rem;margin:0 0 8px;color:#fff;">See your top matches</h4>' +
      '<p style="opacity:.85;font-size:.95rem;margin:0 0 16px;">Enter your email and we\'ll show your personalized card recommendations.</p>' +
      '<form class="quiz-gate__form" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">' +
      '<input type="email" required placeholder="you@email.com" aria-label="Email address" ' +
      'style="flex:1 1 200px;min-width:0;padding:10px 12px;border-radius:8px;border:none;font-size:1rem;">' +
      '<button type="submit" class="btn btn--accent" style="flex:0 0 auto;">Show Matches</button>' +
      '</form>' +
      '<button type="button" class="quiz-gate__skip" style="background:none;border:none;color:#fff;opacity:.7;' +
      'font-size:.85rem;margin-top:12px;cursor:pointer;text-decoration:underline;">No thanks, just show me</button>' +
      '<p style="opacity:.6;font-size:.75rem;margin:12px 0 0;">No spam, ever. Unsubscribe anytime.</p>';

    card.appendChild(inner);

    var form = inner.querySelector('.quiz-gate__form');
    var skip = inner.querySelector('.quiz-gate__skip');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.querySelector('input[type="email"]').value;
      if (!isValidEmail(email)) {
        flash(form, 'Please enter a valid email.');
        if (analytics() && analytics().emailError) analytics().emailError(SOURCE_QUIZ_GATE, 'invalid');
        return;
      }
      var btn = form.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = '…'; }
      subscribe(email, {
        source: SOURCE_QUIZ_GATE,
        onDone: function () { removeGate(targetEl); revealCards(); },
        onError: function () {
          // Locally persisted; reveal anyway.
          removeGate(targetEl); revealCards();
        }
      });
    });

    skip.addEventListener('click', function () {
      if (analytics() && analytics().engage) analytics().engage('quiz_gate_skip', 'skip');
      removeGate(targetEl);
      revealCards();
    });

    return card;
  }

  function flash(form, msg) {
    var existing = form.querySelector('.quiz-gate__err');
    if (!existing) {
      existing = document.createElement('p');
      existing.className = 'quiz-gate__err';
      existing.style.cssText = 'color:#ffd1d1;font-size:.8rem;margin:8px 0 0;width:100%;';
      form.appendChild(existing);
    }
    existing.textContent = msg;
  }

  function ensureWrapper(targetEl) {
    if (getComputedStyle(targetEl).position === 'static') {
      targetEl.style.position = 'relative';
    }
    return targetEl;
  }

  function applyGate(targetEl) {
    if (gateActive) return;
    if (!shouldGate()) return;
    ensureWrapper(targetEl);
    targetEl.appendChild(createGate(targetEl));
    // Hide the recommendation cards behind the gate.
    Array.prototype.forEach.call(targetEl.children, function (child) {
      if (!child.classList.contains('quiz__email-gate')) {
        child.style.visibility = 'hidden';
      }
    });
    gateActive = true;
    if (analytics() && analytics().engage) analytics().engage('quiz_gate_shown', 'impression');
  }

  function removeGate(targetEl) {
    var gate = targetEl.querySelector('.quiz__email-gate');
    if (gate) gate.remove();
    gateActive = false;
  }

  function revealCards(targetEl) {
    var el = targetEl || document.getElementById('quizResultCards');
    if (!el) return;
    Array.prototype.forEach.call(el.children, function (child) {
      child.style.visibility = '';
    });
  }

  function watchQuizResults() {
    var target = document.getElementById('quizResultCards');
    if (!target || !('MutationObserver' in window)) return;

    var mo = new MutationObserver(function () {
      // Results are considered "shown" once CardFairLinks-eligible
      // recommendation anchors (or any children) appear.
      var hasContent = target.children.length > 0;
      if (hasContent && !gateActive && shouldGate()) {
        applyGate(target);
      }
    });
    mo.observe(target, { childList: true, subtree: false });

    // If results already present on boot and the user isn't subscribed.
    if (target.children.length > 0 && shouldGate()) applyGate(target);
  }

  // ---- Public API ------------------------------------------------------
  var Email = {
    subscribe: subscribe,
    isSubscribed: isSubscribed,
    getEmail: getEmail,
    subscribedAt: subscribedAt,
    isValidEmail: isValidEmail,
    /** Release the quiz gate manually (e.g. after a successful capture elsewhere). */
    unlockQuiz: function () {
      var target = document.getElementById('quizResultCards');
      if (target) { removeGate(target); revealCards(target); }
    },
    /** Expose the configured webhook (read-only). */
    webhookConfigured: function () { return !!WEBHOOK_URL; }
  };

  // ---- Boot ------------------------------------------------------------
  function boot() {
    wireForms();
    watchQuizResults();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // Define the global handler expected by the inline onsubmit markup.
  // (This supersedes the legacy stub previously living in app.js.)
  window.handleSubscribe = handleForm;
  // Expose the module.
  window.CardFairEmail = Email;
})();
