"""Stateless Sva API. No patient data is stored or logged."""

from __future__ import annotations

import asyncio
import uuid
from contextlib import asynccontextmanager
from time import monotonic

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from starlette.exceptions import HTTPException
from starlette.requests import ClientDisconnect

from sva_contracts import (
    Capabilities,
    ErrorBody,
    ErrorEnvelope,
    Health,
    Limits,
    Locale,
    SpeechCapability,
    TranscribeResponse,
)

from . import config
from .extract import add_extract_route
from .intent import IntentFailure, read_intent_request, respond
from .providers.espeak import LocalEspeak, SpeakFailure
from .providers.indic import LocalIndic
from .providers.piper import LocalSpeech
from .providers.registry import Provider, resolve, status
from .providers.sarvam import SarvamSTT, SarvamTTS, request_key
from .providers.whisper import LocalWhisper, SpeechFailure, busy, timed_out
from .question_matches import add_question_matches_route
from .speak import read_speak_request
from .transcribe import (
    MAX_COMMAND_SECONDS,
    MAX_CONSULTATION_SECONDS,
    MAX_UPLOAD_BYTES,
    REQUEST_TIMEOUT_SECONDS,
    read_upload,
)

LOCALES: list[Locale] = ["en-IN", "ml-IN", "hi-IN"]
INDIC_LOCALES = ("ml-IN", "hi-IN")
LIMITS = Limits(maxUploadBytes=MAX_UPLOAD_BYTES, maxConsultationSeconds=MAX_CONSULTATION_SECONDS,
                maxCommandSeconds=MAX_COMMAND_SECONDS, maxSpeakChars=500)
NO_STORE = {"Cache-Control": "no-store"}
CONSENT_HEADER = "x-sva-external-consent"
VOICE_HEADER = "X-Sva-Voice"  # engine that spoke: "piper", "espeak" or "sarvam"
HTTP_CODES = {400: "INVALID_INPUT", 404: "INVALID_INPUT", 405: "INVALID_INPUT", 413: "AUDIO_TOO_LONG", 415: "UNSUPPORTED_MEDIA", 422: "INVALID_INPUT", 429: "BUSY"}


def error(code: str, message: str, http: int, retryable: bool = False) -> JSONResponse:
    body = ErrorEnvelope(
        error=ErrorBody.model_validate({"code": code, "message": message, "retryable": retryable}),
        requestId=str(uuid.uuid4()),
    )
    return JSONResponse(body.model_dump(), status_code=http, headers=NO_STORE)


def build_health(stt_provider: Provider, tts_provider: Provider, extraction_provider: Provider) -> Health:
    stt, tts, ext = (status(provider) for provider in (stt_provider, tts_provider, extraction_provider))
    states = {p.state for p in (stt, tts, ext)}
    overall = "ready" if states == {"ready"} else "starting" if "starting" in states else "unavailable"
    return Health(schemaVersion="1.0", status=overall, stt=stt, tts=tts, extraction=ext)


