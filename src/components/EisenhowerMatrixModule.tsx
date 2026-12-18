import React, { useEffect, useMemo, useState } from 'react';
import {
  addDays,
  format,
  isAfter,
  isBefore,
  isToday,
  isTomorrow,
  parseISO,
  startOfToday,
} from 'date-fns';
import {
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit2,
  FileText,
  Flag,
  Folder,
  Grid2X2,
  HelpCircle,
  Inbox,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pin,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Priority, Task, TaskAttachment } from '../types';

export type GroupOption = 'time' | 'list' | 'priority' | 'tag' | 'none';
export type SortOption = 'time' | 'title' | 'priority' | 'list';
export type OrderOption = 'asc' | 'desc';

interface QuadrantConfig {
  id: 'q1' | 'q2' | 'q3' | 'q4';
  roman: string;
  circleNumber: string;
  title: string;
  subtitle: string;
  badgeBg: string;
  titleColor: string;
  borderColor: string;
  accentColor: string;
  defaultPriority: Priority;
  defaultDue?: string;
}

const DEFAULT_QUADRANTS: QuadrantConfig[] = [
  {
    id: 'q1',
    roman: 'I',
    circleNumber: '❶',
    title: '重要且紧急',
    subtitle: '立即做：危机、紧迫的截止事项和紧急问题',
    badgeBg: 'bg-rose-500 text-white',
    titleColor: 'text-rose-600',
    borderColor: 'border-rose-200',
    accentColor: '#f43f5e',
    defaultPriority: 5,
  },
  {
    id: 'q2',
    roman: 'II',
    circleNumber: '❷',
    title: '重要不紧急',
    subtitle: '计划做：深度工作、战略规划和个人成长',
    badgeBg: 'bg-amber-500 text-white',
    titleColor: 'text-amber-600',
    borderColor: 'border-amber-200',
    accentColor: '#f59e0b',
    defaultPriority: 3,
  },
  {
    id: 'q3',
    roman: 'III',
    circleNumber: '❸',
    title: '紧急不重要',
    subtitle: '授权做：打扰、紧急请求和日常琐事',
    badgeBg: 'bg-blue-500 text-white',
    titleColor: 'text-blue-600',
    borderColor: 'border-blue-200',
    accentColor: '#3b82f6',
    defaultPriority: 1,
  },
  {
    id: 'q4',
    roman: 'IV',
    circleNumber: '❹',
    title: '不重要不紧急',
    subtitle: '尽量不做：分心事项、琐碎事务和浪费时间的事',
    badgeBg: 'bg-emerald-500 text-white',
    titleColor: 'text-emerald-600',
    borderColor: 'border-emerald-200',
    accentColor: '#10b981',
    defaultPriority: 0,
  },
];

const GROUP_OPTION_LABELS: Record<GroupOption, string> = {
  time: '时间',
  list: '清单',
  priority: '优先级',
  tag: '标签',
  none: '无',
};

const SORT_OPTION_LABELS: Record<SortOption, string> = {
  time: '时间',
  title: '标题',
  priority: '优先级',
  list: '清单',
};

