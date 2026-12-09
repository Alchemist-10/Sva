"""POST /v1/extract: JSON ExtractRequest in, ExtractResponse (proposals only) out."""

from __future__ import annotations

import json
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from sva_contracts import ExtractRequest

from .providers.registry import Provider
from .providers.rules import RulesExtractor

MAX_BODY_BYTES = 256 * 1024
NO_STORE = {"Cache-Control": "no-store"}


class ExtractFailure(Exception):
    def __init__(self, code: str, message: str, status: int, retryable: bool):
        super().__init__(message)
        self.code, self.status, self.retryable = code, status, retryable


async def read_extract_request(request: Request) -> ExtractRequest:
    if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
        raise ExtractFailure("UNSUPPORTED_MEDIA", "Send JSON.", 415, False)
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BODY_BYTES:
            raise ExtractFailure("INVALID_INPUT", "The transcript is too long to check at once.", 413, False)
    try:
        return ExtractRequest.model_validate(json.loads(body))
    except (ValueError, RecursionError, ValidationError) as e:
        raise ExtractFailure("INVALID_INPUT", "Request was not valid.", 422, False) from e


def add_extract_route(app: FastAPI, extraction: Provider, error: Callable[..., JSONResponse]) -> None:
    @app.post("/v1/extract")
    async def extract(request: Request) -> JSONResponse:
        try:
            req = await read_extract_request(request)
            if not isinstance(extraction, RulesExtractor) or extraction.state() != "ready":
                raise ExtractFailure("PROVIDER_UNAVAILABLE", "Suggestions from the transcript are unavailable.", 503, True)
            result = extraction.extract(req)
        except ExtractFailure as f:
            return error(f.code, str(f), f.status, f.retryable)
        return JSONResponse(result.model_dump(mode="json"), headers=NO_STORE)
