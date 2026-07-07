/* =========================================================
   CardFair - Application Logic
   ========================================================= */

// ---- Dark Mode Toggle ----
(function () {
  const toggle = document.querySelector('[data-theme-toggle]');
  const root = document.documentElement;
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.setAttribute('data-theme', theme);
  updateToggleIcon();

  toggle && toggle.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', theme);
    toggle.setAttribute('aria-label', 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode');
    updateToggleIcon();
  });

  function updateToggleIcon() {
    if (!toggle) return;
    toggle.innerHTML = theme === 'dark'
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }
})();

// ---- Header Scroll Behavior ----
(function () {
  const header = document.getElementById('header');
  let lastScroll = 0;
  window.addEventListener('scroll', () => {
    const curr = window.scrollY;
    header.classList.toggle('header--scrolled', curr > 20);
    lastScroll = curr;
  }, { passive: true });
})();

// ---- Scroll Reveal ----
(function () {
  const els = document.querySelectorAll('.reveal');
  if (!els.length) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('visible');
        observer.unobserve(e.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  els.forEach(el => observer.observe(el));
})();

// ---- Card Filters ----
(function () {
  const filters = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.card-item');
  filters.forEach(btn => {
    btn.addEventListener('click', () => {
      filters.forEach(f => f.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      cards.forEach(card => {
        if (filter === 'all') {
          card.style.display = '';
        } else {
          const types = card.dataset.type || '';
          card.style.display = types.includes(filter) ? '' : 'none';
        }
      });
    });
  });
})();

// ---- Quiz Logic ----
(function () {
  const container = document.getElementById('quizContainer');
  if (!container) return;
  const steps = container.querySelectorAll('.quiz__step');
  const dots = container.querySelectorAll('.quiz__progress-dot');
  const prevBtn = document.getElementById('quizPrev');
  const nextBtn = document.getElementById('quizNext');
  let current = 1;
  const answers = {};

  container.addEventListener('click', (e) => {
    const option = e.target.closest('.quiz__option');
    if (!option) return;
    const step = option.closest('.quiz__step');
    step.querySelectorAll('.quiz__option').forEach(o => o.classList.remove('selected'));
    option.classList.add('selected');
    answers[current] = option.dataset.value;

    // Auto-advance after selection
    setTimeout(() => {
      if (current < 5) {
        goToStep(current + 1);
      } else {
        showResult();
      }
    }, 300);
  });

  prevBtn.addEventListener('click', () => {
    if (current > 1) goToStep(current - 1);
  });
  nextBtn.addEventListener('click', () => {
    if (current < 5) goToStep(current + 1);
    else showResult();
  });

  function goToStep(n) {
    current = n;
    steps.forEach(s => s.classList.remove('active'));
    const target = container.querySelector(`.quiz__step[data-step="${n}"]`);
    if (target) target.classList.add('active');
    dots.forEach(d => {
      const s = parseInt(d.dataset.step);
      d.classList.remove('current', 'completed');
      if (s < n) d.classList.add('completed');
      if (s === n) d.classList.add('current');
    });
    prevBtn.style.visibility = n > 1 ? 'visible' : 'hidden';
    nextBtn.style.display = answers[n] ? '' : 'none';
  }

  function showResult() {
    steps.forEach(s => s.classList.remove('active'));
    container.querySelector('.quiz__step[data-step="result"]').classList.add('active');
    dots.forEach(d => d.classList.add('completed'));
    prevBtn.style.visibility = 'hidden';
    nextBtn.style.display = 'none';

    const score = answers[1] || 'not-sure';
    const deposit = answers[2] || 'no';
    const priority = answers[3] || 'build';
    const denials = answers[4] || 'no-denial';

    const recs = getRecommendations(score, deposit, priority, denials);
    const title = document.getElementById('quizResultTitle');
    const text = document.getElementById('quizResultText');
    const cardsDiv = document.getElementById('quizResultCards');

    title.textContent = 'Your Top ' + recs.length + ' Matches';
    text.textContent = 'Based on your profile, these cards have the best combination of approval odds and features for you.';

    cardsDiv.innerHTML = recs.map(r => `
      <div class="quiz__rec-card">
        <div>
          <div class="quiz__rec-card-name">${r.name}</div>
          <div class="quiz__rec-card-reason">${r.reason}</div>
        </div>
        <a href="${r.link}" target="_blank" rel="noopener noreferrer" class="btn btn--accent btn--sm">Apply</a>
      </div>
    `).join('');
  }

  function getRecommendations(score, deposit, priority, denials) {
    const allCards = [
      { name: 'Discover it Secured', reason: 'Best cash back + first-year match', link: 'https://www.discover.com/credit-cards/secured-credit-card/', type: 'secured', fee: 0, cashback: true, lowAPR: false, approval: 95 },
      { name: 'Capital One Platinum', reason: 'No annual fee, automatic credit line reviews', link: 'https://www.capitalone.com/credit-cards/platinum/', type: 'unsecured', fee: 0, cashback: false, lowAPR: false, approval: 78 },
      { name: 'Capital One QuicksilverOne', reason: '1.5% cash back on everything', link: 'https://www.capitalone.com/credit-cards/quicksilverone/', type: 'unsecured', fee: 39, cashback: true, lowAPR: false, approval: 72 },
      { name: 'Capital One Quicksilver Secured', reason: '1.5% cash back, no annual fee, secured', link: 'https://www.capitalone.com/credit-cards/quicksilver-secured/', type: 'secured', fee: 0, cashback: true, lowAPR: false, approval: 90 },
      { name: 'Capital One Platinum Secured', reason: 'Deposit as low as $49', link: 'https://www.capitalone.com/credit-cards/platinum-secured/', type: 'secured', fee: 0, cashback: false, lowAPR: false, approval: 88 },
      { name: 'Petal 1 Visa', reason: 'No deposit, uses cash flow data', link: 'https://www.petalcard.com/petal-1', type: 'unsecured', fee: 0, cashback: true, lowAPR: false, approval: 65 },
      { name: 'Avant Cashback Rewards', reason: '2% cash back, no annual fee', link: 'https://www.avant.com/credit-cards', type: 'unsecured', fee: 0, cashback: true, lowAPR: false, approval: 70 },
      { name: 'First Progress Select Secured', reason: 'Lowest APR at 17.49%, no credit check', link: 'https://www.firstprogress.com', type: 'secured', fee: 39, cashback: true, lowAPR: true, approval: 95 },
      { name: 'Credit One Bank Secured', reason: '1% cash back, no annual fee', link: 'https://www.creditonebank.com/credit-cards/secured', type: 'secured', fee: 0, cashback: true, lowAPR: false, approval: 85 },
      { name: 'Capital One SavorOne for Fair Credit', reason: '3% back on dining & entertainment', link: 'https://www.capitalone.com/credit-cards/savorone-dining-rewards/', type: 'unsecured', fee: 39, cashback: true, lowAPR: false, approval: 68 },
    ];

    let scored = allCards.map(card => {
      let s = card.approval;
      // Deposit preference
      if (deposit === 'no' && card.type === 'secured') s -= 20;
      if ((deposit === 'yes-200' || deposit === 'yes-500') && card.type === 'secured') s += 10;
      // Priority
      if (priority === 'cashback' && card.cashback) s += 15;
      if (priority === 'no-fee' && card.fee === 0) s += 15;
      if (priority === 'low-apr' && card.lowAPR) s += 20;
      if (priority === 'build' && card.type === 'secured') s += 10;
      // Score range
      if ((score === '580-599' || score === 'not-sure') && card.type === 'secured') s += 10;
      if (score === '630-669' && card.type === 'unsecured') s += 10;
      // Denials
      if ((denials === 'multiple') && card.type === 'secured') s += 15;
      if ((denials === 'one-denial') && card.type === 'secured') s += 5;
      return { ...card, score: s };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3);
  }
})();

// ---- FAQ Accordion ----
(function () {
  document.querySelectorAll('.faq-item__question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const answer = item.querySelector('.faq-item__answer');
      const isOpen = item.classList.contains('open');

      // Close all
      document.querySelectorAll('.faq-item').forEach(i => {
        i.classList.remove('open');
        i.querySelector('.faq-item__question').setAttribute('aria-expanded', 'false');
        i.querySelector('.faq-item__answer').style.maxHeight = '0';
      });

      if (!isOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        answer.style.maxHeight = answer.scrollHeight + 'px';
      }
    });
  });
})();

