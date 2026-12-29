# BRAC's list of centres

Written by `python scripts/centres.py` from `brac-service-points.xlsx` and `AARONG _ AAF_ BLC.xlsx`; don't edit it by hand. Positions are latitude and longitude, distances are straight lines in kilometres.

| What | Number |
| --- | --- |
| Centres in the main list | 4,057 |
| New since the list the app had | 0 |
| Gone | 0 |
| Moved | 15 |
| Trusted differently | 19 |
| Position exact | 3,628 |
| Position approximate: drawn, but no way there | 402 |
| Position unknown: listed, not drawn | 27 |
| Pin outside the district it is listed in | 34 |
| Only in the second list | 23, taken in |
| Centres in the app | 4,080 |

## The pins behind BRAC's map links

The second list has a Google Maps link beside each place. 99 of them lead to a pin (`data-pipeline/sources/map-pins.csv`, read once by `scripts/map_links.py`). At 56 places the main list has an exact position too: 36 pins lie within 100 m of it. So the pins count as exact where the main list has none.

| Kind | Compared | Within 100 m |
| --- | --- | --- |
| Aarong Outlet | 32 | 30 |
| Training & Learning Centre | 18 | 2 |
| BRAC Healthcare Centre | 4 | 4 |
| BCDM | 2 | 0 |

## Moved by more than 100 m

Compared with the list the app had before this run.

| Id | Name | Kind | District | km |
| --- | --- | --- | --- | --- |
| 3928 | Ayesha Abed Foundation, Trishal | Artisan Production Centre | Mymensingh | 9.3 |
| 3925 | Ayesha Abed Foundation, Nilphamari | Artisan Production Centre | Nilphamari | 8.5 |
| 3919 | Ayesha Abed Foundation, Kushtia | Artisan Production Centre | Kushtia | 6.3 |
| 3918 | Ayesha Abed Foundation, Jashore | Artisan Production Centre | Jashore | 5.7 |
| 3917 | Ayesha Abed Foundation, Sherpur | Artisan Production Centre | Sherpur | 5.2 |
| 3922 | Ayesha Abed Foundation, Pabna | Artisan Production Centre | Pabna | 4.5 |
| 3923 | Ayesha Abed Foundation, Rajbari | Artisan Production Centre | Rajbari | 2.3 |
| 3927 | Ayesha Abed Foundation, Magura | Artisan Production Centre | Magura | 1.9 |
| 3413 | BRAC Academy, Cumilla | BRAC Academy School | Cumilla | 1.7 |
| 3921 | Ayesha Abed Foundation, Gorpara | Artisan Production Centre | Manikganj | 1.6 |
| 3915 | Ayesha Abed Foundation, Manikganj | Artisan Production Centre | Manikganj | 1.4 |
| 3412 | BRAC Academy, Dakshinkhan | BRAC Academy School | Dhaka | 1.3 |
| 3414 | BRAC Academy, Bogura | BRAC Academy School | Bogura | 0.9 |
| 3415 | BRAC Academy, Rajshahi | BRAC Academy School | Rajshahi | 0.4 |
| 3416 | BRAC Academy, Jashore | BRAC Academy School | Jashore | 0.4 |

## Trusted differently

Compared with the list the app had before this run.

| Id | Name | Before | Now |
| --- | --- | --- | --- |
| 3412 | BRAC Academy, Dakshinkhan | approximate | exact |
| 3413 | BRAC Academy, Cumilla | approximate | exact |
| 3414 | BRAC Academy, Bogura | approximate | exact |
| 3415 | BRAC Academy, Rajshahi | approximate | exact |
| 3416 | BRAC Academy, Jashore | approximate | exact |
| 3915 | Ayesha Abed Foundation, Manikganj | approximate | exact |
| 3916 | Ayesha Abed Foundation, Jamalpur | approximate | exact |
| 3917 | Ayesha Abed Foundation, Sherpur | approximate | exact |
| 3918 | Ayesha Abed Foundation, Jashore | approximate | exact |
| 3919 | Ayesha Abed Foundation, Kushtia | approximate | exact |
| 3921 | Ayesha Abed Foundation, Gorpara | approximate | exact |
| 3922 | Ayesha Abed Foundation, Pabna | approximate | exact |
| 3923 | Ayesha Abed Foundation, Rajbari | approximate | exact |
| 3924 | Ayesha Abed Foundation, Kurigram | approximate | exact |
| 3925 | Ayesha Abed Foundation, Nilphamari | approximate | exact |
| 3926 | Ayesha Abed Foundation, Jhenaidah | approximate | exact |
| 3927 | Ayesha Abed Foundation, Magura | approximate | exact |
| 3928 | Ayesha Abed Foundation, Trishal | approximate | exact |
| 3929 | Ayesha Abed Foundation, Cox's Bazar | approximate | exact |

