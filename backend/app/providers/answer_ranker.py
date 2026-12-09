"""Rank exact transcript passages with a local multilingual E5 model."""

from functools import cached_property
from pathlib import Path

import numpy as np

from sva_contracts import QuestionMatchesRequest, QuestionMatchesResponse

# E5 cosine scores are not calibrated probabilities. These thresholds are
# conservative starting points and only produce reviewable suggestions.
MIN_SIMILARITY = 0.81
MIN_LEAD = 0.025
MAX_TOKENS = 256
BATCH_SIZE = 8


def best_match(scores: list[float], candidates: list[int]) -> int | None:
    ranked = sorted(candidates, key=scores.__getitem__, reverse=True)
    if scores[ranked[0]] < MIN_SIMILARITY:
        return None
    if len(ranked) > 1 and scores[ranked[0]] - scores[ranked[1]] < MIN_LEAD:
        return None
    return ranked[0]


class AnswerRanker:
    def __init__(self, model_dir: str):
        self.model_dir = Path(model_dir)

    @cached_property
    def model(self):
        # tokenizers is already provided by faster-whisper. Loading is local
        # and deferred so a missing optional model cannot prevent Sva startup.
        import onnxruntime as ort
        from tokenizers import Tokenizer

        tokenizer = Tokenizer.from_file(str(self.model_dir / "tokenizer.json"))
        tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
        tokenizer.enable_truncation(max_length=MAX_TOKENS)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        session = ort.InferenceSession(
            str(self.model_dir / "onnx" / "model_qint8_avx512_vnni.onnx"),
            sess_options=options,
            providers=["CPUExecutionProvider"],
        )
        return tokenizer, session

    def match(self, request: QuestionMatchesRequest) -> QuestionMatchesResponse:
        tokenizer, session = self.model
        texts = [
            *("query: " + question.text for question in request.questions),
            *("passage: " + passage for passage in request.passages),
        ]
        input_names = {value.name for value in session.get_inputs()}
        vectors = []
        for start in range(0, len(texts), BATCH_SIZE):
            encoded = tokenizer.encode_batch(texts[start:start + BATCH_SIZE])
            mask = np.asarray([item.attention_mask for item in encoded], dtype=np.int64)
            inputs = {
                "input_ids": np.asarray([item.ids for item in encoded], dtype=np.int64),
                "attention_mask": mask,
                "token_type_ids": np.asarray([item.type_ids for item in encoded], dtype=np.int64),
            }
            hidden = np.asarray(session.run(["last_hidden_state"], {name: inputs[name] for name in input_names})[0])
            pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
            vectors.append(pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12))

        vectors = np.concatenate(vectors)
        count = len(request.questions)
        scores = vectors[:count] @ vectors[count:].T
        return QuestionMatchesResponse(matches=[
            best_match(row.tolist(), question.candidates)
            for row, question in zip(scores, request.questions, strict=True)
        ])
