/* =========================================================
   RENDERING ANTARMUKA (UI)
========================================================= */
import { SUIT_MAP, RANK_LABELS } from './constants.js';
import { isJoker, formatCard } from './rules.js';
import { state, hasSeriOnTable } from './state.js';

export function setStatus(msg) {
    document.getElementById('statusText').textContent = msg;
}

export function createCardEl(card, { small = false, selectable = false, selected = false, takeable = false, mustMeld = false } = {}) {
    const el = document.createElement('div');
    const joker = isJoker(card, state.jokerRank);
    const suitInfo = SUIT_MAP[card.suit];
    const size = small
        ? 'w-11 h-16 sm:w-12 sm:h-[70px] rounded-lg p-1 text-xs'
        : 'w-16 h-24 sm:w-[74px] sm:h-[108px] rounded-xl p-1.5 sm:p-2 text-sm shrink-0';

    el.className = `playing-card ${size} bg-white border-2 ${mustMeld ? 'border-sky-400' : 'border-slate-200'} shadow-md flex flex-col justify-between relative ${joker ? 'is-joker' : ''} ${selectable ? 'cursor-pointer hover:-translate-y-1.5' : ''} ${selected ? 'selected' : ''} ${takeable ? 'takeable-discard cursor-pointer hover:scale-105' : ''}`;

    el.innerHTML = `
        ${mustMeld ? '<span class="absolute -top-2 -left-1 bg-sky-400 text-slate-950 text-[8px] font-extrabold px-1.5 py-0.5 rounded-full shadow">WAJIB</span>' : ''}
        ${joker ? '<span class="absolute -top-2 -right-2 bg-amber-500 text-slate-950 text-[9px] font-extrabold px-1 rounded-full shadow">★</span>' : ''}
        <div class="flex items-center justify-between leading-none font-extrabold ${suitInfo.color}">
            <span>${RANK_LABELS[card.rank]}</span>
            <span class="${small ? 'text-[10px]' : 'text-xs'}">${suitInfo.symbol}</span>
        </div>
        <div class="text-center leading-none ${suitInfo.color} ${small ? 'text-lg' : 'text-2xl sm:text-3xl'}">
            ${suitInfo.symbol}
        </div>
        <div class="flex items-center justify-between leading-none font-bold rotate-180 ${suitInfo.color} ${small ? 'hidden' : ''}">
            <span class="text-xs">${RANK_LABELS[card.rank]}</span>
            <span class="text-xs">${suitInfo.symbol}</span>
        </div>
    `;
    return el;
}