## The pin lies outside the district

The list says one district, the pin stands in another. The app keeps the listed district. Up to 2 km outside, the light is drawn without a way there; farther out it isn't drawn. BRAC should say which of the two is right.

| Id | Name | Kind | Listed in | Pin in | km outside | Position in the list | Now |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 64 | Majkaji Bazar | Microfinance Branch | Bhola | Barishal | 0.0 | exact | approximate |
| 99 | Gazipur | Microfinance Branch | Patuakhali | Barguna | 0.0 | exact | approximate |
| 122 | Kachupatra/Amtoli | Microfinance Branch | Patuakhali | Barguna | 0.1 | exact | approximate |
| 325 | Nilkomal | Microfinance Branch | Chandpur | Barishal | 0.1 | exact | approximate |
| 658 | Aziznagar | Microfinance Branch | Cox's Bazar | Bandarban | 0.0 | exact | approximate |
| 708 | Raikhali | Microfinance Branch | Rangamati | Chattogram | 0.1 | exact | approximate |
| 1131 | Hazratpur/Keranigonj | Microfinance Branch | Manikganj | Dhaka | 0.1 | exact | approximate |
| 1216 | Araigonj Bazar | Microfinance Branch | Tangail | Gazipur | 0.0 | exact | approximate |
| 1268 | Jamsha Bazar | Microfinance Branch | Dhaka | Manikganj | 0.1 | exact | approximate |
| 1297 | Shilarchar | Microfinance Branch | Shariatpur | Madaripur | 0.5 | exact | approximate |
| 1438 | Khalilpur | Microfinance Branch | Faridpur | Rajbari | 0.1 | exact | approximate |
| 1459 | Bakai Bazar | Microfinance Branch | Madaripur | Barishal | 0.2 | exact | approximate |
| 1464 | Jamalpur/Baliakandi | Microfinance Branch | Rajbari | Faridpur | 0.0 | exact | approximate |
| 1800 | Porapara | Microfinance Branch | Jashore | Jhenaidah | 0.0 | exact | approximate |
| 1865 | Badargonj | Microfinance Branch | Chuadanga | Jhenaidah | 0.2 | exact | approximate |
| 1878 | Bashbaria | Microfinance Branch | Bagerhat | Gopalganj | 0.4 | exact | approximate |
| 2097 | Jhagrachar | Microfinance Branch | Sherpur | Jamalpur | 0.2 | exact | approximate |
| 2275 | Mali Para | Microfinance Branch | Sirajganj | Jamalpur | 0.1 | exact | approximate |
| 2431 | Khanpur | Microfinance Branch | Natore | Rajshahi | 0.1 | exact | approximate |
| 2687 | Kamarpara/Mohonpur | Microfinance Branch | Naogaon | Rajshahi | 0.2 | exact | approximate |
| 2698 | Parbotipur/Gomastapur | Microfinance Branch | Chapainababganj | Naogaon | 0.0 | exact | approximate |
| 3222 | Enayetgonj Bazar | Microfinance Branch | Sunamganj | Habiganj | 0.1 | exact | approximate |
| 3475 | BRAC TB diagnostics Center, Keraniganj | TB Diagnostic Centre | Dhaka | Madaripur | 13.1 | approximate | unknown |
| 3490 | BRAC TB DOT's Corner, Uttara | TB Diagnostic Centre | Dhaka | Gazipur | 5.8 | approximate | unknown |
| 3628 | BRAC Bank Banglabazar Branch | BRAC Bank Branch | Dhaka | Munshiganj | 22.7 | approximate | unknown |
| 3640 | BRAC Bank Belkuchi Branch | BRAC Bank Branch | Rajshahi | Sirajganj | 79.0 | approximate | unknown |
| 3644 | BRAC Bank Berger Paints Branch | BRAC Bank Branch | Dhaka | Chattogram | 200.7 | approximate | unknown |
| 3677 | BRAC Bank Dattapara Branch | BRAC Bank Branch | Dhaka | Madaripur | 18.7 | approximate | unknown |
| 3786 | BRAC Bank Momin Road Branch | BRAC Bank Branch | Dhaka | Chattogram | 201.4 | approximate | unknown |
| 3800 | BRAC Bank Natun Bazar Branch | BRAC Bank Branch | Dhaka | Munshiganj | 9.7 | approximate | unknown |
| 3802 | BRAC Bank Nawabpur Branch | BRAC Bank Branch | Dhaka | Rajbari | 49.3 | approximate | unknown |
| 3818 | BRAC Bank Patiya Branch | BRAC Bank Branch | Dhaka | Chattogram | 215.4 | approximate | unknown |
| 3878 | BRAC Bank Sylhet Branch | BRAC Bank Branch | Sylhet | Sunamganj | 53.8 | approximate | unknown |
| 3884 | BRAC Bank Ulukhola Bazar Sub-Branch | BRAC Bank Branch | Dhaka | Gazipur | 2.1 | approximate | unknown |

