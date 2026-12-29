/* =========================================================
   TITIK MASUK & ALUR PERMAINAN (CONTROLLER)
========================================================= */
import { RANK_LABELS } from './constants.js';
import {
    createDeck,
    sortHand,
    formatCard,
    getMeldType,
    isAceKembar,
    orderSeriCards,
    findMeldWithTarget,
    isMurniHand,
    getMurniHandPoints,
    getClosingPenalty,
    getMeldPoints,
    findBestHandBreakdown,
    calcDeadwood
} from './rules.js';
import { state, nextUid, hasSeriOnTable, hasAnyMeldOnTable } from './state.js';
import { runBotTurn } from './ai.js';
import {
    setStatus,
    render,
    hideGameOverModal,
    showGameOverModal,
    minimizeGameOverModal,
    reopenGameOverModal
} from './ui.js';

const uiHandlers = {
    onTakeDiscard: handleTakeDiscard,
    onToggleSelect: handleToggleSelect
};

function renderUI() {
    render(uiHandlers);
}

/* =========================================================
   INISIALISASI & RESET
========================================================= */
function resetCumulativeScores() {
    state.roundNumber = 1;
    state.cumulativeScores = {};
    state.players.forEach(p => {
        state.cumulativeScores[p.name] = 0;
    });
    setStatus('Skor kumulatif semua pemain telah direset ke 0 (Ronde 1).');
    renderUI();
}

function startGame(resetCumulative = true) {
    if (state.aiTimer) {
        clearTimeout(state.aiTimer);
        state.aiTimer = null;
    }
    state.playerCount = parseInt(document.getElementById('playerCountSelect').value, 10);
    state.maxTakeDiscard = state.playerCount === 4 ? 3 : 2;
    state.deck = createDeck(nextUid);
    state.discardPile = [];
    state.melds = [];
    state.selectedIds.clear();
    state.mustMeldCardId = null;
    state.mustMeldOriginalHandIds = null;

    if (resetCumulative) {
        state.roundNumber = 1;
        state.cumulativeScores = {};
    } else {
        state.roundNumber += 1;
    }

    state.jokerIndicatorCard = state.deck.shift();
    state.jokerRank = state.jokerIndicatorCard.rank;

    const botNames = ['Bot Budi', 'Bot Citra', 'Bot Doni'];
    state.players = [
        { id: 0, name: 'Kamu', isHuman: true, hand: [], lastTakenFrom: [] }
    ];
    for (let i = 1; i < state.playerCount; i++) {
        state.players.push({
            id: i,
            name: botNames[i - 1],
            isHuman: false,
            hand: [],
            lastTakenFrom: []
        });
    }

    state.players.forEach(p => {
        if (state.cumulativeScores[p.name] === undefined) {
            state.cumulativeScores[p.name] = 0;
        }
    });

    for (let r = 0; r < 7; r++) {
        for (const p of state.players) {
            p.hand.push(state.deck.pop());
        }
    }
    sortHand(state.players[0].hand, 'rank', state.jokerRank);

    state.turnIndex = 0;
    state.phase = 'draw';

    hideGameOverModal();
    setStatus(`Ronde ${state.roundNumber} dimulai! Joker: Semua Angka ${RANK_LABELS[state.jokerRank]}. Giliran kamu: ambil dari Deck.`);
    renderUI();
}

/* =========================================================
   AKSI PEMAIN (MANUSIA)
========================================================= */
function handleToggleSelect(cardId) {
    if (state.selectedIds.has(cardId)) state.selectedIds.delete(cardId);
    else state.selectedIds.add(cardId);
    renderUI();
}

function handleDrawDeck() {
    if (state.turnIndex !== 0 || state.phase !== 'draw') return;
    if (state.deck.length === 0) {
        finishGame(null, null, false);
        return;
    }
    const human = state.players[0];
    const card = state.deck.pop();
    human.hand.push(card);
    human.lastTakenFrom = [];
    state.phase = 'play';
    state.selectedIds.clear();
    state.mustMeldCardId = null;
    state.mustMeldOriginalHandIds = null;
    setStatus(`Kamu mengambil ${formatCard(card, state.jokerRank)} dari Deck. Opsional turunkan Seri/Kembar, lalu buang 1 kartu.`);
    renderUI();
}

