# RESTART AI

Interactive bilingual (Bengali & English) **2D Whiteboard + 3D Classroom Studio** for students.

Built by **Eliyas Hossain Anik** — [eliyasha.netlify.app](https://eliyasha.netlify.app)

---

## Important: Protect Your Code on GitHub

1. **Always create a Private GitHub repository** (`Settings → Danger Zone → Change visibility → Private`).
   - Private repositories are **100% free** on GitHub and stop anyone else from viewing or copying your source code.
   - **Cloudflare Pages** deploys Private GitHub repos automatically for free.
2. **Never commit `.env`, `.dev.vars`, or real API keys.** `.gitignore` already hides them for you.
3. This project is licensed under **All Rights Reserved** (`LICENSE`).

---

## Local Development

```bash
npm install
cp .env.example .env
# Add your real GEMINI_API_KEY (and optional GROQ_API_KEY) inside .env
npm run dev
```

App runs at `http://localhost:3000`.

## Cloudflare Pages Deployment (`pages.dev`)

See [CLOUDFLARE_DEPLOY.md](./CLOUDFLARE_DEPLOY.md) for step-by-step instructions.

### Recommended Secrets on Cloudflare Pages

Set these in **Cloudflare Dashboard → Pages → Your Project → Settings → Variables and Secrets**:

| Secret | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Primary Gemini engine for custom 2D+3D lessons & Studio Bengali voices |
| `GEMINI_API_KEYS` | Optional comma-separated Gemini key pool for higher throughput |
| `GROQ_API_KEY` | Optional free high-quota fallback (Llama 3.3 70B via console.groq.com) |
| `OPENROUTER_API_KEY` | Optional secondary free-tier fallback |

Optionally bind **Cloudflare Workers AI** (`AI`) and **Cloudflare KV** (`RESTART_CACHE`) for global shared lesson caching so repeated topics cost zero API calls.

## Firebase Branding Tip

To display **RESTART AI** cleanly during Google Sign-In instead of an auto-generated project ID:
1. Open **Firebase Console → Project Settings → General** and set **Public-facing name** to `RESTART AI`.
2. Open **Google Cloud Console → APIs & Services → OAuth consent screen** and set **App name** to `RESTART AI`.

## Verification

```bash
npx tsx --test src/utils/*.test.ts
npm run lint
npm run build
```

---

© 2026 Eliyas Hossain Anik · All Rights Reserved.
