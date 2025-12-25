# Sahibinden Location Filter 📍

A Chrome extension that allows you to **exclude specific locations** from sahibinden.com search results. Perfect for filtering out cities or districts you're not interested in!

## Features ✨

- **Exclude Locations** - Add cities/districts you want to hide (e.g., İstanbul, Ankara)
- **Toggle On/Off** - Quickly enable or disable the filter
- **Visual Badge** - See how many listings are hidden on the current page
- **Persistent Storage** - Your preferences are saved across browser sessions
- **Real-time Filtering** - Works with dynamically loaded content

## Installation 🚀

1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right corner)
4. Click **Load unpacked**
5. Select the folder containing this extension
6. The extension icon will appear in your Chrome toolbar

## Usage 🔧

1. Click the extension icon in Chrome toolbar
2. Type a location you want to exclude (e.g., "İstanbul")
3. Click **+ Ekle** or press Enter
4. Navigate to [sahibinden.com](https://www.sahibinden.com/otomobil)
5. Listings from excluded locations will be automatically hidden!
6. A purple badge in the bottom-right corner shows the hidden count

## Screenshots 📸

### Popup Interface
- Clean, modern UI with Turkish language support
- Easy to add/remove locations
- Toggle to enable/disable filtering

### Filtered Results
- Hidden listings are removed from view
- Badge shows count of filtered items

## How It Works 🛠️

The extension scans the "İl / İlçe" (Province/District) column in sahibinden.com's search results and hides any row that matches your excluded locations. It uses:

- **Content Scripts** - To scan and filter the page content
- **Chrome Storage API** - To persist your preferences
- **MutationObserver** - To handle dynamically loaded content

## Permissions 📋

- `storage` - To save your excluded locations
- `*://*.sahibinden.com/*` - To run the filter on sahibinden.com pages

## Contributing 🤝

Feel free to submit issues and pull requests!

## License 📄

MIT License - feel free to use and modify as you wish.
