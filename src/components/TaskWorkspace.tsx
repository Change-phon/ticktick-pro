import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  addDays,
  differenceInCalendarDays,
  format,
  isBefore,
  parseISO,
  startOfToday,
} from 'date-fns';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  FileText,
  Flag,
  GanttChart,
  Hash,
  List as ListIcon,
  MessageSquare,
  Mic,
  Palette,
  PanelLeft,
  Paperclip,
  Pin,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Priority, Task, TaskList, ViewMode } from '../types';
import { parseNaturalLanguageTask } from '../utils/nlpParser';
import { isTaskDueOnDate, isTaskDueInDateRange, isCompletedWithinDays } from '../utils/recurringTasks';
import { RECURRENCE_LABELS } from '../utils/labels';

const PRIORITY_BORDER: Record<Priority, string> = {
  5: 'border-rose-500 text-rose-500 hover:bg-rose-50',
  3: 'border-amber-500 text-amber-500 hover:bg-amber-50',
  1: 'border-blue-500 text-blue-500 hover:bg-blue-50',
  0: 'border-zinc-300 text-zinc-400 hover:border-zinc-400',
};

const PRIORITY_BADGE: Record<Priority, { label: string; color: string }> = {
  5: { label: '高', color: 'text-rose-700 bg-rose-50 border-rose-200/80' },
  3: { label: '中', color: 'text-amber-700 bg-amber-50 border-amber-200/80' },
  1: { label: '低', color: 'text-blue-700 bg-blue-50 border-blue-200/80' },
  0: { label: '无', color: 'text-zinc-500 bg-zinc-100 border-zinc-200/80' },
};

