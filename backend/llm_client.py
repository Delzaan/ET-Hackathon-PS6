"""
llm_client.py
---------------------------------------------------------------------------
The LLM LAYER of the hybrid classifier. Sends the transcript + the rule
layer's hits to a LOCALLY-HOSTED open-source model via Ollama and asks it
to return a risk score, verdict, and plain-language explanation as strict
JSON.

MODEL NOTE: Sarvam-30B and Sarvam-2B were both evaluated and ruled out
during development (MoE runtime incompatibility, then a CUDA/driver-level
crash on the 2B community GGUF, respectively — see the comment above
MODEL_NAME below for details). Settled on llama3.1:8b: well-tested in
Ollama, zero architecture/driver risk.

WHY LOCAL / OLLAMA:
Per the team's decision, using a locally-run open-source model (rather than
a cloud API) keeps "no transcript data leaves this machine" genuinely true
— this is the transparency USP for judges, not just a claim.

WHY FEW-SHOT, NOT FINE-TUNING:
Real fine-tuning wasn't feasible in the hackathon timeframe (see prior
discussion). Few-shot examples (loaded from few_shot_examples.json, built
in Section 1) are injected directly into the prompt to steer the model's
judgment the same way a light fine-tune would, without the training step.
---------------------------------------------------------------------------
"""

import json
import re
from pathlib import Path

import httpx

DATA_DIR = Path(__file__).parent
FEW_SHOT_PATH = DATA_DIR / "few_shot_examples.json"

# Ollama's default local API endpoint. Change the model name here if the
# team falls back to Llama 3.1 8B / Mistral 7B on lower-VRAM hardware —
# no other code in this file needs to change.
OLLAMA_URL = "http://localhost:11434/api/generate"
# Since the deliverable is a RECORDED demo (not live), you're not
# constrained by your own laptop's VRAM at recording time — Ollama can run
# on a Kaggle notebook GPU (T4/P100) with the URL below pointed at an
# ngrok tunnel instead of localhost. Swap this one line as needed:
#
#   Local fast iteration (dev/testing, limited VRAM):
#     MODEL_NAME = "llama3.1:8b"   or   "mistral:7b"   or   "qwen2.5:7b"
#
# IMPORTANT — both Sarvam options were tried and ruled out during dev:
#   - Sarvam-30B: MoE architecture unsupported by Ollama's runtime (open,
#     unmerged GitHub issue).
#   - Sarvam-2B (community GGUF, hf.co/QuantFactory/sarvam-2b-v0.5-GGUF):
#     loaded, but crashed Ollama's llama-server process with a CUDA
#     toolchain/driver mismatch ("PTX compiled with unsupported
#     toolchain") — a low-level GPU driver incompatibility in the
#     community quantization, not something fixable from this file.
#
# Settled on llama3.1:8b: well-tested in Ollama, no exotic CUDA kernels,
# zero architecture risk. Keeps the "runs fully on your own machine, open
# source" transparency story intact — that claim was never tied to the
# Sarvam name specifically.
#
# CRITICAL: this string must match EXACTLY what `ollama list` shows for
# the pulled model — run `ollama list` and copy the tag verbatim.
MODEL_NAME = "llama3.1:8b"

# Keep responses short and deterministic — we want a stable JSON verdict,
# not creative writing. Low temperature reduces the chance of the model
# wandering outside the requested JSON schema.
GENERATION_OPTIONS = {"temperature": 0.1}


def _load_few_shot_examples() -> list[dict]:
    """Loads the small (~9 example) few-shot pool built in Section 1.
    Deliberately small per the data-sizing guidance — more examples here
    just slows inference without materially improving a prompted model."""
    with open(FEW_SHOT_PATH, "r") as f:
        return json.load(f)


def _build_prompt(transcript: str, rule_hits: dict) -> str:
    """
    Assemble the full prompt: instructions + few-shot examples + the
    rule layer's pre-detected categories + the transcript to judge.
    Handing the model the rule hits up front means it doesn't have to
    re-derive categories from scratch — it can focus on judging severity
    and writing the explanation, which is what LLMs are actually good at.
    """
    examples = _load_few_shot_examples()

    example_block = "\n\n".join(
        f'Transcript: "{ex["transcript"]}"\n'
        f'Label: {ex["label"]}\n'
        f'Categories: {ex["categories_present"]}'
        for ex in examples
    )

    prompt = f"""You are a scam-detection assistant analyzing call transcripts for
signs of "digital arrest" scams (fraudsters impersonating police/CBI/ED
officials to extort money from victims).

Here are labeled examples for reference:
{example_block}

---
Now analyze this NEW transcript. A rule-based pre-scan already detected
these possible categories: {rule_hits["triggered_categories"]}

Transcript: "{transcript}"

Respond with ONLY a JSON object, no other text, matching exactly this shape:
{{
  "risk_score": <integer 0-100>,
  "verdict": "scam" | "legitimate" | "ambiguous",
  "explanation": "<one sentence, plain language, explaining the score>"
}}
"""
    return prompt


