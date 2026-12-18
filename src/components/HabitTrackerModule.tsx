import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, subDays } from 'date-fns';
import {
  Award,
  Check,
  Flame,
  MessageSquarePlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Habit, HabitLogEntry } from '../types';
import { HABIT_ICON_KEYS, UiIcon } from './UiIcon';
import { HABIT_MOOD_LABELS, habitUnitLabel } from '../utils/labels';

interface HabitGoalPreset {
  id: string;
  label: string;
  unit: string;
  defaultTarget: number;
  example: string;
}

const HABIT_GOAL_PRESETS: HabitGoalPreset[] = [
  { id: 'glasses', label: '杯数', unit: 'glasses', defaultTarget: 8, example: '每天 8 杯' },
  { id: 'mins', label: '分钟', unit: 'mins', defaultTarget: 30, example: '每天 30 分钟' },
  { id: 'pages', label: '页数', unit: 'pages', defaultTarget: 20, example: '每天 20 页' },
  { id: 'times', label: '次数', unit: 'times', defaultTarget: 3, example: '每天 3 次' },
  { id: 'ml', label: '饮水（毫升）', unit: 'ml', defaultTarget: 2000, example: '每天 2000 毫升' },
  { id: 'steps', label: '步数', unit: 'steps', defaultTarget: 10000, example: '每天 10000 步' },
];

function getHabitStep(targetValue: number, unit: string): number {
  const normalizedUnit = (unit || '').trim().toLowerCase();
  if (normalizedUnit === 'glasses' || normalizedUnit === 'times') return 1;
  if (normalizedUnit === 'ml' && targetValue >= 500) return 250;
  if (normalizedUnit === 'steps' && targetValue >= 2000) return 2500;
  if (normalizedUnit === 'mins') {
    return targetValue <= 15 ? 5 : targetValue <= 45 ? 10 : 15;
  }
  if (normalizedUnit === 'pages') {
    return targetValue <= 10 ? 1 : targetValue <= 30 ? 5 : 10;
  }
  if (targetValue <= 10) return 1;
  return Math.max(1, Math.round(targetValue / 4));
}

