/* =========================================================
   STATE PERMAINAN LOKAL
========================================================= */
import { isAceKembar } from './rules.js';

let uid = 1;

export function nextUid() {
    return uid++;
}

export const state = {
    playerCount: 4,
    maxTakeDiscard: 3,        // 4 pemain = 3, 3 pemain = 2
    roundNumber: 1,
    cumulativeScores: {},     // { playerName: totalScore }
    deck: [],
    jokerIndicatorCard: null, // Ditaruh di samping deck, tidak dimainkan
    jokerRank: null,          // Semua 4 suit rank ini jadi Joker
    discardPile: [],          // { card, byId, byName }
    players: [],              // { id, name, isHuman, hand: [], lastTakenFrom: [] }
    melds: [],                // { id, ownerId, ownerName, type: 'seri'|'kembar', cards: [] }
    turnIndex: 0,
    phase: 'draw',            // 'draw' | 'play' | 'gameover'
    selectedIds: new Set(),
    mustMeldCardId: null,     // ID kartu target buangan mengular yang wajib diturunkan dulu
    mustMeldOriginalHandIds: null, // Set ID kartu tangan asli sebelum ambil buangan mengular (min 2 wajib dipakai)
    aiTimer: null
};

export function hasSeriOnTable(playerId) {
    return state.melds.some(m => m.ownerId === playerId && (m.type === 'seri' || isAceKembar(m.cards, state.jokerRank)));
}

export function hasAnyMeldOnTable(playerId) {
    return state.melds.some(m => m.ownerId === playerId);
}