## The two lists disagree

The app shows the main list's pin. The second list serves only where the main list has no position at all, and then as approximate, because its latitude and longitude seem to be the middle of a Google Maps window instead of the pin. In the lists of December 2026, at 12 of the 18 learning centres and 9 of the 10 Aarong shops below, it lies 145 to 220 screen points straight north of the main list's pin, at one zoom step or another, which is up to 22 km. A pin set by mistake would miss in any direction. This is our conclusion; BRAC has not confirmed it. The pins behind the links are a better measure; they have a section of their own above.

| Kind | Name | Main list | Second list | km apart | The app shows |
| --- | --- | --- | --- | --- | --- |
| Training & Learning Centre | BRAC Learning Centre, Dinajpur | 25.61050, 88.64800 (exact) | 25.80360, 88.66516 | 21.6 | first |
| BCDM | BCDM Rajendrapur | 24.02800, 90.42500 (exact) | 23.87234, 90.31157 | 20.8 | first |
| Training & Learning Centre | BRAC Learning Centre, Cox's Bazar | 21.41900, 91.98600 (exact) | 21.53588, 91.99188 | 13.0 | first |
| Training & Learning Centre | BRAC Learning Centre, Chattogram | 22.34680, 91.82960 (exact) | 22.45757, 91.80880 | 12.5 | first |
| Training & Learning Centre | BRAC Learning Centre, Rangpur | 25.71480, 89.25860 (exact) | 25.82091, 89.24881 | 11.9 | first |
| Training & Learning Centre | BRAC Learning Centre, Sreemangal | 24.30210, 91.73750 (exact) | 24.36575, 91.70753 | 7.7 | first |
| Training & Learning Centre | BRAC Learning Centre, Pabna | 24.01560, 89.26440 (exact) | 24.07405, 89.23302 | 7.2 | first |
| Training & Learning Centre | BRAC Learning Centre, Cumilla | 23.42850, 91.14100 (exact) | 23.49022, 91.14442 | 6.9 | first |
| Training & Learning Centre | BRAC Learning Centre, Mymensingh | 24.73950, 90.40800 (exact) | 24.79593, 90.43706 | 6.9 | first |
| Training & Learning Centre | BRAC Learning Centre, Barishal | 22.74860, 90.34220 (exact) | 22.79847, 90.32144 | 5.9 | first |
| Training & Learning Centre | BRAC Learning Centre, Madhupur | 24.61860, 90.03180 (exact) | 24.66948, 90.04326 | 5.8 | first |
| Training & Learning Centre | BRAC Learning Centre, Rajshahi | 24.42170, 88.61130 (exact) | 24.47278, 88.60611 | 5.7 | first |
| Training & Learning Centre | BRAC Learning Centre, Jashore | 23.16100, 89.19500 (exact) | 23.21169, 89.19525 | 5.6 | first |
| Training & Learning Centre | BRAC Learning Centre, Faridpur | 23.60250, 89.83200 (exact) | 23.59954, 89.78268 | 5.0 | first |
| Training & Learning Centre | BRAC Learning Centre, Sylhet | 24.92780, 91.96760 (exact) | 24.96848, 91.96900 | 4.5 | first |
| Training & Learning Centre | BRAC Learning Centre, Khulna | 22.85650, 89.53260 (exact) | 22.89515, 89.52896 | 4.3 | first |
| Training & Learning Centre | BRAC Learning Centre, Bogura | 24.88210, 89.36210 (exact) | 24.84532, 89.36760 | 4.1 | first |
| Aarong Outlet | Aarong Tejgaon Multi-Brand Outlet | 23.77050, 90.40980 (exact) | 23.76805, 90.39815 | 1.2 | first |
| BCDM | BCDM Savar | 23.86440, 90.31200 (exact) | 23.87548, 90.31260 | 1.2 | first |
| BRAC Academy School | BRAC Academy, Noakhali | 22.86900, 91.09900 (approximate) | 22.86532, 91.09254 | 0.8 | first |
| Aarong Outlet | Aarong Wari | 23.71603, 90.41617 (exact) | 23.72179, 90.41620 | 0.6 | first |
| Aarong Outlet | Aarong Halishahar | 22.33065, 91.78939 (exact) | 22.33383, 91.78838 | 0.4 | first |
| Aarong Outlet | Aarong Banasree | 23.75835, 90.44434 (exact) | 23.76168, 90.44479 | 0.4 | first |
| Training & Learning Centre | BRAC Learning Centre, Uttara | 23.85690, 90.41650 (exact) | 23.85559, 90.41243 | 0.4 | first |
| Aarong Outlet | Aarong Cox's Bazar | 21.44303, 91.97132 (exact) | 21.44449, 91.97103 | 0.2 | first |
| Aarong Outlet | Aarong Jashore | 23.15973, 89.20641 (exact) | 23.16121, 89.20640 | 0.2 | first |
| Aarong Outlet | Aarong Mymensingh | 24.75992, 90.40224 (exact) | 24.76163, 90.40220 | 0.2 | first |
| Aarong Outlet | Aarong Rajshahi | 24.36446, 88.60282 (exact) | 24.36632, 88.60273 | 0.2 | first |
| Training & Learning Centre | BRAC Learning Centre, Gulshan | 23.77520, 90.41220 (exact) | 23.77488, 90.41001 | 0.2 | first |
| Aarong Outlet | Aarong Sholashahar | 22.36680, 91.82415 (exact) | 22.36786, 91.82406 | 0.1 | first |
| Aarong Outlet | Aarong Moghbazar | 23.74932, 90.40727 (exact) | 23.75040, 90.40698 | 0.1 | first |

