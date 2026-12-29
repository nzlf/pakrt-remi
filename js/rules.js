/* =========================================================
   ATURAN PERMAINAN MURNI (TANPA DOM / SIAP UNTUK SERVER)
========================================================= */
import { SUITS, SUIT_MAP, RANK_LABELS } from './constants.js';

export function isJoker(card, jokerRank) {
    return jokerRank !== null && card.rank === jokerRank;
}

export function getCardPoint(card, jokerRank) {
    if (isJoker(card, jokerRank)) return 250;
    if (card.rank === 1) return 15;
    if (card.rank >= 11) return 10;
    return 5; // 2 sampai 10
}

export function getClosingPenalty(closingCard, jokerRank) {
    if (isJoker(closingCard, jokerRank)) return 250;
    if (closingCard.rank === 1) return 150;
    if (closingCard.rank >= 11) return 100;
    return 50; // 2 sampai 10
}

/* Menghitung poin sebuah kombinasi Seri/Kembar (Joker mengikuti nilai kartu yang digantikan) */
export function getMeldPoints(cards, jokerRank) {
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    if (nonJokers.length === 0) {
        return cards.reduce((s, c) => s + getCardPoint(c, jokerRank), 0);
    }
    const refPoint = getCardPoint(nonJokers[0], jokerRank);
    return cards.reduce((sum, c) => sum + (isJoker(c, jokerRank) ? refPoint : getCardPoint(c, jokerRank)), 0);
}

/* Mengevaluasi kondisi MURNI: tepat 7 kartu yang membentuk 1 grup kembar 3 + 1 grup kembar 4.
   Joker bersifat fleksibel sesuai kebutuhan grup; mengembalikan null jika tidak valid. */
export function evaluateMurniHand(cards, jokerRank) {
    if (!cards || cards.length !== 7) return null;
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    const jokerCount = cards.length - nonJokers.length;
    const groups = {};
    nonJokers.forEach(c => {
        if (!groups[c.rank]) groups[c.rank] = [];
        groups[c.rank].push(c);
    });
    const ranks = Object.keys(groups);
    if (ranks.length === 0 || ranks.length > 2) return null;

    if (ranks.length === 1) {
        const r = Number(ranks[0]);
        const c = groups[r].length;
        if (c === 3 && jokerCount === 4) {
            return { valid: true, points: 3 * getCardPoint(groups[r][0], jokerRank) + 4 * 250 };
        }
        if (c === 4 && jokerCount === 3) {
            return { valid: true, points: 4 * getCardPoint(groups[r][0], jokerRank) + 3 * 250 };
        }
        return null;
    }

    // ranks.length === 2: coba kedua partisi (3,4) dan (4,3)
    const r1 = ranks[0];
    const r2 = ranks[1];
    const c1 = groups[r1].length;
    const c2 = groups[r2].length;
    const p1 = getCardPoint(groups[r1][0], jokerRank);
    const p2 = getCardPoint(groups[r2][0], jokerRank);

    let bestPoints = null;
    if (c1 <= 3 && c2 <= 4 && (3 - c1) + (4 - c2) === jokerCount) {
        const pts = 3 * p1 + 4 * p2;
        if (bestPoints === null || pts > bestPoints) bestPoints = pts;
    }
    if (c1 <= 4 && c2 <= 3 && (4 - c1) + (3 - c2) === jokerCount) {
        const pts = 4 * p1 + 3 * p2;
        if (bestPoints === null || pts > bestPoints) bestPoints = pts;
    }
    return bestPoints !== null ? { valid: true, points: bestPoints } : null;
}

export function getMurniHandPoints(cards, jokerRank) {
    const evalRes = evaluateMurniHand(cards, jokerRank);
    return evalRes ? evalRes.points : 0;
}

export function isMurniHand(cards, jokerRank) {
    return evaluateMurniHand(cards, jokerRank) !== null;
}

export function calcDeadwood(cards, jokerRank) {
    return cards.reduce((sum, c) => sum + getCardPoint(c, jokerRank), 0);
}

/* =========================================================
   VALIDASI KOMBINASI: SERI (RUN) & KEMBAR (SET)
========================================================= */
export function isValidKembar(cards, jokerRank) {
    if (cards.length < 3) return false;
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    if (nonJokers.length === 0) return true;
    const targetRank = nonJokers[0].rank;
    return nonJokers.every(c => c.rank === targetRank);
}

