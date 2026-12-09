<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:070B12,50:0F2942,100:00E5A0&height=200&section=header&text=AegisBridge&fontSize=64&fontColor=E2F8FF&animation=fadeIn&fontAlignY=38&desc=From%20Chaos%20to%20Verified%20Action%20%E2%80%A2%20The%20Gemini%20Life%20Bridge&descAlignY=62&descSize=17" alt="AegisBridge Hero Banner" width="100%" />

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=18&pause=1400&color=22D3EE&center=true&vCenter=true&width=720&lines=Multimodal+Chaos+%E2%86%92+Search-Verified+Life-Saving+Action;Powered+by+Gemini+3.5+Flash-Lite+%2B+Google+Search+Grounding;Zero-Trust+Security+%E2%80%A2+WCAG+2.1+AA+%E2%80%A2+Real-Time+Command+HUD" alt="AegisBridge Animated Tagline" />

<br />

[![Live App](https://img.shields.io/badge/LIVE_APP-VERCEL_HUD-00E5A0?style=for-the-badge&logo=vercel&logoColor=070B12)](https://aegis-bridge-six.vercel.app)
[![Next.js 15](https://img.shields.io/badge/NEXT.JS-15.5-0F172A?style=for-the-badge&logo=nextdotjs&logoColor=FFFFFF)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-0284C7?style=for-the-badge&logo=typescript&logoColor=FFFFFF)](https://www.typescriptlang.org/)
[![Gemini 3.5 Flash-Lite](https://img.shields.io/badge/GEMINI-3.5_FLASH--LITE-4F46E5?style=for-the-badge&logo=googlegemini&logoColor=FFFFFF)](https://ai.google.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TAILWIND-3.4-0EA5E9?style=for-the-badge&logo=tailwindcss&logoColor=FFFFFF)](https://tailwindcss.com/)
[![Vitest Coverage](https://img.shields.io/badge/COVERAGE-91.27%25_(46%2F46)-10B981?style=for-the-badge&logo=vitest&logoColor=FFFFFF)](tests/)
[![WCAG 2.1 AA](https://img.shields.io/badge/WCAG_2.1-AA%2B_COMPLIANT-8B5CF6?style=for-the-badge&logo=w3c&logoColor=FFFFFF)](src/app/globals.css)
[![CI Status](https://img.shields.io/badge/CI-PASSING-22C55E?style=for-the-badge&logo=githubactions&logoColor=FFFFFF)](https://github.com/asutx-78/aegis-bridge/actions)

<h3>
  <a href="https://aegis-bridge-six.vercel.app">🚀 Launch Live Command HUD →</a>
</h3>

</div>

---

## ⚡ Mission: From Chaos to Verified Action

In high-stress medical, disaster, civic, and caregiving emergencies, critical facts arrive fragmented across panicked voice notes, smudged prescriptions, hazard photos, and live weather shifts. **AegisBridge** (**The Gemini Life Bridge**) fuses messy multimodal inputs into a **search-verified, human-in-the-loop response plan** in seconds.

---

## 🧠 Two-Stage Verified Gemini Architecture

```mermaid
%%{init: {'theme': 'dark', 'themeVariables': { 'primaryColor': '#0F2942', 'primaryTextColor': '#E2F8FF', 'primaryBorderColor': '#22D3EE', 'lineColor': '#00E5A0', 'secondaryColor': '#070B12', 'tertiaryColor': '#1E293B' }}}%%
flowchart LR
  A["📱 Messy Multimodal Input<br/>Text • Voice • Photo • Weather"] --> B["🛡️ Security & Hardening Gate<br/>Magic Bytes • 64 KB Cap • Rate Limit"]
  B --> C["🧠 Gemini 3.5 Flash-Lite — Stage 1<br/>Structured JSON Schema Extraction"]
  C --> D["🔎 Gemini 3.5 Flash-Lite — Stage 2<br/>Google Search Grounding Audit"]
  D -->|"Verified / Cautions"| E["🎯 Tactical Command HUD<br/>Checklist • Citations • Dispatch Brief"]
  D -->|"Contradiction / Error"| F["⚠️ Fail-Safe Gate<br/>NEEDS_HUMAN_REVIEW"]
```

---

## 📋 Challenge Requirements → Codebase Traceability

| PromptWars Requirement | Implementation in AegisBridge |
|---|---|
| **⚡ Messy Multimodal Inputs** (Text, Voice, Image, Live Weather) | [`ChaosInputDock.tsx`](src/components/ChaosInputDock.tsx), [`live-context.ts`](src/lib/live-context.ts), [`api/context/route.ts`](src/app/api/context/route.ts) |
| **🧠 Gemini Structured Extraction** (Strict JSON Schema + 400 Fallback) | [`gemini-service.ts`](src/lib/gemini-service.ts), [`schemas.ts`](src/lib/schemas.ts) |
| **🔎 Pre-Action Verification Gate** (Google Search Grounding + Fail-Safe) | [`gemini-service.ts`](src/lib/gemini-service.ts), [`ActionBridgeWorkspace.tsx`](src/components/ActionBridgeWorkspace.tsx) |
| **🛡️ Security Hardening** (Magic Bytes, 64 KB JSON Cap, Rate Limit, CSP, `no-store`) | [`security.ts`](src/lib/security.ts), [`api/analyze/route.ts`](src/app/api/analyze/route.ts), [`next.config.ts`](next.config.ts) |
| **♿ WCAG 2.1 AA+ Accessibility** (High Contrast, Speech, Keyboard Tabs, Print) | [`layout.tsx`](src/app/layout.tsx), [`globals.css`](src/app/globals.css), [`HeaderBar.tsx`](src/components/HeaderBar.tsx), [`UrgencyGauge.tsx`](src/components/UrgencyGauge.tsx) |
| **🧪 Automated Testing & CI** (`46/46` tests, `91.27%` Stmts/Lines, `86.04%` Funcs) | [`tests/`](tests/), [`vitest.config.ts`](vitest.config.ts), [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| **🚀 Vercel & Portable Container Deployment** (`maxDuration = 60` + Non-root `Dockerfile`) | [`next.config.ts`](next.config.ts), [`Dockerfile`](Dockerfile), [`api/health/route.ts`](src/app/api/health/route.ts) |

---

<details>
<summary><b>🛡️ Security & Responsible AI Architecture</b></summary>

- **Magic-Byte File Verification**: Validates binary headers for PNG, JPEG, WEBP, WAV, OGG, MP3/ID3, WebM/EBML, and MP4/M4A with a strict 4 MB cap—rejecting spoofed extensions.
- **64 KB JSON Cap & Sliding-Window Rate Limiting**: Prevents payload flooding and abuse (`HTTP 413` / `HTTP 429` with `Retry-After`).
- **Prompt-Injection Defense**: Strips ASCII control characters, bidi overrides, and delimiter injection tokens while treating all user input as untrusted data.
- **Privacy & HTTP Hardening**: `Cache-Control: no-store, max-age=0` + `X-Request-ID` on `/api/analyze`, `poweredByHeader: false`, strict CSP, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
- **Fail-Safe Verification Gate**: Stage 2 contradictions, safety flags, or malformed outputs automatically downgrade status to `NEEDS_HUMAN_REVIEW` or `VERIFIED_WITH_CAUTIONS`—never blindly approving unverified guidance.

</details>

<details>
<summary><b>♿ Accessibility (WCAG 2.1 AA+) & Crisis-UX Highlights</b></summary>

- **High-Contrast Mode Toggle** (`aria-pressed` + `data-contrast="high"` overrides).
- **Hands-Free "Read Actions Aloud"** via native `window.speechSynthesis` with automatic cleanup.
- **Keyboard-First Navigation**: Skip-to-content link, `Ctrl+Enter` / `Cmd+Enter` submit shortcut, `role="tablist"` arrow-key tab switching, and visible focus rings.
- **Screen-Reader Live Regions**: `aria-live="assertive"` for errors and `aria-live="polite"` for pipeline, checklist, and export feedback.
- **Motion & Print Compliance**: Full `prefers-reduced-motion` support and `@media print` black-on-white emergency handout styling.

</details>

<details>
<summary><b>🧪 Local Development, Testing & Verification</b></summary>

```bash
cp .env.example .env.local
# Add your GEMINI_API_KEY to .env.local
npm install
npm run dev
```

Run the full verification suite:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

</details>

<details>
<summary><b>🚀 Deployment: Vercel (Primary) & Portable Docker / Cloud Run</b></summary>

### Vercel (Primary)
1. Import the `main` branch into Vercel.
2. Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite` in Environment Variables.
3. Deploy — `next.config.ts` uses Vercel's native adapter when `VERCEL` is set, and `/api/analyze` exports `maxDuration = 60`.

### Portable Container / Cloud Run (`Dockerfile`)
```bash
docker build -t aegis-bridge .
docker run -p 8080:8080 -e GEMINI_API_KEY=your_key aegis-bridge
```

</details>

---

<div align="center">

### 👨‍💻 Built by **Asutosh Behera (`@asutx-78`)**

*B.Tech ECE Builder & Full-Stack / Embedded Systems Engineer*  
Built for **PromptWars × In AI Era (Hack2skill)**

[![GitHub Profile](https://img.shields.io/badge/GITHUB-@asutx--78-181717?style=for-the-badge&logo=github&logoColor=FFFFFF)](https://github.com/asutx-78)
[![Repository](https://img.shields.io/badge/REPO-AEGISBRIDGE-0EA5E9?style=for-the-badge&logo=git&logoColor=FFFFFF)](https://github.com/asutx-78/aegis-bridge)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:00E5A0,50:0F2942,100:070B12&height=110&section=footer" alt="AegisBridge Footer Wave" width="100%" />

</div>