## Exact now, by the pin behind the link

The main list had no exact position for these.

| Kind | Name | District | Main list | Pin |
| --- | --- | --- | --- | --- |
| BRAC Academy School | BRAC Academy, Jashore | Jashore | approximate | 23.16384, 89.21315 |
| BRAC Academy School | BRAC Academy, Dakshinkhan | Dhaka | approximate | 23.85966, 90.41702 |
| BRAC Academy School | BRAC Academy, Cumilla | Cumilla | approximate | 23.44713, 91.17241 |
| Artisan Production Centre | Ayesha Abed Foundation, Manikganj | Manikganj | unknown | 23.87177, 90.00601 |
| BRAC Academy School | BRAC Academy, Bogura | Bogura | approximate | 24.84155, 89.37988 |
| Artisan Production Centre | Ayesha Abed Foundation, Nilphamari | Nilphamari | unknown | 25.90181, 88.87070 |
| Artisan Production Centre | Ayesha Abed Foundation, Sherpur | Sherpur | unknown | 25.01940, 90.01373 |
| Artisan Production Centre | Ayesha Abed Foundation, Magura | Magura | unknown | 23.47531, 89.43286 |
| Artisan Production Centre | Ayesha Abed Foundation, Trishal | Mymensingh | approximate | 24.47382, 90.42211 |
| BRAC Academy School | BRAC Academy, Rajshahi | Rajshahi | approximate | 24.36388, 88.62603 |
| Artisan Production Centre | Ayesha Abed Foundation, Kurigram | Kurigram | unknown | 25.82394, 89.61280 |
| Artisan Production Centre | Ayesha Abed Foundation, Gorpara | Manikganj | unknown | 23.90204, 89.97737 |
| Artisan Production Centre | Ayesha Abed Foundation, Kushtia | Kushtia | unknown | 23.88494, 89.10597 |
| Artisan Production Centre | Ayesha Abed Foundation, Rajbari | Rajbari | unknown | 23.74555, 89.63814 |
| Artisan Production Centre | Ayesha Abed Foundation, Jhenaidah | Jhenaidah | unknown | 23.53853, 89.16768 |
| Artisan Production Centre | Ayesha Abed Foundation, Jashore | Jashore | unknown | 23.15123, 89.19543 |
| Artisan Production Centre | Ayesha Abed Foundation, Jamalpur | Jamalpur | unknown | 24.89931, 89.95065 |
| Artisan Production Centre | Ayesha Abed Foundation, Pabna | Pabna | unknown | 24.03010, 89.23225 |
| Artisan Production Centre | Ayesha Abed Foundation, Cox's Bazar | Cox's Bazar | unknown | 21.25964, 92.12007 |