function checkNumberRun(nonJokers, jokerCount) {
    const ranks = nonJokers.map(c => c.rank).sort((a, b) => a - b);
    for (let i = 1; i < ranks.length; i++) {
        if (ranks[i] === ranks[i - 1]) return false;
    }
    let gaps = 0;
    for (let i = 1; i < ranks.length; i++) {
        gaps += (ranks[i] - ranks[i - 1] - 1);
    }
    return gaps <= jokerCount;
}

export function isValidSeri(cards, jokerRank) {
    if (cards.length < 3) return false;
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    const jokerCount = cards.length - nonJokers.length;
    if (nonJokers.length === 0) return true;

    const suit = nonJokers[0].suit;
    if (!nonJokers.every(c => c.suit === suit)) return false;

    if (nonJokers.some(c => c.rank === 1)) return false;

    const hasFace = nonJokers.some(c => c.rank >= 11);
    const hasNumber = nonJokers.some(c => c.rank >= 2 && c.rank <= 10);

    if (hasFace && hasNumber) return false;

    if (hasFace) {
        if (cards.length !== 3) return false;
        const faceRanks = nonJokers.map(c => c.rank);
        if (new Set(faceRanks).size !== faceRanks.length) return false;
        return true;
    }

    return checkNumberRun(nonJokers, jokerCount);
}

export function getMeldType(cards, jokerRank) {
    if (isValidSeri(cards, jokerRank)) return 'seri';
    if (isValidKembar(cards, jokerRank)) return isAceKembar(cards, jokerRank) ? 'seri' : 'kembar';
    return null;
}

export function isAceKembar(cards, jokerRank) {
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    if (nonJokers.length === 0) return false;
    return nonJokers.every(c => c.rank === 1);
}

export function orderSeriCards(cards, jokerRank) {
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    const jokers = cards.filter(c => isJoker(c, jokerRank));
    if (nonJokers.length === 0) return [...cards];

    const sorted = [...nonJokers].sort((a, b) => a.rank - b.rank);
    const res = [sorted[0]];
    let jIdx = 0;
    for (let i = 1; i < sorted.length; i++) {
        let gap = sorted[i].rank - sorted[i - 1].rank - 1;
        while (gap > 0 && jIdx < jokers.length) {
            res.push(jokers[jIdx++]);
            gap--;
        }
        res.push(sorted[i]);
    }
    while (jIdx < jokers.length) res.push(jokers[jIdx++]);
    return res;
}

