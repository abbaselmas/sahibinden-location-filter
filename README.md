# Sahibinden Smart Filter 🎯

A Chrome extension that **excludes unwanted locations** and **ranks listings with Multi-Criteria Decision Analysis (TOPSIS)** on sahibinden.com search results.

## Features ✨

- **Exclude Locations** - Add cities/districts you want to hide (e.g., İstanbul, Ankara)
- **TOPSIS Multi-Criteria Ranking** - Automatically scores visible vehicle listings (0–100) by Price, KM, and Model Year without sorting
- **Customizable Weights & Presets** - Adjust importance sliders or pick presets (`Dengeli`, `Ekonomik`, `Düşük KM`, `Yeni Model`)
- **Top 3 Highlights & Breakdown** - Highlights the top 3 deals and shows per-criterion scores on hover
- **Persistent Storage** - Your preferences are saved across browser sessions
- **Real-time Updates** - Works with dynamically loaded content

## Installation 🚀

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right corner)
4. Click **Load unpacked**
5. Select the folder containing this extension
6. The extension icon will appear in your Chrome toolbar

## Usage 🔧

1. Click the extension icon in Chrome toolbar
2. **📍 Konum** tab: Add locations you want to exclude (e.g., "İstanbul") and toggle the location filter on/off
3. **📊 Puanlama** tab: Enable **TOPSIS Puanlama**, pick a preset (`Dengeli`, `Ekonomik`, `Düşük KM`, `Yeni Model`), or adjust the sliders for **Fiyat**, **KM**, and **Model Yılı**
4. Navigate to [sahibinden.com](https://www.sahibinden.com/otomobil)
5. Excluded locations are hidden, and every visible listing receives a **0–100 score badge** (`🥇 #1 • 94`, `★ 78`, etc.) next to its price — hover over any badge to see the per-criterion breakdown!

## How It Works 🛠️

1. **Location Filtering**: Scans the "İl / İlçe" column in sahibinden.com search results and hides rows matching your excluded locations.
2. **Multi-Criteria Decision Ranking (Min-Max TOPSIS)**:
   - Extracts **Price** (lower is better), **KM** (lower is better), and **Model Year** (newer is better) from visible rows.
   - Normalizes each criterion to `[0, 1]` across visible results and computes each listing's closeness to the ideal best and ideal worst solutions using your weights.
   - Scores are rendered directly on each row so you can spot the best overall deals without re-sorting.

## Permissions 📋

- `storage` - To save your excluded locations and ranking weights
- `*://*.sahibinden.com/*` - To run the filter and ranker on sahibinden.com pages

## Contributing 🤝

Feel free to submit issues and pull requests!

## License 📄

MIT License - feel free to use and modify as you wish.
