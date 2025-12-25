// Sahibinden Location Filter - Content Script

(function() {
    'use strict';

    let excludedLocations = [];
    let hiddenCount = 0;
    let filterEnabled = true;

    // Load excluded locations from storage
    function loadExcludedLocations() {
        chrome.storage.sync.get(['excludedLocations', 'filterEnabled'], function(result) {
            excludedLocations = result.excludedLocations || [];
            filterEnabled = result.filterEnabled !== false; // Default to true
            filterResults();
        });
    }

    // Listen for changes in storage
    chrome.storage.onChanged.addListener(function(changes, namespace) {
        if (namespace === 'sync') {
            if (changes.excludedLocations) {
                excludedLocations = changes.excludedLocations.newValue || [];
            }
            if (changes.filterEnabled !== undefined) {
                filterEnabled = changes.filterEnabled.newValue;
            }
            filterResults();
        }
    });

    // Filter results based on excluded locations
    function filterResults() {
        hiddenCount = 0;

        // Find all listing rows in the search results
        const rows = document.querySelectorAll('tr.searchResultsItem, tbody.searchResultsRowClass tr');
        
        rows.forEach(function(row) {
            // Find the location cell - it's usually the "İl / İlçe" column
            const locationCell = row.querySelector('td.searchResultsLocationValue, td:nth-child(3)');
            
            if (locationCell) {
                const locationText = locationCell.textContent.trim().toLowerCase();
                
                // Check if any excluded location matches
                const shouldHide = filterEnabled && excludedLocations.some(function(excluded) {
                    return locationText.includes(excluded.toLowerCase());
                });

                if (shouldHide) {
                    row.classList.add('sahibinden-filter-hidden');
                    hiddenCount++;
                } else {
                    row.classList.remove('sahibinden-filter-hidden');
                }
            }
        });

        // Also filter the new card-style listings
        const cardItems = document.querySelectorAll('.classified-list-item, .searchResultsItem');
        
        cardItems.forEach(function(card) {
            const locationElement = card.querySelector('.searchResultsLocationValue, .classifiedLocation, [class*="location"]');
            
            if (locationElement) {
                const locationText = locationElement.textContent.trim().toLowerCase();
                
                const shouldHide = filterEnabled && excludedLocations.some(function(excluded) {
                    return locationText.includes(excluded.toLowerCase());
                });

                if (shouldHide) {
                    card.classList.add('sahibinden-filter-hidden');
                    hiddenCount++;
                } else {
                    card.classList.remove('sahibinden-filter-hidden');
                }
            }
        });

        updateFilterBadge();
    }

    // Create and update the filter badge showing hidden count
    function updateFilterBadge() {
        let badge = document.getElementById('sahibinden-filter-badge');
        
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'sahibinden-filter-badge';
            document.body.appendChild(badge);
        }

        if (hiddenCount > 0 && filterEnabled) {
            badge.textContent = `🚫 ${hiddenCount} ilan gizlendi`;
            badge.style.display = 'block';
        } else if (!filterEnabled) {
            badge.textContent = '⏸ Filtre devre dışı';
            badge.style.display = 'block';
        } else {
            badge.style.display = 'none';
        }
    }

    // Observe DOM changes for dynamically loaded content
    function observeDOMChanges() {
        const observer = new MutationObserver(function(mutations) {
            let shouldFilter = false;
            
            mutations.forEach(function(mutation) {
                if (mutation.addedNodes.length > 0) {
                    shouldFilter = true;
                }
            });

            if (shouldFilter) {
                // Debounce filtering
                clearTimeout(window.sahibindenFilterTimeout);
                window.sahibindenFilterTimeout = setTimeout(filterResults, 100);
            }
        });

        const targetNode = document.querySelector('.searchResultsTable, #searchResultsTable, .searchResults, main, body');
        
        if (targetNode) {
            observer.observe(targetNode, {
                childList: true,
                subtree: true
            });
        }
    }

    // Initialize
    function init() {
        loadExcludedLocations();
        observeDOMChanges();

        // Re-filter on page load events
        window.addEventListener('load', filterResults);
        document.addEventListener('DOMContentLoaded', filterResults);

        // Also filter when URL changes (for SPA-like behavior)
        let lastUrl = location.href;
        new MutationObserver(function() {
            const url = location.href;
            if (url !== lastUrl) {
                lastUrl = url;
                setTimeout(filterResults, 500);
            }
        }).observe(document, { subtree: true, childList: true });
    }

    // Start the extension
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
