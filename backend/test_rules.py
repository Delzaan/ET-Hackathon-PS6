"""
test_rules.py
---------------------------------------------------------------------------
Tests for the RULE LAYER ONLY (rules.py). Deliberately does NOT test the
LLM layer here, since that requires Ollama + Sarvam-30B actually running —
this suite is meant to be runnable by anyone on the team instantly,
without GPU/model setup, to sanity-check the fast/deterministic half of
the classifier.

Run with: pytest test_rules.py -v
---------------------------------------------------------------------------
"""

from rules import match_transcript


def test_detects_impersonation_claim():
    result = match_transcript("Hello, this is officer from CBI cyber cell speaking.")
    assert "impersonation_claim" in result["triggered_categories"]


def test_detects_multiple_categories():
    transcript = (
        "This is officer from CBI cyber cell. You must act within the next "
        "hour. Do not disconnect this call."
    )
    result = match_transcript(transcript)
    assert "impersonation_claim" in result["triggered_categories"]
    assert "urgency_pressure" in result["triggered_categories"]
    assert "isolation_instruction" in result["triggered_categories"]


def test_legit_transcript_triggers_nothing():
    transcript = (
        "Hello, this is Priya from HDFC Bank customer service calling to "
        "confirm your recent KYC update request."
    )
    result = match_transcript(transcript)
    assert result["triggered_categories"] == []
    assert result["trigger_spans"] == []


def test_spans_have_valid_character_offsets():
    transcript = "This is officer from CBI cyber cell speaking to you today."
    result = match_transcript(transcript)
    for span in result["trigger_spans"]:
        assert 0 <= span["start"] < span["end"] <= len(transcript)
        # The matched text should actually be extractable from those offsets
        assert transcript[span["start"]:span["end"]] == span["matched_text"]


def test_full_scam_dataset_triggers_at_least_one_category():
    """Sanity check against the actual Section 1 dataset: every transcript
    we labeled 'scam' should trigger at least one rule-layer category.
    If this fails, either the dataset or the taxonomy has drifted."""
    import json
    from pathlib import Path

    with open(Path(__file__).parent / "transcripts_scam.json") as f:
        scam_transcripts = json.load(f)

    failures = []
    for item in scam_transcripts:
        result = match_transcript(item["transcript"])
        if not result["triggered_categories"]:
            failures.append(item["id"])

    assert not failures, f"Scam transcripts with zero rule hits: {failures}"
