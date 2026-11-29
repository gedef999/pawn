const BACK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const FILES = 'abcdefgh';

export class ChessGame {
  constructor(state) {
    if (state) return this.load(state);
    this.board = Array(64).fill(null);
    for (let x = 0; x < 8; x++) {
      this.board[x] = { type: BACK[x], color: 'b' };
      this.board[8 + x] = { type: 'p', color: 'b' };
      this.board[48 + x] = { type: 'p', color: 'w' };
      this.board[56 + x] = { type: BACK[x], color: 'w' };
    }
    this.turn = 'w';
    this.castling = { K: true, Q: true, k: true, q: true };
    this.ep = null;
    this.halfmove = 0;
    this.fullmove = 1;
    this.history = [];
    this.positions = {};
    this.recordPosition();
  }

  load(state) {
    Object.assign(this, JSON.parse(JSON.stringify(state)));
    return this;
  }

  export() {
    return JSON.parse(JSON.stringify({
      board: this.board, turn: this.turn, castling: this.castling, ep: this.ep,
      halfmove: this.halfmove, fullmove: this.fullmove, history: this.history,
      positions: this.positions,
    }));
  }

  static xy(i) { return [i % 8, Math.floor(i / 8)]; }
  static at(x, y) { return y * 8 + x; }
  static square(i) { const [x, y] = ChessGame.xy(i); return FILES[x] + (8 - y); }
  static inside(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8; }
  opponent(c = this.turn) { return c === 'w' ? 'b' : 'w'; }

  positionKey() {
    return this.board.map(p => p ? p.color + p.type : '--').join('') +
      this.turn + JSON.stringify(this.castling) + (this.ep ?? '-');
  }

  recordPosition() {
    const key = this.positionKey();
    this.positions[key] = (this.positions[key] || 0) + 1;
  }

