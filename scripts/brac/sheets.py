"""The sheets of intake/brac-content.xlsx in one table: headings, help lines, checks, and the field of
the app's guide each column becomes. The template, the reader and the checks all follow from it, so a
new column is one line here. Limits are what fits a phone, not what the app can hold."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Mapping


@dataclass(frozen=True)
class Col:
    key: str
    """The field in the app's file."""
    name: str
    """The heading, as BRAC sees it."""
    help: str
    kind: str = "text"
    """text, list, choice, upazila, upazilas, districts, link, phone, photo, whole, mark"""
    need: bool = False
    limit: int = 0
    choices: Mapping[str, Any] = field(default_factory=dict)
    also: Mapping[str, Any] = field(default_factory=dict)
    """Other words for a choice, understood but not offered."""
    once: bool = False
    """Said once for the district, on any of its rows."""
    blank: Any = None
    """What an empty cell becomes."""
    wide: int = 24


@dataclass(frozen=True)
class Sheet:
    key: str
    """The field of the guide, or the name of the content file."""
    title: str
    english: str
    cols: tuple[Col, ...]
    unique: str = ""
    """The column that may not repeat within a district: the pages tell rows apart by it."""
    match: str = ""
    """Where nothing is unique: the column by which a row finds what the app knows already."""

    @property
    def row_cols(self) -> tuple[Col, ...]:
        return tuple(c for c in self.cols if not c.once)

    @property
    def once_cols(self) -> tuple[Col, ...]:
        return tuple(c for c in self.cols if c.once)


DISTRICT = Col("district_id", "জেলা", "তালিকা থেকে বেছে নিন", "district", need=True, wide=16)
ANY_DISTRICT = Col("district_id", "জেলা", "প্রশ্ন একটি জেলার হলে। না হলে খালি", "district", wide=16)
PHOTO = Col("photo", "ছবি", "ফাইলের নাম, যেমন ghat.jpg। না থাকলে খালি", "photo", wide=20)
SOURCE = (
    Col("source_title", "উৎস", "প্রতিবেদন বা ওয়েব পাতার নাম", need=True, limit=120, wide=32),
    Col("source_url", "উৎসের লিংক", "https:// দিয়ে শুরু", "link", need=True, wide=36),
)
SURE = Col("confidence", "নিশ্চিত?", "নিশ্চিত হলে হ্যাঁ। 'না' হলে খেলায় আসবে না", "choice",
           choices={"হ্যাঁ": "high", "না": "medium"}, blank="medium", wide=16)  # fmt: skip
LEVELS = {"কম": 1, "মাঝারি": 2, "বেশি": 3, "খুব বেশি": 4}
KINDS = {
    "ঐতিহ্য": "heritage", "প্রকৃতি": "nature", "পণ্য": "product", "মানুষ": "person",
    "অর্থনীতি": "economy", "ইতিহাস": "history", "সংস্কৃতি": "culture",
}  # fmt: skip
TOPICS = {
    "শুরু": "beginnings", "মাইলফলক": "milestone", "কাজের ক্ষেত্র": "field", "উদ্যোগ": "enterprise",
    "কত মানুষ": "reach", "মূল্যবোধ": "value", "মানুষ": "person",
}  # fmt: skip

IDENTITY = Sheet(
    "identity",
    "পরিচয়",
    "identity and intro",
    (
        DISTRICT,
        Col("line", "এক লাইনে জেলা", "এক বাক্যে জেলাকে চেনান", limit=120, wide=40),
        Col("intro", "পরিচিতি", "তিন থেকে পাঁচ বাক্য: ইতিহাস, নদী, মানুষের কাজ", limit=700, wide=70),
        Col("rivers", "নদী", "প্রধান নদীর নাম, মাঝে কমা দিন", "list", wide=28),
        Col("portal_url", "জেলার ওয়েবসাইট", "যেমন https://www.rajbari.gov.bd", "link", wide=30),
        Col("photo", "বড় ছবি", "পাতার ওপরের ছবি। ফাইলের নাম, যেমন padma.jpg", "photo", wide=20),
        Col("draft", "ব্র্যাক দেখে দিয়েছে?", "হ্যাঁ লিখলে পাতা থেকে 'খসড়া' কথাটি উঠে যাবে", "choice",
            choices={"হ্যাঁ": False, "না": True}, wide=18),
    ),
    "district_id",
)  # fmt: skip

