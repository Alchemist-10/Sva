"""Validate the local transcription request before reading or decoding its audio."""

import json
from collections.abc import AsyncIterator

from fastapi import Request
from pydantic import ValidationError
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser

from sva_contracts import TranscribeMetadata

from .providers.whisper import MEDIA_FORMATS, SpeechFailure, unsupported_media

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
MAX_CONSULTATION_SECONDS = 120
MAX_COMMAND_SECONDS = 30
REQUEST_TIMEOUT_SECONDS = 120


async def _bounded_body(request: Request) -> AsyncIterator[bytes]:
    received = 0
    async for chunk in request.stream():
        received += len(chunk)
        if received > MAX_MULTIPART_BYTES:
            raise SpeechFailure("AUDIO_TOO_LONG", "Record a shorter clip.", 413)
        yield chunk


async def read_upload(request: Request, cloud_available: bool = False) -> tuple[TranscribeMetadata, str, bytes]:
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if content_type != "multipart/form-data":
        raise SpeechFailure("UNSUPPORTED_MEDIA", "Send a multipart audio clip with consent metadata.", 415)

    declared_size = request.headers.get("content-length", "")
    if declared_size.isdecimal() and len(declared_size) < 20 and int(declared_size) > MAX_MULTIPART_BYTES:
        raise SpeechFailure("AUDIO_TOO_LONG", "Record a shorter clip.", 413)

    parser = MultiPartParser(request.headers, _bounded_body(request), max_files=1, max_fields=1, max_part_size=4096)
    try:
        form = await parser.parse()
    except MultiPartException as exc:
        raise SpeechFailure("INVALID_INPUT", "The multipart audio request is invalid.", 400) from exc
    try:
        raw_metadata = form.get("metadata")
        clip = form.get("audio")
        if not isinstance(raw_metadata, str) or not isinstance(clip, UploadFile):
            raise SpeechFailure("INVALID_INPUT", "Provide audio and transcription metadata.", 400)
        try:
            data = json.loads(raw_metadata)
        except (ValueError, RecursionError) as exc:
            raise SpeechFailure("INVALID_INPUT", "The transcription metadata is invalid.", 400) from exc
        if isinstance(data, dict) and data.get("purpose") == "consultation" and data.get("participantAttestation") is not True:
            raise SpeechFailure("CONSENT_REQUIRED", "Confirm that everyone agreed to the recording.", 403)
        if isinstance(data, dict) and data.get("processing") == "cloud" and data.get("externalProcessingConsent") is not True:
            raise SpeechFailure("CONSENT_REQUIRED", "External processing requires separate consent.", 403)
        try:
            metadata = TranscribeMetadata.model_validate(data)
        except ValidationError as exc:
            raise SpeechFailure("INVALID_INPUT", "The transcription metadata is invalid.", 400) from exc
        if metadata.processing == "cloud" and not cloud_available:
            raise SpeechFailure("PROVIDER_UNAVAILABLE", "External voice processing is unavailable.", 503)

        media_type = (clip.content_type or "").split(";", 1)[0].strip().lower()
        if media_type not in MEDIA_FORMATS:
            raise unsupported_media()
        if clip.size is not None and clip.size > MAX_UPLOAD_BYTES:
            raise SpeechFailure("AUDIO_TOO_LONG", "Record a shorter clip.", 413)
        audio = await clip.read(MAX_UPLOAD_BYTES + 1)
        if len(audio) > MAX_UPLOAD_BYTES:
            raise SpeechFailure("AUDIO_TOO_LONG", "Record a shorter clip.", 413)
        if not audio:
            raise unsupported_media()
        return metadata, media_type, audio
    finally:
        await form.close()