// ---- Blog Posts (links to /blog/ pages) ----
(function () {
  const posts = [
    { slug: 'best-balance-transfer-cards-for-fair-credit-580-669-a-2026-strategy-guide', tag: 'Debt Strategy', title: 'Best Balance Transfer Cards for Fair Credit (580\u2013669)', excerpt: 'Compare the top balance transfer cards for fair credit in 2026, with approval odds and rate comparisons.', date: 'Feb 2, 2026', readTime: '13 min', icon: '\uD83D\uDCB3' },
    { slug: 'cash-back-vs-low-apr-best-fair-credit-strategies-for-2026', tag: 'Card Reviews', title: 'Cash Back vs. Low APR: Best Fair Credit Strategies for 2026', excerpt: 'Should you optimize for cash back rewards or the lowest interest rate? A data-driven analysis for fair credit scores.', date: 'Feb 1, 2026', readTime: '14 min', icon: '\u2696\uFE0F' },
    { slug: 'secured-vs-unsecured-cards-best-for-580-669-scores', tag: 'Credit Building', title: 'Secured vs. Unsecured Cards: Best for 580\u2013669 Scores?', excerpt: 'An in-depth comparison of secured and unsecured cards, with clear advice on which path is right for your score range.', date: 'Feb 1, 2026', readTime: '15 min', icon: '\uD83D\uDD12' },
    { slug: 'how-to-graduate-from-fair-to-prime-credit-in-12-months', tag: 'Credit Score', title: 'How to Graduate from Fair to Prime Credit in 12 Months', excerpt: 'A month-by-month action plan to move your FICO score from the 580\u2013669 range into 700+ territory.', date: 'Feb 1, 2026', readTime: '14 min', icon: '\uD83D\uDCC8' },
    { slug: 'best-credit-cards-for-a-600-650-fico-score-in-2026', tag: 'Card Reviews', title: 'Best Credit Cards for a 600\u2013650 FICO Score in 2026', excerpt: 'Detailed reviews of the best credit cards available if your score is in the 600\u2013650 range, with approval tips.', date: 'Feb 1, 2026', readTime: '15 min', icon: '\u2B50' },
    { slug: 'best-secured-credit-cards-for-rebuilding-credit-the-complete-2026-guide', tag: 'Credit Building', title: 'Best Secured Credit Cards for Rebuilding Credit: 2026 Guide', excerpt: 'The definitive guide to secured cards that rebuild credit fast \u2014 with honest reviews of deposit amounts, fees, and upgrade paths.', date: 'Feb 1, 2026', readTime: '13 min', icon: '\uD83C\uDFD7\uFE0F' },
  ];

  const grid = document.getElementById('blogGrid');
  if (!grid) return;

  grid.innerHTML = posts.map(p => `
    <article class="blog-card">
      <a href="/blog/${p.slug}.html" class="blog-card__link" style="text-decoration:none;color:inherit;display:block;">
        <div class="blog-card__image">
          <span style="font-size:3rem;">${p.icon}</span>
        </div>
        <div class="blog-card__body">
          <span class="blog-card__tag">${p.tag}</span>
          <h3 class="blog-card__title">${p.title}</h3>
          <p class="blog-card__excerpt">${p.excerpt}</p>
          <div class="blog-card__meta">
            <span>${p.date} &middot; ${p.readTime}</span>
            <span class="blog-card__read-link">Read more &rarr;</span>
          </div>
        </div>
      </a>
    </article>
  `).join('');
})();

// ---- Subscribe Form ----
// The real newsletter handler now lives in ./js/email-capture.js, which
// defines window.handleSubscribe (validation + localStorage + webhook +
// analytics). That module is loaded after app.js, so the inline
// `onsubmit="... handleSubscribe(this) ..."` markup resolves to the new
// implementation automatically. Nothing to define here.

// ---- Smooth Scroll for Anchor Links ----
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', (e) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});
