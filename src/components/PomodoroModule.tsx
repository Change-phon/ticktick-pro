import React, { useMemo, useState } from 'react';
import { addDays, format, startOfToday } from 'date-fns';
import {
  CheckCircle2,
  Clock,
  Headphones,
  Pause,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Timer,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { pruneOldFocusSessions } from '../utils/focusLogs';
import { WHITE_NOISE_OPTIONS } from '../utils/soundEngine';
import { UiIcon } from './UiIcon';

const POMO_BACKGROUND_STORAGE_KEY = 'ticktick_pro_v2_pomodoro_background';

type PomoBackground =
  | { kind: 'preset'; presetId: string }
  | { kind: 'image'; dataUrl: string };

type PomoBackgroundPreset = {
  id: string;
  name: string;
  light: string;
  dark: string;
};

const POMO_BACKGROUND_PRESETS: PomoBackgroundPreset[] = [
  {
    id: 'morning-mist',
    name: '晨雾',
    light: 'radial-gradient(120% 110% at 18% 0%, #dbe9f6 0%, #f3e9e2 48%, #f7f1e8 100%)',
    dark: 'radial-gradient(120% 110% at 18% 0%, #273b50 0%, #272a2f 48%, #1a1815 100%)',
  },
  {
    id: 'pine',
    name: '松林',
    light: 'radial-gradient(120% 110% at 75% 0%, #d9e6d9 0%, #eef0e4 48%, #ece2d3 100%)',
    dark: 'radial-gradient(120% 110% at 75% 0%, #244034 0%, #242b24 48%, #191815 100%)',
  },
  {
    id: 'sea-salt',
    name: '海盐',
    light: 'linear-gradient(135deg, #dbe8ee 0%, #f2f3ef 48%, #e7dfd4 100%)',
    dark: 'linear-gradient(135deg, #1d3540 0%, #252c2e 48%, #181615 100%)',
  },
  {
    id: 'dusk',
    name: '暮色',
    light: 'radial-gradient(120% 110% at 22% 0%, #eadce9 0%, #f3e8dc 50%, #e9dfd2 100%)',
    dark: 'radial-gradient(120% 110% at 22% 0%, #3e2f45 0%, #2f2629 50%, #191614 100%)',
  },
];

const DEFAULT_POMO_CANVAS_LIGHT =
  'radial-gradient(120% 100% at 50% 0%, #fbf8f2 0%, #f2ede4 48%, #eae2d8 100%)';
const DEFAULT_POMO_CANVAS_DARK =
  'radial-gradient(120% 100% at 50% 0%, #3b3129 0%, #29221d 48%, #1b1714 100%)';

function readPomoBackground(): PomoBackground | null {
  try {
    const raw = window.localStorage.getItem(POMO_BACKGROUND_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as { kind?: string; presetId?: string; dataUrl?: string };
    if (candidate.kind === 'preset' && typeof candidate.presetId === 'string') {
      return POMO_BACKGROUND_PRESETS.some((preset) => preset.id === candidate.presetId)
        ? { kind: 'preset', presetId: candidate.presetId }
        : null;
    }
    if (
      candidate.kind === 'image' &&
      typeof candidate.dataUrl === 'string' &&
      candidate.dataUrl.startsWith('data:image/')
    ) {
      return { kind: 'image', dataUrl: candidate.dataUrl };
    }
  } catch {
    // Ignore invalid or unavailable local storage and fall back to the theme canvas.
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image'));
    reader.readAsDataURL(file);
  });
}

async function preparePomoBackgroundImage(file: File): Promise<string> {
  const source = await readFileAsDataUrl(file);
  const image = new Image();
  image.src = source;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Unable to decode image'));
  });
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('Empty image');
  }

  const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
  const sourceIsSmallEnough = longestSide <= 1920 && source.length <= 700_000;
  if (sourceIsSmallEnough) return source;

  const scale = Math.min(1, 1920 / longestSide);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = '#15120f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  let result = canvas.toDataURL('image/jpeg', 0.8);
  if (result.length > 1_200_000) {
    result = canvas.toDataURL('image/jpeg', 0.62);
  }
  return result;
}

