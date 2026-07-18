# CardFair

A professional, mobile-first credit card comparison site for people with fair credit (FICO 580–669).

**Live site:** [cardfair.com](https://cardfair.com)

## Overview

CardFair helps people with fair credit find the right credit card. Features:

- **10 curated cards** with live 2026 data — APRs, annual fees, rewards, approval odds
- **Eligibility quiz** — 5 questions to match users with the best-fit card
- **Blog** — 49 articles on credit building, debt strategy, and score improvement
- **Educational content** — credit score basics, utilization tips, application checklists
- **Mobile-first design** — clean financial palette (navy + teal), dark mode, WCAG AA accessible

## Tech Stack

- **Static HTML/CSS/JS** — no framework, no build step
- **Fonts:** DM Serif Display (headings) + General Sans (body) via Fontshare/Google Fonts
- **Hosting:** Vercel (deployed at [cardfair.com](https://cardfair.com))
- **DNS:** Cloudflare
- **SEO:** sitemap.xml, robots.txt, 301 redirects for legacy WordPress URLs, JSON-LD structured data

## Project Structure

```
cardfair/
├── index.html              # Main landing page
├── base.css                # Reset & base styles
├── style.css               # Design tokens & component styles
├── blog.css                # Blog-specific styles
├── app.js                  # Dark mode, quiz, filters, blog rendering
├── vercel.json             # 301 redirects for legacy WordPress URLs
├── sitemap.xml             # 51 URLs for search engines
├── robots.txt              # Crawler directives
└── blog/
    ├── index.html          # Blog listing page with category filters
    └── {slug}.html         # 49 individual blog posts
```

## Deploy

The site is a static bundle. Connect this repo to Vercel to get automatic deployments on every push to `main`.

Before deploying, validate every JSON-LD block:

```bash
python3 scripts/validate-jsonld.py
```

## Legacy URL Redirects

All old WordPress URLs 301 redirect to the new blog pages (see `vercel.json`):

| Old pattern | Redirects to |
|---|---|
| `/2025/:month/:day/:slug/` | `/blog/:slug.html` |
| `/all-posts/` | `/blog/` |
| `/our-services/` | `/` |
| `/tag/:tag/` | `/blog/` |
| `/wp-content/*`, `/wp-admin/*` | `/` |

---

Created with [Perplexity Computer](https://www.perplexity.ai/computer).
