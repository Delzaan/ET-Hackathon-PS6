import React, { useState, useRef, useEffect } from "react";

/**
 * FraudShieldChat.jsx — Section 5: Citizen Fraud Shield Chat Interface
 * ---------------------------------------------------------------------
 * Reuses Section 2's /classify endpoint as its ONLY detection logic — this
 * component adds zero new detection code. Its job is purely to:
 *   1. Take a pasted message/call description from a citizen
 *   2. Send it to /classify
 *   3. Reformat the machine-facing `explanation` into a calm, second-person
 *      advisory with a concrete next action (Section 5 spec)
 *   4. Optionally translate that advisory via Sarvam-Translate (Section 6)
 *
 * Shares the same dark "console" color tokens as Section 4's dashboard so
 * the two features read as one product, not two different demos bolted
 * together.
 * ---------------------------------------------------------------------
 */

// ---------------------------------------------------------------------
// MOCK BACKEND CALLS
// Matches the response shapes described in the Section 5/6 spec docs.
// Swap these two functions for real fetch() calls once the backend
// endpoints exist — nothing else in this component needs to change.
// ---------------------------------------------------------------------

// Mirrors POST /classify from Section 2 (schemas.py ClassifyResponse).
async function classify(transcript) {
  const res = await fetch("http://localhost:8000/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript }),
  });
  return res.json();
}

