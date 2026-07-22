"""
evaluate.py
---------------------------------------------------------------------------
Section 9: runs eval_set.json (the held-out data from Section 1 — never
seen by the LLM's few-shot prompt) through the live /classify endpoint and
computes precision / recall / false-positive rate + a confusion matrix.

Run this AFTER main.py's FastAPI server is up (uvicorn main:app --port 8000)
and Ollama is serving the model, since this hits the real endpoint rather
than importing the classifier functions directly — that way the eval
numbers reflect the exact same code path the live demo uses.
---------------------------------------------------------------------------
"""

import json
from pathlib import Path

import httpx
from sklearn.metrics import precision_score, recall_score, confusion_matrix

DATA_DIR = Path(__file__).parent
EVAL_SET_PATH = DATA_DIR / "eval_set.json"
API_URL = "http://localhost:8000/classify"


def run_eval():
    with open(EVAL_SET_PATH, "r") as f:
        eval_set = json.load(f)

    y_true = []
    y_pred = []

    for item in eval_set:
        response = httpx.post(API_URL, json={"transcript": item["transcript"]}, timeout=60.0)
        response.raise_for_status()
        verdict = response.json()["verdict"]

        # Collapse "ambiguous" into "legitimate" for the purposes of this
        # binary metric — treating an uncertain call as non-scam is the
        # conservative choice for a false-positive-rate calculation, since
        # we specifically care about how often we wrongly accuse someone.
        predicted_label = "scam" if verdict == "scam" else "legit"

        y_true.append(item["label"])
        y_pred.append(predicted_label)

    precision = precision_score(y_true, y_pred, pos_label="scam")
    recall = recall_score(y_true, y_pred, pos_label="scam")
    cm = confusion_matrix(y_true, y_pred, labels=["legit", "scam"])

    # cm layout: rows = true label, cols = predicted label, order [legit, scam]
    false_positive_rate = cm[0][1] / (cm[0][0] + cm[0][1]) if (cm[0][0] + cm[0][1]) else 0

    print(f"Precision: {precision:.2f}")
    print(f"Recall:    {recall:.2f}")
    print(f"False Positive Rate: {false_positive_rate:.2f}")
    print("Confusion matrix [rows=true, cols=predicted], order [legit, scam]:")
    print(cm)


if __name__ == "__main__":
    run_eval()
