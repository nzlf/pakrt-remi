/* =========================================================
   KONSTANTA & STRUKTUR KARTU
========================================================= */
export const SUITS = [
    { id: 'S', symbol: '♠', color: 'text-slate-900', name: 'Sekop' },
    { id: 'H', symbol: '♥', color: 'text-red-600', name: 'Hati' },
    { id: 'C', symbol: '♣', color: 'text-slate-900', name: 'Keriting' },
    { id: 'D', symbol: '♦', color: 'text-red-600', name: 'Wajik' }
];

export const SUIT_MAP = SUITS.reduce((acc, s) => {
    acc[s.id] = s;
    return acc;
}, {});

export const RANK_LABELS = {
    1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7',
    8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K'
};