export function render({ onTakeDiscard, onToggleSelect } = {}) {
    if (state.jokerRank) {
        document.getElementById('jokerHeaderBadge').textContent = `Joker Ronde Ini: Semua Angka ${RANK_LABELS[state.jokerRank]} (★)`;
        document.getElementById('jokerRankText').textContent = RANK_LABELS[state.jokerRank];
    }

    const liveRoundBadge = document.getElementById('liveRoundBadge');
    const liveScoreList = document.getElementById('liveScoreList');
    if (liveRoundBadge && liveScoreList) {
        liveRoundBadge.textContent = `Ronde ${state.roundNumber}`;
        liveScoreList.innerHTML = state.players.map(p => {
            const total = state.cumulativeScores[p.name] || 0;
            const colorClass = total > 0 ? 'text-emerald-300' : (total < 0 ? 'text-rose-400' : 'text-slate-200');
            return `
                <div class="px-2.5 py-1 rounded-lg bg-black/40 border ${p.isHuman ? 'border-amber-400/40' : 'border-white/10'} flex items-center gap-1.5 text-xs">
                    <span class="font-semibold ${p.isHuman ? 'text-amber-200' : 'text-slate-300'}">${p.name}</span>
                    <span class="font-extrabold ${colorClass}">${total > 0 ? '+' : ''}${total}</span>
                </div>
            `;
        }).join('');
    }

    const oppArea = document.getElementById('opponentsArea');
    oppArea.innerHTML = '';
    state.players.slice(1).forEach(bot => {
        const isTurn = state.phase !== 'gameover' && state.turnIndex === bot.id;
        const d = document.createElement('div');
        d.className = `rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${isTurn ? 'bg-amber-500/20 border-amber-400 active-turn-badge' : 'bg-black/30 border-white/10'}`;
        d.innerHTML = `
            <div>
                <span class="text-sm font-bold text-white block">${bot.name}</span>
                <span class="text-[10px] ${hasSeriOnTable(bot.id) ? 'text-emerald-300 font-semibold' : 'text-slate-400'}">
                    ${hasSeriOnTable(bot.id) ? 'Sudah punya Seri' : 'Belum ada Seri'}
                </span>
            </div>
            <div class="bg-black/45 border border-white/15 rounded-lg px-2 py-1 text-xs font-extrabold">🂠 ${bot.hand.length}</div>
        `;
        oppArea.appendChild(d);
    });

    document.getElementById('deckCount').textContent = state.deck.length;
    document.getElementById('deckBtn').disabled = !(state.turnIndex === 0 && state.phase === 'draw');
    const under = document.getElementById('jokerUnderDeck');
    under.innerHTML = '';
    if (state.jokerIndicatorCard) {
        under.appendChild(createCardEl(state.jokerIndicatorCard, { small: false }));
    }

    document.getElementById('discardRuleHint').textContent = `Maksimal ${state.maxTakeDiscard} kartu terakhir bisa diambil (garis biru)`;
    const snake = document.getElementById('snakeDiscardArea');
    snake.innerHTML = '';
    if (state.discardPile.length === 0) {
        snake.innerHTML = '<p class="text-xs text-white/40 italic w-full text-center py-6">Belum ada kartu buangan.</p>';
    } else {
        const canDraw = state.turnIndex === 0 && state.phase === 'draw';
        const total = state.discardPile.length;
        state.discardPile.forEach((entry, idx) => {
            const isTakeable = canDraw && (total - 1 - idx) < state.maxTakeDiscard;
            const wrap = document.createElement('div');
            wrap.className = 'flex flex-col items-center gap-0.5';
            const cardEl = createCardEl(entry.card, { small: true, takeable: isTakeable });
            if (isTakeable && onTakeDiscard) {
                cardEl.addEventListener('click', () => onTakeDiscard(idx));
            }
            const lbl = document.createElement('span');
            lbl.className = 'text-[9px] text-slate-300 max-w-[48px] truncate';
            lbl.textContent = entry.byName;
            wrap.appendChild(cardEl);
            wrap.appendChild(lbl);
            snake.appendChild(wrap);
        });
    }

    const mySeriBadge = document.getElementById('mySeriBadge');
    if (hasSeriOnTable(0)) {
        mySeriBadge.className = 'text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40';
        mySeriBadge.textContent = 'Kamu: Sudah punya Seri ✓';
    } else {
        mySeriBadge.className = 'text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/40';
        mySeriBadge.textContent = 'Kamu: Belum ada Seri';
    }

    const meldsArea = document.getElementById('meldsArea');
    meldsArea.innerHTML = '';
    if (state.melds.length === 0) {
        meldsArea.innerHTML = '<p class="text-xs text-white/40 italic w-full text-center py-4">Belum ada kombinasi yang diturunkan ke meja.</p>';
    } else {
        state.melds.forEach(m => {
            const box = document.createElement('div');
            box.className = 'rounded-xl p-2 bg-black/35 border border-white/10';
            box.innerHTML = `
                <div class="flex items-center justify-between gap-2 mb-1 px-0.5">
                    <span class="text-[10px] font-bold text-emerald-200">${m.ownerName}</span>
                    <span class="text-[9px] uppercase font-extrabold px-1.5 py-0.5 rounded ${m.type === 'seri' ? 'bg-sky-500/30 text-sky-200' : 'bg-amber-500/30 text-amber-200'}">${m.type}</span>
                </div>
            `;
            const row = document.createElement('div');
            row.className = 'flex items-center -space-x-2';
            m.cards.forEach(c => row.appendChild(createCardEl(c, { small: true })));
            box.appendChild(row);
            meldsArea.appendChild(box);
        });
    }

    const human = state.players[0];
    const handEl = document.getElementById('playerHand');
    handEl.innerHTML = '';
    document.getElementById('playerCardCount').textContent = human.hand.length;
    document.getElementById('selectedCount').textContent = state.selectedIds.size;

    const isMyPlay = state.turnIndex === 0 && state.phase === 'play';
    human.hand.forEach(c => {
        const sel = state.selectedIds.has(c.id);
        const mustMeld = isMyPlay && state.mustMeldCardId === c.id;
        const cardEl = createCardEl(c, { selectable: isMyPlay, selected: sel, mustMeld });
        if (isMyPlay && onToggleSelect) {
            cardEl.addEventListener('click', () => onToggleSelect(c.id));
        }
        handEl.appendChild(cardEl);
    });

    document.getElementById('phaseBadge').textContent =
        state.phase === 'gameover' ? 'Selesai' :
        state.turnIndex === 0 ? (state.phase === 'draw' ? 'Ambil Kartu' : (state.mustMeldCardId ? 'Wajib Turun' : 'Turun / Buang')) : 'Giliran Bot';

    document.getElementById('btnMeldHand').disabled = !isMyPlay || state.selectedIds.size < 3;
    document.getElementById('btnDiscard').disabled = !isMyPlay || state.selectedIds.size !== 1 || Boolean(state.mustMeldCardId);
    document.getElementById('btnClearSelect').disabled = state.selectedIds.size === 0;
}

export function hideGameOverModal() {
    const m = document.getElementById('gameOverModal');
    m.classList.add('hidden');
    m.classList.remove('flex');
    document.getElementById('btnReopenScore').classList.add('hidden');
}

