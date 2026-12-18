// Sahibinden Multi-Criteria Decision Analysis (MCDA) Ranking Engine
// Uses Min-Max Normalized TOPSIS to score listings in [0, 100].

(function (root) {
    'use strict';

    const DEFAULT_WEIGHTS = {
        price: 40,
        km: 35,
        year: 25
    };

    const DEFAULT_REAL_ESTATE_WEIGHTS = {
        price: 40,
        area: 30,
        rooms: 20,
        listingDate: 10
    };

    const CRITERIA_META = {
        price: { label: 'Fiyat', direction: 'min' },
        km: { label: 'KM', direction: 'min' },
        year: { label: 'Yıl', direction: 'max' }
    };

    const REAL_ESTATE_CRITERIA_META = {
        price: { label: 'Fiyat', direction: 'min' },
        area: { label: 'm²', direction: 'max' },
        rooms: { label: 'Oda', direction: 'max' },
        listingDate: { label: 'Tarih', direction: 'max' }
    };

    const PROFILES = {
        vehicle: {
            criteria: CRITERIA_META,
            defaultWeights: DEFAULT_WEIGHTS
        },
        realEstate: {
            criteria: REAL_ESTATE_CRITERIA_META,
            defaultWeights: DEFAULT_REAL_ESTATE_WEIGHTS
        }
    };

    const TURKISH_MONTHS = {
        'ocak': 0,
        'şubat': 1, 'subat': 1,
        'mart': 2,
        'nisan': 3,
        'mayıs': 4, 'mayis': 4,
        'haziran': 5,
        'temmuz': 6,
        'ağustos': 7, 'agustos': 7,
        'eylül': 8, 'eylul': 8,
        'ekim': 9,
        'kasım': 10, 'kasim': 10,
        'aralık': 11, 'aralik': 11
    };

    /**
     * Parse Turkish-formatted integer/decimal text (e.g. "1.250.000 TL" -> 1250000).
     * Returns null if no valid number is found.
     */
    function parseTurkishNumber(text) {
        if (text === null || text === undefined) return null;
        const cleaned = String(text).trim();
        if (!cleaned) return null;

        // Match digits with optional dot thousand separators and comma decimals
        const match = cleaned.match(/\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?/);
        if (!match) return null;

        const normalized = match[0].replace(/\./g, '').replace(',', '.');
        const value = Number(normalized);
        return Number.isFinite(value) ? value : null;
    }

    /**
     * Parse listing price in TL. Foreign currencies (EUR/USD/GBP) return null
     * so they don't skew TL comparisons.
     */
    function parsePrice(text) {
        if (!text) return null;
        const upper = String(text).toUpperCase();
        if (/\b(EUR|USD|GBP|CHF)\b|[€$£]/.test(upper)) {
            return null;
        }
        const value = parseTurkishNumber(text);
        if (value === null || value <= 0) return null;
        return value;
    }

    /**
     * Parse model year (e.g. "2021" -> 2021). Valid range: 1950 .. currentYear + 1.
     */
    function parseYear(text) {
        if (!text) return null;
        const trimmed = String(text).trim();
        const match = trimmed.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
        if (!match) return null;
        const year = Number(match[1]);
        const maxYear = new Date().getFullYear() + 1;
        return year >= 1950 && year <= maxYear ? year : null;
    }

    /**
     * Parse mileage in km (e.g. "145.000" -> 145000, "0" -> 0).
     */
    function parseKm(text) {
        if (text === null || text === undefined) return null;
        const trimmed = String(text).trim();
        if (!trimmed) return null;
        const value = parseTurkishNumber(trimmed);
        if (value === null || value < 0 || value > 5000000) return null;
        return value;
    }

    /**
     * Parse real estate area in m² (e.g. "125", "1.200", "95 m²" -> 125, 1200, 95).
     */
    function parseArea(text) {
        if (text === null || text === undefined) return null;
        const trimmed = String(text).trim();
        if (!trimmed) return null;
        const value = parseTurkishNumber(trimmed);
        if (value === null || value <= 0 || value > 10000000) return null;
        return value;
    }

    /**
     * Parse Turkish room count (e.g. "3+1" -> 4, "3.5+1" -> 4.5, "Stüdyo (1+0)" -> 1, "10 ve üzeri" -> 10).
     */
    function parseRooms(text) {
        if (!text) return null;
        const lower = String(text).trim().toLocaleLowerCase('tr-TR');
        if (!lower || lower === '-') return null;

        // Match "X+Y" pattern (e.g. "3+1", "3.5+1", "3,5+1", "1+0")
        const plusMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*\+\s*(\d+(?:[.,]\d+)?)/);
        if (plusMatch) {
            const a = Number(plusMatch[1].replace(',', '.'));
            const b = Number(plusMatch[2].replace(',', '.'));
            if (Number.isFinite(a) && Number.isFinite(b)) {
                return a + b;
            }
        }

        if (lower.includes('stüdyo') || lower.includes('studyo')) {
            return 1;
        }

        if (lower.includes('üzeri') || lower.includes('uzeri') || /\d+\s*\+$/.test(lower)) {
            const num = parseTurkishNumber(lower);
            return num !== null && num > 0 ? num : null;
        }

        const plain = lower.match(/^(\d+(?:[.,]\d+)?)$/);
        if (plain) {
            const val = Number(plain[1].replace(',', '.'));
            return Number.isFinite(val) && val > 0 ? val : null;
        }

        return null;
    }

    /**
     * Parse Sahibinden Turkish listing date into UTC epoch day number (higher = newer).
     * Handles "18 Aralık 2026", "05 Şubat\n2026", "Bugün", "Dün".
     */
    function parseTurkishDate(text) {
        if (!text) return null;
        const cleaned = String(text).replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
        if (!cleaned) return null;

        const now = new Date();
        const todayDay = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);

        if (cleaned.includes('bugün') || cleaned.includes('bugun')) {
            return todayDay;
        }
        if (cleaned.includes('dün') || cleaned.includes('dun')) {
            return todayDay - 1;
        }

        const match = cleaned.match(/(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})/);
        if (!match) return null;

        const day = Number(match[1]);
        const month = TURKISH_MONTHS[match[2]];
        const year = Number(match[3]);

        if (month === undefined || !Number.isFinite(day) || !Number.isFinite(year)) {
            return null;
        }

        return Math.floor(Date.UTC(year, month, day) / 86400000);
    }

    /**
     * Normalize non-negative weights so they sum to 1.
     */
    function normalizeWeights(weights, activeKeys) {
        const result = {};
        let total = 0;

        activeKeys.forEach(function (key) {
            const w = Number(weights && weights[key]);
            const safeW = Number.isFinite(w) && w > 0 ? w : 0;
            result[key] = safeW;
            total += safeW;
        });

        if (total <= 0) {
            const equalWeight = 1 / activeKeys.length;
            activeKeys.forEach(function (key) {
                result[key] = equalWeight;
            });
            return result;
        }

        activeKeys.forEach(function (key) {
            result[key] = result[key] / total;
        });

        return result;
    }

    /**
     * Compute Min-Max Normalized TOPSIS scores for a list of items.
     *
     * @param {Array<{id: any, values: Object}>} items
     * @param {Object} weights - e.g. { price: 40, km: 35, year: 25 }
     * @param {Object} [criteriaMeta] - optional criteria definitions; defaults to vehicle CRITERIA_META
     * @returns {Map<any, {score: number, rank: number, breakdown: Object}>}
     */
    function computeTopsisScores(items, weights, criteriaMeta) {
        const results = new Map();
        if (!Array.isArray(items) || items.length === 0) {
            return results;
        }

        const meta = criteriaMeta || CRITERIA_META;
        const candidateKeys = Object.keys(meta);

        // Determine which criteria have at least 2 valid values and non-zero weight
        const activeKeys = candidateKeys.filter(function (key) {
            const w = Number(weights && weights[key]);
            if (!Number.isFinite(w) || w <= 0) return false;
            let validCount = 0;
            for (let i = 0; i < items.length; i++) {
                const v = items[i].values && items[i].values[key];
                if (typeof v === 'number' && Number.isFinite(v)) {
                    validCount++;
                    if (validCount >= 2) return true;
                }
            }
            return false;
        });

        if (activeKeys.length === 0) {
            return results;
        }

        // Filter items that have valid numeric values for all active criteria
        const validItems = items.filter(function (item) {
            return activeKeys.every(function (key) {
                const v = item.values && item.values[key];
                return typeof v === 'number' && Number.isFinite(v);
            });
        });

        if (validItems.length === 0) {
            return results;
        }

        // Compute min and max for each active criterion
        const bounds = {};
        activeKeys.forEach(function (key) {
            let min = Infinity;
            let max = -Infinity;
            validItems.forEach(function (item) {
                const v = item.values[key];
                if (v < min) min = v;
                if (v > max) max = v;
            });
            bounds[key] = { min: min, max: max, span: max - min };
        });

        // Keep only criteria that actually vary across validItems
        const varyingKeys = activeKeys.filter(function (key) {
            return bounds[key].span > 0;
        });

        if (varyingKeys.length === 0) {
            validItems.forEach(function (item) {
                const breakdown = {};
                activeKeys.forEach(function (key) {
                    breakdown[key] = 50;
                });
                results.set(item.id, { score: 50, rank: 1, breakdown: breakdown });
            });
            return results;
        }

        const normWeights = normalizeWeights(weights, varyingKeys);

        const scored = validItems.map(function (item) {
            let distBestSq = 0;
            let distWorstSq = 0;
            const breakdown = {};

            varyingKeys.forEach(function (key) {
                const raw = item.values[key];
                const b = bounds[key];
                const direction = meta[key].direction;

                const z = direction === 'min'
                    ? (b.max - raw) / b.span
                    : (raw - b.min) / b.span;

                const w = normWeights[key];
                const v = w * z;

                distBestSq += (w - v) * (w - v);
                distWorstSq += v * v;

                breakdown[key] = Math.round(z * 100);
            });

            activeKeys.forEach(function (key) {
                if (breakdown[key] === undefined) {
                    breakdown[key] = 100;
                }
            });

            const distBest = Math.sqrt(distBestSq);
            const distWorst = Math.sqrt(distWorstSq);
            const denom = distBest + distWorst;
            const closeness = denom > 0 ? distWorst / denom : 0.5;
            const score = Math.round(closeness * 100);

            return {
                id: item.id,
                score: score,
                rawCloseness: closeness,
                breakdown: breakdown
            };
        });

        const ranked = scored.slice().sort(function (a, b) {
            return b.rawCloseness - a.rawCloseness;
        });

        ranked.forEach(function (entry, idx) {
            results.set(entry.id, {
                score: entry.score,
                rank: idx + 1,
                breakdown: entry.breakdown
            });
        });

        return results;
    }

    const api = {
        DEFAULT_WEIGHTS: DEFAULT_WEIGHTS,
        DEFAULT_REAL_ESTATE_WEIGHTS: DEFAULT_REAL_ESTATE_WEIGHTS,
        CRITERIA_META: CRITERIA_META,
        REAL_ESTATE_CRITERIA_META: REAL_ESTATE_CRITERIA_META,
        PROFILES: PROFILES,
        parseTurkishNumber: parseTurkishNumber,
        parsePrice: parsePrice,
        parseYear: parseYear,
        parseKm: parseKm,
        parseArea: parseArea,
        parseRooms: parseRooms,
        parseTurkishDate: parseTurkishDate,
        normalizeWeights: normalizeWeights,
        computeTopsisScores: computeTopsisScores
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.SahibindenRanking = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