export const TaskWorkspace: React.FC = () => {
  const {
    sidebarSelection,
    tasks,
    lists,
    sections,
    tags,
    customFilters,
    selectedTaskId,
    setSelectedTaskId,
    addTask,
    updateTask,
    toggleTaskStatus,
    deleteTask,
    duplicateTask,
    restoreTask,
    emptyTrash,
    addList,
    updateList,
    addSection,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
    templates,
    applyTemplate,
  } = useApp();

  const [quickInput, setQuickInput] = useState('');
  const [quickPriority, setQuickPriority] = useState<Priority | undefined>(undefined);
  const [quickSelectedListId, setQuickSelectedListId] = useState<string | null>(null);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false);
  const [autocompleteNavigated, setAutocompleteNavigated] = useState(false);
  const [rowListMenuTaskId, setRowListMenuTaskId] = useState<string | null>(null);
  const [taskContextMenu, setTaskContextMenu] = useState<{
    taskId: string;
    x: number;
    y: number;
  } | null>(null);
  const [fallbackViewMode, setFallbackViewMode] = useState<ViewMode>('list');
  const [sortBy, setSortBy] = useState<'priority' | 'dueDate' | 'title' | 'custom'>('priority');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Collapsible section toggles
  const [isOverdueCollapsed, setIsOverdueCollapsed] = useState(false);
  const [isActiveSectionCollapsed, setIsActiveSectionCollapsed] = useState(false);
  const [isCompletedCollapsed, setIsCompletedCollapsed] = useState(true);
  const [isNarrowScreen, setIsNarrowScreen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  // Reset completed section to default collapsed state when navigating between views
  useEffect(() => {
    setIsCompletedCollapsed(true);
  }, [sidebarSelection.id, sidebarSelection.kind]);

  useEffect(() => {
    const handleResize = () => setIsNarrowScreen(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!taskContextMenu) return;
    const close = () => setTaskContextMenu(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('resize', close);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [taskContextMenu]);

  useEffect(() => {
    const handleOpenContextMenu = (event: Event) => {
      const detail = (event as CustomEvent<{ taskId: string; x: number; y: number }>).detail;
      if (!detail?.taskId) return;
      setTaskContextMenu(detail);
    };
    window.addEventListener('cayzify:open-task-context-menu', handleOpenContextMenu);
    return () => window.removeEventListener('cayzify:open-task-context-menu', handleOpenContextMenu);
  }, []);

  const today = startOfToday();
  const todayStr = format(today, 'yyyy-MM-dd');
  const tomorrowStr = format(addDays(today, 1), 'yyyy-MM-dd');
  const next7Str = format(addDays(today, 7), 'yyyy-MM-dd');
  const contextTask = taskContextMenu
    ? tasks.find((task) => task.id === taskContextMenu.taskId)
    : null;

  const openDetailSection = (
    taskId: string,
    block: 'description' | 'schedule' | 'reminders' | 'subtasks' | 'tags' | 'list' | 'attachments' | 'comments'
  ) => {
    setSelectedTaskId(taskId);
    setTaskContextMenu(null);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('cayzify:detail-show-block', { detail: block }));
    }, 140);
  };

  const openDetailNoteEditor = (taskId: string) => {
    setSelectedTaskId(taskId);
    setTaskContextMenu(null);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('cayzify:edit-task-note'));
    }, 140);
  };

  const activeList: TaskList | undefined =
    sidebarSelection.kind === 'list'
      ? lists.find((l) => l.id === sidebarSelection.id)
      : undefined;

  const viewMode: ViewMode = activeList ? activeList.viewMode : fallbackViewMode;

  const setViewMode = (mode: ViewMode) => {
    if (activeList) {
      updateList(activeList.id, { viewMode: mode });
    } else {
      setFallbackViewMode(mode);
    }
  };

  // Live NLP preview on quick-add input
  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseNaturalLanguageTask(quickInput);
  }, [quickInput]);

  // Inline Autocomplete for Existing Lists & Tags while typing a task
  const autocompleteData = useMemo(() => {
    if (autocompleteDismissed || !quickInput) return null;
    // Match the trailing word token if cursor is at the end (no trailing space)
    const trailingMatch = quickInput.match(/(?:^|\s)([^\s]+)$/);
    if (!trailingMatch) return null;

    const rawToken = trailingMatch[1];
    const tokenStartIndex = quickInput.length - rawToken.length;

    const isExplicitTag = rawToken.startsWith('#');
    const isExplicitList = rawToken.startsWith('~') || rawToken.startsWith('^');
    const cleanQuery = rawToken.replace(/^[#~^]+/, '').toLowerCase();

    // Require at least 1 char for explicit #/~ or at least 2 chars for plain word matching
    if (!isExplicitTag && !isExplicitList && cleanQuery.length < 2) {
      return null;
    }

    // Do not suggest if the exact #tag is already completed
    if (isExplicitTag && tags.some((t) => t.name.toLowerCase() === cleanQuery && rawToken.length > 1 && quickInput.endsWith(' '))) {
      return null;
    }

    type SuggestionItem = {
      kind: 'list' | 'tag';
      id: string;
      name: string;
      color: string;
    };

    const items: SuggestionItem[] = [];

    if (!isExplicitTag) {
      const matchingLists = lists.filter((l) =>
        cleanQuery.length === 0 ? true : l.name.toLowerCase().includes(cleanQuery)
      );
      for (const l of matchingLists.slice(0, 4)) {
        items.push({
          kind: 'list',
          id: l.id,
          name: l.name,
          color: l.color,
        });
      }
    }

    if (!isExplicitList) {
      const matchingTags = tags.filter((t) =>
        cleanQuery.length === 0 ? true : t.name.toLowerCase().includes(cleanQuery)
      );
      for (const tg of matchingTags.slice(0, 5)) {
        items.push({
          kind: 'tag',
          id: tg.id,
          name: tg.name,
          color: tg.color,
        });
      }
    }

    if (items.length === 0) return null;

    return {
      rawToken,
      tokenStartIndex,
      isExplicitPrefix: isExplicitTag || isExplicitList,
      items,
    };
  }, [quickInput, lists, tags, autocompleteDismissed]);

  const applyAutocompleteSuggestion = (item: {
    kind: 'list' | 'tag';
    id: string;
    name: string;
    color: string;
  }) => {
    if (!autocompleteData) return;
    const before = quickInput.slice(0, autocompleteData.tokenStartIndex);
    if (item.kind === 'tag') {
      setQuickInput(`${before}#${item.name} `);
    } else {
      setQuickSelectedListId(item.id);
      setQuickInput(before);
    }
    setAutocompleteIndex(0);
    setAutocompleteDismissed(false);
    setAutocompleteNavigated(false);
  };

  // Filter tasks according to current sidebar selection
  const filteredTasks = useMemo(() => {
    let base = tasks;

    if (sidebarSelection.kind === 'smart') {
      // Respect showInSmartList === 'hidden' on lists
      const hiddenListIds = new Set(
        lists.filter((l) => l.showInSmartList === 'hidden').map((l) => l.id)
      );
      base = base.filter((t) => !hiddenListIds.has(t.listId));

      switch (sidebarSelection.id) {
        case 'completed':
          return base.filter((t) => t.status === 'completed');
        case 'wont_do':
          return base.filter((t) => t.status === 'wont_do');
        case 'trash':
          return base.filter((t) => t.status === 'trash');
        case 'today':
          base = base.filter(
            (t) =>
              t.status !== 'trash' &&
              t.status !== 'wont_do' &&
              t.dueDate &&
              (isTaskDueOnDate(t, todayStr) || isBefore(parseISO(t.dueDate), today))
          );
          break;
        case 'overdue':
          base = base.filter(
            (t) =>
              t.status !== 'trash' &&
              t.status !== 'wont_do' &&
              t.status !== 'completed' &&
              Boolean(t.dueDate && isBefore(parseISO(t.dueDate), today))
          );
          break;
        case 'tomorrow':
          base = base.filter(
            (t) =>
              t.status !== 'trash' &&
              t.status !== 'wont_do' &&
              t.dueDate &&
              isTaskDueOnDate(t, tomorrowStr)
          );
          break;
        case 'next7days':
          base = base.filter(
            (t) =>
              t.status !== 'trash' &&
              t.status !== 'wont_do' &&
              isTaskDueInDateRange(t, todayStr, next7Str)
          );
          break;
        case 'inbox':
          base = base.filter(
            (t) => t.status !== 'trash' && t.status !== 'wont_do' && t.listId === 'inbox'
          );
          break;
        case 'assigned':
          base = base.filter(
            (t) => t.status !== 'trash' && t.status !== 'wont_do' && Boolean(t.assignee)
          );
          break;
        default:
          base = base.filter((t) => t.status !== 'trash' && t.status !== 'wont_do');
      }
    } else if (sidebarSelection.kind === 'list') {
      base = base.filter(
        (t) => t.status !== 'trash' && t.status !== 'wont_do' && t.listId === sidebarSelection.id
      );
    } else if (sidebarSelection.kind === 'tag') {
      base = base.filter(
        (t) =>
          t.status !== 'trash' &&
          t.status !== 'wont_do' &&
          t.tags.includes(sidebarSelection.id)
      );
    } else if (sidebarSelection.kind === 'filter') {
      const flt = customFilters.find((f) => f.id === sidebarSelection.id);
      if (flt) {
        base = base.filter((t) => {
          if (t.status === 'trash' || t.status === 'wont_do') return false;
          if (
            flt.criteria.priorities.length > 0 &&
            !flt.criteria.priorities.includes(t.priority)
          ) {
            return false;
          }
          if (
            flt.criteria.tags.length > 0 &&
            !flt.criteria.tags.some((tg) => t.tags.includes(tg))
          ) {
            return false;
          }
          if (
            flt.criteria.listIds.length > 0 &&
            !flt.criteria.listIds.includes(t.listId)
          ) {
            return false;
          }
          if (flt.criteria.dateRange === 'today' && (!t.dueDate || !isTaskDueOnDate(t, todayStr))) {
            return false;
          }
          if (
            flt.criteria.dateRange === 'next7days' &&
            !isTaskDueInDateRange(t, todayStr, next7Str)
          ) {
            return false;
          }
          if (
            flt.criteria.dateRange === 'overdue' &&
            (!t.dueDate || !isBefore(parseISO(t.dueDate), today))
          ) {
            return false;
          }
          return true;
        });
      }
    }

    return [...base].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === 'priority') return b.priority - a.priority;
      if (sortBy === 'dueDate') {
        return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
      }
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return a.sortOrder - b.sortOrder;
    });
  }, [tasks, lists, sidebarSelection, customFilters, sortBy, todayStr, tomorrowStr, next7Str]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const parsed = parseNaturalLanguageTask(quickInput);

    // Resolve target list from explicit autocomplete selection, ~listName, or current selection
    let targetListId = quickSelectedListId ?? (activeList ? activeList.id : 'inbox');
    if (!quickSelectedListId && parsed.listName) {
      const matched = lists.find(
        (l) => l.name.toLowerCase().includes(parsed.listName!.toLowerCase())
      );
      if (matched) {
        targetListId = matched.id;
      } else {
        const created = addList(parsed.listName, '#2563eb');
        targetListId = created.id;
      }
    }

    const defaultDueDate =
      parsed.dueDate ??
      (parsed.recurrenceRule
        ? todayStr
        : sidebarSelection.kind === 'smart' && sidebarSelection.id === 'today'
          ? todayStr
          : sidebarSelection.kind === 'smart' && sidebarSelection.id === 'tomorrow'
            ? tomorrowStr
            : undefined);

    addTask({
      title: parsed.cleanTitle,
      listId: targetListId,
      dueDate: defaultDueDate,
      startDate: defaultDueDate,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      durationMinutes: parsed.durationMinutes,
      priority: quickPriority ?? parsed.priority ?? 0,
      tags:
        sidebarSelection.kind === 'tag'
          ? Array.from(new Set([...parsed.tags, sidebarSelection.id]))
          : parsed.tags,
      recurrenceRule: parsed.recurrenceRule,
      isNote: activeList?.listType === 'note',
    });

    setQuickInput('');
    setQuickPriority(undefined);
    setQuickSelectedListId(null);
    setAutocompleteDismissed(false);
    setAutocompleteNavigated(false);
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setQuickInput((prev) => `${prev} 复盘产品路线图 #deep-work !high`.trim());
      return;
    }

    try {
      setIsListeningVoice(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const recognition = new (SpeechRec as any)();
      recognition.lang = 'zh-CN';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setQuickInput((prev) => `${prev} ${transcript}`.trim());
        setIsListeningVoice(false);
      };
      recognition.onerror = () => setIsListeningVoice(false);
      recognition.onend = () => setIsListeningVoice(false);
      recognition.start();
    } catch {
      setIsListeningVoice(false);
    }
  };

  // Heading Title
  const headerTitle = useMemo(() => {
    if (sidebarSelection.kind === 'smart') {
      const titles: Record<string, string> = {
        all: '所有任务',
        today: '今天',
        overdue: '已逾期',
        tomorrow: '明天',
        next7days: '未来 7 天',
        inbox: '收集箱',
        assigned: '指派给我',
        completed: '已完成',
        wont_do: '不做',
        trash: '回收站',
        summary: '智能周总结',
      };
      return titles[sidebarSelection.id] || '任务';
    }
    if (sidebarSelection.kind === 'list') return activeList?.name || '清单';
    if (sidebarSelection.kind === 'tag') return `#${sidebarSelection.id}`;
    if (sidebarSelection.kind === 'filter') {
      return customFilters.find((f) => f.id === sidebarSelection.id)?.name || '筛选';
    }
    return '任务';
  }, [sidebarSelection, activeList, customFilters]);

  // Background style class for Premium List Backgrounds (disciplined low-noise textures)
  const bgStyleClass = useMemo(() => {
    const style = activeList?.backgroundStyle || 'none';
    switch (style) {
      case 'gradient-ocean':
        return 'bg-sky-50/35';
      case 'gradient-sunset':
        return 'bg-amber-50/30';
      case 'gradient-forest':
        return 'bg-emerald-50/30';
      case 'dots':
        return 'bg-[radial-gradient(#d4d4d8_1px,transparent_1px)] [background-size:16px_16px] bg-white';
      case 'grid':
        return 'bg-[linear-gradient(to_right,#f4f4f5_1px,transparent_1px),linear-gradient(to_bottom,#f4f4f5_1px,transparent_1px)] [background-size:24px_24px] bg-white';
      default:
        return 'bg-white';
    }
  }, [activeList?.backgroundStyle]);

  // If Smart Summary is selected, show TickTick's Markdown Weekly/Daily Summary Generator
  if (sidebarSelection.kind === 'smart' && sidebarSelection.id === 'summary') {
    const completedTasks = tasks.filter((t) => t.status === 'completed');
    const pendingTasks = tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress');
    const markdownReport = `# 每周效率总结（${todayStr}）\n\n## 已完成（${completedTasks.length}）\n${completedTasks
      .map((t) => `- [x] **${t.title}** ${t.tags.map((tg) => `#${tg}`).join(' ')}`)
      .join('\n')}\n\n## 进行中与即将开始（${pendingTasks.length}）\n${pendingTasks
      .map(
        (t) =>
          `- [ ] **${t.title}**（${t.dueDate || '无日期'}${t.durationMinutes ? `，${t.durationMinutes} 分钟` : ''}）`
      )
      .join('\n')}`;

    return (
      <main className="flex-1 flex flex-col h-full bg-white overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto w-full space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-base font-semibold text-zinc-900 flex items-center gap-2 tracking-tight">
                <FileText className="w-4 h-4 text-zinc-700" strokeWidth={1.75} />
                智能总结与站会导出
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                自动生成 Markdown 回顾，汇总已完成任务、进行中的事项与专注数据。
              </p>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(markdownReport);
                setCopiedSummary(true);
                setTimeout(() => setCopiedSummary(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800"
            >
              {copiedSummary ? (
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              {copiedSummary ? '已复制 Markdown' : '复制 Markdown'}
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-zinc-950 text-zinc-100 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto border border-zinc-800">
            {markdownReport}
          </pre>
        </div>
      </main>
    );
  }

  const isTaskOverdue = (t: Task) =>
    t.status !== 'completed' &&
    t.status !== 'trash' &&
    t.status !== 'wont_do' &&
    Boolean(t.dueDate && isBefore(parseISO(t.dueDate), today));

  const isOverdueView = sidebarSelection.kind === 'smart' && sidebarSelection.id === 'overdue';
  const isCompletedView = sidebarSelection.kind === 'smart' && sidebarSelection.id === 'completed';
  const pinnedTasks = filteredTasks.filter((t) => t.isPinned && t.status !== 'completed');
  const overdueTasks = isOverdueView
    ? []
    : filteredTasks.filter((t) => !t.isPinned && isTaskOverdue(t));
  const openTasks = isOverdueView
    ? filteredTasks.filter((t) => !t.isPinned && t.status !== 'completed')
    : isCompletedView
      ? filteredTasks.filter((t) => t.status === 'completed')
      : filteredTasks.filter((t) => !t.isPinned && t.status !== 'completed' && !isTaskOverdue(t));
  // In normal views, the completed section shows only items completed within the past 3 days to avoid clutter.
  // In the dedicated Completed smart list, all completed items are displayed in the main task list.
  const doneTasks = isCompletedView
    ? []
    : filteredTasks.filter((t) => isCompletedWithinDays(t, today, 3));

  const renderTaskRow = (task: Task) => {
    const isSelected = selectedTaskId === task.id;
    const isDone = task.status === 'completed';
    const isOverdue =
      !isDone && task.dueDate && isBefore(parseISO(task.dueDate), today);
    const taskList = lists.find((l) => l.id === task.listId);
    const completedSubs = task.subtasks.filter((s) => s.completed).length;

    return (
      <div
        key={task.id}
        data-task-id={task.id}
        data-testid="task-item"
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setTaskContextMenu({ taskId: task.id, x: e.clientX, y: e.clientY });
        }}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedTaskId(task.id);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setSelectedTaskId(task.id);
        }}
        className={`group flex items-center gap-3 px-2 py-4 sm:py-3.5 min-h-[56px] cursor-pointer border-b border-zinc-200/60 last:border-b-0 transition-colors ${
          isSelected ? 'bg-zinc-100/70' : 'hover:bg-zinc-50'
        }`}
      >
        {/* Priority Checkbox or Note Icon */}
        {task.isNote ? (
          <span
            title="笔记"
            className="w-[18px] h-[18px] rounded flex items-center justify-center text-amber-600 shrink-0"
          >
            <FileText className="w-[18px] h-[18px]" strokeWidth={1.75} />
          </span>
        ) : (
          <button
            type="button"
            aria-label={`将“${task.title}”标记为${isDone ? '未完成' : '已完成'}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleTaskStatus(task.id);
            }}
            className={`w-[18px] h-[18px] rounded-[5px] border-[1.5px] flex items-center justify-center shrink-0 ${
              isDone
                ? 'bg-zinc-400 border-zinc-400 text-white'
                : PRIORITY_BORDER[task.priority]
            }`}
          >
            {isDone && <Check className="w-3 h-3 stroke-[2.75] animate-check" />}
          </button>
        )}

        {/* Title & Metadata Badges (NO line-through when completed) */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {task.isPinned && (
              <Pin className="w-3 h-3 text-blue-600 fill-blue-600 shrink-0" strokeWidth={1.75} />
            )}
            <span className={`text-sm font-medium leading-6 line-clamp-2 ${isDone ? 'text-zinc-400' : 'text-zinc-900'}`}>
              {task.title}
            </span>
          </div>

          {!isDone && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-zinc-500">
              {task.subtasks.length > 0 && (
                <span className="inline-flex items-center text-xs text-zinc-500">
                  {completedSubs}/{task.subtasks.length}
                </span>
              )}

              {task.durationMinutes && (
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                  <Clock className="w-3 h-3" strokeWidth={1.75} />
                  {task.startTime
                    ? `${task.startTime}（${task.durationMinutes} 分钟）`
                    : `${task.durationMinutes} 分钟`}
                </span>
              )}

              {task.recurrenceRule && (
                <span
                  title={`重复规则：${RECURRENCE_LABELS[task.recurrenceRule] ?? task.recurrenceRule}`}
                  className="inline-flex items-center gap-1 text-xs text-zinc-500"
                >
                  <Repeat className="w-3 h-3" strokeWidth={1.75} />
                  {RECURRENCE_LABELS[task.recurrenceRule] ?? task.recurrenceRule}
                </span>
              )}

              {task.constantReminder && (
                <span
                   title="持续提醒"
                  className="inline-flex items-center gap-1 text-xs text-zinc-500"
                >
                  <BellRing className="w-3 h-3" strokeWidth={1.75} />
                  持续
                </span>
              )}

              {task.attachments.length > 0 && (
                <Paperclip className="w-3 h-3 text-zinc-400" strokeWidth={1.75} />
              )}

            </div>
          )}
        </div>

        {/* Right Side: Interactive Put-into-List Picker, Due Date & Trash/Restore */}
        <div className="flex items-center gap-2 shrink-0 relative">
          {taskList && sidebarSelection.kind !== 'list' && (
            <span className="sm:hidden inline-flex items-center gap-1 text-[11px] text-zinc-400">
              {taskList.emoji ? (
                <span className="text-xs leading-none">{taskList.emoji}</span>
              ) : (
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: taskList.color }}
                />
              )}
              <span className="truncate max-w-[72px]">{taskList.name}</span>
            </span>
          )}

          {task.status !== 'trash' && (
            <div className="hidden sm:block relative">
              <button
                type="button"
                data-testid={`task-row-list-btn-${task.id}`}
                title="移动到清单"
                onClick={(e) => {
                  e.stopPropagation();
                  setRowListMenuTaskId((prev) => (prev === task.id ? null : task.id));
                }}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
              >
                {taskList ? (
                  <>
                    {taskList.emoji ? (
                      <span className="text-xs leading-none">{taskList.emoji}</span>
                    ) : (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: taskList.color }}
                      />
                    )}
                    <span className="truncate max-w-[96px]">{taskList.name}</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                    <span className="truncate max-w-[72px]">收集箱</span>
                  </>
                )}
                <ChevronDown className="w-2.5 h-2.5 opacity-60 shrink-0" />
              </button>

              {rowListMenuTaskId === task.id && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRowListMenuTaskId(null);
                    }}
                  />
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-full mt-1 w-48 surface-floating bg-white rounded-xl border border-zinc-200/90 shadow-xl p-1.5 z-40 animate-popover origin-top-right"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-2 py-1 border-b border-zinc-100 mb-0.5">
                      移动到清单
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        updateTask(task.id, { listId: 'inbox' }, '已移到收集箱');
                        setRowListMenuTaskId(null);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                        task.listId === 'inbox'
                          ? 'bg-zinc-900 text-white font-medium'
                          : 'text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                        <span>收集箱</span>
                      </span>
                      {task.listId === 'inbox' && <Check className="w-3 h-3 shrink-0" />}
                    </button>
                    {lists.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => {
                          updateTask(
                            task.id,
                            { listId: l.id },
                            `已移到清单“${l.name}”`
                          );
                          setRowListMenuTaskId(null);
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between ${
                          task.listId === l.id
                            ? 'bg-zinc-900 text-white font-medium'
                            : 'text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: l.color }}
                          />
                          <span className="truncate">{l.name}</span>
                        </span>
                        {task.listId === l.id && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {task.dueDate && !isDone && (
            <span
              className={`text-xs font-medium whitespace-nowrap ${
                isOverdue
                  ? 'text-rose-600'
                  : task.dueDate === todayStr
                    ? 'text-blue-600'
                    : 'text-zinc-500'
              }`}
            >
              {task.dueDate === todayStr
                ? '今天'
                : task.dueDate === tomorrowStr
                  ? '明天'
                  : format(parseISO(task.dueDate), 'M月d日')}
            </span>
          )}

          {task.status === 'trash' ? (
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  restoreTask(task.id);
                }}
                title="恢复任务"
                className="p-1 rounded hover:bg-emerald-50 text-emerald-600"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteTask(task.id, true);
                }}
                title="永久删除"
                className="p-1 rounded hover:bg-rose-50 text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateTask(task.id, { isPinned: !task.isPinned });
                }}
                title={task.isPinned ? '取消置顶' : '置顶任务'}
                className="hidden md:inline-flex opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-zinc-100 text-zinc-400 hover:text-zinc-900"
              >
                <Pin className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteTask(task.id);
                }}
                title="删除任务"
                aria-label={`删除任务：${task.title}`}
                className="p-1.5 sm:p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <main
      onClick={() => {
        if (selectedTaskId) setSelectedTaskId(null);
      }}
      className={`flex-1 flex flex-col h-full min-w-0 ${bgStyleClass}`}
    >
      {/* Top Toolbar */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="h-14 px-4 sm:px-7 border-b border-zinc-200/70 flex items-center justify-between gap-3 bg-white shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            title="切换侧边栏"
            aria-label="切换侧边栏"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 shrink-0"
          >
            <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
          </button>

          {activeList && (
            activeList.emoji ? (
              <span className="text-sm leading-none shrink-0">{activeList.emoji}</span>
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeList.color }}
              />
            )
          )}

          <h1 className="text-base font-semibold text-zinc-900 truncate tracking-tight max-w-[160px] sm:max-w-[320px] md:max-w-none">
            {headerTitle}
          </h1>

          <span className="text-xs text-zinc-400 font-medium shrink-0">
            {openTasks.length + pinnedTasks.length}
          </span>

          {activeList?.isShared && (
            <div className="hidden sm:flex items-center -space-x-1.5 ml-2" title="共享清单协作者">
              {activeList.members.map((m) => (
                <span
                  key={m.email}
                  style={{ backgroundColor: m.avatarColor }}
                  className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-white"
                  title={`${m.name}（${m.role === 'owner' ? '所有者' : '编辑者'}）`}
                >
                  {m.name[0]}
                </span>
              ))}
              <span className="pl-2 text-[11px] text-zinc-400 flex items-center gap-1">
                <Users className="w-3 h-3" strokeWidth={1.75} /> 共享
              </span>
            </div>
          )}
        </div>

        {/* Right Controls: View Switcher (List / Kanban / Timeline), Sort, Templates, List Background */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            role="group"
            aria-label="视图切换"
            className="inline-flex items-center bg-zinc-100 p-0.5 rounded-lg border border-zinc-200/70"
          >
            <button
              onClick={() => setViewMode('list')}
              title="列表视图"
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <ListIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden md:inline">列表</span>
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              title="看板视图"
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium ${
                viewMode === 'kanban'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden md:inline">看板</span>
            </button>
            <button
              onClick={() => setViewMode('timeline')}
              title="时间线视图"
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium ${
                viewMode === 'timeline'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <GanttChart className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden md:inline">时间线</span>
            </button>
          </div>

          <select
            aria-label="任务排序方式"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="text-xs px-2 sm:px-2.5 py-1.5 rounded-lg border border-zinc-200/80 bg-white text-zinc-600 focus:outline-none focus:border-zinc-900 max-w-[78px] sm:max-w-none"
          >
            <option value="priority">优先级</option>
            <option value="dueDate">截止日期</option>
            <option value="title">标题</option>
          </select>

          {/* List Background Picker (Premium) */}
          {activeList && (
            <div className="relative">
              <button
                onClick={() => setShowBgPicker((v) => !v)}
                   title="自定义列表背景"
                className="p-1.5 rounded-lg border border-zinc-200/80 bg-white text-zinc-600 hover:bg-zinc-50"
              >
                <Palette className="w-4 h-4" strokeWidth={1.75} />
              </button>
              {showBgPicker && (
                <div className="absolute right-0 mt-1.5 w-44 surface-floating rounded-xl p-1.5 z-30 space-y-0.5 animate-popover origin-top-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-2 py-1">
                    表面纹理
                  </div>
                  {(
                    [
                      ['none', '纯净白'],
                      ['dots', '点阵'],
                      ['grid', '蓝图网格'],
                      ['gradient-ocean', '冷色淡染'],
                      ['gradient-sunset', '暖色淡染'],
                      ['gradient-forest', '鼠尾草绿'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => {
                        updateList(activeList.id, { backgroundStyle: id });
                        setShowBgPicker(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs ${
                        activeList.backgroundStyle === id
                          ? 'bg-zinc-900 text-white font-medium'
                          : 'text-zinc-700 hover:bg-zinc-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Trash 30-Day Auto-Cleanup Banner & Empty Trash Action */}
      {sidebarSelection.kind === 'smart' && sidebarSelection.id === 'trash' && (
        <div className="px-3 sm:px-4 pt-2.5 pb-1 shrink-0">
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
            <span>回收站中的任务将在 30 天后自动清理。</span>
            {filteredTasks.length > 0 && (
              <button
                type="button"
                onClick={emptyTrash}
                className="px-2.5 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 shrink-0"
              >
                清空回收站
              </button>
            )}
          </div>
        </div>
      )}

      {/* Smart NLP Quick-Add Bar */}
      {sidebarSelection.id !== 'trash' && sidebarSelection.id !== 'completed' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-4 sm:px-7 pt-4 sm:pt-5 pb-3 shrink-0"
        >
          <form onSubmit={handleQuickSubmit} className="relative mx-auto w-full max-w-[980px]">
            <div className="flex items-center gap-2 sm:gap-2.5 px-4 py-3 rounded-xl bg-white border border-zinc-200/90 focus-within:border-zinc-400 focus-within:ring-2 focus-within:ring-zinc-900/5 transition-colors">
              <Plus className="w-4 h-4 text-zinc-400 shrink-0" strokeWidth={1.75} />

              {/* Selected List Chip when chosen via autocomplete */}
              {quickSelectedListId && (() => {
                const chosenList = lists.find((l) => l.id === quickSelectedListId);
                if (!chosenList) return null;
                return (
                  <span
                    data-testid="quick-selected-list-chip"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-zinc-200/90 text-zinc-800 shadow-2xs shrink-0"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: chosenList.color }}
                    />
                    <span className="max-w-[96px] truncate">{chosenList.name}</span>
                    <button
                      type="button"
                      onClick={() => setQuickSelectedListId(null)}
                       title="移除目标清单"
                      className="text-zinc-400 hover:text-zinc-700 ml-0.5"
                    >
                      ×
                    </button>
                  </span>
                );
              })()}

              <input
                type="text"
                value={quickInput}
                onChange={(e) => {
                  setQuickInput(e.target.value);
                  setAutocompleteIndex(0);
                  setAutocompleteDismissed(false);
                  setAutocompleteNavigated(false);
                }}
                onKeyDown={(e) => {
                  if (!autocompleteData || autocompleteData.items.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setAutocompleteNavigated(true);
                    setAutocompleteIndex((prev) =>
                      (prev + 1) % autocompleteData.items.length
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setAutocompleteNavigated(true);
                    setAutocompleteIndex((prev) =>
                      (prev - 1 + autocompleteData.items.length) %
                      autocompleteData.items.length
                    );
                  } else if (e.key === 'Tab') {
                    e.preventDefault();
                    const chosen =
                      autocompleteData.items[autocompleteIndex] ||
                      autocompleteData.items[0];
                    if (chosen) applyAutocompleteSuggestion(chosen);
                  } else if (e.key === 'Enter' && autocompleteNavigated) {
                    e.preventDefault();
                    const chosen =
                      autocompleteData.items[autocompleteIndex] ||
                      autocompleteData.items[0];
                    if (chosen) applyAutocompleteSuggestion(chosen);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setAutocompleteDismissed(true);
                    setAutocompleteNavigated(false);
                  }
                }}
                placeholder={
                  isNarrowScreen
                  ? '添加任务…'
                  : `添加任务到“${headerTitle}”…`
                }
                className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />

              {/* Quick Priority Picker & Actions */}
              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                {/* Mobile: Single cycling flag button to preserve input width */}
                <button
                  type="button"
                  onClick={() => {
                    if (!quickPriority) setQuickPriority(5);
                    else if (quickPriority === 5) setQuickPriority(3);
                    else if (quickPriority === 3) setQuickPriority(1);
                    else setQuickPriority(undefined);
                  }}
                  title={
                    quickPriority
                    ? `优先级：${PRIORITY_BADGE[quickPriority].label}（点击切换）`
                    : '设置优先级（点击循环切换）'
                  }
                  className={`sm:hidden p-1.5 rounded-md flex items-center justify-center transition-colors ${
                    quickPriority
                      ? PRIORITY_BADGE[quickPriority].color
                      : 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60'
                  }`}
                >
                  <Flag
                    className={`w-3.5 h-3.5 ${
                      quickPriority === 5
                        ? 'text-rose-500 fill-rose-500'
                        : quickPriority === 3
                          ? 'text-amber-500 fill-amber-500'
                          : quickPriority === 1
                            ? 'text-blue-500 fill-blue-500'
                            : 'text-zinc-400'
                    }`}
                    strokeWidth={1.75}
                  />
                </button>

                {/* Tablet / Desktop: Individual priority flag buttons */}
                <div className="hidden sm:flex items-center gap-1">
                  {([5, 3, 1] as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setQuickPriority(quickPriority === p ? undefined : p)}
                      title={`设为${PRIORITY_BADGE[p].label}优先级`}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium border flex items-center gap-0.5 ${
                        quickPriority === p
                          ? PRIORITY_BADGE[p].color
                          : 'border-transparent text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700'
                      }`}
                    >
                      <Flag
                        className={`w-3 h-3 ${
                          p === 5
                            ? 'text-rose-500'
                            : p === 3
                              ? 'text-amber-500'
                              : 'text-blue-500'
                        }`}
                        strokeWidth={1.75}
                      />
                      <span>{PRIORITY_BADGE[p].label}</span>
                    </button>
                  ))}
                </div>

                {/* Voice Input Button */}
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  title="语音输入（自动转文字 + 自然语言解析）"
                  className={`p-1.5 rounded-md ${
                    isListeningVoice
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>

                {/* Insert from Template Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowTemplateMenu((v) => !v)}
                     title="从模板创建"
                    className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200/60"
                  >
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                  {showTemplateMenu && (
                    <div className="absolute right-0 mt-2 w-64 surface-floating rounded-xl p-1.5 z-30 animate-popover origin-top-right">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 px-2 py-1">
                        插入任务模板
                      </div>
                      {templates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            applyTemplate(tpl.id, activeList?.id || 'inbox');
                            setShowTemplateMenu(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 text-xs text-zinc-700 flex items-center justify-between"
                        >
                          <span className="truncate font-medium">{tpl.name}</span>
                          <span className="text-[10px] font-mono-num text-zinc-400">
                           {tpl.subtasks.length} 步
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inline Autocomplete Dropdown for Matching Existing Lists & Tags */}
            {autocompleteData && autocompleteData.items.length > 0 && (
              <div
                data-testid="quick-add-autocomplete"
                className="absolute left-0 right-0 sm:right-auto sm:w-80 top-full mt-1.5 surface-floating bg-white rounded-xl border border-zinc-200/90 shadow-xl p-1.5 z-40 animate-popover"
              >
                <div className="flex items-center justify-between px-2 py-1 border-b border-zinc-100 mb-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    匹配的清单与标签
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono-num">
                    按 Tab 或点击选择
                  </span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-0.5">
                  {autocompleteData.items.map((item, idx) => {
                    const isHighlighted = idx === autocompleteIndex;
                    return (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        data-testid={`autocomplete-option-${item.kind}-${item.name}`}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          applyAutocompleteSuggestion(item);
                        }}
                        onMouseEnter={() => setAutocompleteIndex(idx)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                          isHighlighted
                            ? 'bg-zinc-900 text-white font-medium'
                            : 'text-zinc-700 hover:bg-zinc-100'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="truncate">
                            {item.kind === 'tag' ? `#${item.name}` : item.name}
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            isHighlighted
                              ? 'bg-white/15 text-zinc-200'
                              : 'bg-zinc-100 text-zinc-500'
                          }`}
                        >
                           {item.kind === 'list' ? '清单' : '标签'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live NLP Smart Recognition Pills */}
            {parsedPreview && parsedPreview.detectedTokens.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 px-1 animate-popover">
                <span className="text-[10px] font-semibold text-zinc-600 flex items-center gap-1">
                   <Sparkles className="w-3 h-3 text-blue-600" strokeWidth={1.75} /> 智能识别到：
                </span>
                {parsedPreview.detectedTokens.map((tok, i) => (
                  <span
                    key={`${tok.raw}-${i}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono-num font-medium bg-zinc-900 text-white"
                  >
                    {tok.label}
                  </span>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* Main Content Area: List / Kanban / Timeline */}
      <div
        key={`${sidebarSelection.kind}-${sidebarSelection.id}-${viewMode}`}
        className="flex-1 overflow-y-auto px-4 sm:px-7 py-5 animate-view-switch"
      >
        {viewMode === 'list' && (
          <div className="mx-auto w-full max-w-[980px] space-y-7 pb-16">
            {/* Pinned Section */}
            {pinnedTasks.length > 0 && (
              <section>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 mb-2.5 px-1">
                  <Pin className="w-3.5 h-3.5 text-blue-600" strokeWidth={1.75} />
                  <span>已置顶</span>
                  <span className="text-[11px] font-mono-num text-zinc-400">
                    {pinnedTasks.length}
                  </span>
                </div>
                <div className="space-y-0">{pinnedTasks.map(renderTaskRow)}</div>
              </section>
            )}

            {/* Dedicated Collapsible Overdue Section (Tasks not completed by due date) */}
            {overdueTasks.length > 0 && (
              <section data-testid="overdue-section">
                <div className="flex items-center justify-between mb-2.5 px-1">
                  <button
                    type="button"
                    onClick={() => setIsOverdueCollapsed((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    {isOverdueCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                    )}
                    <span>已逾期</span>
                    <span className="text-[11px] font-mono-num px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/70">
                      {overdueTasks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      overdueTasks.forEach((t) =>
                        updateTask(t.id, { dueDate: todayStr, startDate: todayStr }, '已将逾期任务改期到今天')
                      );
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:text-rose-800 px-2 py-0.5 rounded hover:bg-rose-50 transition-colors"
                  >
                    全部移到今天
                  </button>
                </div>
                {!isOverdueCollapsed && (
                  <div className="space-y-0 animate-section-expand">{overdueTasks.map(renderTaskRow)}</div>
                )}
              </section>
            )}

            {/* Active / Today Tasks Section */}
            <section>
              {(openTasks.length > 0 || doneTasks.length > 0 || overdueTasks.length > 0) && (
                <button
                  type="button"
                  onClick={() => setIsActiveSectionCollapsed((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 mb-2.5 px-1"
                >
                  {isActiveSectionCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                  )}
                  <span>
                    {sidebarSelection.kind === 'smart' && sidebarSelection.id === 'today'
                      ? '今天'
                      : sidebarSelection.kind === 'smart' && sidebarSelection.id === 'overdue'
                        ? '已逾期'
                        : sidebarSelection.kind === 'smart' && sidebarSelection.id === 'completed'
                          ? '已完成'
                          : '任务'}
                  </span>
                  <span className="text-[11px] font-mono-num text-zinc-400">
                    {openTasks.length}
                  </span>
                </button>
              )}

              {openTasks.length === 0 &&
              overdueTasks.length === 0 &&
              pinnedTasks.length === 0 &&
              doneTasks.length === 0 ? (
                <div className="text-center py-16 animate-view-switch">
                  <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-500 flex items-center justify-center mx-auto mb-3 border border-zinc-200/80">
                    <Check className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <h3 className="text-xs font-semibold text-zinc-700">
                    {isCompletedView ? '暂无已完成任务' : '暂无任务'}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    {isCompletedView
                      ? '已完成的任务会显示在这里。'
                      : '使用上方的快速添加栏记录任务，支持 #标签 与 ~清单。'}
                  </p>
                </div>
              ) : (
                !isActiveSectionCollapsed && (
                  <div className="space-y-0 animate-section-expand">{openTasks.map(renderTaskRow)}</div>
                )
              )}
            </section>

            {/* Dedicated Collapsible Completed Section (NO line-through, past 3 days) */}
            {doneTasks.length > 0 && (
              <section className="pt-2">
                <button
                  type="button"
                  data-testid="completed-section-toggle"
                  onClick={() => setIsCompletedCollapsed((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 mb-2.5 px-1"
                >
                  {isCompletedCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                  )}
                  <span>已完成</span>
                  <span className="text-[11px] font-mono-num text-zinc-400">
                    {doneTasks.length}
                  </span>
                  <span className="text-[10px] text-zinc-400 font-normal ml-0.5">
                    （近 3 天）
                  </span>
                </button>
                {!isCompletedCollapsed && (
                  <div className="space-y-0 animate-section-expand">{doneTasks.map(renderTaskRow)}</div>
                )}
              </section>
            )}

            {/* Clickable blank workspace space to deselect task */}
            <div
              data-testid="workspace-blank-space"
              className="min-h-32 flex-1 cursor-default"
              onClick={() => setSelectedTaskId(null)}
            />
          </div>
        )}

        {viewMode === 'kanban' && (
          <div className="flex gap-3 sm:gap-4 h-full overflow-x-auto pb-4 items-start snap-x snap-mandatory sm:snap-none">
            {(() => {
              const listSections = activeList
                ? sections.filter((s) => s.listId === activeList.id)
                : [];

              const columns =
                listSections.length > 0
                  ? listSections.map((sec) => ({
                      id: sec.id,
                      title: sec.name,
                      activeItems: filteredTasks.filter(
                        (t) => t.sectionId === sec.id && t.status !== 'completed'
                      ),
                      completedItems: filteredTasks.filter(
                        (t) =>
                          t.sectionId === sec.id &&
                          t.status === 'completed' &&
                          (isCompletedView || isCompletedWithinDays(t, today, 3))
                      ),
                      onAssign: (task: Task) => updateTask(task.id, { sectionId: sec.id }),
                    }))
                  : [
                      {
                        id: 'col-todo',
                        title: '待办',
                        activeItems: filteredTasks.filter((t) => t.status === 'todo'),
                        completedItems: [] as Task[],
                        onAssign: (task: Task) => updateTask(task.id, { status: 'todo' }),
                      },
                      {
                        id: 'col-progress',
                        title: '进行中',
                        activeItems: filteredTasks.filter((t) => t.status === 'in_progress'),
                        completedItems: [] as Task[],
                        onAssign: (task: Task) => updateTask(task.id, { status: 'in_progress' }),
                      },
                      {
                        id: 'col-done',
                        title: '已完成',
                        activeItems: filteredTasks.filter(
                          (t) =>
                            t.status === 'completed' &&
                            (isCompletedView || isCompletedWithinDays(t, today, 3))
                        ),
                        completedItems: [] as Task[],
                        onAssign: (task: Task) =>
                          updateTask(task.id, {
                            status: 'completed',
                            completedAt: new Date().toISOString(),
                          }),
                      },
                    ];

              const renderKanbanCard = (task: Task, colIdx: number) => {
                const isDone = task.status === 'completed';
                return (
                  <div
                    key={task.id}
                    onClick={(e) => {
          e.stopPropagation();
          setSelectedTaskId(task.id);
        }}
                    className={`p-3 rounded-lg bg-white border cursor-pointer ${
                      selectedTaskId === task.id
                        ? 'border-zinc-900 ring-1 ring-zinc-900/10'
                        : 'border-zinc-200/80 hover:border-zinc-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTaskStatus(task.id);
                          }}
                          className={`mt-0.5 w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                            isDone
                              ? 'bg-zinc-400 border-zinc-400 text-white'
                              : PRIORITY_BORDER[task.priority]
                          }`}
                        >
                          {isDone && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                        </button>
                        <span
                          className={`text-xs font-medium ${
                            isDone ? 'text-zinc-400' : 'text-zinc-900'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                          PRIORITY_BADGE[task.priority].color
                        }`}
                      >
                        {PRIORITY_BADGE[task.priority].label}
                      </span>
                    </div>

                    {task.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {task.tags.map((tg) => (
                          <span
                            key={tg}
                            className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-100 text-zinc-600"
                          >
                            #{tg}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-zinc-100 text-[10px] font-mono-num text-zinc-400">
                      <span>{task.dueDate || '无截止日期'}</span>
                      <div className="flex items-center gap-1">
                        {colIdx > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              columns[colIdx - 1].onAssign(task);
                            }}
                            className="p-1 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-600"
                            title={`移到${columns[colIdx - 1].title}`}
                          >
                            <ArrowLeft className="w-3 h-3" strokeWidth={1.75} />
                          </button>
                        )}
                        {colIdx < columns.length - 1 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              columns[colIdx + 1].onAssign(task);
                            }}
                            className="p-1 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-600"
                            title={`移到${columns[colIdx + 1].title}`}
                          >
                            <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              };

              return (
                <>
                  {columns.map((col, colIdx) => (
                    <div
                      key={col.id}
                      className="w-[82vw] sm:w-72 snap-center shrink-0 bg-zinc-100/70 rounded-xl p-3 flex flex-col max-h-full border border-zinc-200/80"
                    >
                      <div className="flex items-center justify-between mb-2.5 px-1">
                        <span className="text-xs font-semibold text-zinc-800">{col.title}</span>
                        <span className="text-[11px] font-mono-num px-1.5 py-0.5 rounded-md bg-white text-zinc-500 border border-zinc-200/70">
                          {col.activeItems.length + col.completedItems.length}
                        </span>
                      </div>

                      <div className="space-y-2 overflow-y-auto flex-1 pr-0.5">
                        {col.activeItems.map((task) => renderKanbanCard(task, colIdx))}

                        {col.completedItems.length > 0 && (
                          <div className="pt-2 border-t border-zinc-200/70 space-y-1.5">
                            <div className="text-[10px] font-semibold text-zinc-500 px-1 flex items-center gap-1">
                              <ChevronDown className="w-3 h-3" />
                              <span>已完成 {col.completedItems.length}</span>
                              {!isCompletedView && (
                                <span className="text-[9px] text-zinc-400 font-normal ml-0.5">
                                  （近 3 天）
                                </span>
                              )}
                            </div>
                            {col.completedItems.map((task) => renderKanbanCard(task, colIdx))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {activeList && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (newColumnName.trim()) {
                          addSection(activeList.id, newColumnName);
                          setNewColumnName('');
                        }
                      }}
                      className="w-64 shrink-0 bg-zinc-50/70 border border-dashed border-zinc-300 rounded-xl p-3"
                    >
                      <input
                        type="text"
                        value={newColumnName}
                        onChange={(e) => setNewColumnName(e.target.value)}
                        placeholder="+ 新建看板分组…"
                        className="w-full text-xs bg-transparent focus:outline-none text-zinc-700"
                      />
                    </form>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {viewMode === 'timeline' && (
          <div className="surface-card rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200/80 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GanttChart className="w-4 h-4 text-zinc-700" strokeWidth={1.75} />
                <span className="text-xs font-semibold text-zinc-900">
                  时间线时长视图
                </span>
              </div>
              <span className="text-[11px] text-zinc-500">
                点击任务条上的 +1 天可延长时长
              </span>
            </div>

            {(() => {
              const days = Array.from({ length: 10 }, (_, i) => addDays(today, i - 1));
              const renderTimelineRow = (task: Task) => {
                const isDone = task.status === 'completed';
                const sDate = task.startDate ? parseISO(task.startDate) : today;
                const eDate = task.dueDate ? parseISO(task.dueDate) : sDate;
                const startOffset = Math.max(
                  0,
                  Math.min(9, differenceInCalendarDays(sDate, days[0]))
                );
                const endOffset = Math.max(
                  startOffset,
                  Math.min(9, differenceInCalendarDays(eDate, days[0]))
                );
                const spanCols = endOffset - startOffset + 1;

                return (
                  <div
                    key={task.id}
                    onClick={(e) => {
          e.stopPropagation();
          setSelectedTaskId(task.id);
        }}
                    className="grid grid-cols-[240px_repeat(10,minmax(56px,1fr))] border-b border-zinc-100 items-center hover:bg-zinc-50/70 cursor-pointer"
                  >
                    <div className="px-3 py-2.5 border-r border-zinc-200/80 flex items-center justify-between gap-2 truncate">
                      <span
                        className={`text-xs font-medium truncate ${
                          isDone ? 'text-zinc-400' : 'text-zinc-800'
                        }`}
                      >
                        {task.title}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const nextDue = format(addDays(eDate, 1), 'yyyy-MM-dd');
                            updateTask(task.id, {
                              startDate: format(sDate, 'yyyy-MM-dd'),
                              dueDate: nextDue,
                            });
                          }}
                          title="延长 1 天"
                          className="px-1.5 py-0.5 text-[10px] font-mono-num rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700"
                        >
                          +1 天
                        </button>
                      </div>
                    </div>

                    <div className="col-span-10 grid grid-cols-10 items-center py-2 px-1 relative">
                      <div
                        style={{
                          gridColumnStart: startOffset + 1,
                          gridColumnEnd: startOffset + 1 + spanCols,
                        }}
                        className={`h-6 rounded-md px-2 flex items-center justify-between text-[10px] font-medium text-white ${
                          isDone
                            ? 'bg-zinc-400'
                            : task.priority === 5
                              ? 'bg-rose-600'
                              : task.priority === 3
                                ? 'bg-amber-600'
                                : 'bg-zinc-900'
                        }`}
                      >
                        <span className="truncate">{task.title}</span>
                        {task.durationMinutes && (
                          <span className="font-mono-num ml-1 opacity-80">
                            {task.durationMinutes} 分钟
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              };

              return (
                <div className="overflow-x-auto">
                  <div className="min-w-[820px]">
                    {/* Timeline Header Row */}
                    <div className="grid grid-cols-[240px_repeat(10,minmax(56px,1fr))] border-b border-zinc-200/80 bg-zinc-50/60 text-[11px] font-semibold text-zinc-600">
                      <div className="px-3 py-2 border-r border-zinc-200/80">任务与时长</div>
                      {days.map((d) => {
                        const dStr = format(d, 'yyyy-MM-dd');
                        const isTodayCol = dStr === todayStr;
                        return (
                          <div
                            key={dStr}
                            className={`px-1.5 py-2 text-center border-r border-zinc-100 ${
                              isTodayCol ? 'bg-zinc-900 text-white font-semibold' : ''
                            }`}
                          >
                            <div>{format(d, 'EEE')}</div>
                            <div className="font-mono-num text-[10px] opacity-80">
                              {format(d, 'M月d日')}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Active Timeline Task Rows */}
                    {[...pinnedTasks, ...openTasks].map(renderTimelineRow)}

                    {/* Completed Timeline Section */}
                    {doneTasks.length > 0 && (
                      <>
                        <div
                          onClick={() => setIsCompletedCollapsed((v) => !v)}
                          className="px-3 py-2 bg-zinc-50 border-b border-zinc-200/70 text-xs font-semibold text-zinc-600 flex items-center gap-1.5 cursor-pointer"
                        >
                          {isCompletedCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                          )}
                          <span>已完成</span>
                          <span className="text-[11px] font-mono-num text-zinc-400">
                            {doneTasks.length}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-normal ml-0.5">
                            （近 3 天）
                          </span>
                        </div>
                        {!isCompletedCollapsed && doneTasks.map(renderTimelineRow)}
                      </>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {taskContextMenu &&
        contextTask &&
        createPortal(
          <div
            className="fixed inset-0 z-[70]"
            onClick={() => setTaskContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setTaskContextMenu(null);
            }}
          >
            <div
              role="menu"
              aria-label="任务操作"
              onClick={(e) => e.stopPropagation()}
              style={{
                left: Math.max(8, Math.min(taskContextMenu.x, window.innerWidth - 252)),
                top: Math.max(8, Math.min(taskContextMenu.y, window.innerHeight - 570)),
              }}
              className="fixed w-60 max-h-[calc(100vh-16px)] overflow-y-auto rounded-xl surface-floating bg-white border border-zinc-200/90 shadow-2xl p-1.5 text-xs"
            >
              <div className="px-2.5 py-1.5 mb-1 border-b border-zinc-100 text-xs font-semibold text-zinc-800 truncate">
                {contextTask.title}
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailNoteEditor(contextTask.id)}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <FileText className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                编辑备注（Markdown）
              </button>
              <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold text-zinc-400">
                添加元素
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'schedule')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <Clock className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                截止日期与时间…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'reminders')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <BellRing className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                提醒方式…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'subtasks')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <ListIcon className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                子任务与清单…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'tags')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <Hash className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                标签…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'list')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <ListIcon className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                所属清单…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'attachments')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <Paperclip className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                附件…
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => openDetailSection(contextTask.id, 'comments')}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <MessageSquare className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                评论与活动记录…
              </button>

              <div className="my-1 border-t border-zinc-100" />

              {contextTask.status !== 'trash' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    toggleTaskStatus(contextTask.id);
                    setTaskContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
                >
                  <Check className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                  {contextTask.status === 'completed' ? '重新打开任务' : '标记为已完成'}
                </button>
              )}
              {contextTask.status !== 'trash' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    updateTask(contextTask.id, { isPinned: !contextTask.isPinned });
                    setTaskContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
                >
                  <Pin className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                  {contextTask.isPinned ? '取消置顶' : '置顶任务'}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  duplicateTask(contextTask.id);
                  setTaskContextMenu(null);
                }}
                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
              >
                <Copy className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                复制任务
              </button>
              {contextTask.status === 'trash' ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    restoreTask(contextTask.id);
                    setTaskContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-zinc-700 hover:bg-zinc-100"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-zinc-500" strokeWidth={1.75} />
                  恢复任务
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    deleteTask(contextTask.id);
                    setTaskContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" strokeWidth={1.75} />
                  移到回收站
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </main>
  );
};
