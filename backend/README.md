# Section 2 — Scam Classifier Backend

## Setup
```
pip install -r requirements.txt
```

Make sure Ollama is running locally with Sarvam-30B pulled:
```
ollama pull sarvam-30b   # or your team's chosen fallback, e.g. llama3.1:8b
ollama serve
```
(If using the fallback model, update MODEL_NAME in llm_client.py.)

## Run the API
```
uvicorn main:app --reload --port 8000
```

## Run offline tests (rule layer only, no Ollama needed)
```
pytest test_rules.py -v
```

## Run the full precision/recall eval (Section 9, needs API + Ollama running)
```
python evaluate.py
```

## Files
- `taxonomy.yaml` — shared category/phrase definitions (from Section 1)
- `transcripts_scam.json` / `transcripts_legit.json` — full labeled dataset
- `few_shot_examples.json` — small pool injected into the LLM prompt
- `eval_set.json` — held-out set, only used by evaluate.py
- `rules.py` — fast fuzzy-match rule layer, produces highlight spans
- `llm_client.py` — calls local Sarvam-30B via Ollama, few-shot prompted
- `schemas.py` — locked API request/response contract
- `main.py` — FastAPI app, merges rule + LLM layers at POST /classify
- `evaluate.py` — Section 9 precision/recall/false-positive script
- `test_rules.py` — offline pytest suite for the rule layer
