# Section 4 — Real-Time Risk Dashboard

`RiskDashboard.jsx` — a standalone React component. Built and fully demoable
against mock data first (per the work plan), so it never blocked on
Section 2's backend being finished.

## Design
A "live threat analysis console" aesthetic — dark, monospace, instrument-panel
feel — rather than a generic bright dashboard. The signature element is a
sonar-style radial gauge: a sweeping arm while "listening," a needle that
settles on the risk score, and pulsing threat rings when score crosses into
the red zone. Trigger phrases are highlighted inline in the transcript using
the exact character offsets produced by `rules.py`.

## Going from mock to live
Everything in the component is built against two hardcoded objects
(`SCAM_SAMPLE` / `LEGIT_SAMPLE`) that match `ClassifyResponse` from
`schemas.py` field-for-field. To wire it to the real backend:

1. Replace `fetchClassification()` with:
   ```js
   async function fetchClassification(transcriptText) {
     const res = await fetch("http://localhost:8000/classify", {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify({ transcript: transcriptText }),
     });
     return res.json();
   }
   ```
2. Nothing else changes — the response shape is identical, so the gauge,
   transcript highlighting, and category chips all continue to work as-is.

## Setup (if running as part of a Vite app)
```
npm create vite@latest ps6-frontend -- --template react
cd ps6-frontend
npm install
```
Then drop `RiskDashboard.jsx` into `src/`, import it in `App.jsx`, and make
sure Tailwind is configured (see Tailwind's Vite guide) since the component
uses Tailwind utility classes throughout.

## Demo notes
- The two buttons at the bottom ("Run Scam Call Sample" / "Run Legitimate
  Call Sample") are exactly what Section 4's spec calls for: a one-click way
  to prove the false-positive claim live in the recording.
- The transcript "streams in" character by character to simulate a call in
  progress — this is what produces the live-detection visual for the video,
  independent of whether you're also using `live_capture.html` from
  Section 3 for the literal audio-driven version.