export const HabitTrackerModule: React.FC = () => {
  const {
    habits,
    addHabit,
    updateHabit,
    toggleHabitDate,
    toggleHabitSkip,
    deleteHabitLog,
    clearHabitLogs,
    deleteHabit,
    rightPaneWidth,
    setRightPaneWidth,
  } = useApp();

  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(habits[0]?.id || null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [quote, setQuote] = useState('');
  const [icon, setIcon] = useState('flame');
  const [color, setColor] = useState('#10b981');
  const [section, setSection] = useState<Habit['section']>('morning');
  const [goalType, setGoalType] = useState<Habit['goalType']>('check');
  const [targetValue, setTargetValue] = useState(1);
  const [unit, setUnit] = useState('times');
  const [frequencyType, setFrequencyType] = useState<Habit['frequencyType']>('daily');
  const [frequencyCount, setFrequencyCount] = useState<number>(7);

  // Habit Log Filter State (strictly Today & Yesterday logs)
  const [habitLogRange, setHabitLogRange] = useState<'both' | 'today' | 'yesterday'>('both');
  const [habitMoodFilter, setHabitMoodFilter] = useState<'all' | 'great' | 'good' | 'neutral' | 'tired'>('all');
  const [mobileHabitView, setMobileHabitView] = useState<'today' | 'matrix'>('today');
  const [isResizing, setIsResizing] = useState(false);
  const matrixScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mobileHabitView === 'matrix' && matrixScrollRef.current) {
      matrixScrollRef.current.scrollLeft = matrixScrollRef.current.scrollWidth;
    }
  }, [mobileHabitView]);

  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = rightPaneWidth;
    const onMouseMove = (moveEvent: MouseEvent) => {
      setRightPaneWidth(startWidth + (startX - moveEvent.clientX));
    };
    const onMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const [logModalTarget, setLogModalTarget] = useState<{ habitId: string; dateStr: string } | null>(
    null
  );
  const [logMood, setLogMood] = useState<HabitLogEntry['mood']>('great');
  const [logNote, setLogNote] = useState('');

  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => subDays(today, 6 - i)),
    []
  );

  const calculateStreak = (habit: Habit): number => {
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const dStr = format(subDays(today, i), 'yyyy-MM-dd');
      const entry = habit.logs[dStr];
      if (entry?.completed) {
        streak++;
      } else if (entry?.skipped) {
        // Rest / Skip days bridge streaks without resetting them
        continue;
      } else if (i > 0) {
        break;
      }
    }
    return streak;
  };

  const getWeeklyCompletedCount = (habit: Habit): number =>
    last7Days.reduce((acc, d) => {
      const dStr = format(d, 'yyyy-MM-dd');
      return acc + (habit.logs[dStr]?.completed ? 1 : 0);
    }, 0);

  const selectedHabit =
    habits.find((h) => h.id === selectedHabitId) ||
    (typeof window !== 'undefined' && window.innerWidth >= 1024 ? habits[0] : null);

  const openEditHabitModal = (habit: Habit) => {
    setEditingHabitId(habit.id);
    setName(habit.name);
    setQuote(habit.quote);
    setIcon(habit.icon);
    setColor(habit.color);
    setSection(habit.section);
    setGoalType(habit.goalType);
    setTargetValue(habit.targetValue);
    setUnit(habit.unit);
    setFrequencyType(habit.frequencyType || 'daily');
    setFrequencyCount(habit.frequencyCount || 7);
    setShowNewModal(true);
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const resolvedFreqCount = frequencyType === 'daily' ? 7 : Math.max(1, Math.min(7, frequencyCount));
    if (editingHabitId) {
      updateHabit(editingHabitId, {
        name: name.trim(),
        quote: quote.trim() || '每天一点小进步，久而久之就会带来显著改变。',
        icon,
        color,
        section,
        frequencyType,
        frequencyCount: resolvedFreqCount,
        goalType,
        targetValue: goalType === 'check' ? 1 : targetValue,
        unit: goalType === 'check' ? 'times' : unit,
      });
    } else {
      addHabit({
        name: name.trim(),
        quote: quote.trim() || '每天一点小进步，久而久之就会带来显著改变。',
        icon,
        color,
        section,
        frequencyType,
        frequencyDays: [0, 1, 2, 3, 4, 5, 6],
        frequencyCount: resolvedFreqCount,
        goalType,
        targetValue: goalType === 'check' ? 1 : targetValue,
        unit: goalType === 'check' ? 'times' : unit,
        autoPopLog: true,
      });
    }
    setName('');
    setQuote('');
    setFrequencyType('daily');
    setFrequencyCount(7);
    setEditingHabitId(null);
    setShowNewModal(false);
  };

  const sections: { id: Habit['section']; label: string; iconKey: string }[] = [
    { id: 'morning', label: '早晨习惯', iconKey: 'sunrise' },
    { id: 'afternoon', label: '下午', iconKey: 'sun' },
    { id: 'evening', label: '晚上', iconKey: 'moon' },
    { id: 'anytime', label: '随时', iconKey: 'zap' },
  ];

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full bg-white overflow-y-auto lg:overflow-hidden">
      {/* Main Habit Check-in Matrix */}
      <div className="flex-1 flex flex-col lg:h-full lg:overflow-y-auto p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-semibold text-zinc-900 flex items-center gap-2 tracking-tight">
              <Flame className="w-4 h-4 text-orange-500 shrink-0" strokeWidth={1.75} />
              习惯打卡
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              点击日期圆圈打卡。
            </p>
          </div>
          <button
            onClick={() => {
              setEditingHabitId(null);
              setName('');
              setQuote('');
              setIcon('flame');
              setColor('#10b981');
              setSection('morning');
              setGoalType('check');
              setTargetValue(8);
              setUnit('glasses');
              setShowNewModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} /> 新建习惯
          </button>
        </div>

        {/* Mobile View Switcher (<768px): Today's Fast Check-in vs 7-Day Matrix */}
        <div className="md:hidden grid grid-cols-2 bg-zinc-100 p-0.5 rounded-xl border border-zinc-200/70 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobileHabitView('today')}
            className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileHabitView === 'today'
                ? 'bg-white text-zinc-950 shadow-2xs font-semibold'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>今日习惯</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileHabitView('matrix')}
            className={`py-2 rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
              mobileHabitView === 'matrix'
                ? 'bg-white text-zinc-950 shadow-2xs font-semibold'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <span>本周视图</span>
          </button>
        </div>

        {/* Mobile Native Checklist for Today */}
        {mobileHabitView === 'today' && (
          <div className="md:hidden space-y-3 animate-view-switch">
            {sections.map((sec) => {
              const secHabits = habits.filter((h) => h.section === sec.id);
              if (secHabits.length === 0) return null;

              return (
                <div key={sec.id} className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 px-1">
                    <UiIcon name={sec.iconKey} className="w-3 h-3 text-zinc-400" />
                    {sec.label}
                  </div>
                  {secHabits.map((habit) => {
                    const streak = calculateStreak(habit);
                    const todayLog = habit.logs[todayStr];
                    const isCompleted = Boolean(todayLog?.completed);
                    const isSelected = selectedHabit?.id === habit.id;

                    return (
                      <div
                        key={habit.id}
                        onClick={() => setSelectedHabitId(habit.id)}
                        className={`surface-card rounded-xl p-3 flex items-center justify-between gap-3 border transition-all duration-150 ${
                          isSelected ? 'border-zinc-900 shadow-xs' : 'border-zinc-200/80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            style={{ backgroundColor: `${habit.color}15`, color: habit.color }}
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-black/[0.04]"
                          >
                            <UiIcon name={habit.icon} className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-zinc-900 truncate flex items-center gap-1.5">
                              {habit.name}
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-num font-medium text-orange-500">
                                <Flame className="w-3 h-3 fill-orange-500" />
                                {streak} 天
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5 font-mono-num">
                              {habit.goalType === 'quantified'
                                 ? `已记录：${todayLog?.value || 0}/${habit.targetValue} ${habitUnitLabel(habit.unit)}`
                                : habit.quote}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLogModalTarget({ habitId: habit.id, dateStr: todayStr });
                            }}
                            title="记录感想"
                            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                          >
                            <MessageSquarePlus className="w-4 h-4" strokeWidth={1.75} />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleHabitDate(habit.id, todayStr);
                            }}
                            style={{
                              backgroundColor: isCompleted ? habit.color : undefined,
                              borderColor: isCompleted ? habit.color : undefined,
                            }}
                            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center font-bold font-mono-num text-xs tactile-press ${
                              isCompleted
                                ? 'text-white shadow-xs'
                                : 'border-zinc-300 text-zinc-400 hover:border-zinc-400'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="w-4 h-4 stroke-[2.75] animate-check" />
                            ) : habit.goalType === 'quantified' && (todayLog?.value || 0) > 0 ? (
                              <span className="text-[10px] text-zinc-900 font-semibold">
                                {Math.round(((todayLog?.value || 0) / habit.targetValue) * 100)}%
                              </span>
                            ) : null}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* 7-Day Column Header & Matrix (Clean Fixed Left Habit Column + Sliding Right Dates Section) */}
        <div
          className={`${
            mobileHabitView === 'matrix' ? 'flex animate-view-switch' : 'hidden md:flex'
          } surface-card rounded-2xl overflow-hidden border border-zinc-200/80`}
        >
          {/* Left Fixed Habit Column (Never scrolls horizontally) */}
          <div
            data-testid="habit-weekly-left-column"
            className="w-[148px] sm:w-[220px] md:flex-1 shrink-0 border-r border-zinc-100 bg-transparent select-none z-10 shadow-[6px_0_16px_-10px_rgba(9,9,11,0.07)] sm:shadow-none"
          >
            <div className="h-[58px] px-3 sm:px-4 flex items-center justify-between bg-zinc-50/70 border-b border-zinc-100">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                习惯
              </span>
              <span className="text-[10px] font-mono-num font-medium text-zinc-400 bg-zinc-200/60 px-1.5 py-0.5 rounded-md">
                {habits.length}
              </span>
            </div>

            <div>
              {sections.map((sec) => {
                const secHabits = habits.filter((h) => h.section === sec.id);
                if (secHabits.length === 0) return null;

                return (
                  <div key={sec.id}>
                    <div className="h-7 px-3 sm:px-4 bg-zinc-50/60 border-b border-zinc-100/80 text-[9px] font-semibold uppercase tracking-widest text-zinc-400 flex items-center">
                      <span className="truncate">{sec.label}</span>
                    </div>
                    {secHabits.map((habit) => {
                      const streak = calculateStreak(habit);
                      const isSelected = selectedHabit?.id === habit.id;

                      return (
                        <div
                          key={habit.id}
                          onClick={() => setSelectedHabitId(habit.id)}
                          className={`h-[58px] px-2.5 sm:px-4 flex items-center gap-2 sm:gap-3 border-b border-zinc-100/80 cursor-pointer transition-colors duration-150 ${
                            isSelected ? 'bg-blue-50/40' : 'hover:bg-zinc-50/80'
                          }`}
                        >
                          <span
                            style={{ backgroundColor: `${habit.color}14`, color: habit.color }}
                            className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0"
                          >
                            <UiIcon name={habit.icon} className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-zinc-900 truncate leading-snug">
                              {habit.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate font-mono-num flex items-center gap-1 leading-none mt-0.5">
                              <span className="inline-flex items-center gap-0.5 text-orange-500 font-medium shrink-0">
                                <Flame className="w-2.5 h-2.5 fill-orange-500" />
                                {streak} 天
                              </span>
                              {habit.goalType === 'quantified' && (
                                <span className="truncate text-zinc-400">
                                  · {habit.targetValue} {habitUnitLabel(habit.unit)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Sliding 7-Day Dates Section (Only this section scrolls horizontally on mobile) */}
          <div
            ref={matrixScrollRef}
            data-testid="habit-weekly-dates-scroll"
            className="overflow-x-auto flex-1 md:flex-none touch-pan-x no-scrollbar"
          >
            <div className="min-w-[316px] sm:min-w-[336px]">
              <div className="h-[58px] grid grid-cols-[repeat(6,44px)_52px] sm:grid-cols-[repeat(6,46px)_60px] items-center bg-zinc-50/70 border-b border-zinc-100 text-[11px] font-medium text-zinc-500">
                {last7Days.map((d) => {
                  const dStr = format(d, 'yyyy-MM-dd');
                  const isTodayCol = dStr === todayStr;
                  return (
                    <div
                      key={dStr}
                      data-testid={isTodayCol ? 'habit-weekly-today-header' : undefined}
                      className={`text-center ${
                        isTodayCol
                          ? 'bg-blue-600 text-white rounded-xl py-1 px-1 mx-1 shadow-2xs font-bold'
                          : ''
                      }`}
                    >
                      <div
                        className={
                          isTodayCol
                            ? 'text-[8px] uppercase tracking-wider opacity-90'
                            : 'text-[9px] uppercase tracking-wider text-zinc-400'
                        }
                      >
                        {isTodayCol ? '今天' : format(d, 'EEE')}
                      </div>
                      <div
                        className={`font-mono-num text-[11px] leading-tight mt-0.5 ${
                          isTodayCol ? 'font-bold text-white' : 'font-semibold text-zinc-700'
                        }`}
                      >
                        {format(d, 'd')}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Grouped by Time of Day — Date Rows */}
              <div>
                {sections.map((sec) => {
                  const secHabits = habits.filter((h) => h.section === sec.id);
                  if (secHabits.length === 0) return null;

                  return (
                    <div key={sec.id}>
                      <div className="h-6 bg-zinc-50/60 border-b border-zinc-100/80" />
                      {secHabits.map((habit) => {
                        const isSelected = selectedHabit?.id === habit.id;

                        return (
                          <div
                            key={habit.id}
                            onClick={() => setSelectedHabitId(habit.id)}
                            className={`h-[58px] grid grid-cols-[repeat(6,44px)_52px] sm:grid-cols-[repeat(6,46px)_60px] items-stretch border-b border-zinc-100/80 cursor-pointer transition-colors duration-150 ${
                              isSelected ? 'bg-blue-50/40' : 'hover:bg-zinc-50/80'
                            }`}
                          >
                            {last7Days.map((d) => {
                              const dStr = format(d, 'yyyy-MM-dd');
                              const isTodayCol = dStr === todayStr;
                              const entry = habit.logs[dStr];
                              const isCompleted = entry?.completed;
                              const isSkipped = Boolean(entry?.skipped);
                              const partialPct =
                                habit.goalType === 'quantified' && entry && !isSkipped
                                  ? Math.min(100, Math.round((entry.value / habit.targetValue) * 100))
                                  : isCompleted
                                    ? 100
                                    : 0;

                              return (
                                <div
                                  key={dStr}
                                  className={`flex items-center justify-center ${
                                    isTodayCol ? 'bg-blue-50/35' : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleHabitDate(habit.id, dStr);
                                    }}
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      toggleHabitSkip(habit.id, dStr);
                                    }}
                                    title={
                                      isSkipped
                                        ? '休息日（连续记录保留）——点击打卡或右键清除'
                                        : entry
                                          ? `${entry.value}/${habit.targetValue} ${habitUnitLabel(habit.unit)}（右键标记为休息日）`
                                          : '点击打卡，右键标记为休息日'
                                    }
                                    style={{
                                      backgroundColor: isCompleted
                                        ? habit.color
                                        : isSkipped
                                          ? '#fef3c7'
                                          : partialPct > 0
                                            ? `${habit.color}22`
                                            : undefined,
                                      borderColor: isSkipped
                                        ? '#f59e0b'
                                        : isCompleted || partialPct > 0
                                          ? habit.color
                                          : undefined,
                                    }}
                                    className={`w-7 h-7 rounded-full border flex items-center justify-center text-[10px] font-mono-num font-bold transition-all duration-150 ${
                                      isCompleted
                                        ? 'text-white shadow-2xs'
                                        : isSkipped
                                          ? 'border-dashed text-amber-700'
                                          : partialPct > 0
                                            ? 'text-zinc-900'
                                            : isTodayCol
                                              ? 'border-blue-400/80 bg-white hover:border-blue-600 text-zinc-400'
                                              : 'border-zinc-200/90 hover:border-zinc-400 text-zinc-300'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.75] animate-check" />
                                    ) : isSkipped ? (
                                      '—'
                                    ) : partialPct > 0 ? (
                                      `${partialPct}%`
                                    ) : (
                                      ''
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Selected Habit Statistics, Streak & Mood/Thought Log */}
      {selectedHabit && (
        <aside
          style={{ '--right-pane-width': `${rightPaneWidth}px` } as React.CSSProperties}
          className="w-full lg:w-[var(--right-pane-width)] relative border-t lg:border-t-0 lg:border-l border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-6 flex flex-col space-y-5 lg:overflow-y-auto shrink-0"
        >
          {/* PC Left-Edge Drag Resize Handle */}
          <div
            onMouseDown={handleMouseDownResize}
            title="拖动调整右侧面板宽度（280px – 680px）"
            aria-label="调整习惯详情面板宽度"
            className="hidden lg:flex absolute inset-y-0 left-0 w-2 cursor-col-resize items-center justify-center group z-20 hover:bg-blue-500/10"
          >
            <div
              className={`w-[2px] h-10 rounded-full transition-colors ${
                isResizing ? 'bg-blue-600' : 'bg-zinc-200/80 group-hover:bg-blue-600'
              }`}
            />
          </div>

          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span
                style={{ backgroundColor: `${selectedHabit.color}18`, color: selectedHabit.color }}
                className="w-10 h-10 rounded-xl flex items-center justify-center border border-black/[0.04] shrink-0"
              >
                <UiIcon name={selectedHabit.icon} className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-zinc-900 truncate">{selectedHabit.name}</h2>
                <p className="text-[11px] text-zinc-500 italic truncate">"{selectedHabit.quote}"</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => openEditHabitModal(selectedHabit)}
                title="编辑习惯"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-200/60"
              >
                <Pencil className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                onClick={() => deleteHabit(selectedHabit.id)}
                title="删除习惯"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                onClick={() => setSelectedHabitId(null)}
                title="关闭详情"
                className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 hover:bg-zinc-200/60"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl surface-card border border-zinc-200/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                当前连续
              </div>
              <div className="text-xl font-bold font-mono-num text-zinc-900 mt-1 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
                {calculateStreak(selectedHabit)} 天
              </div>
            </div>
            <div className="p-3.5 rounded-xl surface-card border border-zinc-200/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                 {selectedHabit.frequencyType === 'weekly_count' ? '本周目标' : '累计打卡'}
              </div>
              <div className="text-xl font-bold font-mono-num text-emerald-600 mt-1 flex items-center gap-1.5">
                <Award className="w-4 h-4" strokeWidth={1.75} />
                {selectedHabit.frequencyType === 'weekly_count'
                  ? `本周 ${getWeeklyCompletedCount(selectedHabit)}/${selectedHabit.frequencyCount || 7}`
                  : `${Object.values(selectedHabit.logs).filter((l) => l.completed).length} 天`}
              </div>
            </div>
          </div>

          {/* Add Mood & Thought Log for Today */}
          <div className="p-4 rounded-xl surface-card border border-zinc-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5 font-mono-num">
                <Sparkles className="w-3.5 h-3.5 text-zinc-600" strokeWidth={1.75} />
                今天（{todayStr}）
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleHabitSkip(selectedHabit.id, todayStr)}
                  title="把今天标记为休息日，连续记录不中断"
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                    selectedHabit.logs[todayStr]?.skipped
                      ? 'bg-amber-100 border-amber-300 text-amber-800'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-amber-50 hover:text-amber-700'
                  }`}
                >
                  {selectedHabit.logs[todayStr]?.skipped ? '休息日 ✓' : '休息日'}
                </button>
                {selectedHabit.logs[todayStr] && (
                  <button
                    type="button"
                    onClick={() => deleteHabitLog(selectedHabit.id, todayStr)}
                    title="移除今日打卡"
                    className="text-[11px] text-rose-600 font-semibold hover:text-rose-700 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" strokeWidth={1.75} /> 移除
                  </button>
                )}
                <button
                  onClick={() => setLogModalTarget({ habitId: selectedHabit.id, dateStr: todayStr })}
                  className="text-[11px] text-zinc-700 font-semibold hover:text-zinc-900 flex items-center gap-1"
                >
                  <MessageSquarePlus className="w-3 h-3" strokeWidth={1.75} /> 记录感想
                </button>
              </div>
            </div>

            {selectedHabit.goalType === 'quantified' ? (
              (() => {
                const currentVal = selectedHabit.logs[todayStr]?.value || 0;
                const step = getHabitStep(selectedHabit.targetValue, selectedHabit.unit);
                const pct = Math.min(100, Math.round((currentVal / selectedHabit.targetValue) * 100));
                const isGoalMet = currentVal >= selectedHabit.targetValue;

                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className="text-zinc-700 font-semibold">
                        {currentVal} / {selectedHabit.targetValue} {habitUnitLabel(selectedHabit.unit)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isGoalMet ? 'text-emerald-600' : 'text-zinc-500'
                        }`}
                      >
                        {pct}% {isGoalMet ? '· 已达成 ✓' : ''}
                      </span>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isGoalMet ? '#10b981' : selectedHabit.color,
                        }}
                        className="h-full rounded-full transition-all duration-200"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {currentVal > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleHabitDate(selectedHabit.id, todayStr, -step)}
                          title={`减少 ${step} ${habitUnitLabel(selectedHabit.unit)}`}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-700 text-[11px] font-mono-num font-semibold"
                        >
                          -{step}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleHabitDate(selectedHabit.id, todayStr, step)}
                        className="flex-1 py-1.5 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-mono-num font-semibold"
                      >
                        + 记录 {step} {habitUnitLabel(selectedHabit.unit)}
                      </button>
                      {!isGoalMet && (
                        <button
                          type="button"
                          onClick={() =>
                            toggleHabitDate(
                              selectedHabit.id,
                              todayStr,
                              selectedHabit.targetValue - currentVal
                            )
                          }
                          className="py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-semibold"
                        >
                          全部完成
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <button
                onClick={() => toggleHabitDate(selectedHabit.id, todayStr)}
                className={`w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  selectedHabit.logs[todayStr]?.completed
                    ? 'bg-emerald-600 text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
                }`}
              >
                {selectedHabit.logs[todayStr]?.completed ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" /> 今日已完成
                  </>
                ) : (
                  '标记今日完成'
                )}
              </button>
            )}
          </div>

          {/* Habit Check-in Journal Logs (Today & Yesterday only) */}
          <div className="space-y-2.5">
            {(() => {
              const yesterdayStr = format(subDays(today, 1), 'yyyy-MM-dd');
              const recentHabitLogs = Object.entries(selectedHabit.logs).filter(
                ([dateKey]) => dateKey === todayStr || dateKey === yesterdayStr
              );
              const filteredLogs = recentHabitLogs
                .filter(([dateKey, log]) => {
                  if (habitLogRange === 'today' && dateKey !== todayStr) return false;
                  if (habitLogRange === 'yesterday' && dateKey !== yesterdayStr) return false;
                  if (habitMoodFilter !== 'all' && (log.mood || 'great') !== habitMoodFilter) {
                    return false;
                  }
                  return true;
                })
                .sort(([a], [b]) => b.localeCompare(a));

              return (
                <>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      习惯记录 · 今天与昨天（{recentHabitLogs.length}）
                    </h3>
                    {Object.keys(selectedHabit.logs).length > 0 && (
                      <button
                        type="button"
                        onClick={() => clearHabitLogs(selectedHabit.id)}
                        className="text-[10px] font-semibold text-rose-600 hover:text-rose-700 px-1.5 py-0.5 rounded hover:bg-rose-50"
                      >
                         清空历史
                      </button>
                    )}
                  </div>

                  {/* Filter Bar: Today / Yesterday & Mood */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/70">
                      {(
                        [
                          ['both', '全部'],
                          ['today', '今天'],
                          ['yesterday', '昨天'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setHabitLogRange(id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            habitLogRange === id
                              ? 'bg-white text-zinc-900 shadow-2xs'
                              : 'text-zinc-500 hover:text-zinc-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="按心情筛选习惯记录"
                      value={habitMoodFilter}
                      onChange={(e) => setHabitMoodFilter(e.target.value as typeof habitMoodFilter)}
                      className="text-[10px] font-semibold px-2 py-1 rounded-lg border border-zinc-200/80 bg-white text-zinc-700 focus:outline-none"
                    >
                      <option value="all">全部心情</option>
                      <option value="great">很棒</option>
                      <option value="good">不错</option>
                      <option value="neutral">平静</option>
                      <option value="tired">疲惫</option>
                    </select>
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div className="text-center py-6 text-xs text-zinc-400 surface-card rounded-xl border border-zinc-200/70">
                      暂无{habitLogRange === 'today' ? '今天' : habitLogRange === 'yesterday' ? '昨天' : '今天或昨天'}的记录。
                    </div>
                  ) : (
                    filteredLogs.map(([dateKey, log]) => (
                      <div
                        key={dateKey}
                        className="group p-3 rounded-xl surface-card border border-zinc-200/80 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num font-semibold text-zinc-700">
                            {dateKey === todayStr ? `今天（${dateKey}）` : `昨天（${dateKey}）`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {log.skipped ? (
                              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                                休息日
                              </span>
                            ) : (
                              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-700 font-medium capitalize">
                                {log.value} {habitUnitLabel(selectedHabit.unit)} · {HABIT_MOOD_LABELS[log.mood || 'great'] ?? (log.mood || 'great')}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteHabitLog(selectedHabit.id, dateKey)}
                               title={`删除 ${dateKey} 的习惯记录`}
                               aria-label={`删除 ${dateKey} 的习惯记录`}
                              className="p-1 rounded hover:bg-rose-50 text-zinc-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>
                        {log.note && <p className="text-zinc-500">{log.note}</p>}
                      </div>
                    ))
                  )}
                </>
              );
            })()}
          </div>
        </aside>
      )}

      {/* Modal: Create Habit */}
      {showNewModal && (
        <div
          onClick={() => setShowNewModal(false)}
          className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateHabit}
            className="surface-floating bg-white rounded-xl w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-modal"
          >
            <h3 className="text-sm font-semibold text-zinc-900">
              {editingHabitId ? '编辑习惯' : '新建习惯'}
            </h3>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">习惯名称</label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：练吉他 20 分钟"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1.5">图标</label>
              <div className="flex flex-wrap gap-1.5">
                {HABIT_ICON_KEYS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setIcon(item.key)}
                    title={item.label}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                      icon === item.key
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    <UiIcon name={item.key} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                激励语
              </label>
              <input
                type="text"
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                placeholder="这个习惯对你为什么重要？"
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
              />
            </div>

            {/* Time of Day */}
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1.5">时间段</label>
              <div className="grid grid-cols-4 gap-1.5 bg-zinc-100 p-1 rounded-lg border border-zinc-200/70">
                {(
                  [
                     ['morning', '早晨'],
                     ['afternoon', '下午'],
                     ['evening', '晚上'],
                     ['anytime', '随时'],
                  ] as const
                ).map(([secId, secLabel]) => (
                  <button
                    key={secId}
                    type="button"
                    onClick={() => setSection(secId)}
                    className={`py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                      section === secId
                        ? 'bg-white text-zinc-900 shadow-2xs'
                        : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {secLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Tracking Mode: Simple Check-in vs Preset Count/Measure */}
            {/* Flexible Frequency Target (Daily vs X days/week) */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-600">
                频率目标
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFrequencyType('daily');
                    setFrequencyCount(7);
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold text-left transition-colors ${
                    frequencyType === 'daily'
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  每天（每周 7 天）
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFrequencyType('weekly_count');
                    if (frequencyCount >= 7) setFrequencyCount(3);
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold text-left transition-colors ${
                    frequencyType === 'weekly_count'
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  灵活（每周 X 天）
                </button>
              </div>
              {frequencyType === 'weekly_count' && (
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setFrequencyCount(cnt)}
                      className={`flex-1 py-1.5 rounded-md border text-xs font-mono-num font-semibold transition-colors ${
                        frequencyCount === cnt
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {cnt} 天
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-zinc-600">
                想怎么记录？
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGoalType('check')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    goalType === 'check'
                      ? 'border-zinc-900 bg-zinc-900/[0.03] ring-1 ring-zinc-900'
                      : 'border-zinc-200 hover:border-zinc-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900">简单打卡</span>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                        goalType === 'check'
                          ? 'bg-zinc-900 border-zinc-900 text-white'
                          : 'border-zinc-300'
                      }`}
                    >
                      {goalType === 'check' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    完成或未完成（每天一次）
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGoalType('quantified');
                    if (goalType === 'check' && targetValue <= 1) {
                      setUnit('glasses');
                      setTargetValue(8);
                    }
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    goalType === 'quantified'
                      ? 'border-zinc-900 bg-zinc-900/[0.03] ring-1 ring-zinc-900'
                      : 'border-zinc-200 hover:border-zinc-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900">计数 / 计量</span>
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                        goalType === 'quantified'
                          ? 'bg-zinc-900 border-zinc-900 text-white'
                          : 'border-zinc-300'
                      }`}
                    >
                      {goalType === 'quantified' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    杯、分钟、页、步数…
                  </p>
                </button>
              </div>

              {goalType === 'quantified' && (
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80 space-y-3">
                  <div>
                    <label
                      htmlFor="habit-unit-preset-select"
                      className="block text-[11px] font-semibold text-zinc-600 mb-1.5"
                    >
                      1. 选择单位预设
                    </label>
                    <select
                      id="habit-unit-preset-select"
                      value={
                        HABIT_GOAL_PRESETS.some((preset) => preset.unit === unit) ? unit : ''
                      }
                      onChange={(event) => {
                        const preset = HABIT_GOAL_PRESETS.find(
                          (item) => item.unit === event.target.value
                        );
                        if (!preset) return;
                        setUnit(preset.unit);
                        setTargetValue(preset.defaultTarget);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-700 focus:outline-none focus:border-zinc-900"
                    >
                      <option value="" disabled>
                        选择单位预设…
                      </option>
                      {HABIT_GOAL_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.unit}>
                          {preset.label} · {preset.example}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="habit-daily-target-input"
                      className="block text-[11px] font-semibold text-zinc-600 mb-1.5"
                    >
                      2. 设置每日目标（{habitUnitLabel(unit)}/天）
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const step = getHabitStep(targetValue, unit);
                          setTargetValue((v) => Math.max(1, v - step));
                        }}
                        className="w-8 h-8 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700 font-mono-num font-bold text-sm flex items-center justify-center shrink-0"
                      >
                        -
                      </button>
                      <div className="relative flex-1">
                        <input
                          id="habit-daily-target-input"
                          type="number"
                          min={1}
                          value={targetValue}
                          onChange={(e) => setTargetValue(Math.max(1, Number(e.target.value)))}
                          className="w-full px-3 py-1.5 pr-16 text-xs font-semibold rounded-lg border border-zinc-300 bg-white font-mono-num focus:outline-none focus:border-zinc-900"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-zinc-400 pointer-events-none">
                          {habitUnitLabel(unit)}/天
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const step = getHabitStep(targetValue, unit);
                          setTargetValue((v) => v + step);
                        }}
                        className="w-8 h-8 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700 font-mono-num font-bold text-sm flex items-center justify-center shrink-0"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Clear Live Tracking Preview */}
              <div className="px-3 py-2 rounded-lg bg-zinc-100/80 border border-zinc-200/70 text-[11px] text-zinc-600 flex items-center justify-between gap-2">
                <span>
                  <strong className="text-zinc-800">预览：</strong>{' '}
                  {goalType === 'check'
                    ? '点击一次圆圈即完成当天目标 ✓'
                    : `目标：每天 ${targetValue} ${habitUnitLabel(unit)} · 每次点击增加 ${getHabitStep(
                        targetValue,
                        unit
                      )} ${habitUnitLabel(unit)}`}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1.5">主题色</label>
              <div className="flex gap-2">
                {['#10b981', '#0ea5e9', '#6366f1', '#f59e0b', '#ec4899', '#ef4444'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full ${
                      color === c ? 'ring-2 ring-offset-2 ring-zinc-900' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-600 hover:bg-zinc-100"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
              >
                {editingHabitId ? '保存修改' : '创建习惯'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Habit Mood & Reflection Log */}
      {logModalTarget && (
        <div
          onClick={() => setLogModalTarget(null)}
          className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-backdrop"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              toggleHabitDate(
                logModalTarget.habitId,
                logModalTarget.dateStr,
                undefined,
                logNote,
                logMood
              );
              setLogNote('');
              setLogModalTarget(null);
            }}
            className="surface-floating rounded-xl w-full max-w-sm p-5 space-y-3 animate-modal"
          >
            <h3 className="text-sm font-semibold text-zinc-900">习惯打卡感想</h3>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">感觉如何？</label>
              <select
                value={logMood}
                onChange={(e) => setLogMood(e.target.value as HabitLogEntry['mood'])}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 bg-white"
              >
                <option value="great">很棒 / 精力充沛</option>
                <option value="good">不错 / 状态平稳</option>
                <option value="neutral">平静</option>
                <option value="tired">疲惫</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">随笔</label>
              <textarea
                rows={3}
                value={logNote}
                onChange={(e) => setLogNote(e.target.value)}
                placeholder="写下一点今天的感想…"
                className="w-full p-2.5 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLogModalTarget(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-zinc-600 hover:bg-zinc-100"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
              >
                保存打卡
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
