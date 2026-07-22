import { useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------
// LiveCapture.jsx
// ---------------------------------------------------------------------
// React port of speech/live_capture.html — same Web Speech API capture,
// same debounce-then-classify pattern, same /classify contract as
// RiskDashboard and FraudShieldChat, now living as a tab in the main
// frontend app instead of a standalone file you had to open separately.
// ---------------------------------------------------------------------

const CLASSIFY_URL = "http://localhost:8000/classify";

// Only re-classify every N ms, not on every recognition event — the API
// call is the slow part, and firing on every partial word would flood
// the backend and make the score jitter distractingly on camera.
const CLASSIFY_DEBOUNCE_MS = 1500;

const COLORS = {
  bg: "#0A0E13",
  panel: "#10161D",
  border: "#1D2733",
  text: "#C7D0DA",
  dim: "#8A97A5",
  accent: "#3EC1D3",
  green: "#4CAF50",
  amber: "#FF9800",
  red: "#E53935",
};

function scoreToColor(score) {
  if (score < 34) return COLORS.green;
  if (score < 67) return COLORS.amber;
  return COLORS.red;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function highlightedHtml(text, spans) {
  if (!spans || spans.length === 0) return escapeHtml(text);
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  let html = "";
  let cursor = 0;
  for (const span of sorted) {
    if (span.start < cursor) continue; // skip overlaps, keep it simple
    html += escapeHtml(text.slice(cursor, span.start));
    html += `<mark title="${escapeHtml(span.category)}" style="background:${COLORS.accent}55;color:${COLORS.text};padding:1px 3px;border-radius:3px;">`;
    html += escapeHtml(text.slice(span.start, span.end));
    html += "</mark>";
    cursor = span.end;
  }
  html += escapeHtml(text.slice(cursor));
  return html;
}

export default function LiveCapture() {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [highlightHtml, setHighlightHtml] = useState("");
  const [riskScore, setRiskScore] = useState(0);
  const [verdict, setVerdict] = useState(null);
  const [status, setStatus] = useState("");

  const recognitionRef = useRef(null);
  const debounceRef = useRef(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSupported(false);
      setStatus(
        "Web Speech API not supported in this browser. Use Chrome/Edge, or use transcribe_audio.py instead."
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true; // keep listening across pauses
    recognition.interimResults = true; // show partial results as they land
    recognition.lang = "en-IN"; // closest built-in option for Indian English/Hinglish

    recognition.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript + " ";
      }
      const full = combined.trim();
      transcriptRef.current = full;
      setTranscript(full);
      setHighlightHtml(escapeHtml(full)); // show raw text immediately

      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(classifyCurrent, CLASSIFY_DEBOUNCE_MS);
    };

    recognition.onerror = (event) => {
      setStatus(`Speech recognition error: ${event.error}`);
    };

    recognitionRef.current = recognition;

    return () => {
      clearTimeout(debounceRef.current);
      recognition.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function classifyCurrent() {
    const current = transcriptRef.current;
    if (!current.trim()) return;
    try {
      const res = await fetch(CLASSIFY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: current }),
      });
      if (!res.ok) throw new Error(`API returned ${res.status}`);
      const data = await res.json();

      setRiskScore(data.risk_score);
      setVerdict(data.verdict);
      setHighlightHtml(highlightedHtml(current, data.trigger_spans));
      setStatus("");
    } catch (err) {
      setStatus(
        `Classify error: ${err.message} (is the FastAPI server running on :8000?)`
      );
    }
  }

  function start() {
    if (!recognitionRef.current) return;
    transcriptRef.current = "";
    setTranscript("");
    setHighlightHtml("");
    setRiskScore(0);
    setVerdict(null);
    recognitionRef.current.start();
    setListening(true);
    setStatus("Listening...");
  }

  function stop() {
    if (!recognitionRef.current) return;
    recognitionRef.current.stop();
    setListening(false);
    setStatus("Stopped.");
  }

  return (
    <div
      style={{
        background: COLORS.bg,
        color: COLORS.text,
        minHeight: "100vh",
        fontFamily: "monospace",
        padding: 24,
      }}
    >
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <h2 style={{ color: COLORS.accent, fontSize: 16, letterSpacing: 1 }}>
          LIVE SCAM CALL DETECTOR
        </h2>
        <p style={{ color: COLORS.dim, fontSize: 12, marginBottom: 20 }}>
          Start listening, then play the re-enacted scam call audio near your
          mic. Transcription runs locally in-browser; risk scoring calls the
          Section 2 backend on :8000.
        </p>

        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <button
            onClick={start}
            disabled={!supported || listening}
            style={btnStyle(listening || !supported)}
          >
            Start Listening
          </button>
          <button
            onClick={stop}
            disabled={!listening}
            style={btnStyle(!listening)}
          >
            Stop
          </button>
        </div>
        {status && (
          <div style={{ color: COLORS.dim, fontSize: 12, marginBottom: 16 }}>
            {status}
          </div>
        )}

        <h3 style={sectionLabel}>Live Transcript</h3>
        <div
          style={{
            border: `1px solid ${COLORS.border}`,
            borderRadius: 8,
            padding: 16,
            minHeight: 120,
            background: COLORS.panel,
            whiteSpace: "pre-wrap",
            fontSize: 13,
            lineHeight: 1.6,
          }}
          dangerouslySetInnerHTML={{ __html: highlightHtml }}
        />

        <h3 style={{ ...sectionLabel, marginTop: 20 }}>Risk Score</h3>
        <div
          style={{
            height: 20,
            borderRadius: 10,
            background: COLORS.panel,
            border: `1px solid ${COLORS.border}`,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${riskScore}%`,
              background: scoreToColor(riskScore),
              transition: "width 0.4s ease, background-color 0.4s ease",
            }}
          />
        </div>
        <div
          style={{
            marginTop: 8,
            fontWeight: "bold",
            fontSize: 13,
            color: verdict ? scoreToColor(riskScore) : COLORS.dim,
          }}
        >
          {verdict
            ? `${verdict.toUpperCase()} — risk score ${riskScore}/100`
            : "—"}
        </div>
      </div>
    </div>
  );
}

const sectionLabel = {
  color: COLORS.dim,
  fontSize: 12,
  textTransform: "uppercase",
  letterSpacing: 1,
  marginBottom: 8,
};

function btnStyle(disabled) {
  return {
    fontFamily: "monospace",
    fontSize: 12,
    padding: "8px 14px",
    borderRadius: 6,
    border: `1px solid ${COLORS.border}`,
    background: disabled ? "transparent" : `${COLORS.accent}1a`,
    color: disabled ? COLORS.dim : COLORS.accent,
    cursor: disabled ? "not-allowed" : "pointer",
  };
}
