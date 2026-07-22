"""
transcribe_audio.py
---------------------------------------------------------------------------
Section 3, PRIMARY path for a RECORDED demo: transcribes a pre-recorded
audio file (a re-enacted scam call) using Sarvam AI's Saaras v3
speech-to-text model, then feeds the resulting transcript straight into
the Section 2 /classify endpoint.

WHY FILE-BASED, NOT LIVE MIC, FOR THIS DELIVERABLE:
Since the submission is a recorded video (not a live demo in front of
judges), there's no reason to accept live-mic risk (background noise,
misrecognition, room acoustics) during the capture session. Recording
clean audio once, transcribing it offline, and re-trying the transcription
step if it comes out garbled is strictly safer — and produces a more
polished final video.

WHY SAARAS v3 OVER WHISPER:
Saaras v3 is tuned for Indian accents and Hindi/English code-mixed speech
("Hinglish"), which is exactly what a re-enacted digital-arrest-scam call
will sound like — generic Whisper is a weaker fit for this specific
accent/code-mixing pattern.

USAGE:
    python transcribe_audio.py path/to/recorded_call.wav

This prints the transcript AND (optionally, via --classify) sends it to
the running /classify endpoint so you can capture the full pipeline —
audio in, risk verdict out — in a single recorded take.
---------------------------------------------------------------------------
"""

import argparse
import json
import os
from pathlib import Path

import httpx

# Sarvam's speech-to-text endpoint. Requires an API key — set it as an
# environment variable rather than hardcoding it in this file, so the key
# never ends up committed to a shared repo by accident.
SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
CLASSIFY_URL = "http://localhost:8000/classify"


def transcribe(audio_path: Path, language_code: str = "hi-IN") -> str:
    """
    Sends the audio file to Saaras v3 and returns the plain-text transcript.

    language_code defaults to "hi-IN" since re-enacted digital-arrest scam
    calls are commonly Hindi/English code-mixed — Saaras handles this
    natively rather than needing a separate code-mixing step.
    """
    api_key = os.environ.get("SARVAM_API_KEY")
    if not api_key:
        raise RuntimeError(
            "SARVAM_API_KEY environment variable not set. "
            "Get a key from https://dashboard.sarvam.ai and export it before running this script."
        )

    with open(audio_path, "rb") as audio_file:
        response = httpx.post(
            SARVAM_STT_URL,
            headers={"api-subscription-key": api_key},
            files={"file": (audio_path.name, audio_file, "audio/wav")},
            data={"language_code": language_code, "model": "saaras:v3"},
            timeout=120.0,  # audio uploads/transcription can take a while, don't time out early
        )
    response.raise_for_status()
    result = response.json()
    return result["transcript"]


def send_to_classifier(transcript: str) -> dict:
    """
    Feeds the transcript into Section 2's live /classify endpoint, so this
    script can demonstrate the full audio -> risk-verdict pipeline in one
    run for the recording.
    """
    response = httpx.post(CLASSIFY_URL, json={"transcript": transcript}, timeout=60.0)
    response.raise_for_status()
    return response.json()


def main():
    parser = argparse.ArgumentParser(description="Transcribe an audio file and optionally classify it.")
    parser.add_argument("audio_path", type=Path, help="Path to a .wav/.mp3 recording of a call")
    parser.add_argument(
        "--language", default="hi-IN",
        help="Sarvam language code, e.g. hi-IN, en-IN, ta-IN (default: hi-IN)"
    )
    parser.add_argument(
        "--classify", action="store_true",
        help="Also send the transcript to the running /classify endpoint"
    )
    parser.add_argument(
        "--save-to", type=Path, default=None,
        help="Optional path to save the transcript as a .txt file, for reuse without re-transcribing"
    )
    args = parser.parse_args()

    if not args.audio_path.exists():
        raise FileNotFoundError(f"Audio file not found: {args.audio_path}")

    print(f"Transcribing {args.audio_path} via Sarvam Saaras v3...")
    transcript = transcribe(args.audio_path, language_code=args.language)
    print("\n--- Transcript ---")
    print(transcript)

    if args.save_to:
        args.save_to.write_text(transcript)
        print(f"\nSaved transcript to {args.save_to}")

    if args.classify:
        print("\nSending transcript to /classify ...")
        result = send_to_classifier(transcript)
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