function handleTakeDiscard(discardIndex) {
    if (state.turnIndex !== 0 || state.phase !== 'draw') return;
    const total = state.discardPile.length;
    const distFromEnd = total - 1 - discardIndex;

    if (distFromEnd >= state.maxTakeDiscard) {
        setStatus(`Maksimal hanya ${state.maxTakeDiscard} kartu terakhir di buangan mengular yang boleh diambil!`);
        return;
    }

    const human = state.players[0];
    const targetEntry = state.discardPile[discardIndex];
    const targetCard = targetEntry.card;
    const extraCardsPreview = state.discardPile.slice(discardIndex + 1).map(e => e.card);
    const jokerRank = state.jokerRank;

    const match = findMeldWithTarget(human.hand, targetCard, jokerRank, true, hasSeriOnTable(0), extraCardsPreview, 1);
    if (!match) {
        const rawMatch = findMeldWithTarget(human.hand, targetCard, jokerRank, false, true, extraCardsPreview, 0);
        if (rawMatch && rawMatch.type === 'kembar' && !rawMatch.isAce && !hasSeriOnTable(0)) {
            setStatus('Harus punya Seri di meja dulu sebelum ambil Kembar! (Kecuali kartu As)');
        } else if (rawMatch) {
            setStatus('Tidak bisa ambil! Setelah kombinasi wajib diturunkan, wajib tersisa minimal 1 kartu di tangan untuk dibuang.');
        } else {
            const tailHint = extraCardsPreview.length > 0 ? ' (boleh dibantu kartu di belakangnya)' : '';
            setStatus(`Tidak bisa ambil ${formatCard(targetCard, jokerRank)}! Kamu butuh minimal 2 kartu dari tangan asli yang membentuk Seri atau Kembar dengan ${formatCard(targetCard, jokerRank)}${tailHint}.`);
        }
        return;
    }

    // Simpan ID kartu tangan asli sebelum ambil buangan (wajib minimal 2 dipakai di meld pertama)
    state.mustMeldOriginalHandIds = new Set(human.hand.map(c => c.id));

    // Ambil kartu target BESERTA semua kartu di belakangnya di buangan mengular ke tangan
    const takenEntries = state.discardPile.splice(discardIndex);
    const takenCards = takenEntries.map(e => e.card);
    const extraCards = takenCards.slice(1);

    human.hand.push(...takenCards);

    // Catat SEMUA pemain yang kartunya ikut terambil (kecuali diri sendiri)
    human.lastTakenFrom = takenEntries
        .filter(e => e.byId !== human.id)
        .map(e => ({ byName: e.byName, cardLabel: formatCard(e.card, jokerRank) }));

    // Tidak otomatis turun: wajib diturunkan pemain dengan kombinasi bebas yang sah
    state.mustMeldCardId = targetCard.id;
    state.selectedIds.clear();
    state.selectedIds.add(targetCard.id);
    state.phase = 'play';

    const extraMsg = extraCards.length > 0
        ? ` (+${extraCards.map(c => formatCard(c, jokerRank)).join(', ')} ikut masuk ke tangan dan opsional dipakai atau dibuang)`
        : '';
    const priorityMsg = hasSeriOnTable(0)
        ? 'kombinasi bebas yang sah (Seri atau Kembar)'
        : 'prioritas kombinasi Seri terlebih dahulu (kecuali Kembar As)';
    setStatus(`Berhasil ambil ${formatCard(targetCard, jokerRank)} (buangan ${targetEntry.byName})${extraMsg}. WAJIB turunkan ${formatCard(targetCard, jokerRank)} bersama minimal 2 kartu dari tangan asli dengan ${priorityMsg} sebelum membuang 1 kartu.`);
    renderUI();
}

