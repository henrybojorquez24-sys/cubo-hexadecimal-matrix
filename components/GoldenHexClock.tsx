'use client';

import React, { useState, useEffect } from 'react';

export const GoldenHexClock = () => {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toHex = (val: number) => val.toString(16).padStart(2, '0').toUpperCase();
  
  const h = toHex(time.getHours());
  const m = toHex(time.getMinutes());
  const s = toHex(time.getSeconds());

  return (
    <div className="flex flex-col items-center justify-center p-4 bg-[#0b1120] border border-[#38bdf8]/20 rounded-2xl shadow-[0_0_20px_rgba(56,189,248,0.1)]">
      <div className="text-[10px] text-[#64748b] font-mono mb-2 tracking-[0.3em] uppercase">Reloj Hexadecimal Áureo</div>
      <div className="flex gap-3 items-center">
        <div className="text-2xl font-black text-[#38bdf8] font-mono tracking-tighter">0x{h}</div>
        <div className="w-1 h-1 rounded-full bg-[#f59e0b] animate-pulse" />
        <div className="text-2xl font-black text-[#38bdf8] font-mono tracking-tighter">0x{m}</div>
        <div className="w-1 h-1 rounded-full bg-[#f59e0b] animate-pulse" />
        <div className="text-2xl font-black text-[#f59e0b] font-mono tracking-tighter">0x{s}</div>
      </div>
      <div className="mt-2 text-[8px] text-[#64748b] font-mono italic">
        Sincronizado con Phi Core 1.618
      </div>
    </div>
  );
};
