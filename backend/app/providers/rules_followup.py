"""Follow-up phrases for the rules extractor (#72): date, time and place.

A sentence is read only when it asks the patient to come back (a cue such as
"come back", "വീണ്ടും വരണം", "फिर से दिखाइए"). Dates are counted from the
consultation date (`sessionLocalDate`): N days or weeks are calendar days, N
months is the same day N months later, a weekday is the first one after the
consultation date, and a day and month without a year is the next one on or after
the consultation date. Ranges, vague words ("next week", "in a few days") and
dates that do not exist stay ambiguous. Patterns run on the rules_indic normalized
text. Wording pending fluent review (docs/extract-ml-hi.md).
"""

from __future__ import annotations

import calendar
import datetime as dt
import re
from functools import cache
from types import SimpleNamespace

from .rules_indic import (
    COUNTS,
    EITHER,
    IND,
    NUM,
    SEP,
    WEEKDAYS,
    L,
    R,
    _n,
    _pick,
    _table,
    alt,
)

EN_N = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8,
        "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "fifteen": 15}
EN_DAYS = {"monday": "mon", "tuesday": "tue", "wednesday": "wed", "thursday": "thu", "friday": "fri", "saturday": "sat", "sunday": "sun"}
EN_MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_name) if m} | {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m} | {"sept": 9}
WD = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]

CUE_EN = re.compile(
    r"\b(?:follow[\s-]?up|come\s+back|come\s+again|return|review|revisit|see\s+(?:me|you|us)|check[\s-]?up|next\s+(?:visit|appointment))", re.I)
CLAUSE_EN = re.compile(
    r"[,;]\s*(?=(?:(?:and|also|please)\s+)*(?:take\b|start\b|continue\b|"
    r"(?:do\s+not|don['’]?t)\s+(?:bring|take|forget)\b|(?:the\s+)?next\s+(?:visit|appointment)\b))",
    re.I,
)
NO_FOLLOW_UP_EN = re.compile(
    r"\b(?:if|unless)\b|^\s*(?:please\s+)?(?:no\s+|(?:do\s+not|don['’]?t|never)\s+|cancel\b)", re.I,
)
EN_WEEKDAY_PREFIX = r"(?:next|this\s+coming|the\s+coming|on\s+(?:the\s+)?coming|on)"
# Stems: a word starting with one of these asks the patient to come back.
CUE = (["വീണ്ടും", "വരണ", "വരേണ്ട", "വരിക", "വരൂ", "കാണിക്ക", "ഫോളോ", "ചെക്കപ്പ്",
        "फिर से", "दोबारा", "दिखाइ", "दिखाए", "दिखाना", "आइए", "आइएगा", "आएं", "आना", "फॉलो", "चेकअप"],
       ["phir se", "fir se", "dobara", "dikhai", "dikhana", "aaiye", "aana"], ["veendum", "varanam", "varenda", "kaanikk", "kanikk"])
NUMS = {**COUNTS,
        4: (["നാല്", "चार"], ["char", "chaar"], ["naalu", "nalu"]),
        5: (["അഞ്ച്", "पाँच", "पांच"], ["paanch", "panch"], ["anchu"]),
        6: (["ആറ്", "छह", "छः"], ["chhah", "chhe"], ["aaru"]),
        7: (["ഏഴ്", "सात"], ["saat"], ["ezhu"]),
        10: (["പത്ത്", "പത്തു", "दस"], ["das"], ["pathu"]),
        15: (["പതിനഞ്ച്", "पंद्रह"], ["pandrah"], ["pathinanchu"])}
UNITS = {"day": (["ദിവസം", "दिन", "दिनों"], ["din", "dino"], ["divasam"]),
         "week": (["ആഴ്ച", "हफ़्ते", "हफ़्ता", "हफ़्तों", "सप्ताह"], ["hafte", "hafta"], ["aazhcha", "azhcha"]),
         "month": (["മാസം", "महीने", "महीना", "महीनों", "माह"], ["mahine", "mahina"], ["maasam", "masam"])}
# Malayalam fuses a count with ആഴ്ച (week): രണ്ടാഴ്ച is "two weeks".
FUSED_WEEKS = {1: (["ഒരാഴ്ച"], [], ["oraazhcha", "orazhcha"]), 2: (["രണ്ടാഴ്ച"], [], ["randaazhcha", "randazhcha"]),
               3: (["മൂന്നാഴ്ച"], [], ["moonnaazhcha"]), 4: (["നാലാഴ്ച"], [], ["naalaazhcha"])}