function handleMeldFromHand() {
    if (state.turnIndex !== 0 || state.phase !== 'play') return;
    const human = state.players[0];
    const jokerRank = state.jokerRank;
    const selected = human.hand.filter(c => state.selectedIds.has(c.id));
    if (selected.length < 3) {
        setStatus('Pilih minimal 3 kartu di tangan untuk diturunkan menjadi Seri atau Kembar.');
        return;
    }
    const type = getMeldType(selected, jokerRank);
    if (!type) {
        setStatus('Kombinasi tidak sah! Seri: 3+ berurutan sama suit. Kembar: 3+ angka sama beda suit.');
        return;
    }
    if (state.mustMeldCardId && !state.selectedIds.has(state.mustMeldCardId)) {
        const reqCard = human.hand.find(c => c.id === state.mustMeldCardId);
        setStatus(`Wajib menyertakan kartu ${reqCard ? formatCard(reqCard, jokerRank) : 'target'} yang baru diambil dari buangan mengular dalam kombinasi pertama ini!`);
        return;
    }
    if (state.mustMeldCardId && state.mustMeldOriginalHandIds) {
        const usedOriginalCount = selected.filter(c => state.mustMeldOriginalHandIds.has(c.id)).length;
        if (usedOriginalCount < 2) {
            setStatus('Wajib memakai minimal 2 kartu dari tangan asli dalam kombinasi pertama bersama kartu yang diambil dari buangan mengular!');
            return;
        }
    }
    if (type === 'kembar' && !isAceKembar(selected, jokerRank) && !hasSeriOnTable(0)) {
        setStatus('Harus punya Seri di meja dulu sebelum menurunkan Kembar! (Kecuali As)');
        return;
    }
    if (human.hand.length - selected.length < 1) {
        setStatus('Wajib menyisakan minimal 1 kartu di tangan untuk dibuang sebagai penutup!');
        return;
    }

    const clearedMustMeld = state.mustMeldCardId && state.selectedIds.has(state.mustMeldCardId);
    human.hand = human.hand.filter(c => !state.selectedIds.has(c.id));
    state.selectedIds.clear();
    if (clearedMustMeld) {
        state.mustMeldCardId = null;
        state.mustMeldOriginalHandIds = null;
    }
    state.melds.push({
        id: `m_${nextUid()}`,
        ownerId: 0,
        ownerName: 'Kamu',
        type,
        cards: type === 'seri' ? orderSeriCards(selected, jokerRank) : selected
    });
    setStatus(clearedMustMeld
        ? `Berhasil menurunkan kartu wajib sebagai ${type.toUpperCase()}! Sisa kartu sekarang bebas diturunkan lagi atau buang 1 kartu.`
        : `Berhasil menurunkan ${type.toUpperCase()} ke meja! Kamu bisa turun lagi atau buang 1 kartu.`);
    renderUI();
}

function handleDiscard() {
    if (state.turnIndex !== 0 || state.phase !== 'play') return;
    const human = state.players[0];
    const jokerRank = state.jokerRank;
    if (state.mustMeldCardId) {
        const reqCard = human.hand.find(c => c.id === state.mustMeldCardId);
        setStatus(`Wajib turunkan kartu ${reqCard ? formatCard(reqCard, jokerRank) : 'target'} yang baru diambil dari buangan mengular terlebih dahulu sebelum membuang kartu!`);
        return;
    }
    if (state.selectedIds.size !== 1) {
        setStatus('Pilih tepat 1 kartu di tangan untuk dibuang.');
        return;
    }
    const [cid] = Array.from(state.selectedIds);
    const idx = human.hand.findIndex(c => c.id === cid);
    if (idx === -1) return;

    const [discarded] = human.hand.splice(idx, 1);
    state.discardPile.push({ card: discarded, byId: human.id, byName: human.name });
    state.selectedIds.clear();

    if (human.hand.length === 0) {
        finishGame(human, discarded, false);
        return;
    }
    // Murni hanya sah jika mengambil dari Deck, belum pernah turun sama sekali di meja, dan tersisa 7 kartu (3 kembar + 4 kembar)
    if (human.hand.length === 7 && human.lastTakenFrom.length === 0 && !hasAnyMeldOnTable(human.id) && isMurniHand(human.hand, jokerRank)) {
        finishGame(human, discarded, true);
        return;
    }

    setStatus(`Kamu membuang ${formatCard(discarded, jokerRank)}.`);
    nextTurn();
}

/* =========================================================
   PERGANTIAN GILIRAN & AKHIR RONDE
========================================================= */
function nextTurn() {
    state.turnIndex = (state.turnIndex + 1) % state.players.length;
    const p = state.players[state.turnIndex];
    if (p.isHuman) {
        state.phase = 'draw';
        setStatus('Giliran kamu! Ambil 1 kartu dari Deck atau ambil dari Buangan Mengular.');
        renderUI();
    } else {
        state.phase = 'play';
        setStatus(`${p.name} sedang bermain...`);
        renderUI();
        state.aiTimer = setTimeout(() => {
            runBotTurn(p, {
                setStatus,
                onNextTurn: nextTurn,
                onFinishGame: finishGame
            });
        }, 800);
    }
}

