// Sahibinden Location Filter - Content Script

(function() {
    'use strict';

    let excludedLocations = [];
    let hiddenCount = 0;
    let scoredCount = 0;
    let filterEnabled = true;
    let rankingEnabled = true;
    let highlightTop3 = true;
    let rankingWeights = Object.assign({}, window.SahibindenRanking ? window.SahibindenRanking.DEFAULT_WEIGHTS : { price: 40, km: 35, year: 25 });
    let isUpdatingDOM = false;

    // Load settings from storage
    function loadSettings() {
        chrome.storage.sync.get(
            ['excludedLocations', 'filterEnabled', 'rankingEnabled', 'rankingWeights', 'highlightTop3'],
            function(result) {
                excludedLocations = result.excludedLocations || [];
                filterEnabled = result.filterEnabled !== false; // Default to true
                rankingEnabled = result.rankingEnabled !== false; // Default to true
                highlightTop3 = result.highlightTop3 !== false; // Default to true
                if (result.rankingWeights) {
                    rankingWeights = result.rankingWeights;
                }
                filterResults();
            }
        );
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
            if (changes.rankingEnabled !== undefined) {
                rankingEnabled = changes.rankingEnabled.newValue;
            }
            if (changes.rankingWeights) {
                rankingWeights = changes.rankingWeights.newValue || rankingWeights;
            }
            if (changes.highlightTop3 !== undefined) {
                highlightTop3 = changes.highlightTop3.newValue;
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

        isUpdatingDOM = true;
        try {
            rankVisibleResults();
            updateFilterBadge();
        } finally {
            setTimeout(function() {
                isUpdatingDOM = false;
            }, 0);
        }
    }

    // Detect column indices from table header (e.g. Yıl, KM, Fiyat)
    function detectTableColumns() {
        const cols = { year: -1, km: -1, price: -1 };
        const headerCells = document.querySelectorAll('#searchResultsTable thead td, #searchResultsTable thead th, .searchResultsTable thead td, .searchResultsTable thead th, tr.searchResultsHeader td, tr.searchResultsHeader th');

        headerCells.forEach(function(cell, idx) {
            const text = cell.textContent.trim().toLocaleLowerCase('tr-TR');
            if (text === 'yıl' || text === 'model yılı') {
                cols.year = idx;
            } else if (text === 'km' || text === 'kilometre') {
                cols.km = idx;
            } else if (text === 'fiyat') {
                cols.price = idx;
            }
        });

        return cols;
    }

    // Extract { price, km, year } from a single listing row
    function extractRowCriteria(row, cols, rankingApi) {
        const values = { price: null, km: null, year: null };

        // 1. Price
        const priceEl = (cols.price >= 0 && row.cells && row.cells[cols.price])
            ? row.cells[cols.price]
            : row.querySelector('td.searchResultsPriceValue, .classified-price-container, [class*="PriceValue"]');
        if (priceEl) {
            values.price = rankingApi.parsePrice(priceEl.textContent);
        }

        // 2. Year & KM from header-detected columns if available
        if (cols.year >= 0 && row.cells && row.cells[cols.year]) {
            values.year = rankingApi.parseYear(row.cells[cols.year].textContent);
        }
        if (cols.km >= 0 && row.cells && row.cells[cols.km]) {
            values.km = rankingApi.parseKm(row.cells[cols.km].textContent);
        }

        // 3. Heuristic fallback on attribute cells when header columns weren't detected
        if (values.year === null || values.km === null) {
            const attrCells = row.querySelectorAll('td.searchResultsAttributeValue, td.searchResultsTagAttributeValue');
            attrCells.forEach(function(cell) {
                const text = cell.textContent.trim();
                if (!text) return;

                if (values.year === null && /^\d{4}$/.test(text)) {
                    const y = rankingApi.parseYear(text);
                    if (y !== null) {
                        values.year = y;
                        return;
                    }
                }

                if (values.km === null && (/^\d{1,3}(\.\d{3})+$/.test(text) || /^0$/.test(text) || /\bkm\b/i.test(text))) {
                    const k = rankingApi.parseKm(text);
                    if (k !== null) {
                        values.km = k;
                    }
                }
            });
        }

        return { values: values, priceEl: priceEl };
    }

    // Clear all MCDA badges and top-row highlights
    function clearRankingUI() {
        document.querySelectorAll('.sahibinden-mcda-badge').forEach(function(el) {
            el.remove();
        });
        document.querySelectorAll('.sahibinden-mcda-top1, .sahibinden-mcda-top2, .sahibinden-mcda-top3').forEach(function(el) {
            el.classList.remove('sahibinden-mcda-top1', 'sahibinden-mcda-top2', 'sahibinden-mcda-top3');
        });
    }

    // Rank visible listing rows using TOPSIS MCDA and render score badges
    function rankVisibleResults() {
        scoredCount = 0;
        clearRankingUI();

        const rankingApi = window.SahibindenRanking;
        if (!rankingEnabled || !rankingApi) {
            return;
        }

        const rows = document.querySelectorAll('tr.searchResultsItem, tbody.searchResultsRowClass tr');
        if (!rows || rows.length === 0) {
            return;
        }

        const cols = detectTableColumns();
        const items = [];

        rows.forEach(function(row, idx) {
            if (row.classList.contains('sahibinden-filter-hidden')) return;
            if (row.classList.contains('nativeAd') || row.classList.contains('searchResultsPromoSuper')) return;
            if (row.hidden || row.offsetParent === null) return;
            const style = window.getComputedStyle(row);
            if (style.display === 'none' || style.visibility === 'hidden') return;

            const extracted = extractRowCriteria(row, cols, rankingApi);
            const hasAny = extracted.values.price !== null || extracted.values.km !== null || extracted.values.year !== null;
            if (!hasAny) return;

            items.push({
                id: idx,
                row: row,
                priceEl: extracted.priceEl,
                values: extracted.values
            });
        });

        if (items.length < 2) {
            return;
        }

        const scores = rankingApi.computeTopsisScores(items, rankingWeights);
        if (scores.size === 0) {
            return;
        }

        scoredCount = scores.size;

        items.forEach(function(item) {
            const result = scores.get(item.id);
            if (!result) return;

            const badge = document.createElement('span');
            badge.className = 'sahibinden-mcda-badge';

            if (result.score >= 75) {
                badge.classList.add('sahibinden-mcda-high');
            } else if (result.score >= 50) {
                badge.classList.add('sahibinden-mcda-mid');
            } else {
                badge.classList.add('sahibinden-mcda-low');
            }

            if (result.rank === 1) {
                badge.textContent = `🥇 #1 • ${result.score}`;
                if (highlightTop3) item.row.classList.add('sahibinden-mcda-top1');
            } else if (result.rank === 2) {
                badge.textContent = `🥈 #2 • ${result.score}`;
                if (highlightTop3) item.row.classList.add('sahibinden-mcda-top2');
            } else if (result.rank === 3) {
                badge.textContent = `🥉 #3 • ${result.score}`;
                if (highlightTop3) item.row.classList.add('sahibinden-mcda-top3');
            } else {
                badge.textContent = `★ ${result.score}`;
            }

            const parts = [];
            if (result.breakdown.price !== undefined) parts.push(`Fiyat: ${result.breakdown.price}/100`);
            if (result.breakdown.km !== undefined) parts.push(`KM: ${result.breakdown.km}/100`);
            if (result.breakdown.year !== undefined) parts.push(`Yıl: ${result.breakdown.year}/100`);
            badge.title = `Sıra: #${result.rank} | Puan: ${result.score}/100\n${parts.join(' • ')}`;

            const targetCell = item.priceEl || item.row.querySelector('td.searchResultsTitleValue');
            if (targetCell) {
                targetCell.appendChild(badge);
            }
        });
    }

    // Create and update the filter badge showing hidden & scored counts
    function updateFilterBadge() {
        let badge = document.getElementById('sahibinden-filter-badge');
        
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'sahibinden-filter-badge';
            document.body.appendChild(badge);
        }

        const parts = [];
        if (!filterEnabled) {
            parts.push('⏸ Filtre devre dışı');
        } else if (hiddenCount > 0) {
            parts.push(`🚫 ${hiddenCount} gizlendi`);
        }

        if (rankingEnabled && scoredCount > 0) {
            parts.push(`⭐ ${scoredCount} puanlandı`);
        }

        if (parts.length > 0) {
            badge.textContent = parts.join(' • ');
            badge.style.display = 'block';
        } else {
            badge.style.display = 'none';
        }
    }

    // Observe DOM changes for dynamically loaded content
    function observeDOMChanges() {
        const observer = new MutationObserver(function(mutations) {
            if (isUpdatingDOM) return;

            let shouldFilter = false;
            
            mutations.forEach(function(mutation) {
                if (mutation.type === 'attributes') {
                    const target = mutation.target;
                    if (target && target.matches && target.matches('tr.searchResultsItem, tbody.searchResultsRowClass tr, .classified-list-item')) {
                        shouldFilter = true;
                    }
                    return;
                }

                mutation.addedNodes.forEach(function(node) {
                    if (node.nodeType !== 1) return;
                    if (node.id === 'sahibinden-filter-badge') return;
                    if (node.classList && node.classList.contains('sahibinden-mcda-badge')) return;
                    shouldFilter = true;
                });

                mutation.removedNodes.forEach(function(node) {
                    if (node.nodeType !== 1) return;
                    if (node.id === 'sahibinden-filter-badge') return;
                    if (node.classList && node.classList.contains('sahibinden-mcda-badge')) return;
                    if (node.matches && node.matches('tr.searchResultsItem, tbody.searchResultsRowClass tr, .classified-list-item')) {
                        shouldFilter = true;
                    }
                });
            });

            if (shouldFilter) {
                // Debounce filtering
                clearTimeout(window.sahibindenFilterTimeout);
                window.sahibindenFilterTimeout = setTimeout(filterResults, 120);
            }
        });

        const targetNode = document.querySelector('.searchResultsTable, #searchResultsTable, .searchResults, main, body');
        
        if (targetNode) {
            observer.observe(targetNode, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['style', 'class', 'hidden']
            });
        }
    }

    // Initialize
    function init() {
        loadSettings();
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
