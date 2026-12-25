// Sahibinden Location Filter - Content Script

(function() {
    'use strict';

    let excludedLocations = [];
    let excludedCategories = [];
    let hiddenCount = 0;
    let scoredCount = 0;
    let filterEnabled = true;
    let rankingEnabled = true;
    let highlightTop3 = true;
    let sortByScore = false;
    let currentPageMode = 'vehicle';
    let rankingWeights = Object.assign({}, window.SahibindenRanking ? window.SahibindenRanking.DEFAULT_WEIGHTS : { price: 40, km: 35, year: 25 });
    let realEstateWeights = Object.assign({}, window.SahibindenRanking ? window.SahibindenRanking.DEFAULT_REAL_ESTATE_WEIGHTS : { price: 40, area: 30, rooms: 20, listingDate: 10 });
    let isUpdatingDOM = false;

    function normalizeTr(str) {
        return String(str || '').trim().toLocaleLowerCase('tr-TR');
    }

    // Fold Turkish diacritics/I-İ so "Istanbul", "İstanbul", "ISTANBUL" all match
    function normalizeLocationText(str) {
        return String(str || '')
            .trim()
            .replace(/[İIıi]/g, 'i')
            .replace(/[Şş]/g, 's')
            .replace(/[Ğğ]/g, 'g')
            .replace(/[Üü]/g, 'u')
            .replace(/[Öö]/g, 'o')
            .replace(/[Çç]/g, 'c')
            .toLowerCase();
    }

    // Load settings from storage
    function loadSettings() {
        chrome.storage.sync.get(
            ['excludedLocations', 'excludedCategories', 'filterEnabled', 'rankingEnabled', 'rankingWeights', 'realEstateWeights', 'highlightTop3', 'sortByScore'],
            function(result) {
                excludedLocations = result.excludedLocations || [];
                excludedCategories = result.excludedCategories || [];
                filterEnabled = result.filterEnabled !== false; // Default to true
                rankingEnabled = result.rankingEnabled !== false; // Default to true
                highlightTop3 = result.highlightTop3 !== false; // Default to true
                sortByScore = result.sortByScore === true; // Default to false
                if (result.rankingWeights) {
                    rankingWeights = result.rankingWeights;
                }
                if (result.realEstateWeights) {
                    realEstateWeights = result.realEstateWeights;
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
            if (changes.excludedCategories) {
                excludedCategories = changes.excludedCategories.newValue || [];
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
            if (changes.realEstateWeights) {
                realEstateWeights = changes.realEstateWeights.newValue || realEstateWeights;
            }
            if (changes.highlightTop3 !== undefined) {
                highlightTop3 = changes.highlightTop3.newValue;
            }
            if (changes.sortByScore !== undefined) {
                sortByScore = changes.sortByScore.newValue;
            }
            filterResults();
        }
    });

    // Check if a category name is currently excluded
    function isCategoryExcluded(name) {
        const target = normalizeTr(name);
        if (!target) return false;
        return excludedCategories.some(function(item) {
            const existing = typeof item === 'string' ? item : item.name;
            return normalizeTr(existing) === target;
        });
    }

    // Toggle category in excludedCategories and persist to storage
    function toggleExcludedCategory(name, slug) {
        const target = normalizeTr(name);
        if (!target) return;

        const idx = excludedCategories.findIndex(function(item) {
            const existing = typeof item === 'string' ? item : item.name;
            return normalizeTr(existing) === target;
        });

        if (idx >= 0) {
            excludedCategories.splice(idx, 1);
        } else {
            excludedCategories.push({ name: name.trim(), slug: slug || '' });
        }

        chrome.storage.sync.set({ excludedCategories: excludedCategories });
        filterResults();
    }

    // Extract clean category display name from a sidebar <a> element
    function extractCategoryName(link) {
        const clone = link.cloneNode(true);
        clone.querySelectorAll('span, small, .count, .sahibinden-cat-exclude-btn').forEach(function(el) {
            el.remove();
        });
        let text = clone.textContent.replace(/\s+/g, ' ').trim();
        text = text.replace(/\(\s*[\d.,]+\s*\)$/, '').trim();
        return text;
    }

    // Extract URL slug from a sidebar <a> href (e.g. "/otomobil-renault" -> "otomobil-renault")
    function extractCategorySlug(link) {
        try {
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || href.startsWith('javascript:')) return '';
            const url = new URL(href, location.origin);
            return url.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
        } catch (e) {
            return '';
        }
    }

    // Inject/update '×' exclude buttons next to top-left subcategory list items
    function syncSidebarCategoryButtons() {
        const containers = document.querySelectorAll('#searchCategoryContainer, .search-category, .category-list');
        if (!containers || containers.length === 0) return;

        containers.forEach(function(container) {
            const items = container.querySelectorAll('li');
            items.forEach(function(li) {
                // Skip parent breadcrumb categories that contain nested sub-lists or are currently active
                if (li.querySelector('ul')) return;
                if (li.classList.contains('selected') || li.classList.contains('active') || li.classList.contains('cl0')) return;

                const link = li.querySelector(':scope > a[href], :scope > div > a[href]');
                if (!link) return;

                const name = extractCategoryName(link);
                if (!name) return;

                const slug = extractCategorySlug(link);
                const excluded = isCategoryExcluded(name);

                li.classList.add('sahibinden-cat-item');
                if (excluded) {
                    li.classList.add('sahibinden-cat-excluded');
                } else {
                    li.classList.remove('sahibinden-cat-excluded');
                }

                let btn = li.querySelector(':scope > .sahibinden-cat-exclude-btn');
                if (!btn) {
                    btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'sahibinden-cat-exclude-btn';
                    btn.addEventListener('click', function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleExcludedCategory(name, slug);
                    });
                    li.appendChild(btn);
                }

                if (excluded) {
                    btn.textContent = '↩';
                    btn.title = `"${name}" kategorisini tekrar göster`;
                    btn.classList.add('is-excluded');
                } else {
                    btn.textContent = '×';
                    btn.title = `"${name}" kategorisini sonuçlardan hariç tut`;
                    btn.classList.remove('is-excluded');
                }
            });
        });
    }

    // Check if a listing row matches any excluded category
    function rowMatchesExcludedCategory(row) {
        if (!filterEnabled || excludedCategories.length === 0) return false;

        // 1. Check tag attribute cells (Marka, Seri, Model, etc. on Sahibinden)
        const tagCells = row.querySelectorAll('td.searchResultsTagAttributeValue');
        const tagTexts = [];
        tagCells.forEach(function(cell) {
            const t = normalizeTr(cell.textContent);
            if (t) tagTexts.push(t);
        });

        // 2. Get listing detail URL path (e.g. "/ilan/vasita-otomobil-renault-clio-...")
        const titleLink = row.querySelector('a.classifiedTitle, a[href*="/ilan/"]');
        const listingPath = titleLink ? (titleLink.getAttribute('href') || '').toLowerCase() : '';

        return excludedCategories.some(function(item) {
            const catName = normalizeTr(typeof item === 'string' ? item : item.name);
            const catSlug = (typeof item === 'string' ? '' : (item.slug || '')).toLowerCase();

            if (catName && tagTexts.some(function(t) { return t === catName; })) {
                return true;
            }

            if (catSlug && listingPath) {
                if (listingPath.includes('/' + catSlug + '-') || listingPath.includes('-' + catSlug + '-')) {
                    return true;
                }
            }

            return false;
        });
    }

    // Filter results based on excluded locations and excluded categories
    function filterResults() {
        hiddenCount = 0;

        const cols = detectTableColumns();

        // Find all listing rows in the search results
        const rows = document.querySelectorAll('tr.searchResultsItem, tbody.searchResultsRowClass tr');
        
        rows.forEach(function(row) {
            let hideByLocation = false;
            // Prioritize exact location cell first (never combine with td:nth-child in one querySelector)
            const locationCell = row.querySelector('td.searchResultsLocationValue')
                || (cols.location >= 0 && row.cells && row.cells[cols.location] ? row.cells[cols.location] : null)
                || row.querySelector('[class*="LocationValue"], [class*="location"]');
            
            if (locationCell && filterEnabled && excludedLocations.length > 0) {
                const locationText = normalizeLocationText(locationCell.textContent);
                hideByLocation = excludedLocations.some(function(excluded) {
                    const target = normalizeLocationText(excluded);
                    return target && locationText.includes(target);
                });
            }

            const hideByCategory = rowMatchesExcludedCategory(row);
            const shouldHide = hideByLocation || hideByCategory;

            if (shouldHide) {
                row.classList.add('sahibinden-filter-hidden');
                hiddenCount++;
            } else {
                row.classList.remove('sahibinden-filter-hidden');
            }
        });

        // Also filter the new card-style listings
        const cardItems = document.querySelectorAll('.classified-list-item');
        
        cardItems.forEach(function(card) {
            let hideByLocation = false;
            const locationElement = card.querySelector('.searchResultsLocationValue')
                || card.querySelector('.classifiedLocation')
                || card.querySelector('[class*="location"]');
            
            if (locationElement && filterEnabled && excludedLocations.length > 0) {
                const locationText = normalizeLocationText(locationElement.textContent);
                hideByLocation = excludedLocations.some(function(excluded) {
                    const target = normalizeLocationText(excluded);
                    return target && locationText.includes(target);
                });
            }

            const hideByCategory = rowMatchesExcludedCategory(card);
            const shouldHide = hideByLocation || hideByCategory;

            if (shouldHide) {
                card.classList.add('sahibinden-filter-hidden');
                hiddenCount++;
            } else {
                card.classList.remove('sahibinden-filter-hidden');
            }
        });

        isUpdatingDOM = true;
        try {
            syncSidebarCategoryButtons();
            rankVisibleResults();
            updateFilterBadge();
        } finally {
            setTimeout(function() {
                isUpdatingDOM = false;
            }, 0);
        }
    }

    // Detect column indices from table header (both Vasıta and Emlak columns)
    function detectTableColumns() {
        const cols = { year: -1, km: -1, price: -1, area: -1, rooms: -1, listingDate: -1, location: -1 };
        const headerCells = document.querySelectorAll('#searchResultsTable thead td, #searchResultsTable thead th, .searchResultsTable thead td, .searchResultsTable thead th, tr.searchResultsHeader td, tr.searchResultsHeader th');

        headerCells.forEach(function(cell, idx) {
            const text = cell.textContent.replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
            if (text === 'yıl' || text === 'model yılı') {
                cols.year = idx;
            } else if (text === 'km' || text === 'kilometre') {
                cols.km = idx;
            } else if (text === 'fiyat') {
                cols.price = idx;
            } else if (text.includes('m²') || text.includes('m2') || text.includes('brüt')) {
                if (cols.area === -1) cols.area = idx;
            } else if (text.includes('oda')) {
                cols.rooms = idx;
            } else if (text.includes('ilan tarihi') || text === 'tarih') {
                cols.listingDate = idx;
            } else if (text.includes('il / ilçe') || text.includes('il/ilçe') || text === 'konum' || text === 'il') {
                cols.location = idx;
            }
        });

        return cols;
    }

    // Detect whether the current page is Real Estate (Emlak) or Vehicle (Vasıta)
    function detectPageMode(cols) {
        if (cols.area >= 0 || cols.rooms >= 0) {
            return 'realEstate';
        }
        if (cols.km >= 0 || cols.year >= 0) {
            return 'vehicle';
        }

        const path = location.pathname.toLowerCase();
        if (/^\/(emlak|konut|satilik|kiralik|gunluk-kiralik|devren|isyeri|arsa|bina|turistik-tesis|daire|villa|rezidans|mustakil-ev)(\/|-|$)/.test(path)) {
            return 'realEstate';
        }
        return 'vehicle';
    }

    // Extract criteria values from a single listing row based on detected page mode
    function extractRowCriteria(row, cols, rankingApi, mode) {
        // 1. Price (common to all modes)
        const priceEl = (cols.price >= 0 && row.cells && row.cells[cols.price])
            ? row.cells[cols.price]
            : row.querySelector('td.searchResultsPriceValue, .classified-price-container, [class*="PriceValue"]');
        const price = priceEl ? rankingApi.parsePrice(priceEl.textContent) : null;

        if (mode === 'realEstate') {
            const values = { price: price, area: null, rooms: null, listingDate: null };

            if (cols.area >= 0 && row.cells && row.cells[cols.area]) {
                values.area = rankingApi.parseArea(row.cells[cols.area].textContent);
            }
            if (cols.rooms >= 0 && row.cells && row.cells[cols.rooms]) {
                values.rooms = rankingApi.parseRooms(row.cells[cols.rooms].textContent);
            }

            const dateEl = (cols.listingDate >= 0 && row.cells && row.cells[cols.listingDate])
                ? row.cells[cols.listingDate]
                : row.querySelector('td.searchResultsDateValue');
            if (dateEl) {
                values.listingDate = rankingApi.parseTurkishDate(dateEl.textContent);
            }

            // Heuristic fallback on attribute cells if header columns weren't matched
            if (values.area === null || values.rooms === null) {
                const attrCells = row.querySelectorAll('td.searchResultsAttributeValue');
                attrCells.forEach(function(cell) {
                    const text = cell.textContent.trim();
                    if (!text) return;

                    if (values.rooms === null && (/\d+\s*\+\s*\d+/.test(text) || /stüdyo|studyo/i.test(text))) {
                        const r = rankingApi.parseRooms(text);
                        if (r !== null) {
                            values.rooms = r;
                            return;
                        }
                    }

                    if (values.area === null && /^\d{1,3}(\.\d{3})*$/.test(text)) {
                        const a = rankingApi.parseArea(text);
                        if (a !== null) {
                            values.area = a;
                        }
                    }
                });
            }

            return { values: values, priceEl: priceEl };
        }

        // Default: Vehicle mode
        const values = { price: price, km: null, year: null };

        if (cols.year >= 0 && row.cells && row.cells[cols.year]) {
            values.year = rankingApi.parseYear(row.cells[cols.year].textContent);
        }
        if (cols.km >= 0 && row.cells && row.cells[cols.km]) {
            values.km = rankingApi.parseKm(row.cells[cols.km].textContent);
        }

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

    // Check if a listing row is hidden by our filter or ignored/collapsed by Sahibinden
    function isRowIgnoredOrHidden(row) {
        if (row.classList.contains('sahibinden-filter-hidden')) return true;
        if (row.classList.contains('nativeAd') || row.classList.contains('searchResultsPromoSuper')) return true;
        if (row.hidden || row.offsetParent === null) return true;

        const style = window.getComputedStyle(row);
        if (style.display === 'none' || style.visibility === 'hidden') return true;

        // Sahibinden ignored row class (e.g. "ignored", "searchResultsIgnored")
        if (typeof row.className === 'string' && /\b\S*ignored\S*\b/i.test(row.className)) {
            return true;
        }

        // Sahibinden's built-in "Bu ilanla ilgilenmiyorum, gizle" (.ignore-me) state
        const markIgnoredBtn = row.querySelector('.mark-as-ignored');
        if (markIgnoredBtn && markIgnoredBtn.classList.contains('disable')) {
            return true;
        }

        const markNotIgnoredBtn = row.querySelector('.mark-as-not-ignored');
        if (markNotIgnoredBtn && !markNotIgnoredBtn.classList.contains('disable')) {
            const btnStyle = window.getComputedStyle(markNotIgnoredBtn);
            if (btnStyle.display !== 'none' && btnStyle.visibility !== 'hidden' && markNotIgnoredBtn.offsetParent !== null) {
                return true;
            }
        }

        // Collapsed row where the price cell itself is hidden
        const priceCell = row.querySelector('td.searchResultsPriceValue');
        if (priceCell && (priceCell.offsetParent === null || window.getComputedStyle(priceCell).display === 'none')) {
            return true;
        }

        return false;
    }

    // Reorder tbody rows by TOPSIS rank, or restore original Sahibinden order
    function applyRowOrder(items, scores) {
        const tbody = document.querySelector('tbody.searchResultsRowClass') ||
            (items && items.length > 0 && items[0].row ? items[0].row.parentElement : null);
        if (!tbody) return;

        const children = Array.from(tbody.children);
        if (children.length < 2) return;

        // Stamp original index once per row so original order can always be restored
        children.forEach(function(el, i) {
            if (el.dataset && el.dataset.sahibindenOrigIdx === undefined) {
                el.dataset.sahibindenOrigIdx = String(i);
            }
        });

        let desired;
        if (rankingEnabled && sortByScore && scores && scores.size > 0) {
            const rowToRank = new Map();
            items.forEach(function(item) {
                const res = scores.get(item.id);
                if (res) {
                    rowToRank.set(item.row, res.rank);
                }
            });

            desired = children.slice().sort(function(a, b) {
                const rankA = rowToRank.has(a) ? rowToRank.get(a) : Infinity;
                const rankB = rowToRank.has(b) ? rowToRank.get(b) : Infinity;
                if (rankA !== rankB) return rankA - rankB;
                return (Number(a.dataset.sahibindenOrigIdx) || 0) - (Number(b.dataset.sahibindenOrigIdx) || 0);
            });
        } else {
            desired = children.slice().sort(function(a, b) {
                return (Number(a.dataset.sahibindenOrigIdx) || 0) - (Number(b.dataset.sahibindenOrigIdx) || 0);
            });
        }

        // Only mutate DOM if the order actually changed
        let changed = false;
        for (let i = 0; i < desired.length; i++) {
            if (desired[i] !== children[i]) {
                changed = true;
                break;
            }
        }
        if (!changed) return;

        const frag = document.createDocumentFragment();
        desired.forEach(function(el) {
            frag.appendChild(el);
        });
        tbody.appendChild(frag);
    }

    // Rank visible listing rows using TOPSIS MCDA and render score badges
    function rankVisibleResults() {
        scoredCount = 0;
        clearRankingUI();

        const rankingApi = window.SahibindenRanking;
        if (!rankingEnabled || !rankingApi) {
            applyRowOrder([], null);
            return;
        }

        const rows = document.querySelectorAll('tr.searchResultsItem, tbody.searchResultsRowClass tr');
        if (!rows || rows.length === 0) {
            return;
        }

        const cols = detectTableColumns();
        currentPageMode = detectPageMode(cols);
        const profile = (rankingApi.PROFILES && rankingApi.PROFILES[currentPageMode])
            ? rankingApi.PROFILES[currentPageMode]
            : { criteria: rankingApi.CRITERIA_META };
        const activeWeights = currentPageMode === 'realEstate' ? realEstateWeights : rankingWeights;
        const items = [];

        rows.forEach(function(row, idx) {
            if (isRowIgnoredOrHidden(row)) return;

            const extracted = extractRowCriteria(row, cols, rankingApi, currentPageMode);
            const hasAny = Object.keys(extracted.values).some(function(k) {
                return extracted.values[k] !== null;
            });
            if (!hasAny) return;

            items.push({
                id: idx,
                row: row,
                priceEl: extracted.priceEl,
                values: extracted.values
            });
        });

        if (items.length < 2) {
            applyRowOrder(items, null);
            return;
        }

        const scores = rankingApi.computeTopsisScores(items, activeWeights, profile.criteria);
        if (scores.size === 0) {
            applyRowOrder(items, null);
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
            Object.keys(profile.criteria).forEach(function(key) {
                if (result.breakdown[key] !== undefined) {
                    parts.push(`${profile.criteria[key].label}: ${result.breakdown[key]}/100`);
                }
            });
            const modeLabel = currentPageMode === 'realEstate' ? 'Emlak' : 'Vasıta';
            badge.title = `${modeLabel} | Sıra: #${result.rank} | Puan: ${result.score}/100\n${parts.join(' • ')}`;

            const targetCell = item.priceEl || item.row.querySelector('td.searchResultsTitleValue');
            if (targetCell) {
                targetCell.appendChild(badge);
            }
        });

        applyRowOrder(items, scores);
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
            const modeIcon = currentPageMode === 'realEstate' ? '🏠' : '🚗';
            parts.push(`${modeIcon} ⭐ ${scoredCount} puanlandı`);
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
                    if (target && target.matches && target.matches('tr.searchResultsItem, tbody.searchResultsRowClass tr, .classified-list-item, .ignore-me, .mark-as-ignored, .mark-as-not-ignored, td.searchResultsPriceValue')) {
                        shouldFilter = true;
                    }
                    return;
                }

                mutation.addedNodes.forEach(function(node) {
                    if (node.nodeType !== 1) return;
                    if (node.id === 'sahibinden-filter-badge') return;
                    if (node.classList && (node.classList.contains('sahibinden-mcda-badge') || node.classList.contains('sahibinden-cat-exclude-btn'))) return;
                    shouldFilter = true;
                });

                mutation.removedNodes.forEach(function(node) {
                    if (node.nodeType !== 1) return;
                    if (node.id === 'sahibinden-filter-badge') return;
                    if (node.classList && (node.classList.contains('sahibinden-mcda-badge') || node.classList.contains('sahibinden-cat-exclude-btn'))) return;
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

        const categoryContainer = document.querySelector('#searchCategoryContainer, .search-category');
        if (categoryContainer && (!targetNode || !targetNode.contains(categoryContainer))) {
            observer.observe(categoryContainer, {
                childList: true,
                subtree: true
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

        // Re-rank after clicking Sahibinden's built-in "İlgilenmiyorum / Göster" buttons
        document.addEventListener('click', function(e) {
            if (e.target && e.target.closest && e.target.closest('.mark-as-ignored, .mark-as-not-ignored, .ignore-me')) {
                setTimeout(filterResults, 200);
                setTimeout(filterResults, 600);
            }
        }, true);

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