## The pin behind the link lies elsewhere

More than 100 m from the main list's exact position. The app shows the main list's. BRAC should say which one is right.

| Kind | Name | District | Main list | Pin behind the link | km apart |
| --- | --- | --- | --- | --- | --- |
| BCDM | BCDM Rajendrapur | Gazipur | 24.02800, 90.42500 (exact) | 23.86779, 90.31087 | 21.3 |
| Training & Learning Centre | BRAC Learning Centre, Dinajpur | Dinajpur | 25.61050, 88.64800 (exact) | 25.71250, 88.65972 | 11.4 |
| Training & Learning Centre | BRAC Learning Centre, Bogura | Bogura | 24.88210, 89.36210 (exact) | 24.79918, 89.38716 | 9.6 |
| Training & Learning Centre | BRAC Learning Centre, Faridpur | Faridpur | 23.60250, 89.83200 (exact) | 23.57881, 89.79365 | 4.7 |
| Training & Learning Centre | BRAC Learning Centre, Pabna | Pabna | 24.01560, 89.26440 (exact) | 24.02995, 89.22768 | 4.1 |
| Training & Learning Centre | BRAC Learning Centre, Cumilla | Cumilla | 23.42850, 91.14100 (exact) | 23.46456, 91.13971 | 4.0 |
| Training & Learning Centre | BRAC Learning Centre, Mymensingh | Mymensingh | 24.73950, 90.40800 (exact) | 24.75601, 90.43396 | 3.2 |
| Training & Learning Centre | BRAC Learning Centre, Sreemangal | Moulvibazar | 24.30210, 91.73750 (exact) | 24.30223, 91.70851 | 2.9 |
| Training & Learning Centre | BRAC Learning Centre, Barishal | Barishal | 22.74860, 90.34220 (exact) | 22.75606, 90.31631 | 2.8 |
| Training & Learning Centre | BRAC Learning Centre, Cox's Bazar | Cox's Bazar | 21.41900, 91.98600 (exact) | 21.40633, 91.98921 | 1.4 |
| Aarong Outlet | Aarong Tejgaon Multi-Brand Outlet | Dhaka | 23.77050, 90.40980 (exact) | 23.76607, 90.39823 | 1.3 |
| Training & Learning Centre | BRAC Learning Centre, Rangpur | Rangpur | 25.71480, 89.25860 (exact) | 25.71515, 89.24841 | 1.0 |
| Training & Learning Centre | BRAC Learning Centre, Uttara | Dhaka | 23.85690, 90.41650 (exact) | 23.85182, 90.41248 | 0.7 |
| Training & Learning Centre | BRAC Learning Centre, Madhupur | Tangail | 24.61860, 90.03180 (exact) | 24.62079, 90.02662 | 0.6 |
| Training & Learning Centre | BRAC Learning Centre, Khulna | Khulna | 22.85650, 89.53260 (exact) | 22.85613, 89.53731 | 0.5 |
| Training & Learning Centre | BRAC Learning Centre, Gulshan | Dhaka | 23.77520, 90.41220 (exact) | 23.77152, 90.41018 | 0.5 |
| BCDM | BCDM Savar | Dhaka | 23.86440, 90.31200 (exact) | 23.86779, 90.31087 | 0.4 |
| Training & Learning Centre | BRAC Learning Centre, Chattogram | Chattogram | 22.34680, 91.82960 (exact) | 22.34770, 91.82646 | 0.3 |
| Training & Learning Centre | BRAC Learning Centre, Jashore | Jashore | 23.16100, 89.19500 (exact) | 23.15984, 89.19282 | 0.3 |
| Aarong Outlet | Aarong Barishal | Barishal | 22.70497, 90.36417 (exact) | 22.70479, 90.36609 | 0.2 |