GUIDE_SHEETS = (
    Sheet("glance", "একনজরে", "at a glance", (
        DISTRICT,
        Col("label", "কী", "যেমন মোট ব্র্যাককর্মী", need=True, limit=40, wide=28),
        Col("value", "কত", "যেমন ৫৫০+ বা ৮২%", need=True, limit=20, wide=16),
        Col("glance_note", "তথ্য কবেকার", "যেমন সেপ্টেম্বর ২০২৬। জেলায় একবার লিখলেই হবে", once=True, limit=80, wide=34),
    ), "label"),
    Sheet("programmes", "কর্মসূচি", "programmes", (
        DISTRICT,
        Col("name", "কর্মসূচির নাম", "এক সারিতে একটি কর্মসূচি", need=True, limit=60, wide=32),
        Col("text", "কী কাজ হয়", "এক বা দুই বাক্য। জানা না থাকলে খালি", limit=220, wide=60),
        Col("programmes_note", "তালিকা নিয়ে কথা", "দরকার হলে এক বাক্য। জেলায় একবার", once=True, limit=120, wide=34),
    ), "name"),
    Sheet("reports", "প্রতিবেদন", "annual reports", (
        DISTRICT,
        Col("title", "প্রতিবেদনের নাম", "সালসহ পুরো নাম", need=True, limit=80, wide=44),
        Col("url", "লিংক", "https:// দিয়ে শুরু। না থাকলে খালি", "link", wide=44),
    ), "title"),
    Sheet("award", "মূল্যবোধ পুরস্কার", "values award", (
        DISTRICT,
        Col("name", "বিজয়ীর নাম", "পুরো নাম। পিন বা ফোন নম্বর নয়", need=True, limit=60, wide=28),
        Col("role", "পদ", "পদ ও কর্মসূচি", need=True, limit=100, wide=44),
        Col("year", "পুরস্কারের সাল", "যেমন ২০২৬", "whole", need=True, wide=16),
        Col("years_at_brac", "ব্র্যাকে কত বছর", "শুধু সংখ্যা, যেমন ২২", "whole", need=True, wide=16),
    ), "name"),
    Sheet("risk", "ঝুঁকি", "disaster and climate risks", (
        DISTRICT,
        Col("name", "কোন ঝুঁকি", "যেমন নদীভাঙন", need=True, limit=40, wide=28),
        Col("note", "কোথায় বা কখন", "যেমন পদ্মা ও গড়াই", limit=60, wide=28),
        Col("level", "কতটা", "যাচাই না হলে খালি", "choice", choices=LEVELS,
            also={"নিম্ন": 1, "মধ্যম": 2, "উচ্চ": 3, "অত্যধিক": 4, "১": 1, "২": 2, "৩": 3, "৪": 4}, wide=14),
        Col("upazila_ids", "কোন উপজেলায়", "যেখানে বেশি, মাঝে কমা দিন", "upazilas", blank=[], wide=36),
        Col("risk_text", "জেলার ঝুঁকির কথা", "দুই বা তিন বাক্য। জেলায় একবার", once=True, limit=350, wide=60),
    ), "name"),
    Sheet("institutions", "প্রতিষ্ঠান", "key institutions", (
        DISTRICT,
        Col("name", "প্রতিষ্ঠানের নাম", "পুরো নাম", need=True, limit=80, wide=40),
        Col("kind", "ধরন", "যেমন কলেজ বা হাসপাতাল", limit=60, blank="", wide=30),
        Col("text", "দু-এক কথা", "এক বাক্যে, কেন গুরুত্বপূর্ণ", limit=160, wide=50),
        PHOTO,
    ), "name"),
    Sheet("initiatives", "সরকারি উদ্যোগ", "government initiatives", (
        DISTRICT,
        Col("name", "উদ্যোগের নাম", "যেমন দক্ষতা প্রশিক্ষণ", need=True, limit=60, wide=30),
        Col("text", "কী হচ্ছে", "এক বা দুই বাক্য। কোন দপ্তর করছে, তা-ও লিখুন", limit=260, wide=64),
    ), "name"),
    Sheet("ngos", "অন্যান্য সংস্থা", "other organisations", (
        DISTRICT,
        Col("name", "সংস্থার নাম", "এক সারিতে একটি সংস্থা", need=True, limit=60, wide=40),
        Col("ngo_note", "মোট কত", "যেমন প্রায় ৪৫টি সক্রিয়। জেলায় একবার", once=True, limit=80, wide=30),
    ), "name"),
    Sheet("routes", "যাতায়াত", "getting there", (
        DISTRICT,
        Col("mode", "কীভাবে", "সড়ক, রেল বা নৌপথ", "choice", need=True, wide=12,
            choices={"সড়ক": "road", "রেল": "rail", "নৌপথ": "river"},
            also={"সড়কপথ": "road", "বাস": "road", "রেলপথ": "rail", "ট্রেন": "rail", "নদী": "river", "নদীপথ": "river", "লঞ্চ": "river"}),
        Col("stops", "কোন পথে", "শুরু থেকে শেষ, মাঝে কমা দিন", "list", blank=[], wide=40),
        Col("operators", "বাস, ট্রেন বা লঞ্চ", "নামের মাঝে কমা দিন", "list", blank=[], wide=44),
        Col("note", "আর যা জানা দরকার", "এক বাক্যে", limit=160, wide=44),
    ), match="mode"),
    Sheet("stay", "থাকার জায়গা", "where to stay", (
        DISTRICT,
        Col("name", "নাম", "গেস্টহাউস, সার্কিট হাউস বা ডাকবাংলো", need=True, limit=80, wide=44),
        Col("owner", "কার", "সরকারি বা বেসরকারি", "choice", need=True, wide=14,
            choices={"সরকারি": "government", "বেসরকারি": "private"}),
    ), "name"),
    Sheet("contacts", "জরুরি নম্বর", "emergency numbers", (
        DISTRICT,
        Col("label", "কার নম্বর", "যেমন সদর হাসপাতাল", need=True, limit=40, wide=28),
        Col("type", "ধরন", "তালিকা থেকে বেছে নিন", "choice", need=True, wide=16,
            choices={"হাসপাতাল": "hospital", "থানা": "police", "ফায়ার সার্ভিস": "fire", "অন্যান্য": "other"}),
        Col("phone", "নম্বর", "অফিসের নম্বর। কারও ব্যক্তিগত নম্বর নয়", "phone", need=True, wide=20),
        Col("checked", "কবে যাচাই হলো", "ফোন করে দেখার তারিখ। খালি থাকলে নম্বর দেখানো হবে না", "mark", wide=24),
        Col("contacts_note", "নম্বর নিয়ে কথা", "দরকার হলে এক বাক্য। জেলায় একবার", once=True, limit=120, wide=44),
    ), "label"),
    Sheet("places", "দেখার জায়গা", "places", (
        DISTRICT,
        Col("name", "জায়গার নাম", "যেমন আতিয়া মসজিদ", need=True, limit=60, wide=32),
        Col("where", "কোথায়", "গ্রাম বা এলাকা, উপজেলা", limit=60, blank="", wide=26),
        Col("text", "দু-এক কথা", "এক বা দুই বাক্য", limit=180, blank="", wide=56),
        Col("upazila_id", "উপজেলা", "একটি উপজেলার নাম", "upazila", wide=18),
        PHOTO,
    ), "name"),
    Sheet("foods", "খাবার ও পণ্য", "food and products", (
        DISTRICT,
        Col("name", "নাম", "খাবার বা জেলার বিশেষ পণ্য", need=True, limit=60, wide=32),
        Col("text", "দু-এক কথা", "এক বা দুই বাক্য", limit=160, blank="", wide=56),
        Col("where", "কোথায় পাওয়া যায়", "দোকান বা বাজারের নাম", limit=120, wide=44),
        PHOTO,
    ), "name"),
)  # fmt: skip

