"""POST /v1/speak: JSON SpeakRequest in, audio/wav out."""

from __future__ import annotations

import json

from fastapi import Request
from pydantic import ValidationError

from sva_contracts import SpeakRequest

from .providers.espeak import SpeakFailure

MAX_BODY_BYTES = 8 * 1024


async def read_speak_request(request: Request) -> SpeakRequest:
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
        raise SpeakFailure("UNSUPPORTED_MEDIA", "Send JSON.", 415, False)
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BODY_BYTES:
            raise SpeakFailure("INVALID_INPUT", "Text is too long.", 413, False)
    try:
        return SpeakRequest.model_validate(json.loads(body))
    except (ValueError, ValidationError) as e:
        raise SpeakFailure("INVALID_INPUT", "Request was not valid.", 422, False) from e