def _extract_json(raw_text: str) -> dict:
    """
    Local models occasionally wrap JSON in prose or markdown code fences
    even when told not to — this strips that off before parsing, so a
    minor formatting slip doesn't crash the whole /classify request.
    """
    match = re.search(r"\{.*\}", raw_text, re.DOTALL)
    if not match:
        raise ValueError(f"No JSON object found in model output: {raw_text!r}")
    return json.loads(match.group(0))


def get_llm_judgment(transcript: str, rule_hits: dict) -> dict:
    """
    Calls the local Ollama server (see MODEL_NAME above for which model)
    and returns the parsed judgment dict: {risk_score, verdict, explanation}.

    Raises on connection failure / bad JSON rather than silently
    returning a fake default — a broken LLM layer should surface loudly
    during development, not produce a misleading demo result.
    """
    prompt = _build_prompt(transcript, rule_hits)
    raw_output = _call_ollama(prompt)
    judgment = _extract_json(raw_output)

    # Defensive clamping — never trust a model to perfectly respect a
    # numeric range instruction.
    judgment["risk_score"] = max(0, min(100, int(judgment["risk_score"])))
    return judgment


def _call_ollama(prompt: str) -> str:
    """
    Shared low-level call to Ollama's /api/generate, factored out so both
    get_llm_judgment (Section 2) and get_advisory (Section 5, below) hit
    the exact same model/endpoint/options rather than duplicating this
    logic and risking the two drifting out of sync.
    """
    response = httpx.post(
        OLLAMA_URL,
        json={
            "model": MODEL_NAME,
            "prompt": prompt,
            "stream": False,
            "options": GENERATION_OPTIONS,
        },
        timeout=60.0,  # local inference can be slower than a cloud API
    )
    response.raise_for_status()
    return response.json()["response"]


# ---------------------------------------------------------------------
# ADVISORY GENERATION — Section 5's /advisory endpoint logic.
# Takes an EXISTING classifier verdict/explanation (not a raw transcript)
# and rewrites it as a calm, second-person message with a concrete next
# action. This is a second, smaller LLM call layered on top of Section 2's
# output — it adds no new detection logic of its own, per the Section 5
# "reuse note".
# ---------------------------------------------------------------------

# Maps verdict -> the concrete action a citizen should take. Kept as a
# lookup rather than asking the LLM to choose, so the action is always
# consistent and never accidentally contradicts the verdict.
_ACTION_FOR_VERDICT = {
    "scam": "hang_up",
    "ambiguous": "report",
    "legitimate": "no_action_needed",
}

_LANGUAGE_NAME = {"en": "English", "hi": "Hindi"}


def get_advisory(verdict: str, explanation: str, language_code: str = "en") -> dict:
    """
    Rewrites a classifier explanation into citizen-facing advisory text.

    Returns: {advisory_text, recommended_action, helpline_reference}
    matching AdvisoryResponse in schemas.py, and the exact shape
    FraudShieldChat.jsx's mockAdvisory already returns — so the frontend
    swap is a pure fetch() replacement, no shape changes needed.
    """
    language_name = _LANGUAGE_NAME.get(language_code, "English")

    prompt = f"""You are writing a short message DIRECTLY to a person who may have
received a scam call or message. Rewrite the technical explanation below
as a calm, plain, second-person message in {language_name}. Do not use
alarming language. End with one clear, concrete next action.

Verdict: {verdict}
Technical explanation: "{explanation}"

Rules:
- If verdict is "scam": tell them to hang up / not transfer money, and to
  report to 1930 or cybercrime.gov.in.
- If verdict is "ambiguous": tell them to be cautious and verify independently
  before acting, and mention they can report to 1930 or cybercrime.gov.in if unsure.
- If verdict is "legitimate": reassure them calmly, but suggest that if they're
  ever unsure they can call the organization back using the number on its
  official website rather than a number given to them directly.

Respond with ONLY a JSON object, no other text:
{{
  "advisory_text": "<your rewritten message, 2-3 sentences, in {language_name}>"
}}
"""
    raw_output = _call_ollama(prompt)
    parsed = _extract_json(raw_output)

    return {
        "advisory_text": parsed["advisory_text"],
        "recommended_action": _ACTION_FOR_VERDICT.get(verdict, "report"),
        "helpline_reference": "1930 / cybercrime.gov.in",
    }