export function showGameOverModal({ winner, closingCard, isMurni, penaltyAmount, takenList, penalizedNames, scoreRows }) {
    const isDeckEmpty = !winner;
    const jokerRank = state.jokerRank;

    if (isDeckEmpty) {
        document.getElementById('winnerTitle').textContent = 'DECK HABIS!';
        document.getElementById('winnerSubtitle').textContent = 'Tidak ada yang Nutup — perhitungan poin tetap dihitung tanpa denda.';
    } else if (isMurni) {
        document.getElementById('winnerTitle').textContent = `${winner.name} MURNI! ✨🏆`;
        document.getElementById('winnerSubtitle').textContent = `7 kartu (kembar 3 + kembar 4) • +250 bonus Murni + ${penaltyAmount} bonus tutup + nilai kartu tangan • Penutup: ${formatCard(closingCard, jokerRank)}`;
    } else {
        document.getElementById('winnerTitle').textContent = `${winner.name} NUTUP! 🎉`;
        document.getElementById('winnerSubtitle').textContent = `Kartu penutup: ${formatCard(closingCard, jokerRank)} (Bonus tutup: +${penaltyAmount} / Denda: -${penaltyAmount} poin)`;
    }

    const penaltyBox = document.getElementById('penaltyBox');
    if (isDeckEmpty) {
        penaltyBox.innerHTML = 'ℹ️ <strong>DECK HABIS:</strong> Tidak ada pemain yang kena denda kartu tutupan karena ronde berakhir karena Deck kosong.';
    } else if (penalizedNames.size > 0) {
        const takenDesc = takenList.map(item => `<strong>${item.cardLabel}</strong> (${item.byName})`).join(', ');
        const penalizedListStr = Array.from(penalizedNames).map(n => `<strong>${n}</strong>`).join(', ');
        penaltyBox.innerHTML = `⚠️ <strong>DENDA KARTU TUTUPAN:</strong> Sebelum menyelesaikan ronde, ${winner.name} mengambil kartu ${takenDesc}. Maka ${penalizedListStr} masing-masing terkena denda <strong>-${penaltyAmount} poin</strong>.`;
    } else {
        penaltyBox.innerHTML = `✅ Tidak ada pemain yang kena denda buangan karena ${winner.name} mengambil dari Deck pada giliran akhir.`;
    }

    const roundBody = document.getElementById('roundScoreBody');
    roundBody.innerHTML = '';
    scoreRows.forEach(row => {
        const tr = document.createElement('tr');
        tr.className = row.isWinner ? 'bg-amber-500/15' : '';
        tr.innerHTML = `
            <td class="px-2.5 py-2 font-bold text-white whitespace-nowrap">${row.name} ${row.isWinner ? (row.isWinnerMurni ? '✨' : '👑') : ''}</td>
            <td class="px-2.5 py-2 text-center">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${row.isWinnerMurni ? 'bg-amber-500/30 text-amber-200' : (row.hasSeri ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300')}">
                    ${row.isWinnerMurni ? 'MURNI' : (row.hasSeri ? 'Ada' : 'Tidak')}
                </span>
            </td>
            <td class="px-2.5 py-2 text-right font-semibold text-emerald-300">+${row.meldPlus}</td>
            <td class="px-2.5 py-2 text-right font-semibold text-rose-300">-${row.deadwoodMinus}</td>
            <td class="px-2.5 py-2 text-right font-semibold ${row.penaltyMinus > 0 ? 'text-rose-400 font-extrabold' : 'text-slate-400'}">-${row.penaltyMinus}</td>
            <td class="px-2.5 py-2 text-right font-extrabold ${row.roundTotal >= 0 ? 'text-amber-300' : 'text-rose-400'}">${row.roundTotal >= 0 ? '+' : ''}${row.roundTotal}</td>
        `;
        roundBody.appendChild(tr);
    });

    document.getElementById('roundNumberText').textContent = `Total s/d Ronde ${state.roundNumber}`;
    const cumList = document.getElementById('cumulativeScoreList');
    cumList.innerHTML = state.players.map(p => {
        const total = state.cumulativeScores[p.name] || 0;
        return `
            <div class="rounded-xl p-2.5 bg-black/40 border border-white/10 text-center">
                <div class="text-[11px] font-semibold text-slate-300 truncate">${p.name}</div>
                <div class="text-base font-extrabold ${total >= 0 ? 'text-emerald-300' : 'text-rose-400'}">${total >= 0 ? '+' : ''}${total}</div>
            </div>
        `;
    }).join('');

    const m = document.getElementById('gameOverModal');
    m.classList.remove('hidden');
    m.classList.add('flex');
    document.getElementById('btnReopenScore').classList.add('hidden');
}

export function minimizeGameOverModal() {
    const m = document.getElementById('gameOverModal');
    m.classList.add('hidden');
    m.classList.remove('flex');
    document.getElementById('btnReopenScore').classList.remove('hidden');
}

export function reopenGameOverModal() {
    const m = document.getElementById('gameOverModal');
    m.classList.remove('hidden');
    m.classList.add('flex');
    document.getElementById('btnReopenScore').classList.add('hidden');
}
