# Wheelchair Mobility Index from street view imagery

Street view images hold enough detail to measure sidewalks and to find the signs and signals that make crossing safer. This project turns those measurements into a wheelchair mobility index (WMI) for 245 neighborhoods and 145,056 houses in Richland County, South Carolina.

**[Read the report](https://gladcolor.github.io/wheelability_index/)** or **[open the explorer](https://gladcolor.github.io/wheelability_index/app/)**. There you can set your own weights, including one for traffic signals, and your own limits for slope and width. One map shows them all together: neighborhoods, then houses and then sidewalks as you zoom in. You can also see which streets and places a wheelchair user can reach, open the Street View photo the study measured at any sidewalk, and compare the sidewalks with OpenStreetMap.

[![The explorer with custom weights. A triangle control sets the weights for sidewalks, buffers and stop signs, and the map recolors.](docs/img/weights.jpg)](https://gladcolor.github.io/wheelability_index/app/)

## What we found

| Measure | Result |
|---|---|
| Sidewalk found | 2,110 km, 16.5% of the length needed for both sides of every street |
| Sidewalk at least 0.9 m wide and no steeper than 2.86° | 1,264 km, 9.9% |
| Intersections with a signal, a stop sign, or neither detected | 562, 9,240 and 6,822 |
| Neighborhood WMI | median 14.3, highest 56.3 |
| House WMI | median 15.0, highest 65.1 |
| Variation in house scores that lies inside neighborhoods | about 35% |
| OpenStreetMap sidewalks (downloaded 16 May 2025) also found by the study | 84% of about 540 km |
| Signalized intersections in OpenStreetMap that match the study | 418 of 498 (84%) |

## How the index works

Each place is compared with an ideal version of itself, which would score 100.

```
sidewalk  = length of sidewalk within the width and slope limits / (2 × street length)
buffer    = length of that sidewalk with a planted strip         / (2 × street length)
stop sign = stop signs / (4 × intersections without a signal)

WMI = 100 × (0.5 × sidewalk + 0.2 × buffer + 0.3 × stop sign)
```

The weights are a demonstration. Change them in the explorer, or run the script (Python 3, no packages needed):

```
python scripts/compute_index.py docs/data/neighborhood_wmi.csv --weights 70 10 20 --out my_scores.csv
```

Neighborhoods are census block groups. A house is scored over the streets a resident could reach in 20 minutes at 2.5 km/h, about 0.83 km from the door.

## What is here

| Path | Contents |
|---|---|
| `docs/` | The report page, served by GitHub Pages |
| `docs/app/` | The explorer. It is a static page with no build step. House points are cut into map tiles by `scripts/house_tiles.py`, and the Street View photos behind the sidewalk measurements into small files by area by `scripts/sv_cells.py`. Before each deploy, `python scripts/stamp.py docs` tags the script and style links with one version, so a reload never mixes old and new files. |
| `docs/data/neighborhood_wmi.csv` | Index, component scores and facility totals for each neighborhood |
| `docs/data/sensitivity.csv` | Neighborhood results under 12 sets of assumptions |
| `scripts/compute_index.py` | Computes the index from the totals with any weights |

To run the site locally, start `python -m http.server --directory docs` and open <http://localhost:8000>.

The code that extracts sidewalks and signs from the images, and the full map layers, are not included yet.

## Before you rely on a score

- Curb ramps, surface condition and crosswalks are not mapped. A missing ramp can block a trip on a street that scores well.
- “Within limits” refers to the width and slope thresholds above. It is not an ADA inspection.
- The default width estimate is cautious. At 110 sites measured by hand, it was 0.35 m too narrow on average.
- The scores have not been tested with wheelchair users.

## Sources

Street data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Building locations come from [Microsoft building footprints](https://github.com/microsoft/USBuildingFootprints). Sidewalks, stop signs and signals are derived from Google Street View imagery, which is not redistributed here. The basemap is served by [OpenFreeMap](https://openfreemap.org/). The aerial photo (2023) is from the [South Carolina Revenue and Fiscal Affairs Office](https://rfa.sc.gov/programs-services/geodetic/statewide-aerial-imagery), and the terrain map from the USGS National Map.
