'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import confetti from 'canvas-confetti';

interface BreakoutGameProps {
  playerName: string;
  onExit: () => void;
}

interface Brick {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  isRed: boolean;
  status: number;
}

interface RankEntry {
  name: string;
  time: number | string;
  date: string;
}

const COLORS = {
  red: '#ff6b6b',
  orange: '#ff922b',
  yellow: '#fcc419',
  blue: '#339af0',
  green: '#51cf66',
  purple: '#ae3ec9',
};

// Audio Pool Helper
class AudioPool {
  private pool: HTMLAudioElement[] = [];
  private index = 0;

  constructor(src: string, size: number = 5) {
    if (typeof window !== 'undefined') {
      for (let i = 0; i < size; i++) {
        const audio = new Audio(src);
        audio.preload = 'auto';
        this.pool.push(audio);
      }
    }
  }

  play() {
    if (this.pool.length === 0) return;
    const audio = this.pool[this.index];
    audio.currentTime = 0;
    audio.play().catch(() => {});
    this.index = (this.index + 1) % this.pool.length;
  }
}

const BreakoutGame: React.FC<BreakoutGameProps> = ({ playerName, onExit }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const brickSoundRef = useRef<AudioPool | null>(null);
  const paddleSoundRef = useRef<AudioPool | null>(null);
  
  // Game state
  const [lives, setLives] = useState(3);
  const [timer, setTimer] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [redBricksDestroyed, setRedBricksDestroyed] = useState(0);
  const [gameState, setGameState] = useState<'countdown' | 'playing' | 'gameover' | 'win'>('countdown');
  const [countdown, setCountdown] = useState(3);
  const [rankings, setRankings] = useState<RankEntry[]>([]);

  // Constants
  const PADDLE_HEIGHT = 15;
  const PADDLE_WIDTH = 120;
  const BALL_RADIUS = 10;
  const BRICK_ROWS = 5;
  const BRICK_COLS = 8;
  const BRICK_PADDING = 10;
  const BRICK_OFFSET_TOP = 60;
  const BRICK_OFFSET_LEFT = 30;
  const WIN_CONDITION_RED_BRICKS = 3;

  // Refs for animation values
  const paddleX = useRef(0);
  const ballX = useRef(0);
  const ballY = useRef(0);
  const ballDX = useRef(4);
  const ballDY = useRef(-4);
  const rightPressed = useRef(false);
  const leftPressed = useRef(false);
  const isTouching = useRef(false);
  const lastTouchX = useRef(0);
  const bricks = useRef<Brick[]>([]);
  const requestRef = useRef<number>(null);

  // Initialize Audio Pools
  useEffect(() => {
    brickSoundRef.current = new AudioPool('/audio/brick_break.mp3');
    paddleSoundRef.current = new AudioPool('/audio/paddle_hit.mp3');
  }, []);

  // Initialize game
  const initGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    paddleX.current = (canvas.width - PADDLE_WIDTH) / 2;
    ballX.current = canvas.width / 2;
    ballY.current = canvas.height - 30;
    ballDX.current = 4;
    ballDY.current = -4;

    const newBricks: Brick[] = [];
    const totalCount = BRICK_ROWS * BRICK_COLS;
    const redCountTarget = 12; // 30% of 40

    const indices = Array.from({ length: totalCount }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    const redIndices = new Set(indices.slice(0, redCountTarget));
    const otherColors = [COLORS.orange, COLORS.yellow, COLORS.blue, COLORS.green, COLORS.purple];

    const brickWidth = (canvas.width - (BRICK_OFFSET_LEFT * 2) - (BRICK_PADDING * (BRICK_COLS - 1))) / BRICK_COLS;
    const brickHeight = 25;

    for (let r = 0; r < BRICK_ROWS; r++) {
      for (let c = 0; c < BRICK_COLS; c++) {
        const index = r * BRICK_COLS + c;
        const isRed = redIndices.has(index);
        newBricks.push({
          x: c * (brickWidth + BRICK_PADDING) + BRICK_OFFSET_LEFT,
          y: r * (brickHeight + BRICK_PADDING) + BRICK_OFFSET_TOP,
          width: brickWidth,
          height: brickHeight,
          color: isRed ? COLORS.red : otherColors[Math.floor(Math.random() * otherColors.length)],
          isRed,
          status: 1,
        });
      }
    }
    bricks.current = newBricks;
  }, []);

  // Ranking logic (Google Sheets + LocalStorage Fallback)
  const saveRanking = useCallback(async (finalTime: number) => {
    const data = { name: playerName, finishtime: formatTime(finalTime) };
    
    // 1. Save to LocalStorage
    const saved = localStorage.getItem('inu_breakout_rankings');
    const currentRanks: RankEntry[] = saved ? JSON.parse(saved) : [];
    const newEntry = { name: playerName, time: finalTime, date: new Date().toLocaleDateString() };
    const localUpdated = [...currentRanks, newEntry].sort((a, b) => Number(a.time) - Number(b.time)).slice(0, 3);
    localStorage.setItem('inu_breakout_rankings', JSON.stringify(localUpdated));
    setRankings(localUpdated);

    // 2. Save to Google Sheets (if URL is set)
    const gasUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
    if (gasUrl && gasUrl !== 'YOUR_DEPLOYED_WEB_APP_URL_HERE') {
      try {
        await fetch(gasUrl, {
          method: 'POST',
          mode: 'no-cors', // Required for GAS
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        
        // Fetch fresh global rankings
        const response = await fetch(gasUrl);
        const globalRanks = await response.json();
        if (Array.isArray(globalRanks)) {
          setRankings(globalRanks.map(r => ({
            name: r.name,
            time: Number(r.finishtime),
            date: new Date(r.timestamp).toLocaleDateString()
          })));
        }
      } catch (err) {
        console.error('Failed to sync with Google Sheets:', err);
      }
    }
  }, [playerName]);

  // Handle Win Condition
  useEffect(() => {
    if (redBricksDestroyed >= WIN_CONDITION_RED_BRICKS && gameState === 'playing') {
      setGameState('win');
      saveRanking(timer);
      confetti({
        particleCount: 150,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#3b82f6', '#8b5cf6', '#ec4899', '#ffffff']
      });
    }
  }, [redBricksDestroyed, gameState, timer, saveRanking]);

  // Input listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Right' || e.key === 'ArrowRight') rightPressed.current = true;
      if (e.key === 'Left' || e.key === 'ArrowLeft') leftPressed.current = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Right' || e.key === 'ArrowRight') rightPressed.current = false;
      if (e.key === 'Left' || e.key === 'ArrowLeft') leftPressed.current = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Touch controls
  const handleTouch = useCallback((e: React.TouchEvent | React.MouseEvent) => {
    if (gameState !== 'playing' || isPaused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    
    let newX = x - PADDLE_WIDTH / 2;
    if (newX < 0) newX = 0;
    if (newX > canvas.width - PADDLE_WIDTH) newX = canvas.width - PADDLE_WIDTH;
    paddleX.current = newX;
  }, [gameState, isPaused]);

  // Main Loop
  const update = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || isPaused || gameState !== 'playing') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Move Paddle (Keyboard)
    const PADDLE_SPEED = 10;
    if (rightPressed.current && paddleX.current < canvas.width - PADDLE_WIDTH) {
      paddleX.current += PADDLE_SPEED;
    } else if (leftPressed.current && paddleX.current > 0) {
      paddleX.current -= PADDLE_SPEED;
    }

    // Draw Bright Background
    const bgGradient = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 0, canvas.width/2, canvas.height/2, canvas.width);
    bgGradient.addColorStop(0, '#ffffff');
    bgGradient.addColorStop(1, '#f0f9ff');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Subtle Grid
    ctx.strokeStyle = 'rgba(0, 102, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 40) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, canvas.height);
      ctx.stroke();
    }
    for (let i = 0; i < canvas.height; i += 40) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(canvas.width, i);
      ctx.stroke();
    }

    // Draw Bricks
    bricks.current.forEach(brick => {
      if (brick.status === 1) {
        ctx.beginPath();
        ctx.roundRect(brick.x, brick.y, brick.width, brick.height, 6);
        ctx.fillStyle = brick.color;
        ctx.fill();
        
        // Glossy effect on bricks
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(brick.x + 2, brick.y + 2, brick.width - 4, brick.height / 3);
        ctx.closePath();
      }
    });

    // Draw Paddle
    ctx.beginPath();
    ctx.roundRect(paddleX.current, canvas.height - PADDLE_HEIGHT - 10, PADDLE_WIDTH, PADDLE_HEIGHT, 8);
    const paddleGradient = ctx.createLinearGradient(paddleX.current, 0, paddleX.current + PADDLE_WIDTH, 0);
    paddleGradient.addColorStop(0, '#0066ff');
    paddleGradient.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = paddleGradient;
    ctx.fill();
    ctx.closePath();
    
    // Paddle Highlight
    ctx.beginPath();
    ctx.roundRect(paddleX.current + 5, canvas.height - PADDLE_HEIGHT - 8, PADDLE_WIDTH - 10, 4, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();
    ctx.closePath();

    // Draw Ball
    ctx.beginPath();
    ctx.arc(ballX.current, ballY.current, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#0066ff';
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0, 102, 255, 0.5)';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.closePath();

    // Collision Detection: Bricks
    bricks.current.forEach(brick => {
      if (brick.status === 1) {
        if (
          ballX.current + BALL_RADIUS > brick.x &&
          ballX.current - BALL_RADIUS < brick.x + brick.width &&
          ballY.current + BALL_RADIUS > brick.y &&
          ballY.current - BALL_RADIUS < brick.y + brick.height
        ) {
          ballDY.current = -ballDY.current;
          brick.status = 0;
          brickSoundRef.current?.play();
          if (brick.isRed) {
            setRedBricksDestroyed(prev => prev + 1);
          }
        }
      }
    });

    // Collision Detection: Walls & Paddle
    if (ballX.current + ballDX.current > canvas.width - BALL_RADIUS || ballX.current + ballDX.current < BALL_RADIUS) {
      ballDX.current = -ballDX.current;
    }
    if (ballY.current + ballDY.current < BALL_RADIUS) {
      ballDY.current = -ballDY.current;
    } else if (ballY.current + ballDY.current > canvas.height - BALL_RADIUS - 10) {
      if (ballX.current > paddleX.current && ballX.current < paddleX.current + PADDLE_WIDTH) {
        paddleSoundRef.current?.play();
        const hitPoint = (ballX.current - (paddleX.current + PADDLE_WIDTH / 2)) / (PADDLE_WIDTH / 2);
        ballDX.current = hitPoint * 6;
        ballDY.current = -Math.abs(ballDY.current);
      } else {
        setLives(prev => {
          if (prev <= 1) {
            setGameState('gameover');
            return 0;
          }
          ballX.current = canvas.width / 2;
          ballY.current = canvas.height - 30;
          ballDX.current = 4;
          ballDY.current = -4;
          paddleX.current = (canvas.width - PADDLE_WIDTH) / 2;
          return prev - 1;
        });
      }
    }

    ballX.current += ballDX.current;
    ballY.current += ballDY.current;

    requestRef.current = requestAnimationFrame(update);
  }, [isPaused, gameState]);

  // Audio handling
  useEffect(() => {
    const audio = new Audio('/audio/Hyper_Speed_Run.mp3');
    audio.loop = true;
    audio.volume = 0.35;
    bgmRef.current = audio;

    if (gameState === 'playing' && !isPaused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
    return () => audio.pause();
  }, [gameState, isPaused]);

  useEffect(() => {
    initGame();
  }, [initGame]);

  useEffect(() => {
    if (gameState === 'playing' && !isPaused) {
      requestRef.current = requestAnimationFrame(update);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState, isPaused, update]);

  // Timer
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (gameState === 'playing' && !isPaused) {
      interval = setInterval(() => setTimer(prev => prev + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [gameState, isPaused]);

  // Countdown
  useEffect(() => {
    if (gameState === 'countdown') {
      if (countdown > 0) {
        const t = setTimeout(() => setCountdown(countdown - 1), 1000);
        return () => clearTimeout(t);
      } else {
        setGameState('playing');
      }
    }
  }, [gameState, countdown]);

  const formatTime = (seconds: number | string) => {
    const total = Number(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleRestart = () => {
    initGame();
    setLives(3);
    setTimer(0);
    setRedBricksDestroyed(0);
    setCountdown(3);
    setGameState('countdown');
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[100dvh] p-2 md:p-4 bg-background overflow-hidden relative min-w-[320px]">
      {/* 배경 장식 요소 */}
      <div className="absolute top-[-5%] left-[-5%] w-[30%] h-[30%] bg-primary/5 rounded-full blur-3xl" />
      <div className="absolute bottom-[-5%] right-[-5%] w-[30%] h-[30%] bg-accent/5 rounded-full blur-3xl" />

      {/* 상단 HUD */}
      <div className="w-full max-w-3xl glass-morphism rounded-xl md:rounded-2xl p-3 md:p-4 mb-2 md:mb-4 flex justify-between items-center gap-2 md:gap-4 z-10">
        <div className="flex flex-col min-w-[70px] md:min-w-[100px]">
          <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-widest text-slate-400">플레이어</span>
          <span className="font-black text-slate-800 truncate text-xs md:text-sm">{playerName}</span>
        </div>
        
        <div className="flex gap-4 md:gap-10 items-center flex-1 justify-center">
          <div className="flex flex-col items-center">
            <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-widest text-slate-400 text-center">생명</span>
            <div className="flex gap-0.5 md:gap-1 mt-0.5">
              {[...Array(3)].map((_, i) => (
                <span key={i} className={`text-sm md:text-lg transition-all duration-300 ${i < lives ? 'text-primary' : 'text-slate-200'}`}>
                  {i < lives ? '♥' : '♡'}
                </span>
              ))}
            </div>
          </div>
          
          <div className="flex flex-col items-center">
            <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-widest text-slate-400">시간</span>
            <span className="font-black text-sm md:text-lg text-slate-800">{formatTime(timer)}</span>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-widest text-slate-400">벽돌</span>
            <span className="font-black text-sm md:text-lg text-primary">{redBricksDestroyed}/{WIN_CONDITION_RED_BRICKS}</span>
          </div>
        </div>

        <div className="flex gap-1 md:gap-2">
          <button onClick={() => setIsPaused(!isPaused)} className="w-8 h-8 md:w-10 md:h-10 glass-morphism rounded-lg md:rounded-xl flex items-center justify-center hover:bg-white transition-all text-slate-600 text-[10px] md:text-sm">
            {isPaused ? '▶' : '⏸'}
          </button>
          <button onClick={onExit} className="w-8 h-8 md:w-auto md:px-4 glass-morphism rounded-lg md:rounded-xl flex items-center justify-center font-bold text-[10px] md:text-xs text-red-500 hover:bg-red-50 transition-all">
            <span className="hidden md:inline">종료</span>
            <span className="md:hidden">✕</span>
          </button>
        </div>
      </div>

      {/* 게임 영역 */}
      <div 
        className="relative glass-morphism rounded-2xl md:rounded-[2rem] overflow-hidden shadow-2xl border-white/80 w-full max-w-[700px] aspect-[4/3] z-10 touch-none"
        onTouchMove={(e) => handleTouch(e)}
      >
        <canvas ref={canvasRef} width={800} height={600} className="w-full h-full cursor-none" />
        
        {/* 오버레이 */}
        {gameState === 'countdown' && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/40 backdrop-blur-sm z-10">
            <span className="text-5xl md:text-8xl font-black italic text-primary drop-shadow-2xl animate-bounce">
              {countdown > 0 ? countdown : '시작!'}
            </span>
          </div>
        )}

        {isPaused && gameState === 'playing' && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-md z-10">
            <div className="text-center">
              <h2 className="text-4xl md:text-6xl font-black mb-6 md:mb-8 tracking-tighter text-slate-800 italic">일시정지</h2>
              <button onClick={() => setIsPaused(false)} className="px-10 py-3 md:px-12 md:py-4 bg-primary text-white rounded-xl md:rounded-2xl font-black hover:scale-105 transition-transform text-base md:text-lg shadow-2xl shadow-primary/30">
                계속하기
              </button>
            </div>
          </div>
        )}

        {(gameState === 'gameover' || gameState === 'win') && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 backdrop-blur-xl z-20 p-2 md:p-4">
            <div className="w-full max-w-[280px] md:max-w-[340px] bg-white rounded-2xl md:rounded-[2rem] p-3 md:p-6 shadow-2xl border-4 border-white space-y-2 md:space-y-4 animate-in zoom-in duration-300">
              <div className="text-center space-y-0.5 md:space-y-1">
                <div className={`w-8 h-8 md:w-12 md:h-12 mx-auto rounded-full flex items-center justify-center text-lg md:text-2xl mb-1 ${gameState === 'win' ? 'bg-primary/10 text-primary' : 'bg-red-50 text-red-500'}`}>
                  {gameState === 'win' ? '🏆' : '💀'}
                </div>
                <h2 className={`text-lg md:text-2xl font-black uppercase tracking-tighter ${gameState === 'win' ? 'text-primary' : 'text-red-500'}`}>
                  {gameState === 'win' ? '미션 완료!' : '미션 실패'}
                </h2>
                <p className="text-slate-400 font-bold text-[7px] md:text-[10px] uppercase tracking-widest leading-tight">
                  {gameState === 'win' ? '최고의 실력입니다!' : '다시 도전해보세요!'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 py-1.5 md:py-3 border-y border-slate-50">
                <div className="text-center">
                  <p className="text-[6px] md:text-[8px] font-bold uppercase tracking-widest text-slate-300">최종 시간</p>
                  <p className="text-base md:text-xl font-black text-slate-800">{formatTime(timer)}</p>
                </div>
                <div className="text-center">
                  <p className="text-[6px] md:text-[8px] font-bold uppercase tracking-widest text-slate-300">벽돌</p>
                  <p className="text-base md:text-xl font-black text-slate-800">{redBricksDestroyed}</p>
                </div>
              </div>

              {gameState === 'win' && rankings.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-[6px] md:text-[8px] font-black uppercase tracking-widest text-primary">
                    전체 TOP 3
                  </div>
                  <div className="space-y-1">
                    {rankings.map((r, i) => (
                      <div key={i} className="flex justify-between items-center p-1 md:p-2 bg-slate-50 rounded-lg border border-slate-100/50">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-3.5 h-3.5 md:w-5 md:h-5 rounded-full flex items-center justify-center text-[6px] md:text-[8px] font-black ${
                            i === 0 ? 'bg-yellow-400 text-white' : 
                            i === 1 ? 'bg-slate-300 text-white' : 
                            'bg-orange-300 text-white'
                          }`}>
                            {i + 1}
                          </span>
                          <span className="font-bold text-slate-600 text-[8px] md:text-[10px]">{r.name}</span>
                        </div>
                        <span className="font-black text-primary text-[8px] md:text-[10px]">{formatTime(r.time)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1 pt-0.5">
                <button 
                  onClick={handleRestart} 
                  className={`w-full py-2 md:py-3.5 rounded-lg md:rounded-xl font-black text-[10px] md:text-sm transition-all shadow-lg flex items-center justify-center gap-2 ${
                    gameState === 'win' ? 'bg-primary text-white shadow-primary/20' : 'bg-red-500 text-white shadow-red-200'
                  }`}
                >
                  {gameState === 'win' ? '다시 플레이' : '미션 재도전'}
                </button>
                <button onClick={onExit} className="w-full py-1.5 bg-slate-50 text-slate-400 rounded-lg md:rounded-xl font-bold text-[8px] md:text-[10px] hover:bg-slate-100 transition-all">
                  메인으로
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 md:mt-4 text-[8px] md:text-[9px] font-bold uppercase tracking-[0.3em] text-slate-300 z-10 text-center">
        키보드 방향키 또는 화면을 밀어 조작하세요
      </div>

      {/* 하단 정보 */}
      <div className="mt-2 md:mt-6 flex flex-col items-center space-y-1 opacity-50 z-20">
        <p className="text-[9px] md:text-[10px] font-black tracking-[0.2em] uppercase text-slate-800">
          제작자 표강현
        </p>
        <div className="h-0.5 w-6 md:w-8 bg-primary rounded-full" />
      </div>
    </div>
  );
};

export default BreakoutGame;
