# What is still missing

Written by `python scripts/intake.py` from the app's own files; don't edit it by hand. After any change of data: `python scripts/intake.py --missing`. BRAC supplies everything below. "Workbook" is `intake/brac-content.xlsx`; how it goes in is in `docs/WIRE-UP.md`.

Until it comes, the app says "তথ্য আসছে" or leaves the part out. Nothing is made up. "Borrowed" photos are free ones from Wikimedia, credited on the page.

<!-- prettier-ignore -->
| Missing | Where | Goes into |
| --- | --- | --- |
| **The whole page**: all sections of the workbook | 62 districts (all but Rajbari, Tangail) | workbook, every sheet |
| BRAC's word that the page is right (it says "draft" until then) | Tangail | workbook, sheet পরিচয় |
| figures at a glance | Tangail | workbook, sheet একনজরে |
| programmes counted in the figures but not in the list | Rajbari 10 | workbook, sheet কর্মসূচি |
| what a programme does | Tangail 8 | workbook, sheet কর্মসূচি |
| link to a report | Rajbari 3, Tangail 4 | workbook, sheet প্রতিবেদন |
| winner of the values award | Tangail | workbook, sheet মূল্যবোধ পুরস্কার |
| how high a risk is | Tangail | workbook, sheet ঝুঁকি |
| words about an institution | Tangail 4 | workbook, sheet প্রতিষ্ঠান |
| government initiatives | Tangail | workbook, sheet সরকারি উদ্যোগ |
| where to stay | Tangail | workbook, sheet থাকার জায়গা |
| checked numbers of hospital, police and fire station | Rajbari, Tangail | workbook, sheet জরুরি নম্বর |
| video of the district | all | no place in the workbook yet |
| big picture at the top | 60 districts (all but Bagerhat, Rajbari, Sunamganj, Tangail) | `intake/photos/<district>/`, name in sheet পরিচয় |
| BRAC's own big picture instead of a borrowed one | Bagerhat, Rajbari, Sunamganj, Tangail | `intake/photos/<district>/`, name in sheet পরিচয় |
| place with no photo | Rajbari 2 | `intake/photos/<district>/`, name in sheet দেখার জায়গা |
| place with a borrowed photo | Rajbari 1, Tangail 4 | `intake/photos/<district>/`, name in sheet দেখার জায়গা |
| food or product with a borrowed photo | Rajbari 1, Tangail 3 | `intake/photos/<district>/`, name in sheet খাবার ও পণ্য |
| institution with no photo | Rajbari 1, Tangail 3 | `intake/photos/<district>/`, name in sheet প্রতিষ্ঠান |
| institution with a borrowed photo | Rajbari 2, Tangail 1 | `intake/photos/<district>/`, name in sheet প্রতিষ্ঠান |
| landscape "coast": photo | home | photo: `intake/photos/landscapes/coast.jpg` |
| landscape "hills": photo | home | photo: `intake/photos/landscapes/hills.jpg` |
| landscape "char": words, list of districts, photo | home | photo: `intake/photos/landscapes/char.jpg`; the rest: `landscapes` in `atlas.json` |
| photo: the large picture behind the first screen of home: land, river or sky, nothing small in it (1600 x 1200 or larger) | page `/` | `intake/photos/pages/home-top.jpg` |
| photo: BRAC staff with people in a village or neighbourhood (1200 x 800 or larger) | page `/` | `intake/photos/pages/home-brac.jpg` |
| photo: Sir Fazle Hasan Abed (1200 x 800 or larger) | page `/brac` | `intake/photos/pages/brac-founder.jpg` |
| photo: the work itself, with the people who do it or use it (1200 x 800 or larger) | 32 pages under `/brac/` | `intake/photos/pages/<id>.jpg`; the ids: `intake/photo-places.json` |
| photo: women at work in a centre of the Ayesha Abed Foundation (1200 x 800 or larger) | page `/brac/ayesha-abed-foundation` | `intake/photos/pages/brac-ayesha-abed-foundation.jpg` |
| photo: a BRAC Bank branch with customers (1200 x 800 or larger) | page `/brac/bank-2001` | `intake/photos/pages/brac-bank-2001.jpg` |
| exact position (now only roughly known, so no way there) | 402 of 4,080 centres | a new centre list (`docs/WIRE-UP.md`, 3) |
| any usable position | 27 of 4,080 centres | a new centre list (`docs/WIRE-UP.md`, 3) |
| address in the app | 3,932 of 4,080 centres | `python scripts/centres.py --addresses` |
| opening hours, photo, official phone number | all centres | not in the list or the contract yet |
| Bangla name of the area | 28 of 4,080 centres | `data-pipeline/atlas/area-names.mjs` |
| Bangla name of an upazila or city thana | 16 in 8 districts | `mocks/fixtures/admin-areas.json`, `name.bn` |
| BRAC's word on 4 facts about itself: ক্ষুদ্রঋণের শুরু, নিজের আয়ে, আমরা কতজন, প্রথম টাকা | home, `/brac` | workbook, sheet ব্র্যাক, last column |
| the year of a figure or fact | 31 of 84 facts | workbook, sheet ব্র্যাক |
| at least three clues for the daily game | Dhaka, Jhenaidah, Thakurgaon | workbook, sheet সূত্র |
| a second source for 10 clues | 9 districts | workbook, sheet সূত্র |

Questions that BRAC has to decide (sign-in, figures that disagree on its own pages) are in `STATUS.md`.
