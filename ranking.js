// Sahibinden Multi-Criteria Decision Analysis (MCDA) Ranking Engine
// Uses Min-Max Normalized TOPSIS to score listings in [0, 100].

(function (root) {
    'use strict';

    const DEFAULT_WEIGHTS = {
        price: 40,
        km: 35,
        year: 25
    };

    const CRITERIA_META = {
        price: { label: 'Fiyat', direction: 'min' },
        km: { label: 'KM', direction: 'min' },
        year: { label: 'Yıl', direction: 'max' }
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
        // Year on sahibinden is a plain 4-digit number without thousand separators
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
     * @param {Array<{id: any, values: {price?: number|null, km?: number|null, year?: number|null}}>} items
     * @param {Object} weights - e.g. { price: 40, km: 35, year: 25 }
     * @returns {Map<any, {score: number, rank: number, breakdown: Object}>}
     */
    function computeTopsisScores(items, weights) {
        const results = new Map();
        if (!Array.isArray(items) || items.length === 0) {
            return results;
        }

        const candidateKeys = Object.keys(CRITERIA_META);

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
            // All items are identical on all active criteria -> neutral 50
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

        // Compute Min-Max normalized utility z_ij in [0, 1] (1 = best, 0 = worst)
        // and TOPSIS distances D+ (to ideal best) and D- (to ideal worst)
        const scored = validItems.map(function (item) {
            let distBestSq = 0;
            let distWorstSq = 0;
            const breakdown = {};

            varyingKeys.forEach(function (key) {
                const raw = item.values[key];
                const b = bounds[key];
                const direction = CRITERIA_META[key].direction;

                const z = direction === 'min'
                    ? (b.max - raw) / b.span
                    : (raw - b.min) / b.span;

                const w = normWeights[key];
                const v = w * z;

                // Ideal best is w * 1 = w; ideal worst is w * 0 = 0
                distBestSq += (w - v) * (w - v);
                distWorstSq += v * v;

                breakdown[key] = Math.round(z * 100);
            });

            // Include non-varying active criteria in breakdown as 100 (tied for best)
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

        // Sort descending by rawCloseness to assign ranks (1 = best)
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
        CRITERIA_META: CRITERIA_META,
        parseTurkishNumber: parseTurkishNumber,
        parsePrice: parsePrice,
        parseYear: parseYear,
        parseKm: parseKm,
        normalizeWeights: normalizeWeights,
        computeTopsisScores: computeTopsisScores
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.SahibindenRanking = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
