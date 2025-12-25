// Sahibinden Location Filter - Popup Script

document.addEventListener('DOMContentLoaded', function() {
    const locationInput = document.getElementById('locationInput');
    const addBtn = document.getElementById('addBtn');
    const locationList = document.getElementById('locationList');
    const emptyMessage = document.getElementById('emptyMessage');
    const clearAllBtn = document.getElementById('clearAllBtn');
    const filterEnabledToggle = document.getElementById('filterEnabled');

    let excludedLocations = [];

    // Load saved locations
    function loadLocations() {
        chrome.storage.sync.get(['excludedLocations', 'filterEnabled'], function(result) {
            excludedLocations = result.excludedLocations || [];
            filterEnabledToggle.checked = result.filterEnabled !== false;
            renderLocations();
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
            clearAllBtn.style.display = 'block';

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

    filterEnabledToggle.addEventListener('change', saveFilterEnabled);

    // Initialize
    loadLocations();
});