/* Menghasilkan semua kandidat meld valid (ukuran >= 3, termasuk >4 kartu dan 3+ Joker) dari array kartu */
export function generateValidMelds(cards, jokerRank) {
    const melds = [];
    const nonJokers = cards.filter(c => !isJoker(c, jokerRank));
    const jokers = cards.filter(c => isJoker(c, jokerRank));
    const jokerCount = jokers.length;

    // 1. Meld semua Joker (sah sebagai Seri maupun Kembar)
    if (jokerCount >= 3) {
        for (let j = 3; j <= jokerCount; j++) {
            const combo = jokers.slice(0, j);
            melds.push({ combo, type: 'seri', points: getMeldPoints(combo, jokerRank) });
        }
    }

    // 2. Kembar (angka sama, boleh > 4 kartu dengan Joker)
    const byRank = {};
    nonJokers.forEach(c => {
        if (!byRank[c.rank]) byRank[c.rank] = [];
        byRank[c.rank].push(c);
    });
    Object.values(byRank).forEach(group => {
        const n = group.length;
        const totalSubsets = 1 << n;
        for (let mask = 1; mask < totalSubsets; mask++) {
            const sub = [];
            for (let b = 0; b < n; b++) {
                if (mask & (1 << b)) sub.push(group[b]);
            }
            const minJ = Math.max(0, 3 - sub.length);
            for (let j = minJ; j <= jokerCount; j++) {
                const combo = sub.concat(jokers.slice(0, j));
                const type = isAceKembar(combo, jokerRank) ? 'seri' : 'kembar';
                melds.push({ combo, type, points: getMeldPoints(combo, jokerRank) });
            }
        }
    });

    // 3. Seri (suit sama: angka 2-10 boleh > 3 kartu, J-Q-K pas 3 kartu, As tidak boleh)
    const bySuit = {};
    nonJokers.forEach(c => {
        if (c.rank === 1) return;
        if (!bySuit[c.suit]) bySuit[c.suit] = [];
        bySuit[c.suit].push(c);
    });
    Object.values(bySuit).forEach(group => {
        // 3a. Seri angka 2-10
        const numCards = group.filter(c => c.rank >= 2 && c.rank <= 10).sort((a, b) => a.rank - b.rank);
        const nn = numCards.length;
        const numSubsets = 1 << nn;
        for (let mask = 1; mask < numSubsets; mask++) {
            const sub = [];
            for (let b = 0; b < nn; b++) {
                if (mask & (1 << b)) sub.push(numCards[b]);
            }
            const minR = sub[0].rank;
            const maxR = sub[sub.length - 1].rank;
            const gaps = (maxR - minR + 1) - sub.length;
            if (gaps > jokerCount) continue;
            const minJ = Math.max(gaps, 3 - sub.length);
            for (let j = minJ; j <= jokerCount; j++) {
                const combo = sub.concat(jokers.slice(0, j));
                melds.push({ combo, type: 'seri', points: getMeldPoints(combo, jokerRank) });
            }
        }

        // 3b. Seri J-Q-K (harus pas 3 kartu)
        const faceCards = group.filter(c => c.rank >= 11);
        const nf = faceCards.length;
        const faceSubsets = 1 << nf;
        for (let mask = 1; mask < faceSubsets; mask++) {
            const sub = [];
            for (let b = 0; b < nf; b++) {
                if (mask & (1 << b)) sub.push(faceCards[b]);
            }
            const needed = 3 - sub.length;
            if (needed >= 0 && needed <= jokerCount) {
                const combo = sub.concat(jokers.slice(0, needed));
                melds.push({ combo, type: 'seri', points: getMeldPoints(combo, jokerRank) });
            }
        }
    });

    return melds;
}

export function findBestHandBreakdown(hand, alreadyHasSeriOnTable, jokerRank) {
    const totalDeadwood = calcDeadwood(hand, jokerRank);
    const memo = new Map();

    function makeKey(remaining) {
        return remaining
            .map(c => isJoker(c, jokerRank) ? 'J' : `${c.suit}${c.rank}`)
            .sort()
            .join('|');
    }

    // Mengembalikan { bestAny, bestWithSeri } untuk sub-tangan `remaining`
    function solve(remaining) {
        const key = makeKey(remaining);
        if (memo.has(key)) return memo.get(key);

        const dw = calcDeadwood(remaining, jokerRank);
        let bestAny = { hasSeriInHand: false, meldPoints: 0, deadwoodPoints: dw, net: -dw };
        let bestWithSeri = null;

        if (remaining.length >= 3) {
            const candidates = generateValidMelds(remaining, jokerRank);
            for (const cand of candidates) {
                const used = new Set(cand.combo.map(c => c.id));
                const nextRem = remaining.filter(c => !used.has(c.id));
                const sub = solve(nextRem);

                // Perbarui bestAny
                const anyCandidate = {
                    hasSeriInHand: cand.type === 'seri' || sub.bestAny.hasSeriInHand,
                    meldPoints: cand.points + sub.bestAny.meldPoints,
                    deadwoodPoints: sub.bestAny.deadwoodPoints,
                    net: cand.points + sub.bestAny.net
                };
                if (
                    anyCandidate.net > bestAny.net ||
                    (anyCandidate.net === bestAny.net && anyCandidate.hasSeriInHand && !bestAny.hasSeriInHand)
                ) {
                    bestAny = anyCandidate;
                }

                // Perbarui bestWithSeri
                let seriCandidate = null;
                if (cand.type === 'seri') {
                    seriCandidate = anyCandidate;
                } else if (sub.bestWithSeri) {
                    seriCandidate = {
                        hasSeriInHand: true,
                        meldPoints: cand.points + sub.bestWithSeri.meldPoints,
                        deadwoodPoints: sub.bestWithSeri.deadwoodPoints,
                        net: cand.points + sub.bestWithSeri.net
                    };
                }
                if (seriCandidate && (!bestWithSeri || seriCandidate.net > bestWithSeri.net)) {
                    bestWithSeri = seriCandidate;
                }
            }
        }

        const res = { bestAny, bestWithSeri };
        memo.set(key, res);
        return res;
    }

    const result = solve(hand);
    if (alreadyHasSeriOnTable) {
        return result.bestAny;
    }
    if (result.bestWithSeri && result.bestWithSeri.net >= -totalDeadwood) {
        return result.bestWithSeri;
    }
    return {
        hasSeriInHand: false,
        meldPoints: 0,
        deadwoodPoints: totalDeadwood,
        net: -totalDeadwood
    };
}

