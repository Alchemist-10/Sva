import uuid

import pytest

from app.providers.rules import extract
from sva_contracts import ExtractRequest, check_evidence

ML_REAL = "മെറ്റ് പോറമിൻ അഞ്ഞൂർ മെില്ലിഗ്രാം ഒളിക ദിവസവും രാവിലെ ഭക്ഷണത്തിന് ശേഷമൊന്ന് കഴിക്കണം രണ്ടാഴ്ച കഴിഞ്ഞ് വീണ്ടും വരണം"
HI_REAL = "मेट फ़र्मिन पांच सौ मिलीग्राम की एक कोरी रोज़ नाश्ते के बाद लेनी है दो हफ़्ते बाद फिर से दिखाए"
ML_CLEAN = "മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം ഗുളിക ദിവസവും രാവിലെ ഭക്ഷണത്തിന് ശേഷം ഒന്ന് കഴിക്കണം"
HI_CLEAN = "मेटफॉर्मिन 500 मिलीग्राम की एक गोली रोज़ नाश्ते के बाद लेनी है"


def run(text, locale="ml-IN"):
    seg = {"id": str(uuid.uuid4()), "text": text, "startMs": None, "endMs": None,
           "speaker": "unknown", "attributionSource": "none"}
    req = ExtractRequest.model_validate({"sessionId": str(uuid.uuid4()), "revision": 1, "locale": locale,
                                         "segments": [seg], "sessionLocalDate": "2026-11-30",
                                         "timezone": "Asia/Kolkata"})
    res = extract(req)
    for c in res.candidates:
        for k in ("name", "strength", "dose", "frequency", "weekday", "mealTiming", "explicitTimes", "startDate"):
            f = getattr(c, k)
            if f.evidence:
                check_evidence(f.evidence, 1, {seg["id"]: text})
                assert text[f.evidence.startChar:f.evidence.endChar] == f.evidence.quote
    return res.candidates


def view(c, k):
    f = getattr(c, k)
    v = f.value.model_dump() if hasattr(f.value, "model_dump") else f.value
    return f.status, v, f.evidence.quote if f.evidence else None


def test_malayalam_real_transcript_proposes_only_what_is_clear():
    [c] = run(ML_REAL)
    assert view(c, "name") == ("present", "മെറ്റ് പോറമിൻ", "മെറ്റ് പോറമിൻ")
    assert view(c, "strength") == ("present", {"value": 500, "unit": "mg", "raw": "അഞ്ഞൂർ മെില്ലിഗ്രാം"}, "അഞ്ഞൂർ മെില്ലിഗ്രാം")
    assert view(c, "dose")[0] == "missing"  # "ഒളിക" is not a dose noun: no guess
    assert view(c, "frequency") == ("present", "daily", "ദിവസവും")
    assert view(c, "mealTiming") == ("present", {"relation": "after", "meal": "food"}, "ഭക്ഷണത്തിന് ശേഷമൊന്ന്")
    for k in ("weekday", "explicitTimes", "startDate"):
        assert view(c, k)[0] == "missing"
    assert "MISSING_CRITICAL_FIELD" in c.uncertainty


def test_hindi_real_transcript_proposes_only_what_is_clear():
    [c] = run(HI_REAL, "hi-IN")
    assert view(c, "name") == ("present", "मेट फ़र्मिन", "मेट फ़र्मिन")
    assert view(c, "strength") == ("present", {"value": 500, "unit": "mg", "raw": "पांच सौ मिलीग्राम"}, "पांच सौ मिलीग्राम")
    assert view(c, "dose")[0] == "missing"  # "कोरी" is not a dose noun: no guess
    assert view(c, "frequency") == ("present", "daily", "रोज़")
    assert view(c, "mealTiming") == ("present", {"relation": "after", "meal": "breakfast"}, "नाश्ते के बाद")
    assert "MISSING_CRITICAL_FIELD" in c.uncertainty


def test_malayalam_clean_transcript():
    [c] = run(ML_CLEAN)
    assert view(c, "name") == ("present", "മെറ്റ്ഫോർമിൻ", "മെറ്റ്ഫോർമിൻ")
    assert view(c, "strength") == ("present", {"value": 500, "unit": "mg", "raw": "500 മില്ലിഗ്രാം"}, "500 മില്ലിഗ്രാം")
    assert view(c, "frequency") == ("present", "daily", "ദിവസവും")
    assert view(c, "mealTiming") == ("present", {"relation": "after", "meal": "food"}, "ഭക്ഷണത്തിന് ശേഷം")
    # "ഗുളിക" and "ഒന്ന്" are not adjacent, so the count is not attached to the noun.
    assert view(c, "dose")[0] == "missing"


