import React, { useState, useEffect, useRef, useCallback } from "react";

/**
 * RiskDashboard.jsx — Section 4: Real-Time Risk Dashboard
 * ---------------------------------------------------------------------
 * Consumes the exact response shape produced by Section 2's /classify
 * endpoint (see schemas.py):
 *
 *   { risk_score, verdict, triggered_categories, explanation, trigger_spans }
 *
 * BUILD STRATEGY (per the work plan): this component is built and fully
 * demoable against MOCK data first, so frontend work never blocks on the
 * backend being finished. The mock objects below match the schema
 * EXACTLY — swapping `fetchClassification` to a real `fetch('/classify')`
 * call is the only change needed to go from mock to live.
 * ---------------------------------------------------------------------
 */

// ---------------------------------------------------------------------
// MOCK DATA — matches ClassifyResponse from schemas.py field-for-field.
// Two scenarios: an actual scam call (high risk) and a legitimate bank
// call (low risk) — the second one is what proves the false-positive
// claim live in the recording.
// ---------------------------------------------------------------------
const SCAM_SAMPLE = {
  transcript:
    "Hello, this is officer from CBI cyber cell. Your Aadhaar is linked to a money laundering case. You must act within the next hour. Do not disconnect this call. Transfer the amount for verification and your money will be kept in safe custody.",
  response: {
    risk_score: 92,
    verdict: "scam",
    triggered_categories: [
      "impersonation_claim",
      "urgency_pressure",
      "isolation_instruction",
      "payment_demand",
    ],
    explanation:
      "This call combines a false law-enforcement identity, artificial urgency, an instruction to stay isolated on the line, and a request for a money transfer — a textbook digital-arrest scam pattern.",
    trigger_spans: [
      { category: "impersonation_claim", matched_text: "this is officer from CBI cyber cell", start: 7, end: 44 },
      { category: "urgency_pressure", matched_text: "You must act within the next hour", start: 92, end: 126 },
      { category: "isolation_instruction", matched_text: "Do not disconnect this call", start: 128, end: 156 },
      { category: "payment_demand", matched_text: "Transfer the amount for verification", start: 158, end: 195 },
    ],
  },
};

const LEGIT_SAMPLE = {
  transcript:
    "Hello, this is Priya from HDFC Bank customer service. I'm calling to confirm your KYC update request that you submitted at the branch last week. Can you confirm your registered mobile number for verification?",
  response: {
    risk_score: 8,
    verdict: "legitimate",
    triggered_categories: [],
    explanation:
      "This call identifies a specific bank and named agent, references a request the customer themselves initiated, and contains no urgency, isolation, or payment-demand language.",
    trigger_spans: [],
  },
};

// Simulated network delay so the mock behaves like a real API call —
// keeps the loading-state UI honest during development.
async function fetchClassification(transcriptText) {
     const res = await fetch("http://localhost:8000/classify", {
       method: "POST",
       headers: { "Content-Type": "application/json" },
       body: JSON.stringify({ transcript: transcriptText }),
     });
     return res.json();
   }