AFTER = (["കഴിഞ്ഞ്", "കഴിഞ്ഞു", "കഴിഞ്ഞിട്ട്", "ശേഷം", "കഴിയുമ്പോൾ", "बाद", "के बाद", "में"],
         ["baad", "bad", "ke baad", "mein"], ["kazhinju", "kazhinjittu", "shesham", "sesham"])
VAGUE = (["അടുത്ത ആഴ്ച", "അടുത്ത മാസം", "കുറച്ചു ദിവസം", "കുറച്ച് ദിവസം", "ഒന്നുരണ്ടാഴ്ച", "ഒന്നു രണ്ടാഴ്ച",
          "अगले हफ़्ते", "अगले सप्ताह", "अगले महीने", "कुछ दिन", "कुछ दिनों", "कुछ हफ़्ते"],
         ["agle hafte", "agle mahine", "kuch din", "kuch dino"], ["adutha aazhcha", "adutha maasam", "kurachu divasam"])
NEXT = (["അടുത്ത", "अगले", "अगला"], ["agle", "agla"], ["adutha"])
ON = (["को"], ["ko"], [])
MONTHS = {1: (["ജനുവരി", "जनवरी"], [], []), 2: (["ഫെബ്രുവരി", "फ़रवरी", "फरवरी"], [], []), 3: (["മാർച്ച്", "मार्च"], [], []),
          4: (["ഏപ്രിൽ", "अप्रैल"], [], []), 5: (["മേയ്", "മെയ്", "मई"], [], []), 6: (["ജൂൺ", "जून"], [], []),
          7: (["ജൂലൈ", "जुलाई"], [], []), 8: (["ഓഗസ്റ്റ്", "ആഗസ്റ്റ്", "अगस्त"], [], []),
          9: (["സെപ്റ്റംബർ", "सितंबर", "सितम्बर"], [], []), 10: (["ഒക്ടോബർ", "अक्टूबर"], [], []),
          11: (["നവംബർ", "नवंबर", "नवम्बर"], [], []), 12: (["ഡിസംബർ", "दिसंबर", "दिसम्बर"], [], [])}
PLACE = (["ആശുപത്രി", "ഹോസ്പിറ്റൽ", "ക്ലിനിക്", "अस्पताल", "हॉस्पिटल", "क्लिनिक", "दवाखाना", "डिस्पेंसरी"], [], [])
PLACE_STOP = (["വീണ്ടും", "ഈ", "ആ", "फिर", "से", "को", "में", "इस", "उस", "दोबारा"], [], [])