def test_hindi_clean_transcript():
    [c] = run(HI_CLEAN, "hi-IN")
    assert view(c, "name") == ("present", "मेटफॉर्मिन", "मेटफॉर्मिन")
    assert view(c, "strength") == ("present", {"value": 500, "unit": "mg", "raw": "500 मिलीग्राम"}, "500 मिलीग्राम")
    assert view(c, "dose") == ("present", {"value": 1, "unit": "tablet", "raw": "एक गोली"}, "एक गोली")
    assert view(c, "frequency") == ("present", "daily", "रोज़")
    assert view(c, "mealTiming") == ("present", {"relation": "after", "meal": "breakfast"}, "नाश्ते के बाद")
    assert c.uncertainty == ["SPEAKER_UNKNOWN"]


@pytest.mark.parametrize("text", [
    "ഒളിക ദിവസവും രാവിലെ കഴിക്കണം",
    "कोरी रोज़ नाश्ते के बाद लेनी है",
])
def test_garbled_sentence_without_strength_proposes_nothing(text):
    assert run(text) == []


@pytest.mark.parametrize("text,locale,strength", [
    ("ചിലപ്പോൾ 500 മില്ലിഗ്രാം ഗുളിക ദിവസവും", "ml-IN", "500 മില്ലിഗ്രാം"),
    ("शायद पांच सौ मिलीग्राम की एक गोली रोज़ नाश्ते के बाद लेनी है", "hi-IN", "पांच सौ मिलीग्राम"),
])
def test_hedged_strength_is_ambiguous(text, locale, strength):
    [c] = run(text, locale)
    assert c.strength.status == "ambiguous" and c.strength.value is None
    assert c.strength.evidence.quote == strength
    assert "AMBIGUOUS_NUMBER" in c.uncertainty


def test_stopword_before_strength_leaves_name_missing():
    [c] = run("എന്റെ 500 മില്ലിഗ്രാം ഗുളിക ദിവസവും", "ml-IN")
    assert view(c, "name")[0] == "missing"


@pytest.mark.parametrize("text,locale,value", [
    ("ഇരുനൂറ്റമ്പത് മില്ലിഗ്രാം", "ml-IN", 250),
    ("പത്ത് മില്ലിഗ്രാം", "ml-IN", 10),
    ("അഞ്ച് മില്ലിഗ്രാം", "ml-IN", 5),
    ("ആയിരം മില്ലിഗ്രാം", "ml-IN", 1000),
    ("ढाई सौ मिलीग्राम", "hi-IN", 250),
    ("पचास मिलीग्राम", "hi-IN", 50),
    ("एक हज़ार मिलीग्राम", "hi-IN", 1000),
    ("दस मिलीग्राम", "hi-IN", 10),
])
def test_spelled_strengths_carry_their_numeric_value(text, locale, value):
    [c] = run(text + " ദിവസവും" if locale == "ml-IN" else text + " रोज़", locale)
    assert c.strength.status == "present" and c.strength.value.value == value


def test_malayalam_dose_count_next_to_noun():
    [c] = run("മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം രണ്ടു ഗുളിക ദിവസം രണ്ടു നേരം ഭക്ഷണത്തിന് മുമ്പ്", "ml-IN")
    assert view(c, "dose") == ("present", {"value": 2, "unit": "tablet", "raw": "രണ്ടു ഗുളിക"}, "രണ്ടു ഗുളിക")
    assert view(c, "frequency") == ("present", "twice_daily", "ദിവസം രണ്ടു നേരം")
    assert view(c, "mealTiming") == ("present", {"relation": "before", "meal": "food"}, "ഭക്ഷണത്തിന് മുമ്പ്")


def test_hindi_capsule_and_before_food():
    [c] = run("मेटफॉर्मिन 500 मिलीग्राम की दो कैप्सूल दिन में दो बार खाने से पहले लेनी है", "hi-IN")
    assert view(c, "dose") == ("present", {"value": 2, "unit": "capsule", "raw": "दो कैप्सूल"}, "दो कैप्सूल")
    assert view(c, "frequency") == ("present", "twice_daily", "दिन में दो बार")
    assert view(c, "mealTiming") == ("present", {"relation": "before", "meal": "food"}, "खाने से पहले")


def test_indic_words_inside_a_longer_word_are_not_matched():
    # A frequency stem with a vowel-sign or suffix tail is a different word, not "daily".
    [c] = run("മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം ഗുളിക ദിവസവുമല്ല", "ml-IN")
    assert view(c, "frequency")[0] == "missing"
    [c] = run("मेटफॉर्मिन 500 मिलीग्राम की एक गोली हर दिनों लेनी है", "hi-IN")
    assert view(c, "frequency")[0] == "missing"
