# Section 3 — Speech Input (Recorded Demo)

Two paths, use both if time allows — they serve different purposes in the recording.

## Path 1 (primary/reliable): transcribe_audio.py
Pre-transcribes a recorded audio file via Sarvam Saaras v3, then optionally
feeds it straight into /classify. Use this to get a clean, accurate
transcript for the parts of your video where correctness matters most.

```
export SARVAM_API_KEY=your_key_here
pip install httpx
python transcribe_audio.py recorded_call.wav --classify --save-to transcript.txt
```

## Path 2 (visual/live): live_capture.html
Zero-setup browser page using the Web Speech API — shows the risk gauge
climbing and trigger phrases highlighting in real time as audio plays near
your mic. Use this for the "watch it work live" segment of the recording.
Requires Chrome/Edge and the Section 2 FastAPI server running on :8000.

Just open the file directly in Chrome — no server/build step needed.

## Why both exist
Since the deliverable is a recorded video (not a live demo), there's no
need to bet everything on live mic capture. Use transcribe_audio.py where
you need guaranteed-correct transcripts, and live_capture.html purely for
the real-time visual moment in the video — re-record that segment as many
times as needed until it looks clean.