/* Mencari kombinasi terbaik yang wajib menyertakan kartu target DAN minimal 2 kartu
   dari tangan asli (kartu di belakang target pada buangan mengular bersifat opsional).
   Memprioritaskan: Seri > Kembar (sesuai syarat), Joker paling sedikit, lalu poin tertinggi. */
export function findMeldWithTarget(
    hand,
    targetCard,
    jokerRank,
    enforceSeriRule = false,
    hasSeri = true,
    extraCards = [],
    minRemaining = 0
) {
    const cleanExtras = extraCards.filter(c => c.id !== targetCard.id);
    const totalSubsets = 1 << cleanExtras.length;
    const results = [];

    for (let mask = 0; mask < totalSubsets; mask++) {
        const extraSub = [];
        for (let b = 0; b < cleanExtras.length; b++) {
            if (mask & (1 << b)) extraSub.push(cleanExtras[b]);
        }

        for (let i = 0; i < hand.length; i++) {
            if (hand[i].id === targetCard.id) continue;
            for (let j = i + 1; j < hand.length; j++) {
                if (hand[j].id === targetCard.id) continue;

                const usedFromHand = [hand[i], hand[j]];
                const combo = [targetCard, ...extraSub, ...usedFromHand];
                const type = getMeldType(combo, jokerRank);
                if (!type) continue;

                const ace = isAceKembar(combo, jokerRank);
                if (enforceSeriRule && type === 'kembar' && !ace && !hasSeri) continue;

                const remainingAfterMeld = (hand.length - usedFromHand.length) + (cleanExtras.length - extraSub.length);
                if (remainingAfterMeld < minRemaining) continue;

                const jokerUsed = [...extraSub, ...usedFromHand].filter(c => isJoker(c, jokerRank)).length;
                results.push({
                    type,
                    combo,
                    usedFromHand,
                    usedFromExtra: extraSub,
                    isAce: ace,
                    jokerUsed,
                    remainingAfterMeld,
                    points: getMeldPoints(combo, jokerRank)
                });
            }
        }
    }
    if (results.length === 0) return null;

    results.sort((a, b) => {
        // Jika belum punya Seri di meja, utamakan Seri dulu agar syarat terbuka
        if (enforceSeriRule && !hasSeri && a.type !== b.type) {
            return a.type === 'seri' ? -1 : 1;
        }
        // Utamakan yang memakai Joker paling sedikit
        if (a.jokerUsed !== b.jokerUsed) return a.jokerUsed - b.jokerUsed;
        // Lalu utamakan Seri dibanding Kembar
        if (a.type !== b.type) return a.type === 'seri' ? -1 : 1;
        // Lalu poin tertinggi (termasuk seri lebih panjang)
        return b.points - a.points;
    });
    return results[0];
}

export function formatCard(card, jokerRank) {
    const label = `${RANK_LABELS[card.rank]}${SUIT_MAP[card.suit].symbol}`;
    return isJoker(card, jokerRank) ? `★${label}` : label;
}

export function sortHand(hand, by = 'rank', jokerRank = null) {
    hand.sort((a, b) => {
        const ja = isJoker(a, jokerRank) ? 1 : 0;
        const jb = isJoker(b, jokerRank) ? 1 : 0;
        if (ja !== jb) return ja - jb;
        if (by === 'rank') {
            return a.rank !== b.rank ? a.rank - b.rank : a.suit.localeCompare(b.suit);
        }
        return a.suit !== b.suit ? a.suit.localeCompare(b.suit) : a.rank - b.rank;
    });
}

export function createDeck(nextId) {
    const deck = [];
    for (const s of SUITS) {
        for (let r = 1; r <= 13; r++) {
            deck.push({ id: `c_${nextId()}`, suit: s.id, rank: r });
        }
    }
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}