// Calls the real /advisory endpoint (Section 5) added to main.py — takes
// the classifier's own verdict + explanation and rewrites it as a calm,
// second-person message with a concrete recommended action. Does NOT
// re-run detection; language selection (Section 6) is passed straight
// through so the backend LLM writes the advisory directly in that
// language rather than translating a second time afterward.
async function getAdvisory(classifyResult, languageCode) {
  const res = await fetch("http://localhost:8000/advisory", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      verdict: classifyResult.verdict,
      explanation: classifyResult.explanation,
      language_code: languageCode,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Advisory request failed with ${res.status}`);
  }
  return res.json(); // { advisory_text, recommended_action, helpline_reference }
}

// Mirrors Section 6's Sarvam-Translate integration. Static phrase map here
// since it's a demo — a real call would hit api.sarvam.ai/translate.
const TRANSLATIONS = {
  hi: {
    hang_up_prefix: "यह एक डिजिटल अरेस्ट स्कैम जैसा लगता है।",
    body:
      "असली पुलिस, सीबीआई या ईडी अधिकारी कभी भी फोन कॉल पर जांच नहीं करते और पहचान 'सत्यापित' करने के लिए पैसे नहीं मांगते। कोई पैसा ट्रांसफर न करें और इस कॉलर के साथ वीडियो कॉल पर न रहें।",
    safe: "इस संदेश में स्कैम के सामान्य लक्षण नहीं दिखते। यदि फिर भी संदेह हो, तो हमेशा संगठन की आधिकारिक वेबसाइट पर दिए गए नंबर पर वापस कॉल करें।",
  },
};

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
// ---------------------------------------------------------------------
// UI HELPERS
// ---------------------------------------------------------------------
const VERDICT_COLOR = {
  scam: "#E5484D",
  ambiguous: "#F2A93B",
  legitimate: "#2BD576",
};

function VerdictBadge({ verdict, score }) {
  const color = VERDICT_COLOR[verdict] || "#8A97A5";
  return (
    <span
      className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wide uppercase px-2 py-1 rounded border"
      style={{ color, borderColor: `${color}55`, backgroundColor: `${color}14` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
      {verdict} · {score}/100
    </span>
  );
}

function TypingIndicator() {
  return (
    <div className="flex gap-1 px-3 py-2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-[#8A97A5] animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// MAIN CHAT COMPONENT
// ---------------------------------------------------------------------
const WELCOME_MESSAGE = {
  role: "bot",
  kind: "text",
  text:
    "Hi, I'm Fraud Shield. Paste a suspicious message, or describe a call you received, and I'll tell you if it matches known scam patterns.",
};

export default function FraudShieldChat() {
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [language, setLanguage] = useState("en");
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isThinking]);

  async function handleSend(overrideText) {
    const text = (overrideText ?? input).trim();
    if (!text || isThinking) return;

    setMessages((prev) => [...prev, { role: "user", kind: "text", text }]);
    setInput("");
    setIsThinking(true);

    // Step 1: classify (Section 2's endpoint)
    const classifyResult = await classify(text);

    // Step 2: reformat into a citizen-facing advisory, written directly
    // in the selected language (Section 5 + 6, now merged into one call
    // since /advisory accepts language_code — no separate translation
    // pass needed afterward).
    const advisory = await getAdvisory(classifyResult, language);

    setIsThinking(false);
    setMessages((prev) => [
      ...prev,
      {
        role: "bot",
        kind: "verdict",
        verdict: classifyResult.verdict,
        score: classifyResult.risk_score,
        categories: classifyResult.triggered_categories,
        advisoryText: advisory.advisory_text,
        recommendedAction: advisory.recommended_action,
        helpline: advisory.helpline_reference,
      },
    ]);
  }

  const sampleMessages = [
    "This is officer from CBI cyber cell. Your parcel contains illegal items, transfer fine immediately or face arrest.",
    "Hi, this is HDFC Bank confirming your KYC update request from last week.",
  ];

  return (
    <div className="min-h-screen bg-[#0A0E13] text-[#E7ECF1] p-6 md:p-10 flex justify-center">
      <div className="w-full max-w-md flex flex-col bg-[#131A22] border border-[#1D2733] rounded-lg overflow-hidden h-[640px]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1D2733] bg-[#0F151C]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#3EC1D31a] border border-[#3EC1D355] flex items-center justify-center">
              <span className="font-mono text-sm text-[#3EC1D3]">FS</span>
            </div>
            <div>
              <div className="font-mono text-sm font-bold">Citizen Fraud Shield</div>
              <div className="font-mono text-[10px] text-[#2BD576] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2BD576]" /> online
              </div>
            </div>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="bg-[#131A22] border border-[#1D2733] text-[#8A97A5] font-mono text-[11px] rounded px-2 py-1 outline-none"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
          </select>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="self-end max-w-[80%] bg-[#3EC1D31a] border border-[#3EC1D344] rounded-lg rounded-br-sm px-3 py-2">
                <p className="text-sm font-sans leading-relaxed">{m.text}</p>
              </div>
            ) : m.kind === "text" ? (
              <div key={i} className="self-start max-w-[85%] bg-[#1A222C] rounded-lg rounded-bl-sm px-3 py-2">
                <p className="text-sm font-sans leading-relaxed text-[#E7ECF1]">{m.text}</p>
              </div>
            ) : (
              <div key={i} className="self-start max-w-[90%] bg-[#1A222C] rounded-lg rounded-bl-sm p-3 flex flex-col gap-2">
                <VerdictBadge verdict={m.verdict} score={m.score} />
                {m.categories.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {m.categories.map((c) => (
                      <span
                        key={c}
                        className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#0A0E13] text-[#8A97A5] border border-[#1D2733]"
                      >
                        {c.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-sm font-sans leading-relaxed text-[#E7ECF1]">{m.advisoryText}</p>
                {m.recommendedAction === "hang_up" && (
                  <div className="mt-1 pt-2 border-t border-[#1D2733] flex flex-col gap-1">
                    <span className="font-mono text-[11px] text-[#E5484D] uppercase tracking-wide">
                      Recommended: hang up, do not transfer money
                    </span>
                    <span className="font-mono text-[11px] text-[#8A97A5]">
                      Report at {m.helpline}
                    </span>
                  </div>
                )}
              </div>
            )
          )}
          {isThinking && (
            <div className="self-start bg-[#1A222C] rounded-lg rounded-bl-sm">
              <TypingIndicator />
            </div>
          )}
        </div>

        {/* Quick sample buttons — lets a demo recording show both verdicts fast */}
        <div className="px-4 pt-2 flex gap-2 overflow-x-auto">
          {sampleMessages.map((s, i) => (
            <button
              key={i}
              onClick={() => handleSend(s)}
              disabled={isThinking}
              className="shrink-0 font-mono text-[10px] px-2.5 py-1.5 rounded border border-[#1D2733] text-[#8A97A5] hover:text-[#3EC1D3] hover:border-[#3EC1D355] transition-colors whitespace-nowrap"
            >
              {i === 0 ? "▶ Try scam sample" : "▶ Try legit sample"}
            </button>
          ))}
        </div>

        {/* Input */}
        <div className="p-3 border-t border-[#1D2733] flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Paste a suspicious message..."
            className="flex-1 bg-[#0A0E13] border border-[#1D2733] rounded-full px-4 py-2 text-sm font-sans text-[#E7ECF1] outline-none focus:border-[#3EC1D355] placeholder:text-[#5A6472]"
          />
          <button
            onClick={() => handleSend()}
            disabled={isThinking || !input.trim()}
            className="w-9 h-9 rounded-full bg-[#3EC1D31a] border border-[#3EC1D355] flex items-center justify-center text-[#3EC1D3] disabled:opacity-40 transition-opacity"
            aria-label="Send"
          >
            →
          </button>
        </div>
      </div>
    </div>
  );
}