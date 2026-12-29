# Route audit, 29 December 2026

Every trip the app can offer was planned and checked with `node data-pipeline/travel/audit.ts` (about 15 seconds). `data-pipeline/travel/routes.test.ts` guards 22 well-known road trips, the bridges, Bhola and the ends of the line.

## What was checked

| Trips                                         | Planned        | No way                                 | Faults found now |
| --------------------------------------------- | -------------- | -------------------------------------- | ---------------- |
| Road, all pairs of districts, both directions | 2,016 of 2,016 | 0                                      | 0                |
| Rail, all pairs, both directions              | 1,480          | 445 no useful station, 91 far too long | 0                |
| River, all pairs, both directions             | 33             | 1,972 no launch, 11 senseless          | 0                |
| Exact centres to their district town, by road | 3,609          | 0 (a few lie at the town itself)       | 0                |

A fault is: the line doesn't start or end at the place (over 300 m), a break over 1 km between two parts, kilometres that don't fit the drawn line, an impossible speed, or another length on the way back.

**Not checked by the script yet:** trips through India or Myanmar (no test against the border), and whether every station and ghat is the right one.

## Against published distances

178 pairs from the bus fare chart of the road transport authority, distances from the Roads and Highways Department ([BRTA, signed 22 September 2026](https://brta.gov.bd/pages/static-pages/6922de1b933eb65569e184a9), typed by hand into `published.ts`): half are within 4.3%, 135 within 10%. Where the chart has several ways for a pair, the closest one is compared.

- **Ours is shorter** for many of the others. Where the chart names the way, it is a longer one: Dhaka–Kishoreganj 103 km against 179 by Mymensingh, Dhaka–Bagerhat 184 against 310 by the Paturia ferry, Gazipur–Chandpur 128 against 211 by Cumilla.
- **Ours is longer** by 7 to 13% for Khulna–Sirajganj (315/279), Meherpur–Mymensingh, Barishal–Khulna, Sirajganj–Meherpur, Kushtia–Sirajganj, Sirajganj–Patuakhali and Gazipur–Barishal. Cause not found yet.

## What was wrong and is fixed

- **Start and end.** A place joined the road at the nearest corner of the drawn road, up to 4 km from the nearest spot. It now joins at the nearest spot, and may take a road a little farther off when that saves a long way round.
- **Off the mapped road.** The stretch was neither drawn nor counted. From 0.7 km on it is a part of its own: dashed, with an estimated length (straight line × 1.3).
- **Islands.** The roads of Hatiya, Sandwip and Kutubdia had been thrown away, and trips there were tied to a road across the sea. Added: Chairman Ghat–Nalchira, Kumira–Guptachhara, Magnama–Boroghop, Cox's Bazar–Maheshkhali, Tazumuddin–Monpura, Panpatti–Koralia, Chilmari–Roumari, Dhaoapara–Nazirganj. The last is a straight line between the two road ends; the others are OpenStreetMap lines. Four are marked as boats.
- **Senseless trips.** Rail or launch trips longer than 2.4 times the straight distance plus 30 km are no longer offered (Chandpur–Madaripur by rail was 343 km for 47). The page says why.
- **Launches.** Bhola lands at Ilisha. Barguna is left out: its launch was reported to run every other day only, and the course was drawn down the wrong river. Lengths are measured on the drawn line.

Ferry list with official lengths: [BIWTC, updated 30 August 2026](https://biwtc.gov.bd/pages/static-pages/6922de82933eb65569e1b274).

## What remains uncertain

- The road file has no small roads (tertiary and below). 524 exact centres have a last stretch of over 5 km that is an estimate.
- Long ways round, not confirmed: Dharmapasha (Sunamganj) 333–374 km for about 45, Terokhada (Khulna), Kalia (Narail), Rajasthali (Rangamati), Gaibandha–Sherpur 263 for 59.
- The planner knows no closures. Chilmari–Roumari and Dhaoapara–Nazirganj have often stopped; the page says that a ferry may be closed.
- The Patuakhali and Hatiya launch courses are only partly on mapped ferry lines (69% and 36%).

## Left to do

1. `src/features/route/NoWay.tsx`: offer the nearest sensible choice as a button (road to the nearest station or ghat, then onward); now only the reason, the nearest station and the road.
2. `src/features/route/Details.tsx`: a plain note when a road trip goes far round.
3. `data-pipeline/travel/audit.ts`: border test against the outlines in `mocks/fixtures/atlas/atlas.json`; check stations (Kishoreganj ended at another station before) and ghats by name; then the seven pairs that are longer than published.
4. `src/features/map/MapPage.tsx`: list of centres under the map with `CentreRow`; check filters, landscape and the upazila level.
5. Planning time: on a processor slowed 6 times the two long trips tried each show one block of about 220 ms while the page starts. Find out whether that is planning or start-up; if planning, split `snaps()` and `search()` or move them to a worker.
6. Seen in Chrome so far: Dhaka–Tangail by road, from the tap to the office's page and back, at 390x844 (light), 320x568 (dark) and 1366x768 (light). Not looked at: a trip with a dashed local stretch, rail and river trips, the "no way" texts, and the map page after its card and its near-me state changed.