@cache
def patterns(locale: str) -> SimpleNamespace:
    p = lambda e: alt(_pick(e, locale))  # noqa: E731
    nums = _table(NUMS, locale)
    units = _table(UNITS, locale)
    fused = _table(FUSED_WEEKS, locale)
    days = _table(WEEKDAYS, locale)
    months = _table(MONTHS, locale)
    c = f"{NUM}|{alt(nums)}"
    en_c = f"{NUM}|" + "|".join(sorted(EN_N, key=len, reverse=True))
    en_d = "|".join(EN_DAYS)
    en_m = "|".join(sorted(EN_MONTHS, key=len, reverse=True))
    qty = rf"(?:(?P<n>{c})\s*(?P<u>{alt(units)})|(?P<f>{alt(fused)}))"
    either = alt(_table(EITHER, locale))
    sep = rf"{p(SEP)}|या|ya|-"
    flags = re.I
    return SimpleNamespace(
        nums=nums, units=units, fused=fused, days=days, months=months,
        cue=re.compile(rf"{L}(?:{p(CUE)})", flags),
        relative=[
            re.compile(rf"\b(?:in|after)\s+(?:(?:about|around|approximately|roughly)\s+)?(?P<n>{en_c})\s+(?P<u>day|week|month)s?\b(?:'s?\s+time\b)?", flags),
            re.compile(rf"\b(?P<n>{en_c})\s+(?P<u>day|week|month)s?\s+(?:later|from\s+(?:now|today))\b", flags),
            re.compile(rf"{L}{qty}\s*(?:{p(AFTER)}){R}", flags),
        ],
        vague=[
            re.compile(rf"\b{EN_WEEKDAY_PREFIX}\s+(?:{en_d})\s+(?:or|to)\s+(?:{EN_WEEKDAY_PREFIX}\s+)?(?:{en_d})\b", flags),
            re.compile(rf"\b(?:(?:in|after)\s+)?(?:a\s+week\s+or\s+two|a\s+(?:few|couple\s+of)\s+(?:days|weeks|months)"
                       rf"|(?:{en_c})\s*(?:or|to|-)\s*(?:{en_c})\s+(?:days|weeks|months)|within\s+(?:{en_c})\s+(?:day|week|month)s?)\b"
                       rf"|\bnext\s+(?:week|month)\b", flags),
            re.compile(rf"{L}(?:(?:{c})\s*(?:{sep})?\s*(?:{c})\s*(?:{alt(units)})|(?:{either})\s*(?:{either}|{alt(fused)})\s*(?:{alt(units)})?|{p(VAGUE)}){R}"
                       rf"(?:\s*(?:{p(AFTER)}){R})?", flags),
        ],
        weekday=[
            re.compile(rf"\b{EN_WEEKDAY_PREFIX}\s+(?P<d>{en_d})\b", flags),
            re.compile(rf"{L}(?:(?:{p(NEXT)})\s+(?P<d>{alt(days)})(?:\s+(?:{p(ON)}))?|(?P<e>{alt(days)})\s+(?:{p(ON)})){R}", flags),
        ],
        absolute=[
            re.compile(rf"\b(?:(?P<d>[0-9]{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?(?P<m>{en_m})\.?|(?P<m2>{en_m})\.?\s+(?P<d2>[0-9]{{1,2}})(?:st|nd|rd|th)?)"
                       rf"(?:,?\s+(?P<y>20[0-9]{{2}}))?\b", flags),
            re.compile(rf"{L}(?:(?P<d>[0-9]{{1,2}})\s*(?P<m>{alt(months)})|(?P<m2>{alt(months)})\s*(?P<d2>[0-9]{{1,2}})(?:-?(?:{alt(['ന്', 'നു', 'ആം തീയതി'])}))?)"
                       rf"(?:,?\s+(?P<y>20[0-9]{{2}}))?{R}", flags),
        ],
        place=[
            re.compile(r"\b(?:at|in)\s+(?:the\s+)?(?P<v>(?:[A-Z][\w'.-]*\s+){0,3}(?:[Cc]linic|[Hh]ospital|[Hh]ealth\s+[Cc]ent(?:re|er)|PHC|OPD|[Dd]ispensary))\b"),
            re.compile(rf"{L}(?P<v>(?:(?P<w>[{IND}]+)\s+)?(?:{p(PLACE)})[{IND}]*)"),
        ],
        place_stop={_n(w) for w in _pick(PLACE_STOP, locale)},
    )


def _count(s: str, P) -> int | None:
    s = _n(s)
    v = EN_N.get(s) or P.nums.get(s)
    if v is None:
        try:
            f = float(s)
        except ValueError:
            return None
        v = int(f) if f.is_integer() else None
    return v if v and 0 < v <= 366 else None


def _plus_months(base: dt.date, n: int) -> str | None:
    y, m = divmod(base.month - 1 + n, 12)
    y += base.year
    if base.day > calendar.monthrange(y, m + 1)[1]:
        return None
    return base.replace(year=y, month=m + 1).isoformat()


def relative(base: dt.date, P):
    def value(m: re.Match):
        g = m.groupdict()
        if g.get("f"):
            n, u = P.fused[_n(g["f"])], "week"
        else:
            n, u = _count(g["n"], P), g["u"].lower()
            u = u if u in ("day", "week", "month") else P.units[_n(u)]
        if not n:
            return None, True
        if u == "month":
            v = _plus_months(base, n)
            return v, v is None
        return (base + dt.timedelta(days=n * (7 if u == "week" else 1))).isoformat(), False
    return value


def vague(m: re.Match):
    return None, True


def weekday(base: dt.date, P):
    def value(m: re.Match):
        d = (m.groupdict().get("d") or m.groupdict().get("e") or "").lower()
        key = EN_DAYS.get(d) or P.days.get(_n(d))
        ahead = (WD.index(key) - base.weekday() - 1) % 7 + 1
        return (base + dt.timedelta(days=ahead)).isoformat(), False
    return value


def absolute(base: dt.date, P):
    def value(m: re.Match):
        g = m.groupdict()
        d, mo = int(g["d"] or g["d2"]), (g["m"] or g["m2"]).lower()
        month = EN_MONTHS.get(mo) or P.months.get(_n(mo))
        years = [int(g["y"])] if g.get("y") else [base.year, base.year + 1]
        for y in years:
            try:
                day = dt.date(y, month, d)
            except ValueError:
                return None, True
            if g.get("y") or day >= base:
                # A day and month far ahead without a year is unclear (a past date said by mistake).
                return (day.isoformat(), False) if g.get("y") or (day - base).days <= 183 else (None, True)
        return None, True
    return value

