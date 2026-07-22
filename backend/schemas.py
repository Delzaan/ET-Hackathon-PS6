"""
schemas.py
---------------------------------------------------------------------------
Pydantic models that define the exact request/response shape of the
/classify endpoint. This file IS the API contract mentioned in the spec —
Section 4 (dashboard) and Section 5 (chatbot) build against this shape
using mock data, then point at the real endpoint later without changing
any frontend code, as long as this schema doesn't change.
---------------------------------------------------------------------------
"""

from pydantic import BaseModel, Field
from typing import Literal


class ClassifyRequest(BaseModel):
    """Input to /classify — just the raw transcript text."""
    transcript: str = Field(..., min_length=1, description="Call transcript or pasted message text")


class TriggerSpan(BaseModel):
    """
    One highlighted region in the transcript, produced by the rule layer.
    Used by the dashboard (Section 4) to render <mark> highlights showing
    WHY a score was assigned — this is the explainability USP.
    """
    category: str
    matched_text: str
    start: int
    end: int


class ClassifyResponse(BaseModel):
    """
    Final merged output: rule-layer spans + LLM-layer judgment.
    verdict is intentionally a 3-way enum (not just scam/legit) because
    forcing a binary choice on genuinely ambiguous transcripts is what
    causes false positives — "ambiguous" lets the UI show a softer warning
    instead of a hard accusation.
    """
    risk_score: int = Field(..., ge=0, le=100)
    verdict: Literal["scam", "legitimate", "ambiguous"]
    triggered_categories: list[str]
    explanation: str
    trigger_spans: list[TriggerSpan]


class AdvisoryRequest(BaseModel):
    """
    Input to /advisory (Section 5). Takes the classifier's own output as
    input rather than re-taking the raw transcript — the advisory endpoint
    reformats an existing verdict/explanation into citizen-facing language,
    it doesn't re-run detection from scratch.
    """
    verdict: Literal["scam", "legitimate", "ambiguous"]
    explanation: str
    language_code: str = Field(default="en", description="'en' or 'hi' — which language to write the advisory in")


class AdvisoryResponse(BaseModel):
    """Matches the shape FraudShieldChat.jsx's mockAdvisory already expects,
    so swapping the frontend function is a pure fetch() replacement."""
    advisory_text: str
    recommended_action: Literal["hang_up", "report", "no_action_needed"]
    helpline_reference: str