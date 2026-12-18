// Sahibinden Location Filter - Popup Script

document.addEventListener('DOMContentLoaded', function() {
    const locationInput = document.getElementById('locationInput');
    const addBtn = document.getElementById('addBtn');
    const locationList = document.getElementById('locationList');
    const emptyMessage = document.getElementById('emptyMessage');
    const clearAllBtn = document.getElementById('clearAllBtn');
    const filterEnabledToggle = document.getElementById('filterEnabled');
    const categoryList = document.getElementById('categoryList');
    const emptyCategoryMessage = document.getElementById('emptyCategoryMessage');
    const clearCategoriesBtn = document.getElementById('clearCategoriesBtn');

    // Tab & Ranking elements
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabPanels = document.querySelectorAll('.tab-panel');
    const rankingEnabledToggle = document.getElementById('rankingEnabled');
    const highlightTop3Toggle = document.getElementById('highlightTop3');
    const sortByScoreToggle = document.getElementById('sortByScore');
    const weightPriceInput = document.getElementById('weightPrice');
    const weightKmInput = document.getElementById('weightKm');
    const weightYearInput = document.getElementById('weightYear');
    const pricePct = document.getElementById('pricePct');
    const kmPct = document.getElementById('kmPct');
    const yearPct = document.getElementById('yearPct');
    const presetBtns = document.querySelectorAll('.preset-btn[data-preset]');

    // Mode switcher & Real Estate elements
    const modeBtns = document.querySelectorAll('.mode-btn');
    const modePanels = document.querySelectorAll('.mode-panel');
    const reWeightPriceInput = document.getElementById('reWeightPrice');
    const reWeightAreaInput = document.getElementById('reWeightArea');
    const reWeightRoomsInput = document.getElementById('reWeightRooms');
    const reWeightDateInput = document.getElementById('reWeightDate');
    const rePricePct = document.getElementById('rePricePct');
    const reAreaPct = document.getElementById('reAreaPct');
    const reRoomsPct = document.getElementById('reRoomsPct');
    const reDatePct = document.getElementById('reDatePct');
    const rePresetBtns = document.querySelectorAll('.re-preset-btn[data-re-preset]');

    const PRESETS = {
        balanced: { price: 40, km: 35, year: 25 },
        budget: { price: 60, km: 25, year: 15 },
        lowkm: { price: 25, km: 55, year: 20 },
        newyear: { price: 25, km: 25, year: 50 }
    };

    const RE_PRESETS = {
        balanced: { price: 40, area: 30, rooms: 20, listingDate: 10 },
        budget: { price: 60, area: 20, rooms: 15, listingDate: 5 },
        spacious: { price: 20, area: 45, rooms: 30, listingDate: 5 },
        fresh: { price: 30, area: 20, rooms: 15, listingDate: 35 }
    };

    let excludedLocations = [];
    let excludedCategories = [];

    // Load saved settings
    function loadSettings() {
        chrome.storage.sync.get(
            ['excludedLocations', 'excludedCategories', 'filterEnabled', 'rankingEnabled', 'rankingWeights', 'realEstateWeights', 'highlightTop3', 'sortByScore'],
            function(result) {
                excludedLocations = result.excludedLocations || [];
                excludedCategories = result.excludedCategories || [];
                filterEnabledToggle.checked = result.filterEnabled !== false;
                rankingEnabledToggle.checked = result.rankingEnabled !== false;
                highlightTop3Toggle.checked = result.highlightTop3 !== false;
                sortByScoreToggle.checked = result.sortByScore === true;

                const w = result.rankingWeights || PRESETS.balanced;
                weightPriceInput.value = w.price !== undefined ? w.price : 40;
                weightKmInput.value = w.km !== undefined ? w.km : 35;
                weightYearInput.value = w.year !== undefined ? w.year : 25;

                const rw = result.realEstateWeights || RE_PRESETS.balanced;
                reWeightPriceInput.value = rw.price !== undefined ? rw.price : 40;
                reWeightAreaInput.value = rw.area !== undefined ? rw.area : 30;
                reWeightRoomsInput.value = rw.rooms !== undefined ? rw.rooms : 20;
                reWeightDateInput.value = rw.listingDate !== undefined ? rw.listingDate : 10;

                updateWeightPercentages();
                renderLocations();
                renderCategories();
            }
        );
    }

    function saveCategories() {
        chrome.storage.sync.set({ excludedCategories: excludedCategories }, function() {
            renderCategories();
        });
    }

    function renderCategories() {
        categoryList.innerHTML = '';

        if (excludedCategories.length === 0) {
            emptyCategoryMessage.style.display = 'block';
            clearCategoriesBtn.style.display = 'none';
        } else {
            emptyCategoryMessage.style.display = 'none';
            clearCategoriesBtn.style.display = 'inline-block';

            excludedCategories.forEach(function(item, index) {
                const name = typeof item === 'string' ? item : item.name;
                const li = document.createElement('li');
                li.className = 'location-item';

                const span = document.createElement('span');
                span.className = 'location-name';
                span.textContent = name;

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'btn-delete';
                deleteBtn.textContent = '×';
                deleteBtn.title = 'Kaldır';
                deleteBtn.addEventListener('click', function() {
                    excludedCategories.splice(index, 1);
                    saveCategories();
                });

                li.appendChild(span);
                li.appendChild(deleteBtn);
                categoryList.appendChild(li);
            });
        }
    }

    function updateWeightPercentages() {
        const p = Number(weightPriceInput.value) || 0;
        const k = Number(weightKmInput.value) || 0;
        const y = Number(weightYearInput.value) || 0;
        const total = p + k + y;

        if (total <= 0) {
            pricePct.textContent = '33%';
            kmPct.textContent = '33%';
            yearPct.textContent = '34%';
        } else {
            pricePct.textContent = Math.round((p / total) * 100) + '%';
            kmPct.textContent = Math.round((k / total) * 100) + '%';
            yearPct.textContent = Math.round((y / total) * 100) + '%';
        }

        const rp = Number(reWeightPriceInput.value) || 0;
        const ra = Number(reWeightAreaInput.value) || 0;
        const rr = Number(reWeightRoomsInput.value) || 0;
        const rd = Number(reWeightDateInput.value) || 0;
        const reTotal = rp + ra + rr + rd;

        if (reTotal <= 0) {
            rePricePct.textContent = '25%';
            reAreaPct.textContent = '25%';
            reRoomsPct.textContent = '25%';
            reDatePct.textContent = '25%';
        } else {
            rePricePct.textContent = Math.round((rp / reTotal) * 100) + '%';
            reAreaPct.textContent = Math.round((ra / reTotal) * 100) + '%';
            reRoomsPct.textContent = Math.round((rr / reTotal) * 100) + '%';
            reDatePct.textContent = Math.round((rd / reTotal) * 100) + '%';
        }
    }

    function saveRankingSettings() {
        const weights = {
            price: Number(weightPriceInput.value) || 0,
            km: Number(weightKmInput.value) || 0,
            year: Number(weightYearInput.value) || 0
        };
        const reWeights = {
            price: Number(reWeightPriceInput.value) || 0,
            area: Number(reWeightAreaInput.value) || 0,
            rooms: Number(reWeightRoomsInput.value) || 0,
            listingDate: Number(reWeightDateInput.value) || 0
        };
        updateWeightPercentages();
        chrome.storage.sync.set({
            rankingEnabled: rankingEnabledToggle.checked,
            highlightTop3: highlightTop3Toggle.checked,
            sortByScore: sortByScoreToggle.checked,
            rankingWeights: weights,
            realEstateWeights: reWeights
        });
    }

    // Save locations to storage
    function saveLocations() {
        chrome.storage.sync.set({ excludedLocations: excludedLocations }, function() {
            renderLocations();
        });
    }

    // Save filter enabled state
    function saveFilterEnabled() {
        chrome.storage.sync.set({ filterEnabled: filterEnabledToggle.checked });
    }

    // Render location list
    function renderLocations() {
        locationList.innerHTML = '';

        if (excludedLocations.length === 0) {
            emptyMessage.style.display = 'block';
            clearAllBtn.style.display = 'none';
        } else {
            emptyMessage.style.display = 'none';
            clearAllBtn.style.display = 'inline-block';

            excludedLocations.forEach(function(location, index) {
                const li = document.createElement('li');
                li.className = 'location-item';
                
                const span = document.createElement('span');
                span.className = 'location-name';
                span.textContent = location;
                
                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'btn-delete';
                deleteBtn.textContent = '×';
                deleteBtn.title = 'Kaldır';
                deleteBtn.addEventListener('click', function() {
                    removeLocation(index);
                });

                li.appendChild(span);
                li.appendChild(deleteBtn);
                locationList.appendChild(li);
            });
        }
    }

    // Add new location
    function addLocation() {
        const location = locationInput.value.trim();
        
        if (location === '') {
            shakeInput();
            return;
        }

        // Check for duplicates (case-insensitive)
        const isDuplicate = excludedLocations.some(function(existing) {
            return existing.toLowerCase() === location.toLowerCase();
        });

        if (isDuplicate) {
            shakeInput();
            locationInput.value = '';
            return;
        }

        excludedLocations.push(location);
        locationInput.value = '';
        saveLocations();
    }

    // Remove location by index
    function removeLocation(index) {
        excludedLocations.splice(index, 1);
        saveLocations();
    }

    // Clear all locations
    function clearAllLocations() {
        if (confirm('Tüm konumları silmek istediğinize emin misiniz?')) {
            excludedLocations = [];
            saveLocations();
        }
    }

    // Shake input animation for invalid input
    function shakeInput() {
        locationInput.classList.add('shake');
        setTimeout(function() {
            locationInput.classList.remove('shake');
        }, 500);
    }

    // Event listeners
    addBtn.addEventListener('click', addLocation);
    
    locationInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            addLocation();
        }
    });

    clearAllBtn.addEventListener('click', clearAllLocations);

    clearCategoriesBtn.addEventListener('click', function() {
        excludedCategories = [];
        saveCategories();
    });

    filterEnabledToggle.addEventListener('change', saveFilterEnabled);

    // Tab switching
    tabBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const targetId = btn.getAttribute('data-tab');
            tabBtns.forEach(function(b) { b.classList.remove('active'); });
            tabPanels.forEach(function(p) { p.classList.remove('active'); });
            btn.classList.add('active');
            document.getElementById(targetId).classList.add('active');
        });
    });

    // Mode switching (Vasıta / Emlak)
    modeBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const targetId = btn.getAttribute('data-mode');
            modeBtns.forEach(function(b) { b.classList.remove('active'); });
            modePanels.forEach(function(p) { p.classList.remove('active'); });
            btn.classList.add('active');
            document.getElementById(targetId).classList.add('active');
        });
    });

    // Ranking listeners
    rankingEnabledToggle.addEventListener('change', saveRankingSettings);
    highlightTop3Toggle.addEventListener('change', saveRankingSettings);
    sortByScoreToggle.addEventListener('change', saveRankingSettings);

    [weightPriceInput, weightKmInput, weightYearInput, reWeightPriceInput, reWeightAreaInput, reWeightRoomsInput, reWeightDateInput].forEach(function(slider) {
        slider.addEventListener('input', saveRankingSettings);
    });

    presetBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const preset = PRESETS[btn.getAttribute('data-preset')];
            if (!preset) return;
            weightPriceInput.value = preset.price;
            weightKmInput.value = preset.km;
            weightYearInput.value = preset.year;
            saveRankingSettings();
        });
    });

    rePresetBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const preset = RE_PRESETS[btn.getAttribute('data-re-preset')];
            if (!preset) return;
            reWeightPriceInput.value = preset.price;
            reWeightAreaInput.value = preset.area;
            reWeightRoomsInput.value = preset.rooms;
            reWeightDateInput.value = preset.listingDate;
            saveRankingSettings();
        });
    });

    // Initialize
    loadSettings();
});
