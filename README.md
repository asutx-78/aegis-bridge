# AegisBridge — From Chaos to Verified Action

**The Gemini Life Bridge**: A multimodal emergency, clinical, disaster, civic, and caregiving triage platform that transforms fragmented real-world chaos (messy texts, panicked voice notes, prescription/hazard photos, and live weather telemetry) into search-grounded, human-in-the-loop action plans.

## Live Demo

`[Cloud Run Live URL — Updated upon deployment]`

---

## Architecture & Two-Stage Verification Flow

```
  [ Messy Text ] + [ Voice Note ] + [ Scene/Rx Photo ] + [ Open-Meteo Live Weather ]
                                         │
                                         ▼
              ┌────────────────────────────────────────────────────┐
              │  Security & Input Hardening Gate (src/lib/security)│
              │  • Sliding-window rate limiter (IP / x-forwarded)  │
              │  • 4 MB + MIME allowlist + Magic-Byte verification │
              │  • Prompt-injection & control-char sanitization    │
              └──────────────────────────┬─────────────────────────┘
                                         │
                                         ▼
              ┌────────────────────────────────────────────────────┐
              │  Gemini Stage 1 — Multimodal Structured Extraction │
              │  • @google/genai (gemini-2.5-flash)                │
              │  • Strict JSON responseSchema + uncertainty guard  │
              └──────────────────────────┬─────────────────────────┘
                                         │
                                         ▼
              ┌────────────────────────────────────────────────────┐
              │  Gemini Stage 2 — Search-Grounded Verification     │
              │  • Independent audit with Google Search Grounding  │
              │  • Claim checks, safety flags, HTTPS-only sources  │
              │  • Fail-safe downgrade to NEEDS_HUMAN_REVIEW       │
              └──────────────────────────┬─────────────────────────┘
                                         │
                                         ▼
              ┌────────────────────────────────────────────────────┐
              │  Accessible Tactical Command HUD (Next.js 15)      │
              │  • Urgency Gauge, Interactive Checklist, Audit Tab │
              │  • Auto-filled Dispatch Brief & Print Handout      │
              └────────────────────────────────────────────────────┘
```

---

## Google Services Used

- **Google GenAI SDK (`@google/genai`)** with **`gemini-2.5-flash`**
- **Multimodal Understanding**: Native `inlineData` ingestion for audio voice notes and document/scene images alongside unstructured text
- **Structured Outputs**: Strict `responseSchema` enforcement in Stage 1
- **Google Search Grounding**: Live verification (`tools: [{ googleSearch: {} }]`) in Stage 2 with deduplicated HTTPS citations
- **Google Cloud Run & Cloud Build**: Ultra-slim Next.js `standalone` container (`512Mi`, non-root Alpine image) with `/api/health` readiness checks

---

## Security & Responsible AI

- **Magic-Byte File Verification**: Rejects spoofed extensions/MIME types (PNG, JPEG, WEBP, WAV, OGG, MP3/ID3, WebM/EBML, MP4/M4A) and enforces a 4 MB cap.
- **Prompt-Injection Defense**: Strips control/bidi characters and neutralizes delimiter injection patterns; treats user input as untrusted data.
- **Fail-Safe Verification Gate**: Never blindly approves unverified guidance—Stage 2 contradictions or failures automatically downgrade status to `NEEDS_HUMAN_REVIEW` and surface safety flags.
- **HTTP Hardening**: Global CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **Zero Hardcoded Secrets**: All credentials are injected via environment variables (`.env*` excluded from Git and Docker).

---

## Accessibility (WCAG 2.1 AA+)

- **High-Contrast Mode Toggle** (`aria-pressed` + `data-contrast="high"` theme override)
- **Keyboard-First Navigation**: Skip-to-content link, `role="tablist"` arrow-key tab switching, and visible focus rings
- **Screen-Reader Live Regions**: `aria-live="assertive"` for critical errors and `aria-live="polite"` for pipeline/checklist progress
- **Motion & Print Support**: Full `prefers-reduced-motion` compliance and `@media print` black-on-white emergency handout styling

---

## Quick Start

### Local Development

```bash
cp .env.example .env.local
# Add your GEMINI_API_KEY to .env.local
npm install
npm run dev
```

### Running Tests, Coverage & Typecheck

```bash
npm run typecheck
npm run test:coverage
npm run build
```

### One-Command Google Cloud Run Deployment

```bash
gcloud builds submit --config cloudbuild.yaml
```