ABOUT = Sheet("facts", "ব্র্যাক", "home and about BRAC", (
    Col("id", "চাবি", "বদলাবেন না। নতুন সারিতে খালি", "key", wide=22),
    Col("topic", "বিষয়", "তালিকা থেকে বেছে নিন", "choice", need=True, choices=TOPICS, wide=16),
    Col("title_bn", "শিরোনাম", "দুই থেকে চার শব্দ", need=True, limit=40, wide=26),
    Col("bn", "কথা", "একটি পুরো বাক্য", need=True, limit=140, wide=64),
    Col("value_bn", "মূল সংখ্যা", "যেমন ২ কোটি ৬০ লাখ মানুষ। না থাকলে খালি", limit=40, wide=24),
    Col("as_of", "কোন সালের", "যেমন ২০২৫। জানা না থাকলে খালি", "year", wide=14),
    *SOURCE,
    SURE,
), "bn")  # fmt: skip

QUESTIONS = Sheet("quiz", "কুইজ", "quiz questions", (
    ANY_DISTRICT,
    Col("ask", "প্রশ্ন", "এক বাক্যে। ঠিক উত্তর যেন একটিই হয়", need=True, limit=110, wide=54),
    Col("answer", "ঠিক উত্তর", "অল্প কথায়", need=True, limit=40, wide=26),
    Col("wrong1", "ভুল উত্তর ১", "শুনতে ঠিকের মতো, কিন্তু ভুল", need=True, limit=40, wide=24),
    Col("wrong2", "ভুল উত্তর ২", "শুনতে ঠিকের মতো, কিন্তু ভুল", need=True, limit=40, wide=24),
    Col("wrong3", "ভুল উত্তর ৩", "শুনতে ঠিকের মতো, কিন্তু ভুল", need=True, limit=40, wide=24),
    Col("text", "উত্তরের পরের কথা", "এক বাক্যে, যা মনে রাখার মতো", need=True, limit=140, wide=54),
    *SOURCE,
), "ask")  # fmt: skip