  isAttacked(index, byColor) {
    const [tx, ty] = ChessGame.xy(index);
    const pawnY = ty + (byColor === 'w' ? 1 : -1);
    for (const dx of [-1, 1]) {
      const x = tx + dx;
      if (ChessGame.inside(x, pawnY)) {
        const p = this.board[ChessGame.at(x, pawnY)];
        if (p?.color === byColor && p.type === 'p') return true;
      }
    }
    for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
      const x = tx + dx, y = ty + dy;
      if (ChessGame.inside(x, y)) {
        const p = this.board[ChessGame.at(x, y)];
        if (p?.color === byColor && p.type === 'n') return true;
      }
    }
    for (const [dx, dy, types] of [
      [1,0,'rq'],[-1,0,'rq'],[0,1,'rq'],[0,-1,'rq'],
      [1,1,'bq'],[1,-1,'bq'],[-1,1,'bq'],[-1,-1,'bq'],
    ]) {
      let x = tx + dx, y = ty + dy;
      while (ChessGame.inside(x, y)) {
        const p = this.board[ChessGame.at(x, y)];
        if (p) {
          if (p.color === byColor && types.includes(p.type)) return true;
          break;
        }
        x += dx; y += dy;
      }
    }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const x = tx + dx, y = ty + dy;
      if (ChessGame.inside(x, y)) {
        const p = this.board[ChessGame.at(x, y)];
        if (p?.color === byColor && p.type === 'k') return true;
      }
    }
    return false;
  }

  inCheck(color = this.turn) {
    const king = this.board.findIndex(p => p?.color === color && p.type === 'k');
    return king >= 0 && this.isAttacked(king, this.opponent(color));
  }

  pseudoMoves(color = this.turn) {
    const moves = [];
    const add = (from, to, extra = {}) => {
      const target = this.board[to];
      if (!target || target.color !== color) moves.push({ from, to, capture: !!target, ...extra });
    };
    this.board.forEach((p, from) => {
      if (!p || p.color !== color) return;
      const [x, y] = ChessGame.xy(from);
      if (p.type === 'p') {
        const dy = color === 'w' ? -1 : 1, start = color === 'w' ? 6 : 1, last = color === 'w' ? 0 : 7;
        const oneY = y + dy;
        if (ChessGame.inside(x, oneY) && !this.board[ChessGame.at(x, oneY)]) {
          const to = ChessGame.at(x, oneY);
          if (oneY === last) for (const promotion of ['q','r','b','n']) add(from, to, { promotion });
          else add(from, to);
          const two = ChessGame.at(x, y + dy * 2);
          if (y === start && !this.board[two]) add(from, two, { double: true });
        }
        for (const dx of [-1, 1]) {
          const nx = x + dx, ny = y + dy;
          if (!ChessGame.inside(nx, ny)) continue;
          const to = ChessGame.at(nx, ny), target = this.board[to];
          if (target && target.color !== color) {
            if (ny === last) for (const promotion of ['q','r','b','n']) add(from, to, { promotion });
            else add(from, to);
          } else if (to === this.ep) add(from, to, { capture: true, enPassant: true });
        }
      }
      if (p.type === 'n') {
        for (const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
          if (ChessGame.inside(x + dx, y + dy)) add(from, ChessGame.at(x + dx, y + dy));
        }
      }
      if ('brq'.includes(p.type)) {
        const dirs = p.type === 'b' ? [[1,1],[1,-1],[-1,1],[-1,-1]]
          : p.type === 'r' ? [[1,0],[-1,0],[0,1],[0,-1]]
          : [[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
        for (const [dx,dy] of dirs) {
          let nx = x + dx, ny = y + dy;
          while (ChessGame.inside(nx, ny)) {
            const to = ChessGame.at(nx, ny), target = this.board[to];
            if (!target) add(from, to);
            else { add(from, to); break; }
            nx += dx; ny += dy;
          }
        }
      }
      if (p.type === 'k') {
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if ((dx || dy) && ChessGame.inside(x + dx, y + dy)) add(from, ChessGame.at(x + dx, y + dy));
        }
        const row = color === 'w' ? 7 : 0, enemy = this.opponent(color);
        const kingKey = color === 'w' ? 'K' : 'k', queenKey = color === 'w' ? 'Q' : 'q';
        if (from === ChessGame.at(4, row) && !this.isAttacked(from, enemy)) {
          if (this.castling[kingKey] && !this.board[ChessGame.at(5,row)] && !this.board[ChessGame.at(6,row)] &&
              !this.isAttacked(ChessGame.at(5,row), enemy) && !this.isAttacked(ChessGame.at(6,row), enemy))
            add(from, ChessGame.at(6,row), { castle: 'K' });
          if (this.castling[queenKey] && !this.board[ChessGame.at(1,row)] && !this.board[ChessGame.at(2,row)] &&
              !this.board[ChessGame.at(3,row)] && !this.isAttacked(ChessGame.at(3,row), enemy) &&
              !this.isAttacked(ChessGame.at(2,row), enemy))
            add(from, ChessGame.at(2,row), { castle: 'Q' });
        }
      }
    });
    return moves;
  }

  legalMoves(from = null) {
    return this.pseudoMoves().filter(m => {
      if (from !== null && m.from !== from) return false;
      const copy = new ChessGame(this.export());
      copy.apply(m, false);
      return !copy.inCheck(this.turn);
    });
  }

  apply(move, record = true) {
    const piece = this.board[move.from];
    const captured = move.enPassant
      ? this.board[move.to + (piece.color === 'w' ? 8 : -8)]
      : this.board[move.to];
    const wasPawn = piece.type === 'p';
    this.board[move.to] = { ...piece, type: move.promotion || piece.type };
    this.board[move.from] = null;
    if (move.enPassant) this.board[move.to + (piece.color === 'w' ? 8 : -8)] = null;
    if (move.castle) {
      const [, row] = ChessGame.xy(move.from);
      const rookFrom = ChessGame.at(move.castle === 'K' ? 7 : 0, row);
      const rookTo = ChessGame.at(move.castle === 'K' ? 5 : 3, row);
      this.board[rookTo] = this.board[rookFrom]; this.board[rookFrom] = null;
    }
    if (piece.type === 'k') {
      this.castling[piece.color === 'w' ? 'K' : 'k'] = false;
      this.castling[piece.color === 'w' ? 'Q' : 'q'] = false;
    }
    const revoke = { 0:'q', 7:'k', 56:'Q', 63:'K' };
    if (revoke[move.from]) this.castling[revoke[move.from]] = false;
    if (revoke[move.to]) this.castling[revoke[move.to]] = false;
    this.ep = move.double ? (move.from + move.to) / 2 : null;
    this.halfmove = wasPawn || captured ? 0 : this.halfmove + 1;
    if (this.turn === 'b') this.fullmove++;
    const notationBase = this.notation(move, piece, captured);
    this.turn = this.opponent();
    if (record) {
      this.recordPosition();
      const check = this.inCheck();
      const mate = check && this.legalMoves().length === 0;
      const notation = notationBase + (mate ? '#' : check ? '+' : '');
      this.history.push({ ...move, notation, color: piece.color, captured: captured?.type || null });
      return { notation, check, mate, promotion: !!move.promotion, captured };
    }
  }

  notation(move, piece, captured) {
    if (move.castle) return move.castle === 'K' ? 'O-O' : 'O-O-O';
    const target = ChessGame.square(move.to);
    const capture = captured || move.enPassant;
    let s = piece.type === 'p' ? (capture ? FILES[move.from % 8] : '') : piece.type.toUpperCase();
    s += capture ? 'x' : '';
    s += target;
    if (move.promotion) s += '=' + move.promotion.toUpperCase();
    return s;
  }

  move(from, to, promotion = 'q') {
    const choices = this.legalMoves(from).filter(m => m.to === to);
    const selected = choices.find(m => !m.promotion || m.promotion === promotion);
    return selected ? this.apply(selected) : null;
  }

  status() {
    const moves = this.legalMoves();
    if (!moves.length) return this.inCheck()
      ? { over: true, type: 'mate', winner: this.opponent() }
      : { over: true, type: 'stalemate', winner: null };
    if (this.halfmove >= 100) return { over: true, type: 'fifty', winner: null };
    if (Object.values(this.positions).some(n => n >= 3)) return { over: true, type: 'repetition', winner: null };
    const material = this.board.filter(p => p && p.type !== 'k');
    if (!material.length || (material.every(p => 'bn'.includes(p.type)) && material.length === 1))
      return { over: true, type: 'material', winner: null };
    return { over: false, check: this.inCheck() };
  }
}