def build_capabilities(health: Health, s: config.Settings) -> Capabilities:
    stt, tts, ext = health.stt, health.tts, health.extraction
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
    stt = resolve("stt", s)
    tts = resolve("tts", s)
    extraction = resolve("extraction", s)
    upload_slot = asyncio.Lock()
    indic = LocalIndic(s.indic_model_dir)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if isinstance(stt, LocalWhisper):
            stt.start()
        if isinstance(tts, LocalSpeech):
            tts.start()
        indic.start()
        try:
            yield
        finally:
            indic.close()
            if isinstance(tts, LocalSpeech):
                tts.close()
            if isinstance(stt, LocalWhisper):
                stt.close()

    app = FastAPI(title="Sva API", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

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
        h = build_health(stt, tts, extraction)
        return JSONResponse(h.model_dump(), status_code=200 if h.status == "ready" else 503, headers=NO_STORE)

    @app.get("/v1/capabilities")
    def capabilities() -> JSONResponse:
        return JSONResponse(build_capabilities(build_health(stt, tts, extraction), s).model_dump(), headers=NO_STORE)

    async def local_transcribe(audio, media_type, max_seconds, locale_hint, deadline) -> TranscribeResponse:
        if locale_hint in INDIC_LOCALES and indic.state() == "ready":
            return await indic.transcribe(audio, media_type, max_seconds, locale_hint, deadline)
        if locale_hint in INDIC_LOCALES and indic.state() == "starting":
            # Whisper base returns the wrong script for ml/hi, so ask for a retry instead of a bad transcript.
            raise SpeechFailure("MODEL_UNAVAILABLE", "The speech model is still loading. Try again in a moment.", 503, True)
        if not isinstance(stt, LocalWhisper):
            raise SpeechFailure("MODEL_UNAVAILABLE", "The local speech model is unavailable.", 503, True)
        return await stt.transcribe(audio, media_type, max_seconds, locale_hint, deadline)

    @app.post("/v1/transcribe")
    async def transcribe(request: Request) -> JSONResponse:
        deadline = monotonic() + REQUEST_TIMEOUT_SECONDS
        try:
            if upload_slot.locked() or indic.is_busy() or (isinstance(stt, LocalWhisper) and stt.is_busy()):
                raise busy()
            async with upload_slot, asyncio.timeout(REQUEST_TIMEOUT_SECONDS):
                key = request_key(request.headers, s.sarvam_api_key)
                metadata, media_type, audio = await read_upload(request)
                max_seconds = MAX_COMMAND_SECONDS if metadata.purpose == "command" else MAX_CONSULTATION_SECONDS
                result = None
                if metadata.processing == "cloud" and s.allow_external and key:
                    try:
                        result = await SarvamSTT(key).transcribe(audio, media_type, max_seconds, metadata.localeHint, deadline)
                    except SpeechFailure as failure:
                        # Auth, credit, rate-limit and outage errors fall back to local; other failures are returned.
                        if failure.code != "PROVIDER_UNAVAILABLE":
                            raise
                if result is None:
                    result = await local_transcribe(audio, media_type, max_seconds, metadata.localeHint, deadline)
        except TimeoutError:
            failure = timed_out()
            return error(failure.code, str(failure), failure.status, failure.retryable)
        except ClientDisconnect:
            return error("INVALID_INPUT", "The upload was interrupted.", 400)
        except SpeechFailure as failure:
            return error(failure.code, str(failure), failure.status, failure.retryable)
        except (OSError, RuntimeError, ValueError):
            # Native providers can include input details in exception text.
            return error("INTERNAL_ERROR", "Voice processing failed. Try another clip.", 500, True)
        return JSONResponse(result.model_dump(), headers=NO_STORE)

    @app.post("/v1/speak")
    async def speak(request: Request) -> Response:
        try:
            req = await read_speak_request(request)
            key = request_key(request.headers, s.sarvam_api_key)
            # Sarvam voice needs this request's consent header; any Sarvam failure falls back to local speech.
            if request.headers.get(CONSENT_HEADER) == "true" and s.allow_external and key:
                try:
                    wav = await SarvamTTS(key).synthesize(req.text, req.locale)
                    return Response(wav, media_type="audio/wav", headers={**NO_STORE, VOICE_HEADER: "sarvam"})
                except SpeechFailure:
                    pass
            if isinstance(tts, LocalSpeech):
                wav, engine = await tts.synthesize(req.text, req.locale)
            elif isinstance(tts, LocalEspeak):
                wav, engine = await tts.synthesize(req.text, req.locale), "espeak"
            else:
                raise SpeakFailure("PROVIDER_UNAVAILABLE", "Local speech is unavailable.", 503, True)
        except (SpeakFailure, SpeechFailure) as f:
            return error(f.code, str(f), f.status, f.retryable)
        return Response(wav, media_type="audio/wav", headers={**NO_STORE, VOICE_HEADER: engine})

    @app.post("/v1/intent")
    async def intent(request: Request) -> JSONResponse:
        try:
            req = await read_intent_request(request)
        except IntentFailure as f:
            return error(f.code, str(f), f.status, f.retryable)
        return JSONResponse(respond(req).model_dump(), headers=NO_STORE)

    add_extract_route(app, extraction, error)
    add_question_matches_route(app, s.answer_model_dir, error)
    return app


app = create_app()