## Perhaps the same place

One of a kind is left over in each list. Not taken in until BRAC says whether they are one.

| Kind | Main list | District | Second list | District |
| --- | --- | --- | --- | --- |
| Artisan Production Centre | Ayesha Abed Foundation, Sylhet | Sylhet | Ayesha Abed Foundation, Baniachong | Habiganj |

## Only in the second list

In the app since `--new` was used. Ready to use in `data-pipeline/atlas/new-centres.json`.

| Name | Kind | District | Position |
| --- | --- | --- | --- |
| Aarong Dhanmondi 2 (Science Lab) | Aarong Outlet | Dhaka | exact |
| BRAC Healthcare Centre, Head Office | BRAC Healthcare Centre | Dhaka | exact |
| BRAC Driving School (Chattogram) | BRAC Driving School | Chattogram | exact |
| BRAC Driving School (Cumilla) | BRAC Driving School | Cumilla | exact |
| BRAC Driving School (Dhanmondi) | BRAC Driving School | Dhaka | exact |
| BRAC Driving School (Demra) | BRAC Driving School | Dhaka | exact |
| BRAC Driving School (Gulshan) | BRAC Driving School | Dhaka | exact |
| BRAC Driving School (Ashkona, Uttara) | BRAC Driving School | Dhaka | exact |
| BRAC Driving School (Uttara R/A) | BRAC Driving School | Dhaka | exact |
| BRAC Driving School (Jashore) | BRAC Driving School | Jashore | exact |
| BRAC Driving School (Rajbari) | BRAC Driving School | Rajbari | exact |
| BRAC Driving School (Tangail) | BRAC Driving School | Tangail | exact |
| BRAC Driving School (Sylhet) | BRAC Driving School | Sylhet | exact |
| BRAC Nursery - Cox's Bazar | BRAC Nursery | Cox's Bazar | exact |
| BRAC Nursery – Dhaka | BRAC Nursery | Dhaka | exact |
| BRAC Nursery, Paity, Demra | BRAC Nursery | Dhaka | exact |
| BRAC Nursery Gazipur | BRAC Nursery | Gazipur | exact |
| BRAC Nursery, Sreepur, Gazipur | BRAC Nursery | Gazipur | exact |
| BRAC Nursery, Tongi | BRAC Nursery | Gazipur | exact |
| BRAC Nursery, Manikganj, Nayadingi | BRAC Nursery | Manikganj | exact |
| Vadutia Mango Garden- BRAC Nursery Manikganj | BRAC Nursery | Manikganj | exact |
| BRAC Academy, Chattogram | BRAC Academy School | Chattogram | exact |
| BRAC Academy, Sylhet | BRAC Academy School | Sylhet | exact |

## District names that had to be guessed

Spelled in a way the app doesn't know.

| Name | As written | Taken for |
| --- | --- | --- |
| BRAC Driving School (Ashkona, Uttara) | Dahaka | Dhaka |
| BRAC Nursery, Sreepur, Gazipur | Gazipuir | Gazipur |
| BCDM- Saver | Savar | by its position |
