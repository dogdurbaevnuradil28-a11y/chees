import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import './App.css';

// === КОНФИГУРАЦИЯ ===
const THEMES = {
  cyberpunk: {
    name: 'Киберпанк',
    bg: '#050505',
    boardDark: '#1a1a2e',
    boardLight: '#252540',
    piece1: '#00f3ff',
    piece2: '#ff00ff',
    accent: '#00f3ff'
  },
  classic: {
    name: 'Классика',
    bg: '#f0f0f0',
    boardDark: '#b58863',
    boardLight: '#f0d9b5',
    piece1: '#000000',
    piece2: '#ffffff',
    accent: '#333333'
  },
  ocean: {
    name: 'Океан',
    bg: '#0a1628',
    boardDark: '#1a3a5c',
    boardLight: '#2d5a7a',
    piece1: '#00ffff',
    piece2: '#ff6b6b',
    accent: '#00d4ff'
  }
};

const TIME_CONTROLS = [
  { name: 'Блиц', white: 180, black: 180 },
  { name: 'Быстрые', white: 600, black: 600 },
  { name: 'Классика', white: 1800, black: 1800 }
];

// === ЗВУКИ ===
const sounds = {
  move: new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_common/move-self.mp3'),
  capture: new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_common/capture.mp3'),
  check: new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_common/check.mp3'),
  gameover: new Audio('https://images.chesscomfiles.com/chess-themes/sounds/_common/gameover.mp3')
};

const playSound = (type) => {
  try {
    sounds[type].currentTime = 0;
    sounds[type].play().catch(() => {});
  } catch (e) {}
};

// === СИМВОЛЫ ФИГУР ===
const PIECE_SYMBOLS = {
  p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚',
  P: '♙', R: '♖', N: '♘', B: '♗', Q: '♕', K: '♔'
};

const getPieceSymbol = (piece) => {
  if (!piece) return null;
  const key = piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
  return PIECE_SYMBOLS[key];
};

// === ИИ БОТ ===
const getBotMove = (game, difficulty) => {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)];
  }
  
  if (difficulty === 'medium') {
    const captures = moves.filter(m => m.captured);
    if (captures.length > 0 && Math.random() > 0.3) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }
  
  if (difficulty === 'hard') {
    const captures = moves.filter(m => m.captured);
    if (captures.length > 0) {
      const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
      captures.sort((a, b) => {
        const valA = pieceValues[a.captured] || 0;
        const valB = pieceValues[b.captured] || 0;
        return valB - valA;
      });
      return captures[0];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }
  
  return moves[Math.floor(Math.random() * moves.length)];
};

// === ФОРМАТИРОВАНИЕ ВРЕМЕНИ ===
const formatTime = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