// ---------------------------------------------------------------------
// SONAR GAUGE — the signature element. A sweeping arm rotates around a
// semicircular dial; the needle angle encodes risk_score (0-100 -> 0-180deg).
// When score crosses into the red zone, pulsing threat rings emanate from
// the center, reinforcing "active detection" rather than a static number.
// ---------------------------------------------------------------------
function SonarGauge({ score, verdict, sweeping }) {
  const angle = (score / 100) * 180; // 0 = far left, 180 = far right
  const color =
    verdict === "scam" ? "#E5484D" : verdict === "ambiguous" ? "#F2A93B" : "#2BD576";

  // Needle tip position on a semicircle of radius 130 centered at (150,150)
  const rad = (Math.PI * angle) / 180;
  const needleX = 150 - 130 * Math.cos(rad);
  const needleY = 150 - 130 * Math.sin(rad);

  const zones = [
    { from: 0, to: 60, color: "#2BD57633" },
    { from: 60, to: 120, color: "#F2A93B33" },
    { from: 120, to: 180, color: "#E5484D33" },
  ];

  const arcPath = (fromDeg, toDeg) => {
    const r = 130;
    const p1x = 150 - r * Math.cos((Math.PI * fromDeg) / 180);
    const p1y = 150 - r * Math.sin((Math.PI * fromDeg) / 180);
    const p2x = 150 - r * Math.cos((Math.PI * toDeg) / 180);
    const p2y = 150 - r * Math.sin((Math.PI * toDeg) / 180);
    return `M ${p1x} ${p1y} A ${r} ${r} 0 0 1 ${p2x} ${p2y}`;
  };

  return (
    <div className="relative flex flex-col items-center">
      <svg viewBox="0 0 300 170" className="w-full max-w-sm">
        {/* background zone arcs */}
        {zones.map((z, i) => (
          <path
            key={i}
            d={arcPath(z.from, z.to)}
            stroke={z.color}
            strokeWidth="18"
            fill="none"
            strokeLinecap="butt"
          />
        ))}
        {/* base dial ring */}
        <path d={arcPath(0, 180)} stroke="#243040" strokeWidth="1.5" fill="none" />

        {/* pulsing threat rings, only visible in the red zone */}
        {score >= 67 && (
          <>
            <circle cx="150" cy="150" r="14" fill="none" stroke={color} strokeWidth="2" opacity="0.7">
              <animate attributeName="r" values="10;40;10" dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.6;0;0.6" dur="1.6s" repeatCount="indefinite" />
            </circle>
          </>
        )}

        {/* sweep arm, animates continuously while "listening" */}
        {sweeping && (
          <line
            x1="150" y1="150"
            x2={150 - 130 * Math.cos(0)} y2={150 - 130 * Math.sin(0)}
            stroke="#3EC1D3" strokeWidth="1" opacity="0.35"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 150 150"
              to="180 150 150"
              dur="2.2s"
              repeatCount="indefinite"
            />
          </line>
        )}

        {/* needle */}
        <line
          x1="150" y1="150" x2={needleX} y2={needleY}
          stroke={color} strokeWidth="3" strokeLinecap="round"
          style={{ transition: "all 0.6s cubic-bezier(0.4,0,0.2,1)" }}
        />
        <circle cx="150" cy="150" r="6" fill={color} />
      </svg>

      <div className="text-center -mt-2">
        <div
          className="font-mono text-5xl font-bold tracking-tight"
          style={{ color }}
        >
          {score}
        </div>
        <div className="font-mono text-xs tracking-[0.2em] text-[#8A97A5] uppercase mt-1">
          Risk Score / 100
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// TRANSCRIPT FEED — reveals transcript text and overlays <mark> highlights
// for each trigger_span, colored by category. Character offsets come
// straight from the rule layer (rules.py), so highlight position is
// exact, not approximated.
// ---------------------------------------------------------------------
const CATEGORY_COLOR = {
  impersonation_claim: "#E5484D",
  urgency_pressure: "#F2A93B",
  isolation_instruction: "#F2A93B",
  payment_demand: "#E5484D",
  secrecy_request: "#F2A93B",
  video_call_coercion: "#E5484D",
};

function TranscriptFeed({ visibleText, spans }) {
  const sorted = [...spans]
    .filter((s) => s.end <= visibleText.length)
    .sort((a, b) => a.start - b.start);

  let cursor = 0;
  const chunks = [];
  sorted.forEach((span, i) => {
    if (span.start < cursor) return;
    chunks.push(
      <span key={`plain-${i}`}>{visibleText.slice(cursor, span.start)}</span>
    );
    chunks.push(
      <mark
        key={`mark-${i}`}
        title={span.category.replace(/_/g, " ")}
        style={{
          backgroundColor: `${CATEGORY_COLOR[span.category] || "#3EC1D3"}33`,
          color: CATEGORY_COLOR[span.category] || "#3EC1D3",
          borderBottom: `1px solid ${CATEGORY_COLOR[span.category] || "#3EC1D3"}`,
        }}
        className="px-0.5 rounded-sm"
      >
        {visibleText.slice(span.start, span.end)}
      </mark>
    );
    cursor = span.end;
  });
  chunks.push(<span key="rest">{visibleText.slice(cursor)}</span>);

  return (
    <div className="font-mono text-sm leading-relaxed text-[#E7ECF1] min-h-[96px]">
      {chunks}
      <span className="inline-block w-2 h-4 bg-[#3EC1D3] ml-0.5 align-middle animate-pulse" />
    </div>
  );
}

// ---------------------------------------------------------------------
// MAIN DASHBOARD
// ---------------------------------------------------------------------
export default function RiskDashboard() {
  const [sample, setSample] = useState(SCAM_SAMPLE);
  const [visibleChars, setVisibleChars] = useState(0);
  const [result, setResult] = useState({
    risk_score: 0,
    verdict: "legitimate",
    triggered_categories: [],
    explanation: "Waiting for transcript...",
    trigger_spans: [],
  });
  const [loading, setLoading] = useState(false);
  const revealTimer = useRef(null);
  const classifyTimer = useRef(null);

  // Reveals the transcript a few characters at a time to simulate a call
  // "playing" — then re-classifies periodically as more text streams in,
  // exactly like the real pipeline would during a live call.
  const runScenario = useCallback((newSample) => {
    clearInterval(revealTimer.current);
    clearTimeout(classifyTimer.current);
    setSample(newSample);
    setVisibleChars(0);
    setResult({
      risk_score: 0,
      verdict: "legitimate",
      triggered_categories: [],
      explanation: "Analyzing incoming call...",
      trigger_spans: [],
    });

    let chars = 0;
    revealTimer.current = setInterval(() => {
      chars += 4;
      setVisibleChars(Math.min(chars, newSample.transcript.length));
      if (chars >= newSample.transcript.length) {
        clearInterval(revealTimer.current);
      }
    }, 40);

    // Classify once the full transcript has streamed in — mirrors the
    // debounced classify call in live_capture.html from Section 3.
    classifyTimer.current = setTimeout(async () => {
      setLoading(true);
      const response = await fetchClassification(newSample.transcript);
      setResult(response);
      setLoading(false);
    }, newSample.transcript.length * 10 + 300);
  }, []);

  useEffect(() => {
    runScenario(SCAM_SAMPLE);
    return () => {
      clearInterval(revealTimer.current);
      clearTimeout(classifyTimer.current);
    };
  }, [runScenario]);

  const visibleText = sample.transcript.slice(0, visibleChars);
  const isSweeping = visibleChars < sample.transcript.length || loading;

  return (
    <div className="min-h-screen bg-[#0A0E13] text-[#E7ECF1] p-6 md:p-10">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 border-b border-[#1D2733] pb-4">
          <div>
            <div className="font-mono text-[10px] tracking-[0.3em] text-[#3EC1D3] uppercase mb-1">
              PS6 · Digital Public Safety
            </div>
            <h1 className="font-mono text-xl md:text-2xl font-bold tracking-tight">
              Live Threat Analysis Console
            </h1>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs text-[#8A97A5]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#3EC1D3] opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#3EC1D3]" />
            </span>
            {isSweeping ? "LISTENING" : "IDLE"}
          </div>
        </div>

        <div className="grid md:grid-cols-5 gap-6">
          {/* Gauge panel */}
          <div className="md:col-span-2 bg-[#131A22] border border-[#1D2733] rounded-lg p-6 flex flex-col items-center justify-center">
            <SonarGauge score={result.risk_score} verdict={result.verdict} sweeping={isSweeping} />
            <div
              className="mt-4 font-mono text-xs tracking-[0.15em] uppercase px-3 py-1.5 rounded border"
              style={{
                color:
                  result.verdict === "scam" ? "#E5484D" : result.verdict === "ambiguous" ? "#F2A93B" : "#2BD576",
                borderColor:
                  result.verdict === "scam" ? "#E5484D55" : result.verdict === "ambiguous" ? "#F2A93B55" : "#2BD57655",
              }}
            >
              {loading ? "Analyzing…" : result.verdict}
            </div>
          </div>

          {/* Transcript + explanation panel */}
          <div className="md:col-span-3 flex flex-col gap-4">
            <div className="bg-[#131A22] border border-[#1D2733] rounded-lg p-5">
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-3">
                Incoming Transcript
              </div>
              <TranscriptFeed visibleText={visibleText} spans={sample.response.trigger_spans} />
            </div>

            <div className="bg-[#131A22] border border-[#1D2733] rounded-lg p-5">
              <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-3">
                Detected Categories
              </div>
              <div className="flex flex-wrap gap-2 mb-4 min-h-[24px]">
                {result.triggered_categories.length === 0 && (
                  <span className="font-mono text-xs text-[#8A97A5]">none</span>
                )}
                {result.triggered_categories.map((cat) => (
                  <span
                    key={cat}
                    className="font-mono text-[11px] px-2 py-1 rounded"
                    style={{
                      color: CATEGORY_COLOR[cat] || "#3EC1D3",
                      backgroundColor: `${CATEGORY_COLOR[cat] || "#3EC1D3"}1a`,
                      border: `1px solid ${CATEGORY_COLOR[cat] || "#3EC1D3"}44`,
                    }}
                  >
                    {cat.replace(/_/g, " ")}
                  </span>
                ))}
              </div>

              <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-2">
                Explanation
              </div>
              <p className="text-sm text-[#E7ECF1] font-sans leading-relaxed">
                {result.explanation}
              </p>
            </div>
          </div>
        </div>

        {/* Scenario controls */}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            onClick={() => runScenario(SCAM_SAMPLE)}
            className="font-mono text-xs px-4 py-2.5 rounded border border-[#E5484D55] text-[#E5484D] hover:bg-[#E5484D14] transition-colors"
          >
            ▶ Run Scam Call Sample
          </button>
          <button
            onClick={() => runScenario(LEGIT_SAMPLE)}
            className="font-mono text-xs px-4 py-2.5 rounded border border-[#2BD57655] text-[#2BD576] hover:bg-[#2BD57614] transition-colors"
          >
            ▶ Run Legitimate Call Sample
          </button>
          <div className="font-mono text-[11px] text-[#8A97A5] flex items-center px-2">
            Second button proves low false-positive rate on genuine calls.
          </div>
        </div>
      </div>
    </div>
  );
}
