# Shared components

Look here before you draw something new. Each file opens with a short comment on when to use it. Colours, sizes and spacing come from `src/styles/tokens-atlas.css` only.

## `src/ui/kit`

| Component                  | For                                                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                   | Main (one per screen), quiet and text buttons; also as a link                                                                    |
| `Coming`                   | In place of something on its way or that can't come (no line, slow line, server in trouble): says which, tries again, leads back |
| `FileButton`               | Opens the camera or gallery                                                                                                      |
| `Confirm`                  | A button for what can't be undone: asks once more in its own place                                                               |
| `Switch`                   | One setting, on or off, applied at once                                                                                          |
| `Choice`                   | A switch between two to four views                                                                                               |
| `form`                     | Fields: label above, error beside the field, 48 px high                                                                          |
| `PlaceSearch`              | Type a name, get districts and centres; the page decides what a choice does                                                      |
| `officeGroup`              | The centres of a search as rows, with one line that says how it stands                                                           |
| `CentreCard`               | One centre chosen on a map: what it is, where it lies, three ways on                                                             |
| `CentreRow`                | One centre in a list; does the same as tapping its dot                                                                           |
| `Fold`                     | A titled row that opens                                                                                                          |
| `Title`                    | The page's `h1`; the header shows it once it has scrolled away                                                                   |
| `Large`                    | Larger type for home and `/brac`                                                                                                 |
| `People`                   | "One in seven" as drawn people                                                                                                   |
| `Picture`, `Credits`       | A photo in two sizes with a fixed frame; who took it                                                                             |
| `PhotoPlace`               | Where a BRAC photo belongs; shows nothing until there is one                                                                     |
| `Source`                   | Year and source under a figure                                                                                                   |
| `Toast`                    | One short message above the bottom bar                                                                                           |
| `GameRing`, `Icon`, `Logo` | The five arcs of today's game; the one icon family; BRAC's mark                                                                  |

## `src/ui/atlas`

| Component         | For                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| `AtlasProvider`   | The one map; `useStage()` says what a page wants to see and how high |
| `Backdrop`        | The photo behind the map with its blurred copy                       |
| `DistrictPicture` | A district as a picture inside its own outline                       |
| `Shape`, `Stamp`  | A district's outline as a small mark; the stamp for a visit          |
| `StillMap`        | A small map picture inside a page, drawn once                        |
| `MapButtons`      | Zoom buttons for people who don't pinch, and for the keyboard        |
| `MapCredit`       | The credit line OpenStreetMap's licence asks for                     |

## The look

- **One number first.** At most one number at 48 px on a screen, with its label beside it: the centres on home, a district's own count, points left in the game, kilometres of a journey. Elsewhere the field, the name or the form leads.
- **Space** comes from one scale: 8, 16, 24, 32, 48, 64, with 4 and 12 only inside controls and rows. Buttons and fields are 48 px high or more, the round buttons in the header 44, a row in a list of centres never above 56.
- **Four sizes of type.** 14 for what stands beside (in the soft colour, or as the label of a control), 16 for what you read, 24 for titles, 48 for the number. Weights 400 and 600.
- **A photo behind, the map on top.** The photo runs from edge to edge under the header. A district shows its own photo or none, because a borrowed one would mislead; without one there is a drawn sky. Maps and the page of a centre keep a plain ground, so that names stay readable. Words stand on a photo only on home, and only there is it shaded.
- **Glass without blur.** Nothing is blurred on the phone. `scripts/mist.py` blurs a tiny copy of each large photo ahead of time and picks its two strongest colours for the light behind the cards (`src/lib/photo-light.json`). With less transparency or more contrast switched on, cards turn solid.
- **Colour.** Magenta is a BRAC light or the one main button; amber is yours, or selected. BRAC's #EC008C on white reaches only 4.25:1, so as text it needs 24 px or more.

Two traps: `tabular-nums` changes only Latin digits in this font, and Bangla digits differ in width (0.46 to 0.64 of the size), so keep room for a number that changes. Canvas `shadowBlur` is too slow for old phones.