// === ГЛАВНЫЙ КОМПОНЕНТ ===
function App() {
  // === СОСТОЯНИЕ ИГРЫ ===
  const [game, setGame] = useState(() => {
    const saved = localStorage.getItem('chessGame');
    return saved ? new Chess(JSON.parse(saved).fen) : new Chess();
  });
  
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [possibleMoves, setPossibleMoves] = useState([]);
  const [gameMode, setGameMode] = useState('pve');
  const [botDifficulty, setBotDifficulty] = useState('medium');
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [lastMove, setLastMove] = useState(null);
  
  // === ТАЙМЕР ===
  const [timeControl, setTimeControl] = useState(TIME_CONTROLS[1]);
  const [timeWhite, setTimeWhite] = useState(() => {
    const saved = localStorage.getItem('chessTimer');
    return saved ? JSON.parse(saved).white : timeControl.white;
  });
  const [timeBlack, setTimeBlack] = useState(() => {
    const saved = localStorage.getItem('chessTimer');
    return saved ? JSON.parse(saved).black : timeControl.black;
  });
  const [timerActive, setTimerActive] = useState(false);
  
  // === ИСТОРИЯ ===
  const [history, setHistory] = useState([]);
  const [moveHistory, setMoveHistory] = useState([]);
  
  // === СТАТИСТИКА ===
  const [stats, setStats] = useState(() => {
    const saved = localStorage.getItem('chessStats');
    return saved ? JSON.parse(saved) : { wins: 0, losses: 0, draws: 0, rating: 1200 };
  });
  
  // === ТЕМЫ ===
  const [currentTheme, setCurrentTheme] = useState('cyberpunk');
  const theme = THEMES[currentTheme];
  
  // === ПРЕВРАЩЕНИЕ ПЕШКИ ===
  const [promotionModal, setPromotionModal] = useState(null);
  
  // === РЕФЫ ===
  const timerRef = useRef(null);
  const boardRef = useRef(null);

  const isGameOver = game.isGameOver();
  const turn = game.turn();

  // === ТАЙМЕР ===
  useEffect(() => {
    if (!timerActive || isGameOver) return;
    
    timerRef.current = setInterval(() => {
      if (turn === 'w') {
        setTimeWhite(prev => {
          if (prev <= 1) {
            handleGameOver('timeout', 'b');
            return 0;
          }
          return prev - 1;
        });
      } else {
        setTimeBlack(prev => {
          if (prev <= 1) {
            handleGameOver('timeout', 'w');
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    
    return () => clearInterval(timerRef.current);
  }, [turn, timerActive, isGameOver]);

  // === СОХРАНЕНИЕ В LOCALSTORAGE ===
  useEffect(() => {
    localStorage.setItem('chessGame', JSON.stringify({
      fen: game.fen(),
      history: game.history(),
      turn: game.turn()
    }));
    localStorage.setItem('chessTimer', JSON.stringify({ white: timeWhite, black: timeBlack }));
    localStorage.setItem('chessStats', JSON.stringify(stats));
  }, [game, timeWhite, timeBlack, stats]);

  // === ХОД БОТА ===
  const makeBotMove = useCallback(() => {
    if (gameMode !== 'pve' || turn !== 'b' || isGameOver) return;
    
    setIsBotThinking(true);
    
    setTimeout(() => {
      const botMove = getBotMove(game, botDifficulty);
      if (botMove) {
        makeMove(botMove.from, botMove.to, botMove.promotion);
      }
      setIsBotThinking(false);
    }, 600 + Math.random() * 400);
  }, [game, gameMode, turn, isGameOver, botDifficulty]);

  useEffect(() => {
    if (gameMode === 'pve' && turn === 'b' && !isGameOver && !isBotThinking) {
      makeBotMove();
    }
  }, [turn, gameMode, isGameOver, isBotThinking, makeBotMove]);

  // === ОБРАБОТКА КОНЦА ИГРЫ ===
  const handleGameOver = (reason, winner) => {
    setTimerActive(false);
    playSound('gameover');
    
    if (reason === 'checkmate' || reason === 'timeout') {
      if (winner === 'w') {
        setStats(prev => ({ ...prev, wins: prev.wins + 1, rating: prev.rating + 25 }));
      } else {
        setStats(prev => ({ ...prev, losses: prev.losses + 1, rating: Math.max(0, prev.rating - 25) }));
      }
    } else if (reason === 'draw') {
      setStats(prev => ({ ...prev, draws: prev.draws + 1, rating: prev.rating + 10 }));
    }
  };

  // === СОВЕРШЕНИЕ ХОДА ===
  const makeMove = (from, to, promotion = 'q') => {
    const newGame = new Chess(game.fen());
    const move = newGame.move({ from, to, promotion });
    
    if (move) {
      // Звуки
      if (move.captured) {
        playSound('capture');
      } else {
        playSound('move');
      }
      
      if (newGame.inCheck()) {
        playSound('check');
      }
      
      // История
      setHistory([...history, game.fen()]);
      setMoveHistory([...moveHistory, {
        move: move.san,
        from,
        to,
        turn: game.turn()
      }]);
      
      setLastMove({ from, to });
      setGame(newGame);
      setSelectedSquare(null);
      setPossibleMoves([]);
      
      // Старт таймера после первого хода
      if (!timerActive) {
        setTimerActive(true);
      }
      
      // Проверка конца игры
      if (newGame.isCheckmate()) {
        handleGameOver('checkmate', newGame.turn() === 'w' ? 'b' : 'w');
      } else if (newGame.isDraw()) {
        handleGameOver('draw');
      }
      
      // Автопрокрутка истории
      setTimeout(() => {
        if (boardRef.current) {
          boardRef.current.scrollTop = boardRef.current.scrollHeight;
        }
      }, 100);
    }
    
    return move;
  };

  // === КЛИК ПО КЛЕТКЕ ===
  const handleSquareClick = (square) => {
    if (isGameOver || isBotThinking || promotionModal) return;
    if (gameMode === 'pve' && turn === 'b') return;

    if (selectedSquare === square) {
      setSelectedSquare(null);
      setPossibleMoves([]);
      return;
    }

    if (selectedSquare) {
      const piece = game.get(selectedSquare);
      
      // Проверка превращения пешки
      if (piece && piece.type === 'p') {
        const isWhite = piece.color === 'w';
        const lastRow = isWhite ? 1 : 8;
        const targetRow = parseInt(square[1]);
        
        if (targetRow === lastRow) {
          setPromotionModal({ from: selectedSquare, to: square });
          return;
        }
      }
      
      const move = makeMove(selectedSquare, square);
      
      if (move) {
        return;
      }
    }

    const piece = game.get(square);
    
    if (piece && piece.color === turn) {
      setSelectedSquare(square);
      const moves = game.moves({ square, verbose: true });
      setPossibleMoves(moves.map(m => m.to));
    } else {
      setSelectedSquare(null);
      setPossibleMoves([]);
    }
  };

  // === ПРЕВРАЩЕНИЕ ПЕШКИ ===
  const handlePromotion = (pieceType) => {
    if (promotionModal) {
      makeMove(promotionModal.from, promotionModal.to, pieceType);
      setPromotionModal(null);
    }
  };

  // === ОТМЕНА ХОДА ===
  const undoMove = () => {
    if (history.length === 0 || isBotThinking) return;
    
    // Если игра с ботом, отменяем 2 хода
    const stepsBack = gameMode === 'pve' ? 2 : 1;
    let newHistory = [...history];
    let newMoveHistory = [...moveHistory];
    
    for (let i = 0; i < stepsBack && newHistory.length > 0; i++) {
      newHistory.pop();
      newMoveHistory.pop();
    }
    
    if (newHistory.length > 0) {
      const lastFen = newHistory[newHistory.length - 1];
      setGame(new Chess(lastFen));
      setHistory(newHistory);
      setMoveHistory(newMoveHistory);
      setLastMove(null);
    } else {
      setGame(new Chess());
      setHistory([]);
      setMoveHistory([]);
      setLastMove(null);
    }
    
    setSelectedSquare(null);
    setPossibleMoves([]);
    setTimerActive(false);
    setTimeWhite(timeControl.white);
    setTimeBlack(timeControl.black);
  };

  // === СБРОС ИГРЫ ===
  const resetGame = () => {
    setGame(new Chess());
    setSelectedSquare(null);
    setPossibleMoves([]);
    setLastMove(null);
    setHistory([]);
    setMoveHistory([]);
    setTimerActive(false);
    setTimeWhite(timeControl.white);
    setTimeBlack(timeControl.black);
    setIsBotThinking(false);
    setPromotionModal(null);
    localStorage.removeItem('chessGame');
    localStorage.removeItem('chessTimer');
  };

  // === ГЕНЕРАЦИЯ ДОСКИ ===
  const renderBoard = () => {
    const board = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const squareName = String.fromCharCode(97 + col) + (8 - row);
        const piece = game.get(squareName);
        const isDark = (row + col) % 2 === 1;
        
        let squareClass = `square ${isDark ? 'dark' : 'light'}`;
        
        // Последнее движение
        if (lastMove && (lastMove.from === squareName || lastMove.to === squareName)) {
          squareClass += ' last-move';
        }
        
        // Выбранная фигура
        if (selectedSquare === squareName) {
          squareClass += ' selected';
        }
        
        // Возможные ходы
        const isPossibleMove = possibleMoves.includes(squareName);
        if (isPossibleMove) {
          squareClass += piece ? ' possible-capture' : ' possible-move';
        }

        board.push(
          <div
            key={squareName}
            className={squareClass}
            onClick={() => handleSquareClick(squareName)}
            style={{
              '--board-dark': theme.boardDark,
              '--board-light': theme.boardLight
            }}
          >
            {/* Координаты */}
            {col === 0 && <span className="coordinate rank">{8 - row}</span>}
            {row === 7 && <span className="coordinate file">{String.fromCharCode(97 + col)}</span>}
            
            {/* Фигура */}
            {piece && (
              <span className={`piece ${piece.color === 'w' ? 'white' : 'black'}`}
                style={{
                  '--piece-color': piece.color === 'w' ? theme.piece1 : theme.piece2
                }}>
                {getPieceSymbol(piece)}
              </span>
            )}
          </div>
        );
      }
    }
    return board;
  };

  // === РЕНДЕР ===
  return (
    <div className="app-container" style={{ '--bg-color': theme.bg, '--accent': theme.accent }}>
      <div className="main-content">
        {/* === ЗАГОЛОВОК === */}
        <header className="header">
          <h1 className="title">♟️ CYBER CHESS</h1>
          <div className="stats-display">
            <span>🏆 {stats.wins}</span>
            <span>❌ {stats.losses}</span>
            <span>🤝 {stats.draws}</span>
            <span>⭐ {stats.rating}</span>
          </div>
        </header>

        {/* === ПАНЕЛЬ УПРАВЛЕНИЯ === */}
        <div className="controls-panel">
          <div className="control-group">
            <label>Режим:</label>
            <button className="control-btn" onClick={() => { setGameMode(prev => prev === 'pvp' ? 'pve' : 'pvp'); resetGame(); }}>
              {gameMode === 'pvp' ? '👥 1 на 1' : '🤖 vs Бот'}
            </button>
          </div>
          
          {gameMode === 'pve' && (
            <div className="control-group">
              <label>Сложность:</label>
              <select 
                className="control-select" 
                value={botDifficulty} 
                onChange={(e) => { setBotDifficulty(e.target.value); resetGame(); }}
              >
                <option value="easy">🟢 Легко</option>
                <option value="medium">🟡 Средне</option>
                <option value="hard">🔴 Сложно</option>
              </select>
            </div>
          )}
          
          <div className="control-group">
            <label>Таймер:</label>
            <select 
              className="control-select" 
              value={timeControl.name} 
              onChange={(e) => { 
                const tc = TIME_CONTROLS.find(t => t.name === e.target.value);
                setTimeControl(tc);
                setTimeWhite(tc.white);
                setTimeBlack(tc.black);
              }}
            >
              {TIME_CONTROLS.map(tc => (
                <option key={tc.name} value={tc.name}>{tc.name} ({Math.floor(tc.white/60)} мин)</option>
              ))}
            </select>
          </div>
          
          <div className="control-group">
            <label>Тема:</label>
            <select 
              className="control-select" 
              value={currentTheme} 
              onChange={(e) => setCurrentTheme(e.target.value)}
            >
              {Object.entries(THEMES).map(([key, value]) => (
                <option key={key} value={key}>{value.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* === ТАЙМЕРЫ === */}
        <div className="timers">
          <div className={`timer ${turn === 'w' && timerActive ? 'active' : ''}`}>
            <span>⚪ Белые</span>
            <span className={`time ${timeWhite <= 30 ? 'danger' : ''}`}>{formatTime(timeWhite)}</span>
          </div>
          <div className={`timer ${turn === 'b' && timerActive ? 'active' : ''}`}>
            <span>⚫ Черные {isBotThinking && gameMode === 'pve' && '🤔...'}</span>
            <span className={`time ${timeBlack <= 30 ? 'danger' : ''}`}>{formatTime(timeBlack)}</span>
          </div>
        </div>

        {/* === ДОСКА === */}
        <div className="board-wrapper">
          <div className="board" ref={boardRef}>
            {renderBoard()}
          </div>
          
          {/* === МОДАЛКА ПРЕВРАЩЕНИЯ === */}
          {promotionModal && (
            <div className="promotion-modal">
              <div className="promotion-content">
                <h3>Превращение пешки</h3>
                <div className="promotion-pieces">
                  {['q', 'r', 'b', 'n'].map(type => (
                    <button 
                      key={type} 
                      className="promotion-btn"
                      onClick={() => handlePromotion(type)}
                      style={{ '--piece-color': theme.piece1 }}
                    >
                      {PIECE_SYMBOLS[type.toUpperCase()]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* === СТАТУС ИГРЫ === */}
        {isGameOver && (
          <div className="game-over-message">
            {game.isCheckmate() 
              ? `♔ МАТ! Победили ${turn === 'w' ? '⚫ ЧЕРНЫЕ' : '⚪ БЕЛЫЕ'}` 
              : game.isDraw() 
                ? '🤝 НИЧЬЯ' 
                : timeWhite <= 0 
                  ? '⏱️ Время белых вышло!' 
                  : '⏱️ Время черных вышло!'}
          </div>
        )}

        {/* === КНОПКИ ДЕЙСТВИЙ === */}
        <div className="action-buttons">
          <button className="action-btn undo" onClick={undoMove} disabled={history.length === 0 || isBotThinking}>
            ↩️ Отменить
          </button>
          <button className="action-btn restart" onClick={resetGame}>
            🔄 Новая игра
          </button>
          <button className="action-btn save" onClick={() => {
            localStorage.setItem('chessGame', JSON.stringify({ fen: game.fen() }));
            alert('💾 Игра сохранена!');
          }}>
            💾 Сохранить
          </button>
          <button className="action-btn load" onClick={() => {
            const saved = localStorage.getItem('chessGame');
            if (saved) {
              setGame(new Chess(JSON.parse(saved).fen));
              alert('📂 Игра загружена!');
            } else {
              alert('❌ Нет сохраненных игр');
            }
          }}>
            📂 Загрузить
          </button>
        </div>

        {/* === ПОДСКАЗКА === */}
        <p className="hint">
          {gameMode === 'pve' 
            ? 'Вы играете за ⚪ БЕЛЫХ. Бот играет за ⚫ ЧЕРНЫХ' 
            : 'Игра 1 на 1: белые начинают первыми'}
        </p>
      </div>

      {/* === ИСТОРИЯ ХОДОВ === */}
      <div className="history-panel">
        <h3>📜 История ходов</h3>
        <div className="history-list" ref={boardRef}>
          {moveHistory.length === 0 ? (
            <p className="empty-history">Ходов ещё нет</p>
          ) : (
            moveHistory.reduce((acc, move, index) => {
              if (index % 2 === 0) {
                acc.push(
                  <div key={index} className="history-row">
                    <span className="move-number">{Math.floor(index/2) + 1}.</span>
                    <span className="move white-move">{move.move}</span>
                    {moveHistory[index + 1] && (
                      <span className="move black-move">{moveHistory[index + 1].move}</span>
                    )}
                  </div>
                );
              }
              return acc;
            }, [])
          )}
        </div>
      </div>
    </div>
  );
}

export default App;