export const PomodoroModule: React.FC = () => {
  const {
    tasks,
    preferences,
    updatePreferences,
    pomoMode,
    setPomoMode,
    pomoPhase,
    setPomoPhase,
    pomoRunning,
    pomoTimerRunning,
    stopwatchRunning,
    setPomoRunning,
    pomoSecondsLeft,
    stopwatchSeconds,
    activePomoTaskId,
    setActivePomoTaskId,
    activeWhiteNoise,
    setActiveWhiteNoise,
    whiteNoiseVolume,
    setWhiteNoiseVolume,
    resetPomoTimer,
    extendPomoSeconds,
    completeCurrentPomoSession,
    pomodoroSessions,
    logManualFocusSession,
    deletePomodoroSession,
    clearPomodoroSessions,
  } = useApp();

  const [sessionNote, setSessionNote] = useState('');
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualMinutes, setManualMinutes] = useState(25);
  const [manualNote, setManualNote] = useState('');
  const [showPomoSettings, setShowPomoSettings] = useState(false);
  const [mobileTab, setMobileTab] = useState<'timer' | 'history'>('timer');
  const [stopwatchLaps, setStopwatchLaps] = useState<{ index: number; totalSec: number; splitSec: number }[]>([]);
  const [pomoBackground, setPomoBackground] = useState<PomoBackground | null>(readPomoBackground);
  const [pomoBackgroundError, setPomoBackgroundError] = useState<string | null>(null);
  const [isPreparingPomoBackground, setIsPreparingPomoBackground] = useState(false);

  const applyPomoBackground = (next: PomoBackground | null) => {
    try {
      if (next) {
        window.localStorage.setItem(POMO_BACKGROUND_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(POMO_BACKGROUND_STORAGE_KEY);
      }
      setPomoBackground(next);
      setPomoBackgroundError(null);
    } catch {
      setPomoBackgroundError('图片太大，未能保存到本地。请换一张更小的图片。');
    }
  };

  const handlePomoBackgroundUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPomoBackgroundError('请选择图片文件。');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPomoBackgroundError('图片请控制在 15 MB 以内。');
      return;
    }
    setPomoBackgroundError(null);
    setIsPreparingPomoBackground(true);
    try {
      const dataUrl = await preparePomoBackgroundImage(file);
      applyPomoBackground({ kind: 'image', dataUrl });
    } catch {
      setPomoBackgroundError('无法读取这张图片，请换一张试试。');
    } finally {
      setIsPreparingPomoBackground(false);
    }
  };

  const handleRecordLap = () => {
    setStopwatchLaps((prev) => {
      const prevTotal = prev.length > 0 ? prev[0].totalSec : 0;
      const splitSec = Math.max(0, stopwatchSeconds - prevTotal);
      return [{ index: prev.length + 1, totalSec: stopwatchSeconds, splitSec }, ...prev];
    });
  };

  const formatLapClock = (secsVal: number) => {
    const m = Math.floor(secsVal / 60);
    const s = secsVal % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Focus Log Filter States (logs & overview only retain the last 7 days)
  const [logRangeFilter, setLogRangeFilter] = useState<'7days' | 'today'>('7days');
  const [logModeFilter, setLogModeFilter] = useState<'all' | 'pomo' | 'stopwatch'>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');

  const recentSessions = useMemo(
    () => pruneOldFocusSessions(pomodoroSessions),
    [pomodoroSessions]
  );

  const filteredSessions = useMemo(() => {
    const todayPrefix = format(new Date(), 'yyyy-MM-dd');
    return recentSessions.filter((sess) => {
      const dateStr = sess.startTime.slice(0, 10);
      if (logRangeFilter === 'today' && dateStr !== todayPrefix) return false;
      if (logModeFilter !== 'all' && sess.mode !== logModeFilter) return false;
      if (logSearchQuery.trim()) {
        const q = logSearchQuery.toLowerCase();
        const matchTitle = sess.taskTitle.toLowerCase().includes(q);
        const matchNote = (sess.note || '').toLowerCase().includes(q);
        if (!matchTitle && !matchNote) return false;
      }
      return true;
    });
  }, [recentSessions, logRangeFilter, logModeFilter, logSearchQuery]);

  const openTasks = tasks.filter((t) => t.status !== 'completed' && t.status !== 'trash');

  const displaySeconds = pomoMode === 'pomo' ? pomoSecondsLeft : stopwatchSeconds;
  const mins = Math.floor(displaySeconds / 60);
  const secs = displaySeconds % 60;

  const totalPhaseSeconds =
    pomoPhase === 'work'
      ? preferences.pomoDuration * 60
      : pomoPhase === 'short_break'
        ? preferences.shortBreakDuration * 60
        : preferences.longBreakDuration * 60;

  const progressRatio =
    pomoMode === 'pomo'
      ? Math.max(0, Math.min(1, 1 - pomoSecondsLeft / Math.max(1, totalPhaseSeconds)))
      : (stopwatchSeconds % 1500) / 1500;

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todaySessions = recentSessions.filter((s) => s.startTime.startsWith(todayStr));
  const todayFocusMinutes = todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const totalFocusMinutes = recentSessions.reduce((acc, s) => acc + s.durationMinutes, 0);

  const focusWeek = useMemo(() => {
    const todayDate = startOfToday();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(todayDate, index - 6);
      const dayKey = format(day, 'yyyy-MM-dd');
      const daySessions = recentSessions.filter((session) => session.startTime.slice(0, 10) === dayKey);
      const pomoMinutes = daySessions
        .filter((session) => session.mode === 'pomo')
        .reduce((sum, session) => sum + session.durationMinutes, 0);
      const stopwatchMinutes = daySessions
        .filter((session) => session.mode === 'stopwatch')
        .reduce((sum, session) => sum + session.durationMinutes, 0);
      return {
        key: dayKey,
        weekday: index === 6 ? '今天' : weekdays[day.getDay()],
        shortDate: format(day, 'M/d'),
        pomoMinutes,
        stopwatchMinutes,
        totalMinutes: pomoMinutes + stopwatchMinutes,
      };
    });
  }, [recentSessions]);
  const maxFocusMinutes = Math.max(
    1,
    ...focusWeek.map((day) => day.totalMinutes),
    preferences.dailyFocusMinutesGoal || 0
  );

  const circleRadius = 110;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const isDarkTheme = Boolean(preferences.darkMode);
  const activeBackgroundPreset =
    pomoBackground?.kind === 'preset'
      ? POMO_BACKGROUND_PRESETS.find((preset) => preset.id === pomoBackground.presetId)
      : undefined;
  const timerCanvasImage =
    pomoBackground?.kind === 'image'
      ? `url("${pomoBackground.dataUrl}")`
      : activeBackgroundPreset
        ? isDarkTheme
          ? activeBackgroundPreset.dark
          : activeBackgroundPreset.light
        : isDarkTheme
          ? DEFAULT_POMO_CANVAS_DARK
          : DEFAULT_POMO_CANVAS_LIGHT;
  const timerCanvasStyle: React.CSSProperties = {
    backgroundImage: timerCanvasImage,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundColor: isDarkTheme ? '#1b1714' : '#f2ede4',
  };
  const timerCanvasOverlayStyle: React.CSSProperties | undefined = pomoBackground
    ? {
        backgroundImage: isDarkTheme
          ? 'linear-gradient(180deg, rgba(16, 13, 11, 0.36) 0%, rgba(16, 13, 11, 0.52) 55%, rgba(16, 13, 11, 0.68) 100%)'
          : 'linear-gradient(180deg, rgba(250, 247, 242, 0.46) 0%, rgba(250, 247, 242, 0.64) 55%, rgba(250, 247, 242, 0.76) 100%)',
      }
    : undefined;

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full bg-zinc-50/70 overflow-y-auto">
      {/* Mobile Top Segmented Tab Switcher */}
      <div className="lg:hidden px-3 pt-3 pb-2 shrink-0 bg-white/70 backdrop-blur-xs border-b border-zinc-200/80">
        <div className="grid grid-cols-2 bg-zinc-100 p-0.5 rounded-xl border border-zinc-200/70 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobileTab('timer')}
            className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileTab === 'timer'
                ? 'bg-white text-zinc-950 shadow-2xs font-semibold'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>专注计时</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('history')}
            className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileTab === 'history'
                ? 'bg-white text-zinc-950 shadow-2xs font-semibold'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>记录与统计（{recentSessions.length}）</span>
          </button>
        </div>
      </div>

      {/* Left / Center: Interactive Focus Timer & White Noise Studio */}
      <div
        style={timerCanvasStyle}
        className={`relative flex-1 min-w-0 flex-col items-center justify-start lg:justify-center ${
          mobileTab === 'timer' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {pomoBackground && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={timerCanvasOverlayStyle}
          />
        )}
        <div className="relative z-10 w-full max-w-4xl flex flex-col items-center space-y-4 sm:space-y-5 px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
          {/* Mode Switcher: Pomo vs Stopwatch + Timer Settings (Switching tabs NEVER stops a running timer) */}
          <div className="w-full flex items-center justify-between">
            <div className="inline-flex bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/70">
              <button
                onClick={() => setPomoMode('pomo')}
                className={`px-3.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                  pomoMode === 'pomo'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <span>番茄钟</span>
                {pomoTimerRunning && (
                  <span
                    data-testid="pomo-running-indicator"
                    className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"
                  />
                )}
              </button>
              <button
                onClick={() => setPomoMode('stopwatch')}
                className={`px-3.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 ${
                  pomoMode === 'stopwatch'
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                <span>秒表</span>
                {stopwatchRunning && (
                  <span
                    data-testid="stopwatch-running-indicator"
                    className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                  />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowPomoSettings(true)}
                title="自定义计时器背景"
                aria-label="自定义计时器背景"
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <Palette className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                onClick={() => setShowPomoSettings((v) => !v)}
                title="自定义番茄钟时长"
                aria-label="自定义番茄钟时长"
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                <Settings2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Phase Pills for Pomodoro Mode */}
          {pomoMode === 'pomo' && (
            <div className="flex flex-wrap sm:flex-nowrap justify-center items-center gap-1.5 font-mono-num animate-view-switch">
              {(
                [
                   ['work', `专注 ${preferences.pomoDuration} 分钟`],
                   ['short_break', `短休息 ${preferences.shortBreakDuration} 分钟`],
                   ['long_break', `长休息 ${preferences.longBreakDuration} 分钟`],
                ] as const
              ).map(([phaseId, label]) => (
                <button
                  key={phaseId}
                  onClick={() => setPomoPhase(phaseId)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    pomoPhase === phaseId
                      ? 'bg-zinc-900 text-white border-zinc-900 font-semibold'
                      : 'bg-zinc-50 text-zinc-600 border-zinc-200/80 hover:bg-zinc-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Target Task Selector */}
          <div className="w-full">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400 text-center mb-1">
              专注任务
            </label>
            <select
              value={activePomoTaskId || ''}
              onChange={(e) => setActivePomoTaskId(e.target.value || null)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200/90 bg-zinc-50 text-xs font-medium text-zinc-800 focus:outline-none focus:border-zinc-900"
            >
              <option value="">通用深度专注</option>
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}{' '}
                  {t.estimatedPomos > 0
                    ? `（${t.completedPomos}/${t.estimatedPomos} 个番茄）`
                    : t.completedPomos > 0
                      ? `（${t.completedPomos} 个番茄）`
                      : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Distinct Animated Dial: Pomodoro Orbital Breathing Dial vs Stopwatch 60-Tick Chronograph */}
          {pomoMode === 'pomo' ? (
            <div
              data-testid="pomo-timer-dial"
              className="relative w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 flex items-center justify-center animate-view-switch"
            >
              {/* Breathing Aura Ring when Pomodoro is running */}
              {pomoTimerRunning && (
                <div
                  className={`absolute inset-3 rounded-full pointer-events-none animate-pomo-breathe ${
                    pomoPhase === 'work' ? 'bg-blue-500/15' : 'bg-emerald-500/15'
                  }`}
                />
              )}

              <svg className="w-full h-full -rotate-90" viewBox="0 0 260 260">
                {/* Inner decorative dashed ring */}
                <circle
                  cx="130"
                  cy="130"
                  r={circleRadius - 14}
                  stroke="#e4e4e7"
                  strokeWidth="1.5"
                  strokeDasharray="4 6"
                  fill="none"
                />
                {/* Track ring */}
                <circle
                  cx="130"
                  cy="130"
                  r={circleRadius}
                  stroke="#f4f4f5"
                  strokeWidth="8"
                  fill="none"
                />
                {/* Countdown progress arc */}
                <circle
                  cx="130"
                  cy="130"
                  r={circleRadius}
                  stroke={pomoPhase === 'work' ? '#2563eb' : '#10b981'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
                {/* Glowing Orbital Comet Tip */}
                {(() => {
                  const angleRad = progressRatio * 2 * Math.PI;
                  const tipX = 130 + circleRadius * Math.cos(angleRad);
                  const tipY = 130 + circleRadius * Math.sin(angleRad);
                  return (
                    <g>
                      {pomoTimerRunning && (
                        <circle
                          cx={tipX}
                          cy={tipY}
                          r="9"
                          fill={pomoPhase === 'work' ? '#3b82f6' : '#10b981'}
                          opacity="0.3"
                        />
                      )}
                      <circle
                        cx={tipX}
                        cy={tipY}
                        r="5"
                        fill={pomoPhase === 'work' ? '#2563eb' : '#10b981'}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })()}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-blue-600 mb-1">
                   {pomoPhase === 'work' ? '倒计时' : '休息计时'}
                </span>
                <span className="text-5xl sm:text-6xl font-bold font-mono-num tracking-tight text-zinc-900">
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
                <span className="text-xs font-medium text-zinc-400 mt-1 sm:mt-1.5 flex items-center gap-1.5">
                  {pomoTimerRunning && (
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping" />
                  )}
                   {pomoTimerRunning ? '深度专注中' : '准备开始专注'}
                </span>
              </div>
            </div>
          ) : (
            <div
              data-testid="stopwatch-dial"
              className="relative w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 flex items-center justify-center animate-view-switch"
            >
              {/* Expanding Sonar Ripple Ring when Stopwatch is running */}
              {stopwatchRunning && (
                <div className="absolute inset-4 rounded-full border-2 border-emerald-500/40 pointer-events-none animate-stopwatch-ripple" />
              )}

              <svg className="w-full h-full" viewBox="0 0 260 260">
                {/* 60 Radial Chronograph Second Ticks */}
                {Array.from({ length: 60 }, (_, idx) => {
                  const angleDeg = idx * 6 - 90;
                  const angleRad = (angleDeg * Math.PI) / 180;
                  const isMajor = idx % 5 === 0;
                  const outerR = circleRadius + 4;
                  const innerR = isMajor ? circleRadius - 8 : circleRadius - 3;
                  const x1 = 130 + innerR * Math.cos(angleRad);
                  const y1 = 130 + innerR * Math.sin(angleRad);
                  const x2 = 130 + outerR * Math.cos(angleRad);
                  const y2 = 130 + outerR * Math.sin(angleRad);
                  const activeSecond = stopwatchSeconds % 60;
                  const isLit = stopwatchRunning
                    ? idx <= activeSecond
                    : stopwatchSeconds > 0 && idx <= activeSecond;

                  return (
                    <line
                      key={idx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isLit ? '#10b981' : isMajor ? '#d4d4d8' : '#e4e4e7'}
                      strokeWidth={isMajor ? '2.5' : '1.5'}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Sweeping Chronograph Radar Hand when running */}
                {stopwatchRunning && (
                  <g className="animate-stopwatch-sweep">
                    <line
                      x1="130"
                      y1="130"
                      x2="130"
                      y2={130 - (circleRadius - 14)}
                      stroke="#10b981"
                      strokeWidth="2"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                    <circle cx="130" cy={130 - (circleRadius - 14)} r="3.5" fill="#10b981" />
                  </g>
                )}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-emerald-600 mb-1">
                  秒表
                </span>
                <span className="text-5xl sm:text-6xl font-bold font-mono-num tracking-tight text-zinc-900">
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </span>
                <span className="text-xs font-medium text-zinc-400 mt-1 sm:mt-1.5 flex items-center gap-1.5">
                  {stopwatchRunning && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  )}
                   {stopwatchRunning ? '秒表计时中' : '准备开始专注'}
                </span>
              </div>
            </div>
          )}

          {/* Quick boosts while running, or a single compact duration preset picker when idle */}
          {pomoMode === 'pomo' && (pomoTimerRunning || pomoPhase === 'work') && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {pomoTimerRunning ? (
                <>
                  <button
                    type="button"
                    onClick={() => extendPomoSeconds(60)}
                    className="px-3.5 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-mono-num font-semibold"
                  >
                    +1:00
                  </button>
                  <button
                    type="button"
                    onClick={() => extendPomoSeconds(300)}
                    className="px-3.5 py-1.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-xs font-mono-num font-semibold"
                  >
                    +5:00
                  </button>
                </>
              ) : (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
                  专注时长
                  <select
                    aria-label="专注时长预设"
                    value={preferences.pomoDuration}
                    onChange={(event) =>
                      updatePreferences({ pomoDuration: Number(event.target.value) })
                    }
                    className="h-8 rounded-lg border border-zinc-200/90 bg-white px-2.5 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-zinc-900"
                  >
                    {Array.from(new Set([15, 25, 45, 60, preferences.pomoDuration]))
                      .sort((a, b) => a - b)
                      .map((presetMin) => (
                        <option key={presetMin} value={presetMin}>
                          {presetMin} 分钟
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Controls: Modern Clock-App Oversized Pill Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              onClick={() => setPomoRunning(!pomoRunning)}
              className={`min-h-[44px] px-7 py-2.5 rounded-full font-semibold text-xs flex items-center gap-2 shadow-sm transition-colors ${
                pomoRunning
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-white'
              }`}
            >
              {pomoRunning ? (
                <>
                  <Pause className="w-4 h-4 fill-current" /> 暂停
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" /> 开始专注
                </>
              )}
            </button>

            {pomoMode === 'stopwatch' && stopwatchRunning && (
              <button
                type="button"
                onClick={handleRecordLap}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 hover:bg-blue-100 text-xs font-semibold"
              >
                计次
              </button>
            )}

            <button
              onClick={() => {
                resetPomoTimer();
                if (pomoMode === 'stopwatch') setStopwatchLaps([]);
              }}
              title="重置计时"
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-full border border-zinc-200/90 text-zinc-600 hover:bg-zinc-100 flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              onClick={() => {
                completeCurrentPomoSession(sessionNote);
                setSessionNote('');
                if (pomoMode === 'stopwatch') setStopwatchLaps([]);
              }}
              title="立即结束并记录专注"
              className="min-h-[44px] px-4 py-2.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} /> 结束并记录
            </button>
          </div>

          {/* Stopwatch Laps List (Modern Clock-App Splits) */}
          {pomoMode === 'stopwatch' && stopwatchLaps.length > 0 && (
            <div className="w-full rounded-xl bg-zinc-50 border border-zinc-200/80 p-2.5 max-h-36 overflow-y-auto space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-1">
                <span>计次</span>
                <span>分段</span>
                <span>总计</span>
              </div>
              {stopwatchLaps.map((lap) => (
                <div
                  key={lap.index}
                  className="flex items-center justify-between text-xs font-mono-num px-1.5 py-1 rounded-lg bg-white border border-zinc-100"
                >
                  <span className="text-zinc-500 font-semibold">#{lap.index}</span>
                  <span className="text-emerald-600 font-semibold">+{formatLapClock(lap.splitSec)}</span>
                  <span className="text-zinc-900 font-bold">{formatLapClock(lap.totalSec)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Premium White Noise / Ambient Sound Mixer */}
          <div className="w-full pt-4 border-t border-zinc-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-zinc-600" strokeWidth={1.75} />
                白噪音与氛围音
              </span>
              <div className="flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={whiteNoiseVolume}
                  onChange={(e) => setWhiteNoiseVolume(Number(e.target.value))}
                  aria-label="白噪音音量"
                  className="w-20 accent-zinc-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-1.5">
              {WHITE_NOISE_OPTIONS.map((opt) => {
                const isSelected = activeWhiteNoise === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setActiveWhiteNoise(opt.id)}
                    className={`p-2 rounded-lg border text-left ${
                      isSelected
                        ? 'bg-zinc-900 border-zinc-900 text-white'
                        : 'bg-zinc-50/80 border-zinc-200/80 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <UiIcon name={opt.icon} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.name}</span>
                    </div>
                    <div
                      className={`text-[10px] truncate mt-0.5 ${
                        isSelected ? 'text-zinc-300' : 'text-zinc-400'
                      }`}
                    >
                      {opt.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Focus Statistics & Record History */}
      <div
        className={`w-full lg:w-[420px] border-t lg:border-t-0 lg:border-l border-zinc-200/80 bg-white p-4 sm:p-6 flex-col space-y-5 sm:space-y-6 shrink-0 ${
          mobileTab === 'history' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 tracking-tight flex items-center gap-1.5">
              <span>专注概览与时间线</span>
              <span className="text-[10px] font-medium text-zinc-400">（近 7 天）</span>
            </h2>
            <p className="text-xs text-zinc-400 font-mono-num mt-0.5">
              今日目标：{todayFocusMinutes} / {preferences.dailyFocusMinutesGoal} 分钟
            </p>
          </div>
          <button
            onClick={() => setShowManualModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} /> 添加记录
          </button>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
            <div className="text-[11px] font-medium text-zinc-500">今日番茄</div>
            <div className="text-xl font-bold font-mono-num text-zinc-900 mt-1">
              {todaySessions.length}{' '}
              <span className="text-xs font-normal text-zinc-400">
                / {preferences.dailyPomoGoal}
              </span>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
            <div className="text-[11px] font-medium text-zinc-500">今日专注</div>
            <div className="text-xl font-bold font-mono-num text-blue-600 mt-1">
              {Math.floor(todayFocusMinutes / 60)} 小时 {todayFocusMinutes % 60} 分钟
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
            <div className="text-[11px] font-medium text-zinc-500">近 7 天次数</div>
            <div className="text-xl font-bold font-mono-num text-zinc-900 mt-1">
              {recentSessions.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
            <div className="text-[11px] font-medium text-zinc-500">近 7 天专注时长</div>
            <div className="text-xl font-bold font-mono-num text-emerald-600 mt-1">
              {Math.floor(totalFocusMinutes / 60)} 小时 {totalFocusMinutes % 60} 分钟
            </div>
          </div>
        </div>

        {/* 7-day focus trend, stacked by timer type */}
        <div
          data-testid="pomodoro-week-chart"
          role="img"
          aria-label="近 7 天专注时长柱状图"
          className="rounded-xl bg-zinc-50 border border-zinc-200/80 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-medium text-zinc-500">近 7 天专注分布</div>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                番茄钟
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                秒表
              </span>
            </div>
          </div>
          <div className="mt-3 flex h-24 items-end gap-2">
            {focusWeek.map((day) => {
              const totalPercent =
                day.totalMinutes > 0
                  ? Math.max(4, (day.totalMinutes / maxFocusMinutes) * 100)
                  : 0;
              const pomoPercent =
                day.totalMinutes > 0 ? (day.pomoMinutes / day.totalMinutes) * 100 : 0;
              return (
                <div
                  key={day.key}
                  className="flex h-full flex-1 items-end justify-center"
                  title={`${day.shortDate}：${day.totalMinutes} 分钟（番茄钟 ${day.pomoMinutes} 分钟 · 秒表 ${day.stopwatchMinutes} 分钟）`}
                >
                  <div
                    className="flex w-full max-w-[26px] flex-col-reverse overflow-hidden rounded-t-[5px] bg-zinc-200/70"
                    style={{ height: day.totalMinutes > 0 ? `${totalPercent}%` : '3px' }}
                  >
                    {day.pomoMinutes > 0 && (
                      <div className="bg-blue-500/90" style={{ height: `${pomoPercent}%` }} />
                    )}
                    {day.stopwatchMinutes > 0 && (
                      <div
                        className="bg-emerald-500/85"
                        style={{ height: `${100 - pomoPercent}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2">
            {focusWeek.map((day) => (
              <div key={day.key} className="flex-1 text-center">
                <div
                  className={`text-[10px] ${
                    day.weekday === '今天'
                      ? 'font-semibold text-zinc-800'
                      : 'text-zinc-400'
                  }`}
                >
                  {day.weekday}
                </div>
                <div className="text-[9px] font-mono-num text-zinc-400">{day.shortDate}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Focus Timeline Log with Filters & Delete Actions */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              专注记录（{filteredSessions.length}/{recentSessions.length}）
            </h3>
            {recentSessions.length > 0 && (
              <button
                type="button"
                onClick={clearPomodoroSessions}
                 title="清空所有专注记录"
                className="text-[10px] font-semibold text-rose-600 hover:text-rose-700 px-1.5 py-0.5 rounded hover:bg-rose-50"
              >
                 全部清空
              </button>
            )}
          </div>

          {/* Filter Bar: Date Range, Mode (Pomo/Stopwatch), and Search */}
          <div className="space-y-2 mb-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/70">
                {(
                  [
                     ['7days', '近 7 天'],
                     ['today', '今天'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLogRangeFilter(id)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      logRangeFilter === id
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/70">
                {(
                  [
                     ['all', '全部'],
                     ['pomo', '番茄钟'],
                     ['stopwatch', '秒表'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setLogModeFilter(id)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      logModeFilter === id
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-50 border border-zinc-200/80">
              <Search className="w-3 h-3 text-zinc-400 shrink-0" strokeWidth={1.75} />
              <input
                type="text"
                value={logSearchQuery}
                onChange={(e) => setLogSearchQuery(e.target.value)}
                placeholder="按任务或备注筛选专注记录…"
                className="flex-1 min-w-0 bg-transparent text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2 overflow-y-auto flex-1 pr-1">
            {filteredSessions.length === 0 ? (
              <div className="text-center py-8 text-xs text-zinc-400">
                没有符合当前筛选条件的专注记录。
              </div>
            ) : (
              filteredSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="group p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-800 truncate">
                      {sess.taskTitle}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-mono-num font-bold text-zinc-900">
                        +{sess.durationMinutes} 分钟
                      </span>
                      <button
                        type="button"
                        onClick={() => deletePomodoroSession(sess.id)}
                        title="删除专注记录"
                        aria-label={`删除专注记录：${sess.taskTitle}`}
                        className="p-1 rounded hover:bg-rose-50 text-zinc-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                  {sess.note && <p className="text-[11px] text-zinc-500">{sess.note}</p>}
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-zinc-400 pt-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" strokeWidth={1.75} />
                      {sess.startTime.slice(0, 10)}（{sess.mode === 'pomo' ? '番茄钟' : '秒表'}）
                    </span>
                    {sess.whiteNoiseUsed && (
                      <span className="inline-flex items-center gap-1">
                        <Headphones className="w-3 h-3" strokeWidth={1.75} />
                        {WHITE_NOISE_OPTIONS.find((opt) => opt.id === sess.whiteNoiseUsed)?.name ??
                          sess.whiteNoiseUsed}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Modal: Manual Focus Record */}
      {showManualModal && (
        <div
          onClick={() => setShowManualModal(false)}
          className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              logManualFocusSession(
                manualTitle || '深度专注',
                manualMinutes,
                new Date().toISOString(),
                manualNote
              );
              setManualTitle('');
              setManualNote('');
              setShowManualModal(false);
            }}
            className="surface-floating rounded-xl w-full max-w-sm p-5 space-y-3 animate-modal"
          >
            <h3 className="text-sm font-semibold text-zinc-900">手动添加专注记录</h3>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">任务 / 主题</label>
              <input
                type="text"
                required
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="你在专注什么？"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                时长（分钟）
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 font-mono-num focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">专注备注</label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="主要收获…"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-600 hover:bg-zinc-100"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
              >
                保存专注记录
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Pomo Timer Settings */}
      {showPomoSettings && (
        <div
          onClick={() => setShowPomoSettings(false)}
          className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-floating rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-4 animate-modal"
          >
            <h3 className="text-sm font-semibold text-zinc-900">番茄钟设置</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  专注（分钟）
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={preferences.pomoDuration}
                  onChange={(e) =>
                    updatePreferences({ pomoDuration: Math.max(5, Number(e.target.value)) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  短休息
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={preferences.shortBreakDuration}
                  onChange={(e) =>
                    updatePreferences({ shortBreakDuration: Math.max(1, Number(e.target.value)) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  长休息
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={preferences.longBreakDuration}
                  onChange={(e) =>
                    updatePreferences({ longBreakDuration: Math.max(5, Number(e.target.value)) })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 font-mono-num"
                />
              </div>
            </div>
            <div className="pt-4 border-t border-zinc-200/80 space-y-3">
              <div>
                <div className="text-xs font-semibold text-zinc-800">计时器背景</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  让计时区铺满整个空间。选择渐变，或者使用一张自己的图片。
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2">
                <button
                  type="button"
                  onClick={() => applyPomoBackground(null)}
                  aria-label="默认背景"
                  aria-pressed={!pomoBackground}
                  title="默认背景"
                  className={`relative h-14 rounded-lg border overflow-hidden text-left ${
                    !pomoBackground ? 'border-white ring-2 ring-blue-500' : 'border-zinc-200/80'
                  }`}
                  style={{
                    backgroundImage: isDarkTheme ? DEFAULT_POMO_CANVAS_DARK : DEFAULT_POMO_CANVAS_LIGHT,
                  }}
                >
                  {!pomoBackground && (
                    <CheckCircle2 className="absolute right-1.5 top-1.5 w-4 h-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]" />
                  )}
                  <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/35 text-[10px] font-medium text-white">
                    默认
                  </span>
                </button>
                {POMO_BACKGROUND_PRESETS.map((preset) => {
                  const isSelected =
                    pomoBackground?.kind === 'preset' && pomoBackground.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPomoBackground({ kind: 'preset', presetId: preset.id })}
                      aria-label={`${preset.name}背景`}
                      aria-pressed={isSelected}
                      title={`${preset.name}背景`}
                      className={`relative h-14 rounded-lg border overflow-hidden text-left ${
                        isSelected ? 'border-white ring-2 ring-blue-500' : 'border-zinc-200/80'
                      }`}
                      style={{ backgroundImage: isDarkTheme ? preset.dark : preset.light }}
                    >
                      {isSelected && (
                        <CheckCircle2 className="absolute right-1.5 top-1.5 w-4 h-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]" />
                      )}
                      <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/35 text-[10px] font-medium text-white truncate">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer ${
                    isPreparingPomoBackground ? 'opacity-60 cursor-wait' : ''
                  }`}
                >
                  {isPreparingPomoBackground ? '处理图片中…' : '选择本地图片…'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePomoBackgroundUpload}
                    disabled={isPreparingPomoBackground}
                    aria-label="选择本地图片作为计时器背景"
                    className="sr-only"
                  />
                </label>
                {pomoBackground?.kind === 'image' && (
                  <>
                    <span className="text-[11px] text-zinc-500">当前使用自定义图片</span>
                    <button
                      type="button"
                      onClick={() => applyPomoBackground(null)}
                      className="text-[11px] font-medium text-zinc-500 hover:text-zinc-800"
                    >
                      清除图片
                    </button>
                  </>
                )}
              </div>
              {pomoBackgroundError && (
                <p className="text-[11px] text-rose-600" role="alert">
                  {pomoBackgroundError}
                </p>
              )}
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setShowPomoSettings(false)}
                className="px-4 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
