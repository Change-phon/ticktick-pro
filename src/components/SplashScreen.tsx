import React, { useEffect, useState } from 'react';

export const SplashScreen: React.FC = () => {
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return false;
    return true;
  });
  const [isFading, setIsFading] = useState(false);
  const [progress, setProgress] = useState(20);

  useEffect(() => {
    const progressTimer1 = setTimeout(() => setProgress(65), 300);
    const progressTimer2 = setTimeout(() => setProgress(100), 800);

    const fadeTimer = setTimeout(() => {
      setIsFading(true);
    }, 1150);

    const removeTimer = setTimeout(() => {
      setIsVisible(false);
    }, 1650);

    return () => {
      clearTimeout(progressTimer1);
      clearTimeout(progressTimer2);
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  const handleSkip = () => {
    setIsFading(true);
    window.setTimeout(() => setIsVisible(false), 250);
  };

  if (!isVisible) return null;

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-[100] flex items-center justify-center select-none bg-[#111111] text-white transition-opacity duration-500 ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        <img src="./app-icon.svg" alt="Cayzify" className="w-16 h-16 rounded-2xl" />
        <div className="mt-5 text-xl font-semibold tracking-tight">Cayzify</div>
        <div className="mt-1.5 text-sm text-zinc-400">正在打开工作区</div>
        <div className="mt-8 h-0.5 w-44 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-zinc-300 transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
