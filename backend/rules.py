"""
rules.py
---------------------------------------------------------------------------
The RULE LAYER of the hybrid classifier described in Section 2 of the spec.

WHAT IT DOES:
Scans a transcript against every trigger phrase in taxonomy.yaml using
fuzzy string matching (not exact match) — real speech-to-text output or
pasted messages rarely match a phrase word-for-word, so exact matching
would miss almost everything.

WHY IT EXISTS SEPARATELY FROM THE LLM LAYER:
1. It's fast and free (no API/inference call) — good for a first pass.
2. It produces exact character spans (start/end positions) that the LLM
   can't reliably give us — these spans are what the dashboard highlights.
3. It gives the LLM layer structured hints, which improves its judgment
   and keeps its output shorter/cheaper (it doesn't have to re-derive
   categories from scratch, just reason about them).
---------------------------------------------------------------------------
"""

from pathlib import Path
import yaml
from rapidfuzz import fuzz

DATA_DIR = Path(__file__).parent
TAXONOMY_PATH = DATA_DIR / "taxonomy.yaml"

# Below this similarity score (0-100), a phrase is considered "not a match".
# Tuned empirically — lower catches more variants but risks false positives
# from unrelated sentences that happen to share a few words.
FUZZY_MATCH_THRESHOLD = 75

# Fuzzy-match against sliding windows of the transcript this many words wide.
# Trigger phrases in taxonomy.yaml are mostly 4-7 words, so a window in that
# range catches most matches without being so wide it drifts into false
# positives on unrelated text.
WINDOW_SIZE_WORDS = 6


def load_taxonomy() -> dict:
    """Load categories fresh each time rather than caching at import time —
    keeps this module safe to use in tests that swap taxonomy.yaml."""
    with open(TAXONOMY_PATH, "r") as f:
        return yaml.safe_load(f)["categories"]


def _sliding_windows(text: str, window_size: int):
    """
    Yield (window_text, char_start, char_end) tuples by sliding a
    `window_size`-word window across the transcript one word at a time.
    We need character offsets (not word indices) because the dashboard's
    <mark> highlighting works on raw text positions.
    """
    words = text.split(" ")
    # Precompute the character offset where each word starts, so we can
    # convert a word-index window back into character positions.
    offsets = []
    cursor = 0
    for w in words:
        offsets.append(cursor)
        cursor += len(w) + 1  # +1 accounts for the space we split on

    for i in range(len(words)):
        window_words = words[i:i + window_size]
        if not window_words:
            continue
        window_text = " ".join(window_words)
        start = offsets[i]
        end = start + len(window_text)
        yield window_text, start, end


def match_transcript(transcript: str, taxonomy: dict | None = None) -> dict:
    """
    Run the transcript against every category's example phrases.

    Returns:
        {
          "triggered_categories": [list of unique category names hit],
          "trigger_spans": [ {category, matched_text, start, end}, ... ]
        }
    """
    if taxonomy is None:
        taxonomy = load_taxonomy()

    triggered_categories: set[str] = set()
    trigger_spans: list[dict] = []

    # Track spans we've already recorded (by char range) so overlapping
    # sliding windows don't produce duplicate highlights for the same hit.
    seen_ranges: set[tuple[int, int]] = set()

    for window_text, start, end in _sliding_windows(transcript, WINDOW_SIZE_WORDS):
        for category, meta in taxonomy.items():
            for phrase in meta["example_phrases"]:
                score = fuzz.partial_ratio(phrase.lower(), window_text.lower())
                if score >= FUZZY_MATCH_THRESHOLD:
                    span_key = (start, end)
                    if span_key in seen_ranges:
                        continue
                    seen_ranges.add(span_key)
                    triggered_categories.add(category)
                    trigger_spans.append({
                        "category": category,
                        "matched_text": window_text,
                        "start": start,
                        "end": end,
                    })
                    # Once this window matches one phrase, no need to test
                    # the rest of this category's phrases against it.
                    break

    return {
        "triggered_categories": sorted(triggered_categories),
        "trigger_spans": trigger_spans,
    }
