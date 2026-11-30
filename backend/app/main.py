"""Stateless Sva API. No patient data is stored or logged."""

from __future__ import annotations

import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException

from sva_contracts import Capabilities, ErrorEnvelope, Health, Limits, SpeechCapability

from . import config
from .providers.registry import resolve, status
from .providers.espeak import LocalEspeak, SpeakFailure
from .speak import read_speak_request

LOCALES = ["en-IN", "ml-IN", "hi-IN"]
LIMITS = Limits(maxUploadBytes=20 * 1024 * 1024, maxConsultationSeconds=120, maxCommandSeconds=30, maxSpeakChars=500)
NO_STORE = {"Cache-Control": "no-store"}
HTTP_CODES = {400: "INVALID_INPUT", 404: "INVALID_INPUT", 405: "INVALID_INPUT", 413: "AUDIO_TOO_LONG", 415: "UNSUPPORTED_MEDIA", 422: "INVALID_INPUT", 429: "BUSY"}


def error(code: str, message: str, http: int, retryable: bool = False) -> JSONResponse:
    body = ErrorEnvelope(error={"code": code, "message": message, "retryable": retryable}, requestId=str(uuid.uuid4()))
    return JSONResponse(body.model_dump(), status_code=http, headers=NO_STORE)


def build_health(s: config.Settings) -> Health:
    stt, tts, ext = (status(resolve(c, s)) for c in ("stt", "tts", "extraction"))
    states = {p.state for p in (stt, tts, ext)}
    overall = "ready" if states == {"ready"} else "starting" if "starting" in states else "unavailable"
    return Health(schemaVersion="1.0", status=overall, stt=stt, tts=tts, extraction=ext)


def build_capabilities(s: config.Settings) -> Capabilities:
    stt, tts, ext = (status(resolve(c, s)) for c in ("stt", "tts", "extraction"))
    return Capabilities(
        schemaVersion="1.0",
        stt=SpeechCapability(status=stt, locales=LOCALES if stt.state == "ready" else []),
        tts=SpeechCapability(status=tts, locales=LOCALES if tts.state == "ready" else []),
        extraction=ext,
        fixturesAvailable=False,
        externalProvidersAllowed=s.allow_external,
        limits=LIMITS,
    )


def create_app(settings: config.Settings | None = None) -> FastAPI:
    s = settings or config.load()
    app = FastAPI(title="Sva API", docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException) -> JSONResponse:
        return error(HTTP_CODES.get(exc.status_code, "INTERNAL_ERROR"), "Request was not accepted.", exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return error("INVALID_INPUT", "Request was not valid.", 422)

    @app.exception_handler(Exception)
    async def _crash(_: Request, __: Exception) -> JSONResponse:
        return error("INTERNAL_ERROR", "Something went wrong. Your care plan has not changed.", 500, True)

    @app.get("/livez")
    def livez() -> JSONResponse:
        return JSONResponse({"alive": True}, headers=NO_STORE)

    @app.get("/health")
    def health() -> JSONResponse:
        h = build_health(s)
        return JSONResponse(h.model_dump(), status_code=200 if h.status == "ready" else 503, headers=NO_STORE)

    @app.get("/v1/capabilities")
    def capabilities() -> JSONResponse:
        return JSONResponse(build_capabilities(s).model_dump(), headers=NO_STORE)

    speaker = resolve("tts", s)

    @app.post("/v1/speak")
    async def speak(request: Request) -> Response:
        try:
            req = await read_speak_request(request)
            if not isinstance(speaker, LocalEspeak):
                raise SpeakFailure("PROVIDER_UNAVAILABLE", "Local speech is unavailable.", 503, True)
            wav = await speaker.synthesize(req.text, req.locale)
        except SpeakFailure as f:
            return error(f.code, str(f), f.status, f.retryable)
        return Response(wav, media_type="audio/wav", headers=NO_STORE)

    return app


app = create_app()
