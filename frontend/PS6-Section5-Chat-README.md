# Section 5 — Citizen Fraud Shield Chat Interface

`FraudShieldChat.jsx` — standalone React chat component. Adds zero new
detection logic; it's a UI + advisory-formatting layer on top of Section 2's
classifier, per the "reuse note" in the original spec.

## What it does
1. User pastes a suspicious message or call description
2. Sends it to `/classify` (mocked here as `mockClassify`)
3. Reformats the machine-facing `explanation` into a calm, second-person
   advisory with a concrete next action (`mockAdvisory`)
4. Optionally translates the advisory via Sarvam-Translate if a non-English
   language is selected (`mockTranslate`) — this is Section 6, wired in here
   since it's a one-line addition on top of the chat flow rather than a
   separate feature

## Going from mock to live
Three functions to swap, same response shapes throughout:

```js
// Replace mockClassify with:
async function classify(transcript) {
  const res = await fetch("http://localhost:8000/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript }),
  });
  return res.json();
}

// Replace mockAdvisory with a call to your advisory-formatting endpoint
// (a second lightweight LLM prompt on top of the classifier output, per
// the Section 5 spec) — same {advisory_text, recommended_action,
// helpline_reference} shape.

// Replace mockTranslate with a real Sarvam-Translate call:
async function translate(text, targetLangCode) {
  const res = await fetch("https://api.sarvam.ai/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-subscription-key": API_KEY },
    body: JSON.stringify({
      input: text,
      source_language_code: "en-IN",
      target_language_code: targetLangCode,
    }),
  });
  return (await res.json()).translated_text;
}
```

## Demo notes
- Two quick-sample buttons above the input let you fire off both a scam
  message and a legitimate message with one click each — useful for a
  clean recording take without needing to type live.
- The language dropdown (EN/HI) demonstrates the multi-language capability
  from Section 6 without needing all 12 regional languages built — exactly
  per that section's scope guard.
- Shares the same dark console color tokens as `RiskDashboard.jsx` from
  Section 4, so the two features read as one cohesive product when shown
  back to back in the recording.
