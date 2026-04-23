'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import BreakoutGame from '@/components/BreakoutGame';

export default function Home() {
  const [playerName, setPlayerName] = useState('');
  const [isGameStarted, setIsGameStarted] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [error, setError] = useState('');
  const [rankings, setRankings] = useState<{name: string, finishtime: number}[]>([]);

  useEffect(() => {
    const fetchRankings = async () => {
      const gasUrl = process.env.NEXT_PUBLIC_APPS_SCRIPT_URL;
      if (gasUrl) {
        try {
          const res = await fetch(gasUrl);
          const data = await res.json();
          if (Array.isArray(data)) {
            setRankings(data.slice(0, 3));
            return;
          }
        } catch (e) {
          console.error('Failed to fetch global rankings:', e);
        }
      }
      
      const localData = localStorage.getItem('inu_breakout_rankings');
      if (localData) {
        setRankings(JSON.parse(localData).slice(0, 3));
      }
    };
    fetchRankings();
  }, []);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleStartGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) {
      setError('이름을 입력해주세요!');
      return;
    }
    setError('');
    setIsGameStarted(true);
  };

  if (isGameStarted) {
    return <BreakoutGame playerName={playerName} onExit={() => setIsGameStarted(false)} />;
  }

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center p-4 bg-background relative overflow-hidden">
      {/* 배경 장식 요소 */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-3xl animate-pulse" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-accent/5 rounded-full blur-3xl animate-pulse" />

      <div className="w-full max-w-5xl flex flex-col lg:grid lg:grid-cols-2 gap-4 lg:gap-8 items-center z-10">
        {/* 왼쪽: 브랜드 및 마스코트 */}
        <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-2 lg:space-y-4 w-full">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-full text-primary font-bold text-[8px] md:text-[10px] tracking-wider uppercase">
            <span className="relative flex h-1 w-1 md:h-1.5 md:w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-1 w-1 md:h-1.5 md:w-1.5 bg-primary"></span>
            </span>
            새 시즌 라이브
          </div>
          
          <div className="space-y-0 lg:space-y-1">
            <h1 className="text-4xl md:text-6xl lg:text-7xl game-title leading-tight tracking-tighter">
              INU<span className="lg:hidden"> </span><span className="hidden lg:inline"><br /></span>
              <span className="text-secondary">벽돌깨기</span>
            </h1>
            <p className="text-xs md:text-sm lg:text-base text-slate-500 max-w-sm font-medium">
              인천대학교 횃불이와 함께하는 아케이드 챌린지!
            </p>
          </div>

          <div className="relative w-40 h-40 md:w-64 md:h-64 lg:w-80 lg:h-80 animate-float mt-2 lg:mt-4 group">
            {/* 마스코트 원형 프레임 */}
            <div className="absolute inset-0 bg-white rounded-full shadow-xl border-2 md:border-4 border-primary/20 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 to-accent/5" />
              {!imageError ? (
                <Image
                  src="/images/Mascot.jpg"
                  alt="인천대학교 마스코트 횃불이"
                  fill
                  className="object-contain p-3 md:p-4 rounded-full"
                  priority
                  onError={() => setImageError(true)}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-primary/20">
                  <span className="text-2xl md:text-4xl font-bold tracking-tighter italic">INU</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 오른쪽: 로그인 카드 */}
        <div className="flex justify-center lg:justify-end w-full">
          <div className="w-full max-w-sm glass-morphism rounded-2xl md:rounded-[2rem] p-5 md:p-8 space-y-4 md:space-y-6 border-white/80 shadow-2xl relative">
            <div className="space-y-0.5 text-center lg:text-left">
              <h2 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight">준비되셨나요?</h2>
              <p className="text-slate-400 font-medium text-xs md:text-sm">이름을 입력하고 랭킹에 도전하세요.</p>
            </div>

            <form onSubmit={handleStartGame} className="space-y-4 md:space-y-5">
              <div className="space-y-1 md:space-y-2">
                <label className="text-[9px] md:text-[10px] font-bold uppercase tracking-widest text-primary ml-1">플레이어 이름</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-primary transition-colors">
                    👤
                  </div>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="멋진_닉네임"
                    className="w-full pl-11 pr-6 py-3 md:py-4 bg-slate-50 border border-slate-100 rounded-xl text-slate-800 placeholder:text-slate-300 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all font-semibold text-sm md:text-base"
                  />
                </div>
                {error && (
                  <p className="text-red-500 text-[9px] md:text-[10px] font-bold ml-1 animate-pulse">
                    ⚠️ {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 md:py-4 bg-primary text-white rounded-xl font-black text-base md:text-lg hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/30 flex items-center justify-center gap-2 group"
              >
                게임 시작하기
                <span className="group-hover:translate-x-1 transition-transform">→</span>
              </button>

              <div className="flex items-center gap-4 py-0.5">
                <div className="h-[1px] flex-1 bg-slate-100" />
                <span className="text-[8px] md:text-[9px] font-bold text-slate-300 uppercase tracking-widest text-center">전체 TOP 3 랭킹</span>
                <div className="h-[1px] flex-1 bg-slate-100" />
              </div>

              <div className="space-y-1.5">
                {rankings.length > 0 ? (
                  rankings.map((r, i) => (
                    <div key={i} className="flex justify-between items-center p-2 md:p-3 bg-slate-50/50 border border-slate-100/50 rounded-xl">
                      <div className="flex items-center gap-2">
                        <span className={`w-4 h-4 md:w-5 md:h-5 rounded-full flex items-center justify-center text-[8px] md:text-[10px] font-black ${
                          i === 0 ? 'bg-yellow-400 text-white' : 
                          i === 1 ? 'bg-slate-300 text-white' : 
                          'bg-orange-300 text-white'
                        }`}>
                          {i + 1}
                        </span>
                        <span className="font-bold text-slate-600 text-[9px] md:text-[10px]">{r.name}</span>
                      </div>
                      <span className="font-black text-primary text-[9px] md:text-[10px]">{formatTime(r.finishtime)}</span>
                    </div>
                  ))
                ) : (
                  <div className="py-2 text-center text-slate-300 text-[9px] font-bold italic">
                    아직 기록이 없습니다.
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* 하단 정보 */}
      <div className="mt-4 md:mt-8 flex flex-col items-center space-y-1 opacity-50">
        <p className="text-[9px] md:text-[10px] font-black tracking-[0.2em] uppercase text-slate-800">
          제작자 표강현
        </p>
        <div className="h-0.5 w-6 md:w-8 bg-primary rounded-full" />
      </div>
    </main>
  );
}
