# data-pipeline/sources

What the scripts read and never change.

| File                               | In the repository | What                                                                                                                                                                                                          |
| ---------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `map-pins.csv`                     | yes               | The pins behind the 101 Google Maps links in BRAC's second list of places, read once on 30 December 2026 by `scripts/map_links.py`: 99 with a pin, one without, one not opened (not a Google Maps address). Used by `scripts/centres.py` |
| `upazila.json`                     | no, 11.3 MB       | Borders of 595 upazilas and city areas (GeoJSON) with `GeoCode` of the Bureau of Statistics, `Division`, `District`, `Upazila`, `Area`. Their licence is not known                                              |
| `BRAC Microfinance Branch Map.kml` | no, 7.4 MB        | BRAC's Google map of 3,316 branches, September 2026. Only its Bangla addresses are used, for the names of upazilas; the centres come from a newer list                                                          |

The front-end side has the two large files. Put them here under exactly these names. `scripts/centres.py` needs only
`upazila.json`. A newer file replaces the old one under the same name; then `corepack pnpm data:build`.
