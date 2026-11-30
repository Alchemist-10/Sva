"""Hugging Face Space entry (Gradio SDK, free ZeroGPU). See docs/deploy-hf.md.

Serves the static export of apps/web at / and the unchanged FastAPI backend at /api/*,
the same paths the Next.js proxy routes expose. Speech runs on the Space CPU; the GPU is never requested.
"""

import asyncio
import hashlib
import os
import sys
from pathlib import Path

import spaces  # must precede any CUDA-touching import on ZeroGPU
import gradio as gr
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from huggingface_hub import snapshot_download

ROOT = Path(__file__).parent
MODEL_DIR = ROOT / "models" / "whisper-base"
MODEL_SHA256 = "d01c3014881c9c6f3133c182f3d2887eb6ca1c789a7538c5c007196857a0a6a9"

snapshot_download("Systran/faster-whisper-base", revision="ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
                  local_dir=MODEL_DIR, allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"])
with open(MODEL_DIR / "model.bin", "rb") as f:
    if hashlib.file_digest(f, "sha256").hexdigest() != MODEL_SHA256:
        raise SystemExit("Whisper model checksum mismatch")

# Cloud speech is opt-in: the Space secret enables it, and each request still needs the user's separate consent.
os.environ.update(STT_PROVIDER="local", TTS_PROVIDER="local", EXTRACTION_PROVIDER="rules",
                  ALLOW_EXTERNAL_PROVIDERS="true" if os.environ.get("SARVAM_API_KEY") else "false",
                  WHISPER_MODEL_DIR=str(MODEL_DIR))
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "contracts" / "python")]
from app.main import create_app  # noqa: E402

api = create_app()

# Browser path -> backend path, mirroring apps/web/app/api/*/route.ts.
API_ROUTES = {"/livez": "/livez", "/health": "/health", "/capabilities": "/v1/capabilities",
              "/speak": "/v1/speak", "/transcribe": "/v1/transcribe", "/intent": "/v1/intent", "/extract": "/v1/extract"}


async def api_bridge(scope, receive, send):
    if scope["type"] == "http":
        sub = scope["path"].removeprefix(scope.get("root_path", ""))
        path = API_ROUTES.get(sub, "/not-found")  # unknown paths get the backend's 404 envelope
        scope = dict(scope, path=path, raw_path=path.encode(), root_path="")
    await api(scope, receive, send)


# Gradio's launch ignores mounted-app and Server lifespans, so enter the backend's startup (Whisper load) here.
# The loop and context stay referenced and unclosed: closing them would run the shutdown half and stop Whisper.
_startup_loop = asyncio.new_event_loop()
_backend_lifespan = api.router.lifespan_context(api)
_startup_loop.run_until_complete(_backend_lifespan.__aenter__())

demo = gr.Server(title="Sva")


@demo.get("/", include_in_schema=False)
def home() -> FileResponse:
    return FileResponse(ROOT / "web" / "index.html")


@spaces.GPU(duration=1)
def _gpu_unused() -> str:
    # ZeroGPU refuses to boot without one @spaces.GPU function; nothing calls this.
    return "unused"


@demo.api(name="ping")
def ping() -> str:
    """Liveness probe for the Gradio API."""
    return "ok"


site = StaticFiles(directory=ROOT / "web", html=True)


# Gradio adds its routes at launch, so a Mount("/") would shadow them; the web app is the 404 fallback instead.
@demo.middleware("http")
async def web_app(request, call_next):
    response = await call_next(request)
    if response.status_code == 404 and request.method in ("GET", "HEAD") and not request.url.path.startswith("/api/"):
        response = await site.get_response(site.get_path(request.scope), request.scope)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


demo.mount("/api", api_bridge)

if __name__ == "__main__":
    demo.launch(ssr_mode=False)