HINTS = Sheet("clues", "সূত্র", "clues", (
    DISTRICT,
    Col("bn", "সূত্র", "এক বাক্যে। জেলার নাম লিখবেন না", need=True, limit=110, wide=54),
    Col("kind", "বিষয়", "তালিকা থেকে বেছে নিন", "choice", need=True, choices=KINDS, wide=14),
    Col("tier", "কতটা চেনা", "১ = অল্প লোক জানে, ৪ = প্রায় সবাই জানে", "whole", need=True, wide=18),
    Col("shared_with", "আর কোন জেলায় সত্যি", "মাঝে কমা দিন। না থাকলে খালি", "districts", blank=[], wide=26),
    *SOURCE,
    SURE,
), "bn")  # fmt: skip

SHEETS = (IDENTITY, *GUIDE_SHEETS, ABOUT, QUESTIONS, HINTS)

START = (
    "জেলার তথ্য লেখার ফাইল",
    "১. এক শিটে একটি বিষয়, এক সারিতে একটি জিনিস: একটি কর্মসূচি, একটি জায়গা, একটি খাবার।",
    "২. জেলার নাম তালিকা থেকে বেছে নিন। তারা (*) দেওয়া ঘর খালি রাখা যাবে না।",
    "৩. ওপরের দুই সারি (শিরোনাম আর ছাই রঙের কথা) বদলাবেন না। সারি যত ইচ্ছা বাড়ান।",
    "৪. যা জানা নেই, খালি রাখুন। অ্যাপে আগের তথ্য থাকলে সেটাই থাকবে, না থাকলে 'তথ্য আসছে' দেখাবে। মুছতে চাইলে ঘরে - লিখুন।",
    "৫. ইউনিকোড বাংলায় লিখুন। পুরোনো ফন্টের (যেমন SutonnyMJ) লেখা অ্যাপে আসবে না।",
    "৬. ছবি রাখুন জেলার নামের ফোল্ডারে: photos/rajbari/ghat.jpg। লম্বা দিকে অন্তত ১২০০ পিক্সেল।",
    "৭. প্রতিটি ছবি কার তোলা, তা photos/credits.csv ফাইলে লিখুন। (ins_82_1-এর মতো নামের ছবি অ্যাপে আগে থেকেই আছে।)",
    "৮. কারও ব্যক্তিগত ফোন নম্বর, ই-মেইল বা পিন লিখবেন না।",
    "৯. রাজবাড়ী ও টাঙ্গাইলের সারিগুলো নমুনা। ভুল থাকলে সেখানেই ঠিক করে দিন।",
)
LISTS = "তালিকা"