function finishGame(winner, closingCard, isMurni = false) {
    state.phase = 'gameover';
    state.mustMeldCardId = null;
    state.mustMeldOriginalHandIds = null;
    if (state.aiTimer) {
        clearTimeout(state.aiTimer);
        state.aiTimer = null;
    }

    const jokerRank = state.jokerRank;
    const isDeckEmpty = !winner;
    const penaltyAmount = closingCard ? getClosingPenalty(closingCard, jokerRank) : 0;

    // Kumpulkan semua pemain unik yang kartunya ikut terambil pada giliran akhir pemenang
    const takenList = (!isDeckEmpty && Array.isArray(winner.lastTakenFrom)) ? winner.lastTakenFrom : [];
    const penalizedNames = new Set(takenList.map(item => item.byName));

    const scoreRows = state.players.map(p => {
        const isWinner = winner && p.id === winner.id;
        const isWinnerMurni = isMurni && isWinner;
        const tableMelds = state.melds.filter(m => m.ownerId === p.id);
        const tableSeri = tableMelds.some(m => m.type === 'seri' || isAceKembar(m.cards, jokerRank));
        const tablePoints = tableMelds.reduce((sum, m) => sum + getMeldPoints(m.cards, jokerRank), 0);

        let hasSeri = false;
        let meldPlus = 0;
        let deadwoodMinus = 0;
        let cardScore = 0;
        const closingBonus = isWinner ? penaltyAmount : 0;

        if (isWinnerMurni) {
            const handPoints = getMurniHandPoints(p.hand, jokerRank);
            hasSeri = true;
            meldPlus = 250 + handPoints + closingBonus;
            deadwoodMinus = 0;
            cardScore = meldPlus;
        } else {
            const handBreakdown = findBestHandBreakdown(p.hand, tableSeri, jokerRank);
            hasSeri = tableSeri || handBreakdown.hasSeriInHand;
            meldPlus = hasSeri ? (tablePoints + handBreakdown.meldPoints + closingBonus) : closingBonus;
            deadwoodMinus = hasSeri ? handBreakdown.deadwoodPoints : calcDeadwood(p.hand, jokerRank);
            cardScore = meldPlus - deadwoodMinus;
        }

        const penaltyMinus = penalizedNames.has(p.name) ? penaltyAmount : 0;
        const roundTotal = cardScore - penaltyMinus;

        state.cumulativeScores[p.name] = (state.cumulativeScores[p.name] || 0) + roundTotal;

        return {
            name: p.name,
            isWinner,
            isWinnerMurni,
            hasSeri,
            meldPlus,
            deadwoodMinus,
            penaltyMinus,
            roundTotal
        };
    });

    renderUI();
    showGameOverModal({
        winner,
        closingCard,
        isMurni,
        penaltyAmount,
        takenList,
        penalizedNames,
        scoreRows
    });
}

/* =========================================================
   EVENT LISTENERS
========================================================= */
document.getElementById('btnResetScore').addEventListener('click', resetCumulativeScores);
document.getElementById('btnRestart').addEventListener('click', () => startGame(true));
document.getElementById('btnNextRound').addEventListener('click', () => startGame(false));
document.getElementById('btnPlayAgain').addEventListener('click', () => startGame(true));
document.getElementById('playerCountSelect').addEventListener('change', () => startGame(true));
document.getElementById('deckBtn').addEventListener('click', handleDrawDeck);
document.getElementById('btnMeldHand').addEventListener('click', handleMeldFromHand);
document.getElementById('btnDiscard').addEventListener('click', handleDiscard);
document.getElementById('btnClearSelect').addEventListener('click', () => {
    state.selectedIds.clear();
    renderUI();
});
document.getElementById('btnSortRank').addEventListener('click', () => {
    sortHand(state.players[0].hand, 'rank', state.jokerRank);
    renderUI();
});
document.getElementById('btnSortSuit').addEventListener('click', () => {
    sortHand(state.players[0].hand, 'suit', state.jokerRank);
    renderUI();
});
document.getElementById('btnMinimizeModal').addEventListener('click', minimizeGameOverModal);
document.getElementById('btnReopenScore').addEventListener('click', reopenGameOverModal);

startGame(true);
