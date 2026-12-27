/* =========================================================
   LOGIKA BOT AI
========================================================= */
import { state, nextUid, hasSeriOnTable, hasAnyMeldOnTable } from './state.js';
import {
    isJoker,
    isValidSeri,
    isValidKembar,
    isAceKembar,
    orderSeriCards,
    findMeldWithTarget,
    isMurniHand,
    formatCard
} from './rules.js';

export function findBestMeldInHand(hand, playerId) {
    const jokerRank = state.jokerRank;
    for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
            for (let k = j + 1; k < hand.length; k++) {
                const combo = [hand[i], hand[j], hand[k]];
                if (isValidSeri(combo, jokerRank)) return { type: 'seri', combo };
            }
        }
    }
    for (let i = 0; i < hand.length; i++) {
        for (let j = i + 1; j < hand.length; j++) {
            for (let k = j + 1; k < hand.length; k++) {
                const combo = [hand[i], hand[j], hand[k]];
                if (isValidKembar(combo, jokerRank) && (hasSeriOnTable(playerId) || isAceKembar(combo, jokerRank))) {
                    return { type: 'kembar', combo };
                }
            }
        }
    }
    return null;
}

export function runBotTurn(bot, { setStatus, onNextTurn, onFinishGame }) {
    if (state.phase === 'gameover') return;
    const jokerRank = state.jokerRank;
    let tookFromDiscard = false;
    let log = '';

    const startIdx = Math.max(0, state.discardPile.length - state.maxTakeDiscard);
    for (let i = state.discardPile.length - 1; i >= startIdx; i--) {
        const entry = state.discardPile[i];
        const match = findMeldWithTarget(bot.hand, entry.card, jokerRank, true, hasSeriOnTable(bot.id));
        const extraCount = state.discardPile.length - 1 - i;
        if (match && (bot.hand.length - match.usedFromHand.length + extraCount >= 1)) {
            const takenEntries = state.discardPile.splice(i);
            const extraCards = takenEntries.slice(1).map(e => e.card);
            const usedIds = new Set(match.usedFromHand.map(c => c.id));
            bot.hand = bot.hand.filter(c => !usedIds.has(c.id));
            bot.hand.push(...extraCards);
            // Catat SEMUA pemain yang kartunya ikut terambil (kecuali diri sendiri)
            bot.lastTakenFrom = takenEntries
                .filter(e => e.byId !== bot.id)
                .map(e => ({ byName: e.byName, cardLabel: formatCard(e.card, jokerRank) }));
            state.melds.push({
                id: `m_${nextUid()}`,
                ownerId: bot.id,
                ownerName: bot.name,
                type: match.type,
                cards: match.type === 'seri' ? orderSeriCards(match.combo, jokerRank) : match.combo
            });
            tookFromDiscard = true;
            const extraMsg = extraCards.length > 0 ? ` (+${extraCards.length} kartu di belakangnya)` : '';
            log = `${bot.name} mengambil ${formatCard(entry.card, jokerRank)}${extraMsg} (buangan ${entry.byName}) & turun ${match.type.toUpperCase()}`;
            break;
        }
    }

    if (!tookFromDiscard) {
        if (state.deck.length === 0) {
            onFinishGame(null, null, false);
            return;
        }
        bot.hand.push(state.deck.pop());
        bot.lastTakenFrom = [];
        log = `${bot.name} ambil Deck`;
    }

    let found = findBestMeldInHand(bot.hand, bot.id);
    while (found && bot.hand.length >= 4) {
        const usedIds = new Set(found.combo.map(c => c.id));
        bot.hand = bot.hand.filter(c => !usedIds.has(c.id));
        state.melds.push({
            id: `m_${nextUid()}`,
            ownerId: bot.id,
            ownerName: bot.name,
            type: found.type,
            cards: found.type === 'seri' ? orderSeriCards(found.combo, jokerRank) : found.combo
        });
        log += `, turun ${found.type.toUpperCase()}`;
        found = findBestMeldInHand(bot.hand, bot.id);
    }

    let dIdx = bot.hand.findIndex(c => !isJoker(c, jokerRank));
    if (dIdx === -1) dIdx = 0;
    const [discarded] = bot.hand.splice(dIdx, 1);
    state.discardPile.push({ card: discarded, byId: bot.id, byName: bot.name });
    log += `, lalu buang ${formatCard(discarded, jokerRank)}.`;

    if (bot.hand.length === 0) {
        onFinishGame(bot, discarded, false);
        return;
    }
    // Murni hanya sah jika mengambil dari Deck, belum pernah turun sama sekali di meja, dan tersisa 7 kartu (3 kembar + 4 kembar)
    if (bot.hand.length === 7 && !tookFromDiscard && bot.lastTakenFrom.length === 0 && !hasAnyMeldOnTable(bot.id) && isMurniHand(bot.hand, jokerRank)) {
        onFinishGame(bot, discarded, true);
        return;
    }

    setStatus(log);
    onNextTurn();
}