export const EisenhowerMatrixModule: React.FC = () => {
  const {
    tasks,
    lists,
    templates,
    tags: appTags,
    selectedTaskId,
    setSelectedTaskId,
    addTask,
    updateTask,
    toggleTaskStatus,
    deleteTask,
    duplicateTask,
    addSubtask,
    toggleSubtask,
    deleteSubtask,
    addTaskComment,
    pushToast,
  } = useApp();

  const todayStr = format(startOfToday(), 'yyyy-MM-dd');
  const tomorrowStr = format(addDays(startOfToday(), 1), 'yyyy-MM-dd');
  const in7DaysStr = format(addDays(startOfToday(), 7), 'yyyy-MM-dd');

  // Load custom quadrant titles/descriptions from localStorage
  const [quadrantConfigs, setQuadrantConfigs] = useState<QuadrantConfig[]>(() => {
    try {
      const stored = localStorage.getItem('ticktick_eisenhower_quadrants_config');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return DEFAULT_QUADRANTS;
  });

  // Global settings: default hideCompleted to true so completed tasks are removed by default
  const [hideCompleted, setHideCompleted] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('ticktick_eisenhower_hide_completed_v2');
      if (stored !== null) {
        return stored === 'true';
      }
      // Migrate and purge legacy key (which was auto-persisted as 'false' in older versions)
      localStorage.removeItem('ticktick_eisenhower_hide_completed');
      localStorage.setItem('ticktick_eisenhower_hide_completed_v2', 'true');
      return true;
    } catch {
      return true;
    }
  });

  const [quadrantSettings, setQuadrantSettings] = useState<
    Record<'q1' | 'q2' | 'q3' | 'q4', {
      groupBy: GroupOption;
      sortBy: SortOption;
      order: OrderOption;
    }>
  >(() => {
    try {
      const stored = localStorage.getItem('ticktick_eisenhower_quadrant_settings');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return {
      q1: { groupBy: 'time', sortBy: 'time', order: 'asc' },
      q2: { groupBy: 'time', sortBy: 'time', order: 'asc' },
      q3: { groupBy: 'time', sortBy: 'time', order: 'asc' },
      q4: { groupBy: 'time', sortBy: 'time', order: 'asc' },
    };
  });

  // Collapsed status for individual groups
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Mobile segmented focus filter
  const [mobileQuadrantFilter, setMobileQuadrantFilter] = useState<
    'all' | 'q1' | 'q2' | 'q3' | 'q4'
  >('all');
  const [collapsedQuadrants, setCollapsedQuadrants] = useState<Record<string, boolean>>({});

  // Modals & Menu Popovers
  const [showTopMoreMenu, setShowTopMoreMenu] = useState(false);
  const [isUserGuideOpen, setIsUserGuideOpen] = useState(false);
  const [isManageViewOpen, setIsManageViewOpen] = useState(false);
  const [editingQuadrant, setEditingQuadrant] = useState<QuadrantConfig | null>(null);
  const [activeQuadrantMenuQId, setActiveQuadrantMenuQId] = useState<
    'q1' | 'q2' | 'q3' | 'q4' | null
  >(null);

  // Mobile Action Sheet for Moving a Task to another Quadrant
  const [movingTask, setMovingTask] = useState<Task | null>(null);

  // In-Quadrant Quick-Add Card State (Screenshots 1 & 2)
  const [activeQuickAddQId, setActiveQuickAddQId] = useState<
    'q1' | 'q2' | 'q3' | 'q4' | null
  >(null);
  const [quickAddTitle, setQuickAddTitle] = useState('');
  const [quickAddContent, setQuickAddContent] = useState('');
  const [quickAddDueDate, setQuickAddDueDate] = useState<string | undefined>(undefined);
  const [quickAddPriority, setQuickAddPriority] = useState<Priority>(0);
  const [quickAddListId, setQuickAddListId] = useState<string>('inbox');
  const [quickAddTags, setQuickAddTags] = useState<string[]>([]);
  const [quickAddIsNote, setQuickAddIsNote] = useState<boolean>(false);
  const [quickAddAttachments, setQuickAddAttachments] = useState<TaskAttachment[]>([]);
  const [showQuickAddMoreMenu, setShowQuickAddMoreMenu] = useState(false);
  const [showQuickAddDatePopover, setShowQuickAddDatePopover] = useState(false);
  const [showQuickAddListPopover, setShowQuickAddListPopover] = useState(false);
  const [showQuickAddTagPicker, setShowQuickAddTagPicker] = useState(false);
  const [showQuickAddTemplatePicker, setShowQuickAddTemplatePicker] = useState(false);

  // Fast inline quick-add inputs
  const [inlineQuickInputs, setInlineQuickInputs] = useState<
    Record<'q1' | 'q2' | 'q3' | 'q4', string>
  >({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
  });

  // Task Detail Popover state
  const [matrixPopoverTaskId, setMatrixPopoverTaskId] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [showPopoverSubtaskCompleted, setShowPopoverSubtaskCompleted] = useState(true);
  const [showCommentBox, setShowCommentBox] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [showPopoverMoreMenu, setShowPopoverMoreMenu] = useState(false);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('ticktick_eisenhower_hide_completed_v2', String(hideCompleted));
    } catch {
      // ignore
    }
  }, [hideCompleted]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'ticktick_eisenhower_quadrant_settings',
        JSON.stringify(quadrantSettings)
      );
    } catch {
      // ignore
    }
  }, [quadrantSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'ticktick_eisenhower_quadrants_config',
        JSON.stringify(quadrantConfigs)
      );
    } catch {
      // ignore
    }
  }, [quadrantConfigs]);

  // Click outside listener for desktop popovers
  useEffect(() => {
    const handleWindowClick = () => {
      setShowTopMoreMenu(false);
      setActiveQuadrantMenuQId(null);
      setShowQuickAddMoreMenu(false);
      setShowQuickAddDatePopover(false);
      setShowQuickAddListPopover(false);
      setShowQuickAddTagPicker(false);
      setShowQuickAddTemplatePicker(false);
    };
    window.addEventListener('click', handleWindowClick);
    return () => window.removeEventListener('click', handleWindowClick);
  }, []);

  const resolveTaskQuadrant = (task: Task): 'q1' | 'q2' | 'q3' | 'q4' => {
    if (task.eisenhowerQuadrant) return task.eisenhowerQuadrant;
    const isUrgent = Boolean(task.dueDate && task.dueDate <= todayStr);
    const isImportant = task.priority === 5 || task.priority === 3;
    if (isUrgent && isImportant) return 'q1';
    if (!isUrgent && isImportant) return 'q2';
    if (isUrgent && !isImportant) return 'q3';
    return 'q4';
  };

  const matrixTasks = useMemo(() => {
    return tasks.filter(
      (t) => (!hideCompleted || t.status !== 'completed') && t.status !== 'trash' && t.status !== 'wont_do'
    );
  }, [tasks, hideCompleted]);

  const selectedTask = tasks.find((t) => t.id === matrixPopoverTaskId) || null;

  // Open Quick-Add Card for a quadrant
  const handleOpenQuickAddCard = (qId: 'q1' | 'q2' | 'q3' | 'q4') => {
    const qCfg = quadrantConfigs.find((q) => q.id === qId);
    setActiveQuickAddQId(qId);
    setQuickAddTitle('');
    setQuickAddContent('');
    setQuickAddPriority(qCfg ? qCfg.defaultPriority : 0);
    setQuickAddDueDate(qId === 'q1' || qId === 'q3' ? todayStr : undefined);
    setQuickAddListId('inbox');
    setQuickAddTags([]);
    setQuickAddIsNote(false);
    setQuickAddAttachments([]);
    setShowQuickAddMoreMenu(false);
  };

  // Submit Quick-Add
  const handleSubmitQuickAddCard = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeQuickAddQId || !quickAddTitle.trim()) return;

    addTask({
      title: quickAddTitle.trim(),
      content: quickAddContent.trim(),
      priority: quickAddPriority,
      dueDate: quickAddDueDate,
      startDate: quickAddDueDate,
      listId: quickAddListId,
      tags: quickAddTags,
      isNote: quickAddIsNote,
      attachments: quickAddAttachments,
      eisenhowerQuadrant: activeQuickAddQId,
    });

    pushToast({
      title: quickAddIsNote ? '笔记已创建' : '任务已添加到矩阵',
      description: `已添加到“${quadrantConfigs.find((q) => q.id === activeQuickAddQId)?.title}”`,
      kind: 'success',
    });

    setActiveQuickAddQId(null);
    setQuickAddTitle('');
    setQuickAddContent('');
  };

  // Grouping helper for tasks inside a quadrant
  const groupQuadrantTasks = (
    quadrantTasks: Task[],
    qId: 'q1' | 'q2' | 'q3' | 'q4'
  ) => {
    const setting = quadrantSettings[qId] || { groupBy: 'time', sortBy: 'time', order: 'asc' };

    // Always exclude completed tasks from the grouped sections (they render in the dedicated Completed section)
    const rawVisible = quadrantTasks.filter((t) => t.status !== 'completed');
    const dir = setting.order === 'desc' ? -1 : 1;
    const visibleTasks = [...rawVisible].sort((a, b) => {
      if (setting.sortBy === 'title') {
        return a.title.localeCompare(b.title) * dir;
      }
      if (setting.sortBy === 'priority') {
        return (a.priority - b.priority) * dir;
      }
      if (setting.sortBy === 'list') {
        return (a.listId || '').localeCompare(b.listId || '') * dir;
      }
      return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99') * dir;
    });

    if (setting.groupBy === 'none') {
      return [{ groupKey: 'all', title: '', tasks: visibleTasks }];
    }

    if (setting.groupBy === 'time') {
      const groups: { groupKey: string; title: string; tasks: Task[] }[] = [
        { groupKey: 'no_date', title: '无日期', tasks: [] },
        { groupKey: 'overdue', title: '已逾期', tasks: [] },
        { groupKey: 'today', title: '今天', tasks: [] },
        { groupKey: 'tomorrow', title: '明天', tasks: [] },
        { groupKey: 'week', title: '未来 7 天', tasks: [] },
        { groupKey: 'later', title: '以后', tasks: [] },
      ];

      visibleTasks.forEach((t) => {
        if (!t.dueDate) {
          groups[0].tasks.push(t);
        } else if (isBefore(parseISO(t.dueDate), startOfToday())) {
          groups[1].tasks.push(t);
        } else if (isToday(parseISO(t.dueDate))) {
          groups[2].tasks.push(t);
        } else if (isTomorrow(parseISO(t.dueDate))) {
          groups[3].tasks.push(t);
        } else if (
          isAfter(parseISO(t.dueDate), addDays(startOfToday(), 1)) &&
          isBefore(parseISO(t.dueDate), addDays(startOfToday(), 8))
        ) {
          groups[4].tasks.push(t);
        } else {
          groups[5].tasks.push(t);
        }
      });

      return groups.filter((g) => g.tasks.length > 0);
    }

    if (setting.groupBy === 'list') {
      const map = new Map<string, Task[]>();
      visibleTasks.forEach((t) => {
        const key = t.listId || 'inbox';
        const arr = map.get(key) || [];
        arr.push(t);
        map.set(key, arr);
      });

      return Array.from(map.entries()).map(([listId, listTasks]) => {
        const foundList = lists.find((l) => l.id === listId);
        return {
          groupKey: `list-${listId}`,
          title: foundList ? `${foundList.emoji ? `${foundList.emoji} ` : ''}${foundList.name}` : '收集箱',
          tasks: listTasks,
        };
      });
    }

    if (setting.groupBy === 'priority') {
      const groups = [
        { groupKey: 'p5', title: '高优先级（紧急）', tasks: [] as Task[] },
        { groupKey: 'p3', title: '中优先级', tasks: [] as Task[] },
        { groupKey: 'p1', title: '低优先级', tasks: [] as Task[] },
        { groupKey: 'p0', title: '无优先级', tasks: [] as Task[] },
      ];
      visibleTasks.forEach((t) => {
        if (t.priority === 5) groups[0].tasks.push(t);
        else if (t.priority === 3) groups[1].tasks.push(t);
        else if (t.priority === 1) groups[2].tasks.push(t);
        else groups[3].tasks.push(t);
      });
      return groups.filter((g) => g.tasks.length > 0);
    }

    return [{ groupKey: 'all', title: '', tasks: visibleTasks }];
  };

  const renderTaskPrefixIcon = (task: Task) => {
    const emojiMatch = task.title.match(/^(\p{Extended_Pictographic})/u);
    if (emojiMatch) {
      return <span className="text-sm select-none">{emojiMatch[0]}</span>;
    }
    if (task.isNote) {
      return <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    }
    return null;
  };

  const cleanTaskTitle = (title: string) => {
    return title.replace(/^(\p{Extended_Pictographic})\s*/u, '');
  };

  const renderQuadrantTaskRow = (task: Task, qId: 'q1' | 'q2' | 'q3' | 'q4') => {
    const isDone = task.status === 'completed';
    const isSelected = matrixPopoverTaskId === task.id || selectedTaskId === task.id;
    const taskList = lists.find((l) => l.id === task.listId);
    const prefixIcon = renderTaskPrefixIcon(task);
    const displayTitle = prefixIcon ? cleanTaskTitle(task.title) : task.title;

    return (
      <div
        key={task.id}
        onClick={() => {
          setSelectedTaskId(task.id);
          setMatrixPopoverTaskId(task.id);
          setShowPopoverMoreMenu(false);
        }}
        className={`group flex items-center justify-between gap-2.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs cursor-pointer transition-all ${
          isSelected
            ? 'bg-blue-50/90 text-zinc-900 shadow-2xs'
            : 'hover:bg-zinc-100/90 text-zinc-800'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Square Checkbox (Touch friendly 44px hit-box on mobile) */}
          <button
            type="button"
            aria-label={`将“${task.title}”标记为${isDone ? '未完成' : '已完成'}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleTaskStatus(task.id);
            }}
            className={`w-4 h-4 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
              isDone
                ? 'bg-zinc-400 border-zinc-400 text-white'
                : task.priority === 5
                  ? 'border-rose-500 hover:bg-rose-50'
                  : task.priority === 3
                    ? 'border-amber-500 hover:bg-amber-50'
                    : task.priority === 1
                      ? 'border-blue-500 hover:bg-blue-50'
                      : 'border-zinc-300 hover:border-zinc-500'
            }`}
          >
            {isDone && <Check className="w-2.5 h-2.5 stroke-[2.75] animate-check" />}
          </button>

          {/* Optional Prefix Emoji/Icon */}
          {prefixIcon && <div className="shrink-0">{prefixIcon}</div>}

          {/* Task Title */}
          <span
            className={`truncate font-medium text-xs sm:text-[12px] leading-tight ${
              isDone ? 'text-zinc-400 line-through' : 'text-zinc-800'
            }`}
          >
            {displayTitle}
          </span>
        </div>

        {/* Right side items */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Subtask count */}
          {task.subtasks && task.subtasks.length > 0 && (
            <span className="text-[10px] text-zinc-400 font-mono-num hidden xs:inline">
              {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length}
            </span>
          )}

          {/* Due date if active */}
          {task.dueDate && !isDone && (
            <span
              className={`text-[10px] font-mono-num ${
                task.dueDate === todayStr ? 'text-blue-600 font-medium' : 'text-zinc-400'
              }`}
            >
              {task.dueDate === todayStr
                ? '今天'
                : format(parseISO(task.dueDate), 'M月d日')}
            </span>
          )}

          {/* List badge */}
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 max-w-[70px] sm:max-w-[90px] truncate">
            {taskList ? (
              <>
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: taskList.color || '#94a3b8' }}
                />
                <span className="truncate">{taskList.name}</span>
              </>
            ) : (
              <>
                <Inbox className="w-3 h-3 text-zinc-400 shrink-0" />
                <span className="truncate">收集箱</span>
              </>
            )}
          </span>

          {/* Mobile Quick-Move Pill (opens Mobile Move Sheet on tap) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMovingTask(task);
            }}
            className="md:hidden px-1.5 py-0.5 rounded text-[10px] font-mono-num bg-zinc-100 text-zinc-600 border border-zinc-200 active:bg-zinc-200"
            title="移到其他象限"
          >
            {qId.toUpperCase()}
          </button>

          {/* Desktop Hover Quick Mover Dropdown */}
          <select
            aria-label="移到象限"
            value={qId}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              updateTask(task.id, {
                eisenhowerQuadrant: e.target.value as 'q1' | 'q2' | 'q3' | 'q4',
              })
            }
            className="hidden md:inline-block opacity-0 group-hover:opacity-100 text-[10px] font-mono-num bg-zinc-100 hover:bg-zinc-200 px-1 py-0.5 rounded border border-zinc-200 text-zinc-600 cursor-pointer transition-opacity"
          >
            <option value="q1">Q1</option>
            <option value="q2">Q2</option>
            <option value="q3">Q3</option>
            <option value="q4">Q4</option>
          </select>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex-1 flex h-full min-w-0 bg-zinc-50/70 overflow-hidden text-zinc-900">
      <div className="flex-1 flex flex-col h-full min-w-0 p-3 sm:p-5 overflow-y-auto pb-24 md:pb-5">
        {/* Main Header */}
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-bold text-zinc-900 flex items-center gap-2 tracking-tight">
              <Grid2X2 className="w-4 h-4 text-zinc-800" strokeWidth={2} />
              艾森豪威尔矩阵
            </h1>
            <span className="text-xs font-mono-num text-zinc-400">
              {matrixTasks.length} 项进行中
            </span>
          </div>

          {/* Top-Right Page More Menu (...) */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowTopMoreMenu(!showTopMoreMenu);
              }}
              title="矩阵选项"
              aria-label="艾森豪威尔矩阵选项"
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={2} />
            </button>

            {/* Responsive Top More Menu: Overlay Bottom Sheet on Mobile, Dropdown on Desktop */}
            {showTopMoreMenu && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/40 md:hidden"
                  onClick={() => setShowTopMoreMenu(false)}
                />
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="fixed inset-x-0 bottom-14 md:inset-auto md:right-0 md:top-8 z-40 md:w-48 rounded-t-2xl md:rounded-xl bg-white shadow-2xl md:shadow-xl border md:border border-zinc-200 p-4 md:py-1.5 md:px-0 text-xs text-zinc-700 animate-in fade-in slide-in-from-bottom md:slide-in-from-top-2 duration-150"
                >
                  <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mb-3 md:hidden" />
                  <div className="md:hidden text-xs font-bold text-zinc-900 mb-2 px-1">
                    矩阵选项
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsManageViewOpen(true);
                      setShowTopMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 hover:bg-zinc-100 rounded-lg md:rounded-none text-left"
                  >
                    <Layers className="w-4 md:w-3.5 h-4 md:h-3.5 text-zinc-500" />
                    <span>管理视图</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setHideCompleted((prev) => !prev);
                      setShowTopMoreMenu(false);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 md:py-2 hover:bg-zinc-100 rounded-lg md:rounded-none text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <CheckSquare className="w-4 md:w-3.5 h-4 md:h-3.5 text-zinc-500" />
                      <span>隐藏已完成</span>
                    </span>
                    {hideCompleted && <Check className="w-4 md:w-3.5 h-4 md:h-3.5 text-blue-600" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsUserGuideOpen(true);
                      setShowTopMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 md:py-2 hover:bg-zinc-100 rounded-lg md:rounded-none text-left border-t border-zinc-100"
                  >
                    <HelpCircle className="w-4 md:w-3.5 h-4 md:h-3.5 text-zinc-500" />
                    <span>使用指南</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Mobile Segmented Quadrant Tabs (Taste Skill: single-row chip rail, keeps first task in top 35% of phone screen) */}
        <div className="md:hidden mb-3 -mx-1 px-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 py-0.5">
          <button
            type="button"
            onClick={() => setMobileQuadrantFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
              mobileQuadrantFilter === 'all'
                ? 'bg-zinc-900 text-white shadow-xs'
                : 'bg-white text-zinc-600 border border-zinc-200/90 hover:bg-zinc-50'
            }`}
          >
            <span>全部象限</span>
            <span
              className={`font-mono-num text-[11px] px-1.5 py-0.2 rounded-full ${
                mobileQuadrantFilter === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-zinc-100 text-zinc-500'
              }`}
            >
              {matrixTasks.length}
            </span>
          </button>

          {quadrantConfigs.map((q) => {
            const count = matrixTasks.filter(
              (t) => resolveTaskQuadrant(t) === q.id
            ).length;
            const isSelected = mobileQuadrantFilter === q.id;
            const shortName =
              q.id === 'q1'
                ? '立即做'
                : q.id === 'q2'
                  ? '计划做'
                  : q.id === 'q3'
                    ? '授权做'
                    : '尽量不做';

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setMobileQuadrantFilter(q.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? `${q.borderColor} bg-white ring-2 ring-zinc-900/15 shadow-xs text-zinc-900 font-semibold`
                    : 'bg-white text-zinc-600 border border-zinc-200/90 hover:bg-zinc-50'
                }`}
              >
                <span className={`text-xs font-bold ${q.titleColor}`}>{q.circleNumber}</span>
                <span>{shortName}</span>
                <span
                  className={`font-mono-num text-[11px] px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-zinc-100 text-zinc-800 font-semibold'
                      : 'bg-zinc-100 text-zinc-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 2x2 Quadrants Grid (Desktop: 2x2, Mobile: Natural-height Feed or Focused Single Quadrant) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:flex-1 md:min-h-[560px] pb-8 md:pb-0">
          {quadrantConfigs.map((q) => {
            const qAllTasks = matrixTasks.filter((t) => resolveTaskQuadrant(t) === q.id);
            const qActiveTasks = qAllTasks.filter((t) => t.status !== 'completed');
            const qCompletedTasks = qAllTasks.filter((t) => t.status === 'completed');
            const isHiddenOnMobile =
              mobileQuadrantFilter !== 'all' && mobileQuadrantFilter !== q.id;
            const isCollapsedByHeader = Boolean(collapsedQuadrants[q.id]);
            const groupedSections = groupQuadrantTasks(qActiveTasks, q.id);
            const isQuickAddActive = activeQuickAddQId === q.id;
            const isQuadrantMenuOpen = activeQuadrantMenuQId === q.id;

            return (
              <section
                key={q.id}
                className={`${
                  isHiddenOnMobile ? 'hidden md:flex' : 'flex'
                } relative bg-white rounded-2xl md:rounded-xl border border-zinc-200/90 shadow-2xs flex-col overflow-hidden transition-all ${
                  mobileQuadrantFilter !== 'all' ? 'min-h-[380px] flex-1' : 'h-auto'
                } md:h-full`}
              >
                {/* Quadrant Header */}
                <div className="px-3.5 py-2.5 border-b border-zinc-100 flex items-center justify-between shrink-0 bg-zinc-50/60">
                  <div
                    onClick={() => {
                      if (window.innerWidth < 768) {
                        setCollapsedQuadrants((prev) => ({
                          ...prev,
                          [q.id]: !prev[q.id],
                        }));
                      }
                    }}
                    className="flex items-center gap-2 cursor-pointer md:cursor-default select-none min-w-0"
                  >
                    <span className={`text-base font-bold leading-none shrink-0 ${q.titleColor}`}>
                      {q.circleNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h2 className={`text-xs font-bold tracking-tight truncate ${q.titleColor}`}>
                          {q.title}
                        </h2>
                        <span className="text-[10px] text-zinc-400 font-medium hidden xs:inline">
                          · {q.id === 'q1' ? '立即做' : q.id === 'q2' ? '计划做' : q.id === 'q3' ? '授权做' : '尽量不做'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions on Quadrant Header: count pill, [+], and [...] */}
                  <div className="flex items-center gap-1 text-zinc-400 shrink-0">
                    <span className="font-mono-num text-[11px] font-semibold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full mr-1">
                      {qActiveTasks.length}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenQuickAddCard(q.id)}
                       title={`向“${q.title}”添加任务`}
                       aria-label={`向“${q.title}”添加任务`}
                      className="p-1.5 sm:p-1 rounded-lg hover:bg-zinc-200/70 hover:text-zinc-800 transition-colors"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2} />
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveQuadrantMenuQId(isQuadrantMenuOpen ? null : q.id);
                        }}
                        title={`“${q.title}”选项`}
                        aria-label={`“${q.title}”选项`}
                        className="p-1.5 sm:p-1 rounded-lg hover:bg-zinc-200/70 hover:text-zinc-800 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" strokeWidth={2} />
                      </button>

                      {/* Responsive Quadrant Header Dropdown: Bottom Sheet on Mobile, Popover on Desktop */}
                      {isQuadrantMenuOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-30 bg-black/40 md:hidden"
                            onClick={() => setActiveQuadrantMenuQId(null)}
                          />
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="fixed inset-x-0 bottom-14 md:inset-auto md:right-0 md:top-7 z-40 md:w-48 rounded-t-2xl md:rounded-xl bg-white shadow-2xl md:shadow-xl border md:border border-zinc-200 p-5 md:py-1.5 md:px-0 text-xs text-zinc-700 max-h-[85vh] md:max-h-none overflow-y-auto animate-in fade-in slide-in-from-bottom md:slide-in-from-top-2 duration-150"
                          >
                            <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mb-3 md:hidden" />
                            <div className="md:hidden flex items-center justify-between mb-3 px-1">
                              <span className="text-sm font-semibold text-zinc-900">“{q.title}”选项</span>
                              <button
                                type="button"
                                onClick={() => setActiveQuadrantMenuQId(null)}
                                className="text-xs font-semibold text-blue-600 hover:text-blue-700 py-1 px-2 rounded-lg bg-blue-50"
                              >
                                完成
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuadrant(q);
                                setActiveQuadrantMenuQId(null);
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 md:py-1.5 hover:bg-zinc-100 rounded-lg md:rounded-none text-left"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-zinc-500" />
                              <span>编辑</span>
                            </button>

                            {/* Group by submenu */}
                            <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider border-t border-zinc-100 mt-1">
                              分组方式
                            </div>
                            {(['time', 'list', 'priority', 'none'] as GroupOption[]).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setQuadrantSettings((prev) => ({
                                    ...prev,
                                    [q.id]: { ...prev[q.id], groupBy: opt },
                                  }));
                                  setActiveQuadrantMenuQId(null);
                                }}
                                className={`w-full flex items-center justify-between px-3 py-1.5 md:py-1 text-xs hover:bg-zinc-100 capitalize ${
                                  quadrantSettings[q.id]?.groupBy === opt
                                    ? 'text-blue-600 font-semibold'
                                    : 'text-zinc-600'
                                }`}
                              >
                                <span>{GROUP_OPTION_LABELS[opt]}</span>
                                {quadrantSettings[q.id]?.groupBy === opt && (
                                  <Check className="w-3 h-3 text-blue-600" />
                                )}
                              </button>
                            ))}

                            {/* Sort by submenu */}
                            <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider border-t border-zinc-100 mt-1">
                              排序方式
                            </div>
                            {(['time', 'title', 'priority', 'list'] as SortOption[]).map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setQuadrantSettings((prev) => ({
                                    ...prev,
                                    [q.id]: { ...prev[q.id], sortBy: opt },
                                  }));
                                  setActiveQuadrantMenuQId(null);
                                }}
                                className={`w-full flex items-center justify-between px-3 py-1.5 md:py-1 text-xs hover:bg-zinc-100 capitalize ${
                                  quadrantSettings[q.id]?.sortBy === opt
                                    ? 'text-blue-600 font-semibold'
                                    : 'text-zinc-600'
                                }`}
                              >
                                <span>{SORT_OPTION_LABELS[opt]}</span>
                                {quadrantSettings[q.id]?.sortBy === opt && (
                                  <Check className="w-3 h-3 text-blue-600" />
                                )}
                              </button>
                            ))}

                            {/* Order submenu */}
                            <div className="px-3 py-1 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider border-t border-zinc-100 mt-1">
                              排序方向
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setQuadrantSettings((prev) => ({
                                  ...prev,
                                  [q.id]: { ...prev[q.id], order: 'asc' },
                                }));
                                setActiveQuadrantMenuQId(null);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-1.5 md:py-1 text-xs hover:bg-zinc-100 ${
                                quadrantSettings[q.id]?.order === 'asc'
                                  ? 'text-blue-600 font-semibold'
                                  : 'text-zinc-600'
                              }`}
                            >
                              <span>最旧优先</span>
                              {quadrantSettings[q.id]?.order === 'asc' && (
                                <Check className="w-3 h-3 text-blue-600" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuadrantSettings((prev) => ({
                                  ...prev,
                                  [q.id]: { ...prev[q.id], order: 'desc' },
                                }));
                                setActiveQuadrantMenuQId(null);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-1.5 md:py-1 text-xs hover:bg-zinc-100 ${
                                quadrantSettings[q.id]?.order === 'desc'
                                  ? 'text-blue-600 font-semibold'
                                  : 'text-zinc-600'
                              }`}
                            >
                              <span>最新优先</span>
                              {quadrantSettings[q.id]?.order === 'desc' && (
                                <Check className="w-3 h-3 text-blue-600" />
                              )}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Single Responsive Quick-Add Card (In-Quadrant on Desktop, Bottom Sheet on Mobile) */}
                {isQuickAddActive && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-black/60 md:hidden"
                      onClick={() => setActiveQuickAddQId(null)}
                    />
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="fixed inset-x-0 bottom-14 md:relative md:bottom-auto md:inset-auto z-50 md:z-auto m-0 md:m-3 p-5 md:p-3.5 rounded-t-2xl md:rounded-xl bg-white md:bg-zinc-900 text-zinc-900 md:text-zinc-100 shadow-2xl md:shadow-xl border md:border border-zinc-200 md:border-zinc-800 space-y-3.5 md:space-y-3 pb-5 md:pb-3.5 animate-in fade-in slide-in-from-bottom md:slide-in-from-none duration-200"
                    >
                      {/* Mobile Top Drag Handle */}
                      <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto -mt-1 md:hidden" />

                      {/* Header row: Due Date | Priority Flag | Close button */}
                      <div className="flex items-center justify-between">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowQuickAddDatePopover(!showQuickAddDatePopover)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-lg text-xs font-medium text-zinc-700 md:text-zinc-300 hover:text-zinc-900 md:hover:text-white bg-zinc-100 md:bg-zinc-800 hover:bg-zinc-200 md:hover:bg-zinc-700 transition-colors"
                          >
                            <Calendar className="w-3.5 h-3.5 text-blue-600 md:text-zinc-400" />
                            <span>
                              {quickAddDueDate
                                ? quickAddDueDate === todayStr
                                   ? '今天'
                                  : quickAddDueDate === tomorrowStr
                                     ? '明天'
                                     : format(parseISO(quickAddDueDate), 'M月d日')
                                 : '截止日期'}
                            </span>
                          </button>

                          {showQuickAddDatePopover && (
                            <div className="absolute left-0 top-8 z-40 w-44 rounded-xl bg-white md:bg-zinc-800 border border-zinc-200 md:border-zinc-700 shadow-xl p-1.5 text-xs text-zinc-800 md:text-zinc-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddDueDate(undefined);
                                  setShowQuickAddDatePopover(false);
                                }}
                                className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100 md:hover:bg-zinc-700"
                              >
                                无日期
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddDueDate(todayStr);
                                  setShowQuickAddDatePopover(false);
                                }}
                                className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100 md:hover:bg-zinc-700"
                              >
                                今天
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddDueDate(tomorrowStr);
                                  setShowQuickAddDatePopover(false);
                                }}
                                className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100 md:hover:bg-zinc-700"
                              >
                                明天
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddDueDate(in7DaysStr);
                                  setShowQuickAddDatePopover(false);
                                }}
                                className="w-full text-left px-2 py-1 rounded hover:bg-zinc-100 md:hover:bg-zinc-700"
                              >
                                下周
                              </button>
                              <div className="pt-1 border-t border-zinc-200 md:border-zinc-700">
                                <input
                                  type="date"
                                  value={quickAddDueDate || todayStr}
                                  onChange={(e) => {
                                    setQuickAddDueDate(e.target.value);
                                    setShowQuickAddDatePopover(false);
                                  }}
                                  className="w-full bg-zinc-50 md:bg-zinc-900 border border-zinc-200 md:border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-800 md:text-zinc-200"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Priority Flag */}
                        <div className="flex items-center gap-1">
                          {([5, 3, 1, 0] as Priority[]).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setQuickAddPriority(p)}
                              className={`p-1 rounded-md transition-colors ${
                                quickAddPriority === p
                                  ? 'bg-zinc-200 md:bg-zinc-800 ring-1 ring-zinc-400 md:ring-white/20'
                                  : 'opacity-40 hover:opacity-100'
                              }`}
                            >
                              <Flag
                                className={`w-3.5 h-3.5 ${
                                  p === 5
                                    ? 'text-rose-500 fill-rose-500'
                                    : p === 3
                                      ? 'text-amber-500 fill-amber-500'
                                      : p === 1
                                        ? 'text-blue-500 fill-blue-500'
                                        : 'text-zinc-400'
                                }`}
                              />
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setActiveQuickAddQId(null)}
                            className="md:hidden p-1 text-zinc-400 hover:text-zinc-700 ml-1"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      {/* Inputs: Title and Commands / Notes */}
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={quickAddTitle}
                          onChange={(e) => setQuickAddTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSubmitQuickAddCard();
                            }
                            if (e.key === 'Escape') {
                              setActiveQuickAddQId(null);
                            }
                          }}
                          placeholder="想做什么？"
                          className="w-full text-base md:text-sm font-semibold bg-transparent text-zinc-900 md:text-white placeholder:text-zinc-400 md:placeholder:text-zinc-500 focus:outline-none"
                        />

                        <textarea
                          rows={2}
                          value={quickAddContent}
                          onChange={(e) => setQuickAddContent(e.target.value)}
                          placeholder="写点备注，或输入 / 使用命令"
                          className="w-full text-xs text-zinc-600 md:text-zinc-300 placeholder:text-zinc-400 md:placeholder:text-zinc-500 bg-transparent focus:outline-none resize-none leading-relaxed"
                        />
                      </div>

                      {/* Tags preview */}
                      {quickAddTags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {quickAddTags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 md:bg-zinc-800 text-[11px] text-zinc-700 md:text-zinc-300"
                            >
                              #{tag}
                              <button
                                type="button"
                                onClick={() => setQuickAddTags((prev) => prev.filter((t) => t !== tag))}
                                className="text-zinc-400 hover:text-zinc-700 md:hover:text-zinc-200"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bottom Bar: List Selector | Action Menu | Submit Buttons */}
                      <div className="flex items-center justify-between pt-1 border-t border-zinc-100 md:border-zinc-800 text-xs">
                        {/* List Selector Pill */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowQuickAddListPopover(!showQuickAddListPopover)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:py-1 rounded-lg bg-zinc-100 md:bg-zinc-800 text-zinc-700 md:text-zinc-300 hover:text-zinc-900 md:hover:text-white hover:bg-zinc-200 md:hover:bg-zinc-700 transition-colors"
                          >
                            {quickAddListId === 'inbox' ? (
                              <>
                                <Inbox className="w-3.5 h-3.5 text-zinc-400" />
                                <span>收集箱</span>
                              </>
                            ) : (
                              <>
                                <Folder className="w-3.5 h-3.5 text-zinc-400" />
                                <span>{lists.find((l) => l.id === quickAddListId)?.name || '收集箱'}</span>
                              </>
                            )}
                          </button>

                          {showQuickAddListPopover && (
                            <div className="absolute left-0 bottom-8 z-40 w-44 rounded-xl bg-white md:bg-zinc-800 border border-zinc-200 md:border-zinc-700 shadow-xl p-1 text-xs text-zinc-800 md:text-zinc-200">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickAddListId('inbox');
                                  setShowQuickAddListPopover(false);
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                              >
                                <Inbox className="w-3.5 h-3.5 text-zinc-400" />
                                <span>收集箱</span>
                              </button>
                              {lists.map((l) => (
                                <button
                                  key={l.id}
                                  type="button"
                                  onClick={() => {
                                    setQuickAddListId(l.id);
                                    setShowQuickAddListPopover(false);
                                  }}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                                >
                                  {l.emoji ? <span>{l.emoji}</span> : <Folder className="w-3.5 h-3.5 text-zinc-400" />}
                                  <span>{l.name}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Right Action Menu (...) & Submit Button */}
                        <div className="flex items-center gap-2">
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setShowQuickAddMoreMenu(!showQuickAddMoreMenu)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 md:hover:text-white hover:bg-zinc-100 md:hover:bg-zinc-800 transition-colors"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>

                            {/* Quick Add More Menu */}
                            {showQuickAddMoreMenu && (
                              <div className="absolute right-0 bottom-8 z-40 w-48 rounded-xl bg-white md:bg-zinc-800 border border-zinc-200 md:border-zinc-700 shadow-xl py-1 text-xs text-zinc-800 md:text-zinc-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowQuickAddTagPicker(true);
                                    setShowQuickAddMoreMenu(false);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                                >
                                  <Tag className="w-3.5 h-3.5 text-zinc-400" />
                                   <span>标签</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                     const name = prompt('附件名称 / 文件名：', 'document.pdf');
                                    if (name) {
                                      setQuickAddAttachments((prev) => [
                                        ...prev,
                                        {
                                          id: `att-${Date.now()}`,
                                          name,
                                          url: '#',
                                          size: '128 KB',
                                          type: 'doc',
                                          uploadedAt: new Date().toISOString(),
                                        },
                                      ]);
                                    }
                                    setShowQuickAddMoreMenu(false);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                                >
                                  <Paperclip className="w-3.5 h-3.5 text-zinc-400" />
                                   <span>上传附件</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowQuickAddTemplatePicker(true);
                                    setShowQuickAddMoreMenu(false);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                                >
                                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                                   <span>从模板添加</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickAddIsNote(!quickAddIsNote);
                                    setShowQuickAddMoreMenu(false);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-100 md:hover:bg-zinc-700 text-left"
                                >
                                  <FileText className="w-3.5 h-3.5 text-zinc-400" />
                                   <span>{quickAddIsNote ? '转为任务' : '转为笔记'}</span>
                                </button>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveQuickAddQId(null)}
                            className="px-2.5 py-1 text-xs text-zinc-500 md:text-zinc-400 hover:text-zinc-900 md:hover:text-white"
                          >
                            取消
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSubmitQuickAddCard()}
                            disabled={!quickAddTitle.trim()}
                            className="px-3.5 py-1.5 md:py-1 rounded-xl md:rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium text-xs shadow-sm transition-colors"
                          >
                            添加任务
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Quadrant Body & Quick-Add: Hidden when collapsed by mobile header */}
                {!isCollapsedByHeader && (
                  <>
                    <div className="p-2.5 sm:p-3 space-y-2 md:flex-1 md:overflow-y-auto">
                      {qActiveTasks.length === 0 && qCompletedTasks.length === 0 ? (
                        <div className="py-7 px-4 flex flex-col items-center justify-center text-center select-none text-zinc-400">
                          <div className="w-8 h-8 rounded-full bg-zinc-100/90 flex items-center justify-center mb-1.5 text-zinc-400">
                            <Check className="w-4 h-4" strokeWidth={2} />
                          </div>
                           <span className="text-xs font-medium text-zinc-500">这个象限暂无任务</span>
                        </div>
                      ) : (
                        <>
                          {groupedSections.map((group) => {
                            const isCollapsed = collapsedGroups[`${q.id}-${group.groupKey}`];
                            return (
                              <div key={group.groupKey} className="space-y-0.5">
                                {group.title && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCollapsedGroups((prev) => ({
                                        ...prev,
                                        [`${q.id}-${group.groupKey}`]: !prev[`${q.id}-${group.groupKey}`],
                                      }))
                                    }
                                    className="w-full flex items-center gap-1.5 px-2 py-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 select-none text-left"
                                  >
                                    {isCollapsed ? (
                                      <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                                    )}
                                    <span>{group.title}</span>
                                    <span className="font-mono-num text-[11px] text-zinc-400 font-normal ml-1">
                                      {group.tasks.length}
                                    </span>
                                  </button>
                                )}

                                {!isCollapsed && (
                                  <div className="space-y-0.5">
                                    {group.tasks.map((task) => renderQuadrantTaskRow(task, q.id))}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {!hideCompleted && qCompletedTasks.length > 0 && (
                            <div className="pt-2 border-t border-zinc-100 space-y-0.5">
                              <div className="px-2 py-1 text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center justify-between">
                                 <span>已完成</span>
                                <span className="font-mono-num">{qCompletedTasks.length}</span>
                              </div>
                              {qCompletedTasks.map((task) => renderQuadrantTaskRow(task, q.id))}
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Instant Inline Quick-Add Input (Bottom of Quadrant) */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = inlineQuickInputs[q.id].trim();
                        if (!text) return;
                        addTask({
                          title: text,
                          priority: q.defaultPriority,
                          dueDate: q.defaultDue,
                          startDate: q.defaultDue,
                          eisenhowerQuadrant: q.id,
                        });
                        setInlineQuickInputs((prev) => ({ ...prev, [q.id]: '' }));
                      }}
                      className="px-3 py-2 sm:py-1.5 border-t border-zinc-100 flex items-center gap-2 bg-zinc-50/60"
                    >
                      <Plus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <input
                        type="text"
                        value={inlineQuickInputs[q.id]}
                        onChange={(e) =>
                          setInlineQuickInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder={`添加到“${q.title}”…`}
                        className="flex-1 text-xs bg-transparent focus:outline-none text-zinc-800 placeholder:text-zinc-400 py-0.5"
                      />
                    </form>
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {/* Mobile Floating Action Button (FAB) to Add Task */}
      <button
        type="button"
        onClick={() => handleOpenQuickAddCard(mobileQuadrantFilter === 'all' ? 'q1' : mobileQuadrantFilter)}
        className="md:hidden fixed bottom-18 right-4 z-20 w-12 h-12 rounded-full bg-zinc-900 text-white shadow-xl flex items-center justify-center hover:bg-zinc-800 active:scale-95 transition-all"
        title="添加任务到矩阵"
        aria-label="快速添加任务"
      >
        <Plus className="w-6 h-6" strokeWidth={2.25} />
      </button>

      {/* Mobile Slide-Up Quadrant Mover Sheet */}
      {movingTask && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setMovingTask(null)}
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end p-0 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-3xl shadow-2xl border-t border-zinc-200 p-5 space-y-3 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] text-zinc-900 animate-in slide-in-from-bottom"
          >
            <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto -mt-1 mb-2" />
            <h3 className="text-sm font-bold text-zinc-900">移动任务到象限</h3>
            <p className="text-xs text-zinc-500 truncate">{movingTask.title}</p>
            <div className="space-y-2 pt-1">
              {quadrantConfigs.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    updateTask(movingTask.id, { eisenhowerQuadrant: q.id });
                    pushToast({
                      title: '任务已移动',
                      description: `已移到“${q.title}”`,
                      kind: 'success',
                    });
                    setMovingTask(null);
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 text-left transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-sm">{q.circleNumber}</span>
                    <div>
                      <div className="text-xs font-bold text-zinc-800">{q.title}</div>
                      <div className="text-[11px] text-zinc-500">{q.subtitle}</div>
                    </div>
                  </div>
                  {resolveTaskQuadrant(movingTask) === q.id && (
                    <Check className="w-4 h-4 text-blue-600" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating Task Detail Popover Card on Click */}
      {selectedTask && (
        <div
          onClick={() => setMatrixPopoverTaskId(null)}
          className="fixed inset-0 z-50 bg-zinc-950/20 backdrop-blur-[1px] flex items-center justify-center p-4 animate-backdrop"
        >
          <div
            role="dialog"
            aria-label="任务详情浮窗"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-2xl bg-white border border-zinc-200/90 shadow-2xl flex flex-col max-h-[82vh] overflow-hidden animate-popover"
          >
            {/* Popover Top Header Bar */}
            <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="切换任务完成状态"
                  onClick={() => toggleTaskStatus(selectedTask.id)}
                  className={`w-4 h-4 rounded-[4px] border-[1.5px] flex items-center justify-center ${
                    selectedTask.status === 'completed'
                      ? 'bg-zinc-400 border-zinc-400 text-white'
                      : selectedTask.priority === 5
                        ? 'border-rose-500'
                        : selectedTask.priority === 3
                          ? 'border-amber-500'
                          : selectedTask.priority === 1
                            ? 'border-blue-500'
                            : 'border-zinc-300'
                  }`}
                >
                  {selectedTask.status === 'completed' && (
                    <Check className="w-2.5 h-2.5 stroke-[2.75]" />
                  )}
                </button>

                <span className="h-3.5 w-[1px] bg-zinc-200" />

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 cursor-pointer hover:bg-blue-50 px-2 py-1 rounded-md">
                  <Calendar className="w-3.5 h-3.5 strokeWidth={1.75}" />
                  <input
                    type="date"
                    value={selectedTask.dueDate || todayStr}
                    onChange={(e) =>
                      updateTask(selectedTask.id, { dueDate: e.target.value })
                    }
                    className="bg-transparent text-xs font-medium text-blue-600 focus:outline-none cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center gap-0.5">
                {([5, 3, 1, 0] as Priority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updateTask(selectedTask.id, { priority: p })}
                    title={`优先级 ${p}`}
                    className={`p-1 rounded-md ${
                      selectedTask.priority === p
                        ? 'bg-zinc-100'
                        : 'opacity-40 hover:opacity-100'
                    }`}
                  >
                    <Flag
                      strokeWidth={1.75}
                      className={`w-3.5 h-3.5 ${
                        p === 5
                          ? 'text-rose-500 fill-rose-500'
                          : p === 3
                            ? 'text-amber-500 fill-amber-500'
                            : p === 1
                              ? 'text-blue-500 fill-blue-500'
                              : 'text-zinc-400'
                      }`}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setMatrixPopoverTaskId(null)}
                  aria-label="关闭任务浮窗"
                  className="p-1 rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 ml-1"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Popover Body: Editable Title, Markdown Notes, Smart Card & Subtasks */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              <input
                type="text"
                value={selectedTask.title}
                onChange={(e) => updateTask(selectedTask.id, { title: e.target.value })}
                className={`w-full text-base font-bold focus:outline-none ${
                  selectedTask.status === 'completed' ? 'text-zinc-400' : 'text-zinc-900'
                }`}
              />

              <textarea
                rows={3}
                value={selectedTask.content}
                onChange={(e) => updateTask(selectedTask.id, { content: e.target.value })}
                placeholder="点击此处添加内容，支持 Markdown…"
                className="w-full text-xs text-zinc-600 leading-relaxed bg-transparent focus:outline-none resize-none"
              />

              {/* Subtasks inside Popover */}
              <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                    清单与步骤
                  </span>
                  <span className="font-mono-num text-[10px] text-blue-500">
                    {selectedTask.subtasks.filter((s) => s.completed).length}/
                    {selectedTask.subtasks.length}
                  </span>
                </div>

                <div className="space-y-1">
                  {selectedTask.subtasks
                    .filter((s) => !s.completed)
                    .map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-blue-100/80 text-xs"
                      >
                        <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sub.completed}
                            onChange={() => toggleSubtask(selectedTask.id, sub.id)}
                            className="rounded text-blue-600"
                          />
                          <span className="text-zinc-800 truncate">{sub.title}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => deleteSubtask(selectedTask.id, sub.id)}
                          className="text-zinc-300 hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}

                  {selectedTask.subtasks.some((s) => s.completed) && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowPopoverSubtaskCompleted((v) => !v)}
                        className="flex items-center gap-1 text-[10px] font-semibold text-blue-600/80 mb-1"
                      >
                        {showPopoverSubtaskCompleted ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        已完成（{selectedTask.subtasks.filter((s) => s.completed).length}）
                      </button>
                      {showPopoverSubtaskCompleted &&
                        selectedTask.subtasks
                          .filter((s) => s.completed)
                          .map((sub) => (
                            <div
                              key={sub.id}
                              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-white/70 text-xs mb-1"
                            >
                              <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={sub.completed}
                                  onChange={() => toggleSubtask(selectedTask.id, sub.id)}
                                  className="rounded text-zinc-400"
                                />
                                <span className="text-zinc-400 line-through truncate">{sub.title}</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => deleteSubtask(selectedTask.id, sub.id)}
                                className="text-zinc-300 hover:text-rose-500"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newSubtaskTitle.trim()) {
                        addSubtask(selectedTask.id, newSubtaskTitle);
                        setNewSubtaskTitle('');
                      }
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      placeholder="+ 添加清单步骤…"
                      className="flex-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200/70 text-xs focus:outline-none"
                    />
                  </form>
                </div>
              </div>

              {/* Comments */}
              {showCommentBox && (
                <div className="space-y-2 pt-2 border-t border-zinc-100">
                  {selectedTask.comments.map((c) => (
                    <div key={c.id} className="text-xs bg-zinc-50 p-2 rounded-lg">
                      <span className="font-semibold text-zinc-800">{c.author}: </span>
                      <span className="text-zinc-600">{c.text}</span>
                    </div>
                  ))}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (newCommentText.trim()) {
                        addTaskComment(selectedTask.id, newCommentText);
                        setNewCommentText('');
                      }
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="写下评论…"
                      className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-zinc-200"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white text-xs font-medium"
                    >
                      发送
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Popover Bottom Bar */}
            <div className="relative px-4 py-2.5 border-t border-zinc-100 bg-zinc-50/50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="任务清单"
                  value={selectedTask.listId}
                  onChange={(e) =>
                    updateTask(selectedTask.id, { listId: e.target.value })
                  }
                  className="text-xs font-medium text-zinc-600 bg-white px-2.5 py-1 rounded-lg border border-zinc-200/80 focus:outline-none cursor-pointer"
                >
                  <option value="inbox">📥 收集箱</option>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.emoji ? `${l.emoji} ` : ''}
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 text-zinc-400">
                <button
                  type="button"
                  onClick={() =>
                    updateTask(selectedTask.id, {
                      content: selectedTask.content
                        ? `${selectedTask.content}\n- `
                        : '- ',
                    })
                  }
                  title="插入 Markdown 列表项"
                  className="p-1.5 rounded-lg hover:bg-zinc-200/60 hover:text-zinc-700"
                >
                  <Type className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCommentBox((v) => !v)}
                  title="评论"
                  className="p-1.5 rounded-lg hover:bg-zinc-200/60 hover:text-zinc-700"
                >
                  <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowPopoverMoreMenu((v) => !v)}
                  title="更多任务操作"
                  className="p-1.5 rounded-lg hover:bg-zinc-200/60 hover:text-zinc-700"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>

              {showPopoverMoreMenu && (
                <div className="absolute right-4 bottom-11 z-30 w-40 rounded-xl bg-zinc-900 text-zinc-100 shadow-xl border border-zinc-800 py-1.5 text-xs animate-popover">
                  <button
                    type="button"
                    onClick={() => {
                      updateTask(selectedTask.id, { isPinned: !selectedTask.isPinned });
                      setShowPopoverMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-zinc-800 text-left"
                  >
                    <Pin className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{selectedTask.isPinned ? '取消置顶' : '置顶'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      duplicateTask(selectedTask.id);
                      setShowPopoverMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-zinc-800 text-left"
                  >
                    <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    <span>创建副本</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteTask(selectedTask.id);
                      setMatrixPopoverTaskId(null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-500/20 text-rose-400 text-left"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    <span>删除</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User Guide Modal */}
      {isUserGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsUserGuideOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 pb-20 sm:pb-5 overflow-y-auto animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden my-auto text-zinc-900"
          >
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
                    <Grid2X2 className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-zinc-900">
                      艾森豪威尔矩阵使用指南
                    </h3>
                    <p className="text-xs text-zinc-500">
                      值得信赖的时间管理框架
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUserGuideOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Quote */}
              <blockquote className="p-3 bg-zinc-50 border-l-2 border-blue-600 rounded-r-lg text-xs text-zinc-600 italic">
                &ldquo;重要的事很少紧急，紧急的事很少重要。&rdquo;
                <span className="block text-[11px] font-semibold text-zinc-800 not-italic mt-0.5">
                  — 德怀特·D·艾森豪威尔（美国第 34 任总统）
                </span>
              </blockquote>

              {/* The 4 Quadrants Visual */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                    <span>❶</span> 重要且紧急（立即做）
                  </div>
                  <p className="text-[11.5px] text-zinc-600 leading-snug">
                    危机、紧迫的截止事项、系统故障和紧急情况。这些事应最先立即处理。
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
                    <span>❷</span> 重要不紧急（计划做）
                  </div>
                  <p className="text-[11.5px] text-zinc-600 leading-snug">
                    战略规划、深度工作、健康、人际关系和学习。这个象限决定了 80% 的长期成功。
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/50 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                    <span>❸</span> 紧急不重要（授权做）
                  </div>
                  <p className="text-[11.5px] text-zinc-600 leading-snug">
                    打扰、临时请求、日常行政事务和琐碎的事。尽可能自动化、集中处理或授权他人。
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <span>❹</span> 不重要不紧急（尽量不做）
                  </div>
                  <p className="text-[11.5px] text-zinc-600 leading-snug">
                    浪费时间的事、无目的刷手机、琐碎杂务和无效习惯。果断取舍，保护你的专注力。
                  </p>
                </div>
              </div>

              {/* Practical Tips */}
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-600 space-y-1.5">
                <div className="font-semibold text-zinc-800">高效小贴士：</div>
                <ul className="list-disc pl-4 space-y-0.5 text-[11.5px]">
                  <li>在手机上，可使用<strong>象限导航</strong>聚焦单个象限或查看全部。</li>
                  <li>点击任务上的 <strong>Q1–Q4 标记</strong>，即可立即移到其他象限。</li>
                  <li>点击象限标题栏中的 <strong>+</strong> 或底部悬浮按钮，打开快速添加面板。</li>
                </ul>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsUserGuideOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold"
                >
                  知道了
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manage View Modal */}
      {isManageViewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsManageViewOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 pb-20 sm:pb-5 overflow-y-auto animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden my-auto text-zinc-900"
          >
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-zinc-700" />
                  管理矩阵视图
                </h3>
                <button
                  type="button"
                  onClick={() => setIsManageViewOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    已完成任务显示
                  </label>
                  <button
                    type="button"
                    onClick={() => setHideCompleted(!hideCompleted)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50"
                  >
                    <span>隐藏已完成任务</span>
                    <input
                      type="checkbox"
                      checked={hideCompleted}
                      onChange={() => {}}
                      className="rounded text-blue-600 pointer-events-none"
                    />
                  </button>
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    象限名称与自定义
                  </label>
                  <div className="space-y-2">
                    {quadrantConfigs.map((q) => (
                      <div key={q.id} className="flex items-center gap-2">
                        <span className="font-bold text-xs w-5 text-center">{q.circleNumber}</span>
                        <input
                          type="text"
                          value={q.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuadrantConfigs((prev) =>
                              prev.map((item) => (item.id === q.id ? { ...item, title: val } : item))
                            );
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => {
                      setQuadrantConfigs(DEFAULT_QUADRANTS);
                      setHideCompleted(false);
                      pushToast({ title: '已恢复艾森豪威尔矩阵默认设置', kind: 'info' });
                    }}
                    className="text-xs text-rose-600 hover:text-rose-700 font-medium flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    恢复默认设置
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsManageViewOpen(false)}
                    className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-semibold text-xs hover:bg-zinc-800"
                  >
                    保存修改
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Quadrant Modal */}
      {editingQuadrant && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingQuadrant(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden my-auto text-zinc-900"
          >
            <div className="p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                <h3 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-zinc-700" />
                  编辑象限 {editingQuadrant.roman}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingQuadrant(null)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    象限标题
                  </label>
                  <input
                    type="text"
                    value={editingQuadrant.title}
                    onChange={(e) =>
                      setEditingQuadrant({ ...editingQuadrant, title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    描述 / 规则
                  </label>
                  <textarea
                    rows={2}
                    value={editingQuadrant.subtitle}
                    onChange={(e) =>
                      setEditingQuadrant({ ...editingQuadrant, subtitle: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-xs leading-relaxed resize-none"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingQuadrant(null)}
                    className="px-3 py-2 text-xs text-zinc-500 hover:text-zinc-800"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuadrantConfigs((prev) =>
                        prev.map((q) => (q.id === editingQuadrant.id ? editingQuadrant : q))
                      );
                      setEditingQuadrant(null);
                      pushToast({ title: '象限已更新', kind: 'success' });
                    }}
                    className="px-4 py-2 rounded-xl bg-zinc-900 text-white font-semibold text-xs hover:bg-zinc-800"
                  >
                    保存
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Tag Selector Picker Modal */}
      {showQuickAddTagPicker && (
        <div
          onClick={() => setShowQuickAddTagPicker(false)}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 bg-white rounded-xl shadow-2xl border border-zinc-200 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-zinc-500" />
                选择标签
              </span>
              <button
                type="button"
                onClick={() => setShowQuickAddTagPicker(false)}
                className="text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              {appTags.map((t) => {
                const isSelected = quickAddTags.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setQuickAddTags((prev) => prev.filter((tag) => tag !== t.name));
                      } else {
                        setQuickAddTags((prev) => [...prev, t.name]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    #{t.name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowQuickAddTagPicker(false)}
              className="w-full py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold"
            >
              完成
            </button>
          </div>
        </div>
      )}

      {/* Quick Add Template Selector Modal */}
      {showQuickAddTemplatePicker && (
        <div
          onClick={() => setShowQuickAddTemplatePicker(false)}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 bg-white rounded-xl shadow-2xl border border-zinc-200 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
                <Copy className="w-3.5 h-3.5 text-zinc-500" />
                使用模板
              </span>
              <button
                type="button"
                onClick={() => setShowQuickAddTemplatePicker(false)}
                className="text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setQuickAddTitle(tpl.title);
                    setQuickAddContent(tpl.content || '');
                    if (tpl.priority) setQuickAddPriority(tpl.priority);
                    setShowQuickAddTemplatePicker(false);
                    pushToast({ title: '已加载模板', description: tpl.title, kind: 'info' });
                  }}
                  className="w-full flex flex-col p-2 rounded-lg bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 text-left transition-colors"
                >
                  <span className="text-xs font-semibold text-zinc-900">{tpl.title}</span>
                  {tpl.content && (
                    <span className="text-[11px] text-zinc-500 truncate">{tpl.content}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
