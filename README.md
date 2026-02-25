# ChromePaper

A Chrome extension that replaces the new tab page with your own local wallpapers, a live clock/date, and a weather widget.

## Features

- **Local wallpapers** — point to any folder on your machine; images are loaded directly via the File System Access API (no uploads)
- **Display modes** — random, sequential, or pin a specific wallpaper
- **Wallpaper fit** — cover (crop), stretch, or contain
- **Clock & date** — 12/24-hour toggle, fully customisable date format string (e.g. `dddd, dd mmm yyyy`), six layout positions
- **Weather** — current temperature and conditions via [Open-Meteo](https://open-meteo.com/) (no API key required), with reverse-geocoded city name; cached for 30 minutes; click to force-refresh
- **Temperature unit** — Celsius or Fahrenheit

## Installation

1. Clone or download this repo.
2. Open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
3. Select the repo folder.
4. Open a new tab and click the gear icon to configure.

> On first load Chrome will ask for location permission (used for weather). Allow it, then reload the tab.

## Settings

| Setting | Options |
|---|---|
| Wallpapers folder | Any local folder containing JPG / PNG / WebP / GIF / AVIF images |
| Display mode | Random • Sequential • Specific |
| Wallpaper fit | Cover • Stretch • Contain |
| Time format | 12-hour • 24-hour |
| Date format | Custom token string — `yyyy` `yy` `mmmm` `mmm` `mm` `m` `dddd` `ddd` `dd` `d` • Leave blank to hide |
| Time position | Top / Bottom × Left / Center / Right |
| Temperature unit | Celsius • Fahrenheit |

## Permissions

- `storage` — saves your settings and weather cache
- `geolocation` — used only for the weather widget
