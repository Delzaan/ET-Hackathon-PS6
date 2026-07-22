"""
main.py
---------------------------------------------------------------------------
FastAPI app for Section 2/5. Exposes two endpoints:

    POST /classify   { "transcript": "..." }               -> ClassifyResponse
    POST /advisory   { "verdict", "explanation", "language_code" } -> AdvisoryResponse

/classify is the CRITICAL PATH component every other section depends on:
Section 4 (dashboard), Section 5 (chatbot), and Section 9 (eval) all call
it. /advisory is Section 5's second-stage rewrite step — it takes an
EXISTING /classify result and reformats it as citizen-facing advisory
text, it does not re-run detection. Response shapes are locked by
schemas.py — don't change them without updating every consumer.

Run locally with:
    uvicorn main:app --reload --port 8000
---------------------------------------------------------------------------
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from schemas import ClassifyRequest, ClassifyResponse, TriggerSpan, AdvisoryRequest, AdvisoryResponse
from rules import match_transcript
import llm_client

app = FastAPI(title="PS6 Scam Classifier")

# Allow the React dev server (Vite default port) to call this API directly
# during local development. Tighten this if you ever deploy beyond the
# hackathon demo.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5500"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/classify", response_model=ClassifyResponse)
def classify(request: ClassifyRequest) -> ClassifyResponse:
    """
    Merges the two classifier layers:

    1. RULE LAYER (rules.py) — fast, deterministic, gives exact
       character spans for UI highlighting.
    2. LLM LAYER (llm_client.py) — local model judgment (see MODEL_NAME
       in llm_client.py for which one), gives the risk score, final
       verdict, and plain-language explanation.

    The rule layer's output is passed INTO the LLM layer as context
    (see llm_client._build_prompt), so the two aren't independent —
    the LLM is judging severity given what the rules already found.
    """
    # --- Step 1: rule-based pre-scan ---------------------------------
    rule_hits = match_transcript(request.transcript)

    # --- Step 2: LLM judgment, informed by the rule hits -------------
    try:
        llm_judgment = llm_client.get_llm_judgment(request.transcript, rule_hits)
    except Exception as exc:
        # Fail loudly with a clear 502 rather than silently returning a
        # fabricated score — during a live demo it's better to know
        # immediately that the local model server isn't reachable.
        raise HTTPException(
            status_code=502,
            detail=f"LLM judgment failed (is Ollama running on localhost:11434?): {exc}",
        )

    # --- Step 3: merge into the locked response schema ---------------
    return ClassifyResponse(
        risk_score=llm_judgment["risk_score"],
        verdict=llm_judgment["verdict"],
        explanation=llm_judgment["explanation"],
        triggered_categories=rule_hits["triggered_categories"],
        trigger_spans=[TriggerSpan(**span) for span in rule_hits["trigger_spans"]],
    )


@app.post("/advisory", response_model=AdvisoryResponse)
def advisory(request: AdvisoryRequest) -> AdvisoryResponse:
    """
    Section 5's second-stage endpoint: takes a /classify result (verdict +
    explanation) and rewrites it into a calm, citizen-facing message with
    a concrete next action. This is what FraudShieldChat.jsx's
    mockAdvisory should be replaced with — same request/response shape.

    Deliberately takes verdict+explanation as input rather than the raw
    transcript, so this endpoint never re-runs detection — it only
    reformats a result /classify already produced.
    """
    try:
        result = llm_client.get_advisory(
            verdict=request.verdict,
            explanation=request.explanation,
            language_code=request.language_code,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Advisory generation failed (is Ollama running on localhost:11434?): {exc}",
        )

    return AdvisoryResponse(**result)


@app.get("/health")
def health():
    """Quick check the API process itself is up — does NOT verify Ollama
    is reachable, since that's a separate, slower check we don't want to
    run on every health ping."""
    return {"status": "ok"}