"""Local consultation answer suggestions, with no writes or speaker inference."""

import asyncio
import json
from collections.abc import Callable

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from sva_contracts import QuestionMatchesRequest, QuestionMatchesResponse

from .providers.answer_ranker import AnswerRanker


MAX_BODY_BYTES = 256 * 1024
MATCH_TIMEOUT_SECONDS = 20


def add_question_matches_route(app: FastAPI, model_dir: str, error: Callable[..., JSONResponse]) -> None:
    ranker = AnswerRanker(model_dir)
    current: asyncio.Task[QuestionMatchesResponse | None] | None = None

    async def match(request: QuestionMatchesRequest) -> QuestionMatchesResponse | None:
        try:
            return await asyncio.to_thread(ranker.match, request)
        except Exception:
            # Do not surface provider details or transcript data.
            return None

    @app.post("/v1/question-matches")
    async def question_matches(request: Request) -> JSONResponse:
        nonlocal current
        if request.headers.get("content-type", "").split(";")[0].strip() != "application/json":
            return error("UNSUPPORTED_MEDIA", "Send JSON.", 415)
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > MAX_BODY_BYTES:
                return error("INVALID_INPUT", "The transcript is too long to check at once.", 413)
            body.extend(chunk)
        try:
            parsed = QuestionMatchesRequest.model_validate(json.loads(body))
        except (ValueError, RecursionError):
            return error("INVALID_INPUT", "Request was not valid.", 422)

        if current is not None and not current.done():
            return error("BUSY", "Another consultation is being checked. Try again shortly.", 429, True)
        job = asyncio.create_task(match(parsed))
        current = job
        try:
            result = await asyncio.wait_for(asyncio.shield(job), MATCH_TIMEOUT_SECONDS)
        except TimeoutError:
            return error("PROVIDER_TIMEOUT", "Checking the questions took too long.", 504, True)
        finally:
            if current is job and job.done():
                current = None
        if result is None:
            return error("PROVIDER_UNAVAILABLE", "Matching is unavailable.", 503, True)
        return JSONResponse(result.model_dump(), headers={"Cache-Control": "no-store"})
