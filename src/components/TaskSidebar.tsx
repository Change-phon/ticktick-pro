import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { format, addDays, isBefore, parseISO, startOfToday } from 'date-fns';
import {
  AlertCircle,
  Archive,
  Ban,
  Calendar,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns3,
  Copy,
  Crown,
  Eraser,
  FileText,
  Filter,
  FolderPlus,
  GanttChart,
  Hash,
  Inbox,
  Layers,
  LayoutGrid,
  List as ListIcon,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Share2,
  Smile,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { ActiveSidebarSelection, useApp } from '../context/AppContext';
import { Priority, SmartListId, TaskList, ViewMode } from '../types';
import { isTaskDueOnDate, isTaskDueInDateRange } from '../utils/recurringTasks';

const LIST_EMOJIS = ['👋', '📋', '🚀', '💼', '🎯', '📚', '💡', '🏠', '🔥', '✨', '🎨', '⚡'];

const LIST_COLOR_PRESETS = [
  '#f87171',
  '#fb923c',
  '#facc15',
  '#a3e635',
  '#34d399',
  '#38bdf8',
  '#818cf8',
];

export const TaskSidebar: React.FC = () => {
  const {
    sidebarSelection,
    setSidebarSelection,
    tasks,
    lists,
    folders,
    tags,
    customFilters,
    addList,
    updateList,
    duplicateList,
    deleteList,
    addFolder,
    updateFolder,
    deleteFolder,
    toggleFolderCollapse,
    addTag,
    updateTag,
    deleteTag,
    addCustomFilter,
    deleteCustomFilter,
    clearAllWorkspaceData,
    isSidebarCollapsed,
    setIsSidebarCollapsed,
  } = useApp();

  // Active three-dots context menu state
  const [openMenu, setOpenMenu] = useState<{
    kind: 'list' | 'folder' | 'tag' | 'filter';
    id: string;
  } | null>(null);

  // Create / Edit List Modal State (Rich 2-Column TickTick Modal)
  const [showListModal, setShowListModal] = useState(false);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [listName, setListName] = useState('');
  const [listEmoji, setListEmoji] = useState<string>('👋');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [listColor, setListColor] = useState<string>('#38bdf8');
  const [listFolderId, setListFolderId] = useState<string>('');
  const [listViewMode, setListViewMode] = useState<ViewMode>('list');
  const [listType, setListType] = useState<'task' | 'note'>('task');
  const [showInSmartList, setShowInSmartList] = useState<'all' | 'hidden'>('all');
  const [showArchivedLists, setShowArchivedLists] = useState(false);

  // Create / Edit Folder State
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Create / Edit Tag State
  const [showNewTagInput, setShowNewTagInput] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState('');
  const [editingTagColor, setEditingTagColor] = useState('#3b66f5');

  // Create Smart Filter Modal State
  const [showNewFilterModal, setShowNewFilterModal] = useState(false);
  const [filterName, setFilterName] = useState('');
  const [filterPriority, setFilterPriority] = useState<Priority | 'all'>('all');
  const [filterDateRange, setFilterDateRange] = useState<
    'any' | 'today' | 'overdue' | 'next7days'
  >('any');
  const [filterListId, setFilterListId] = useState<string>('all');
  const [filterSelectedTags, setFilterSelectedTags] = useState<string[]>([]);

  // Blank Workspace Confirmation State
  const [confirmBlankReset, setConfirmBlankReset] = useState(false);

  // Filters and Tags Accordion & Layout States
  const [isFiltersCollapsed, setIsFiltersCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ticktick_filters_collapsed_v2') !== 'false';
    } catch {
      return false;
    }
  });

  const [isTagsCollapsed, setIsTagsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ticktick_tags_collapsed_v2') !== 'false';
    } catch {
      return false;
    }
  });

  const [tagLayout, setTagLayout] = useState<'vertical' | 'horizontal'>(() => {
    try {
      return (
        (localStorage.getItem('ticktick_tag_layout') as 'vertical' | 'horizontal') || 'horizontal'
      );
    } catch {
      return 'horizontal';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ticktick_filters_collapsed_v2', String(isFiltersCollapsed));
    } catch {}
  }, [isFiltersCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem('ticktick_tags_collapsed_v2', String(isTagsCollapsed));
    } catch {}
  }, [isTagsCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem('ticktick_tag_layout', tagLayout);
    } catch {}
  }, [tagLayout]);

  // Close context menu when clicking outside
  useEffect(() => {
    if (!openMenu) return;
    const handleGlobalClick = () => setOpenMenu(null);
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, [openMenu]);

  if (isSidebarCollapsed) return null;

  const handleSelectAndCloseOnMobile = (sel: ActiveSidebarSelection) => {
    setSidebarSelection(sel);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarCollapsed(true);
    }
  };

  const openCreateListModal = () => {
    setEditingListId(null);
    setListName('');
    setListEmoji('👋');
    setListColor('#38bdf8');
    setListFolderId('');
    setListViewMode('list');
    setListType('task');
    setShowInSmartList('all');
    setShowEmojiPicker(false);
    setShowListModal(true);
  };

  const openEditListModal = (list: TaskList, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenMenu(null);
    setEditingListId(list.id);
    setListName(list.name);
    setListEmoji(list.emoji || '👋');
    setListColor(list.color || '');
    setListFolderId(list.folderId || '');
    setListViewMode(list.viewMode);
    setListType(list.listType || 'task');
    setShowInSmartList(list.showInSmartList || 'all');
    setShowEmojiPicker(false);
    setShowListModal(true);
  };

  const handleSaveList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    const effectiveColor = listColor || '#94a3b8';
    if (editingListId) {
      updateList(editingListId, {
        name: listName.trim(),
        emoji: listEmoji,
        color: effectiveColor,
        folderId: listFolderId || undefined,
        viewMode: listViewMode,
        listType,
        showInSmartList,
      });
    } else {
      const created = addList(
        listName,
        effectiveColor,
        listFolderId || undefined,
        listViewMode,
        {
          emoji: listEmoji,
          listType,
          showInSmartList,
        }
      );
      handleSelectAndCloseOnMobile({ kind: 'list', id: created.id });
    }
    setListName('');
    setEditingListId(null);
    setShowListModal(false);
  };

  const handleCreateFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!filterName.trim()) return;
    addCustomFilter({
      name: filterName.trim(),
      color: '#3b66f5',
      criteria: {
        priorities: filterPriority === 'all' ? [] : [filterPriority],
        tags: filterSelectedTags,
        listIds: filterListId === 'all' ? [] : [filterListId],
        dateRange: filterDateRange,
        status: 'todo',
      },
    });
    setFilterName('');
    setFilterPriority('all');
    setFilterDateRange('any');
    setFilterListId('all');
    setFilterSelectedTags([]);
    setShowNewFilterModal(false);
  };

  const today = startOfToday();
  const todayStr = format(today, 'yyyy-MM-dd');
  const tomorrowStr = format(addDays(today, 1), 'yyyy-MM-dd');
  const next7Str = format(addDays(today, 7), 'yyyy-MM-dd');

  const activeTasks = tasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'trash' && t.status !== 'wont_do'
  );

  const counts = {
    all: activeTasks.length,
    today: activeTasks.filter(
      (t) => t.dueDate && (isTaskDueOnDate(t, todayStr) || isBefore(parseISO(t.dueDate), today))
    ).length,
    overdue: activeTasks.filter((t) => Boolean(t.dueDate && isBefore(parseISO(t.dueDate), today)))
      .length,
    tomorrow: activeTasks.filter((t) => t.dueDate && isTaskDueOnDate(t, tomorrowStr)).length,
    next7days: activeTasks.filter((t) => isTaskDueInDateRange(t, todayStr, next7Str)).length,
    inbox: activeTasks.filter((t) => t.listId === 'inbox').length,
    assigned: activeTasks.filter((t) => Boolean(t.assignee)).length,
  };

  const smartItems: { id: SmartListId; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      id: 'all',
      label: '所有任务',
      icon: <Layers className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.all,
    },
    {
      id: 'today',
      label: '今天',
      icon: <Calendar className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.today,
    },
    {
      id: 'overdue',
      label: '已逾期',
      icon: <AlertCircle className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.overdue,
    },
    {
      id: 'tomorrow',
      label: '明天',
      icon: <CalendarClock className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.tomorrow,
    },
    {
      id: 'next7days',
      label: '未来 7 天',
      icon: <CalendarDays className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.next7days,
    },
    {
      id: 'inbox',
      label: '收集箱',
      icon: <Inbox className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.inbox,
    },
    {
      id: 'assigned',
      label: '指派给我',
      icon: <UserCheck className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
      count: counts.assigned,
    },
    {
      id: 'summary',
      label: '智能总结',
      icon: <FileText className="w-4 h-4 text-zinc-500" strokeWidth={1.75} />,
    },
  ];

  const visibleLists = lists.filter((l) => !l.isArchived);
  const archivedLists = lists.filter((l) => l.isArchived);
  const ungroupedLists = visibleLists
    .filter((l) => !l.folderId)
    .sort((a, b) => (a.isPinned === b.isPinned ? 0 : a.isPinned ? -1 : 1));

  const renderListRow = (list: TaskList) => {
    const isSelected = sidebarSelection.kind === 'list' && sidebarSelection.id === list.id;
    const listCount = activeTasks.filter((t) => t.listId === list.id).length;
    const isMenuOpen = openMenu?.kind === 'list' && openMenu.id === list.id;

    return (
      <div
        key={list.id}
        onClick={() => handleSelectAndCloseOnMobile({ kind: 'list', id: list.id })}
        className={`relative group flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm cursor-pointer ${
          isSelected
            ? 'bg-blue-500/10 text-zinc-900 font-semibold'
            : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
        }`}
      >
        <span className="flex items-center gap-2 truncate min-w-0">
          {list.emoji ? (
            <span className="text-xs leading-none shrink-0">{list.emoji}</span>
          ) : (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: list.color }}
            />
          )}
          <span className="truncate">{list.name}</span>
          {list.isPinned && (
            <Pin className="w-2.5 h-2.5 text-blue-600 fill-blue-600 shrink-0" strokeWidth={1.75} />
          )}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(isMenuOpen ? null : { kind: 'list', id: list.id });
            }}
            title={`“${list.name}”的更多操作`}
            aria-label={`清单选项：${list.name}`}
            className={`p-1 rounded hover:bg-zinc-200/80 text-zinc-400 hover:text-zinc-800 transition-opacity ${
              isMenuOpen ? 'opacity-100 bg-zinc-200/80 text-zinc-800' : 'md:opacity-0 md:group-hover:opacity-100'
            }`}
          >
            <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>

          {listCount > 0 && (
            <span className="text-[11px] font-mono-num text-zinc-400 pl-0.5">{listCount}</span>
          )}
        </div>

        {/* Floating Three-Dots Context Menu (TickTick Popover) */}
        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-8 z-50 w-44 rounded-xl bg-zinc-900 text-zinc-100 shadow-2xl border border-zinc-800 py-1.5 text-xs animate-popover"
          >
            <button
              type="button"
              aria-label={`编辑清单：${list.name}`}
              onClick={(e) => openEditListModal(list, e)}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
            >
              <Pencil className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              <span>编辑</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateList(list.id, { isPinned: !list.isPinned });
                setOpenMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
            >
              <Pin className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              <span>{list.isPinned ? '取消置顶' : '置顶'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                duplicateList(list.id);
                setOpenMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
            >
              <Copy className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              <span>创建副本</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateList(list.id, { isShared: !list.isShared });
                setOpenMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
            >
              <Share2 className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              <span>{list.isShared ? '停止共享' : '共享'}</span>
            </button>
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              onClick={() => {
                updateList(list.id, { isArchived: true });
                setOpenMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
            >
              <Archive className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              <span>归档</span>
            </button>
            <button
              type="button"
              aria-label={`删除清单：${list.name}`}
              onClick={() => {
                deleteList(list.id);
                setOpenMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-rose-500/20 text-rose-400 text-left"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
              <span>删除</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Mobile Slide-Over Backdrop (<768px) */}
      <div
        onClick={() => setIsSidebarCollapsed(true)}
        className="md:hidden fixed inset-0 z-30 bg-zinc-950/40 backdrop-blur-[2px] animate-backdrop"
      />

      <aside
        aria-label="清单、标签与筛选"
        className="fixed inset-y-0 left-0 z-40 w-[280px] max-w-[85vw] pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-0 md:static md:z-auto md:w-64 shrink-0 bg-zinc-50 border-r border-zinc-200/80 flex flex-col h-full select-none overflow-y-auto shadow-2xl md:shadow-none animate-drawer-left md:[animation:none]"
      >
        {/* Mobile Drawer Header */}
        <div className="md:hidden flex items-center justify-between px-3.5 pt-3 pb-2 border-b border-zinc-200/70">
          <span className="text-xs font-semibold text-zinc-900 tracking-tight">
            清单、筛选与标签
          </span>
          <button
            onClick={() => setIsSidebarCollapsed(true)}
            aria-label="关闭侧边栏"
            className="p-1 rounded-md text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Smart Lists Section */}
        <div className="p-3 space-y-0.5">
          {smartItems.map((item) => {
            const isSelected = sidebarSelection.kind === 'smart' && sidebarSelection.id === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectAndCloseOnMobile({ kind: 'smart', id: item.id })}
                className={`w-full flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm font-medium ${
                  isSelected
                    ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                    : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span
                    className={`text-xs font-mono-num ${
                      isSelected ? 'text-zinc-900 font-semibold' : 'text-zinc-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="border-t border-zinc-200/70 mx-4 my-1.5" />

        {/* Folders & Custom Lists Section */}
        <div className="px-2.5 py-2">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-xs font-semibold text-zinc-500">
              清单（{visibleLists.length}/299）
            </span>
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => setShowNewFolderInput((v) => !v)}
                title="新建文件夹"
                aria-label="新建文件夹"
                className="p-1 rounded-md hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700"
              >
                <FolderPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
              <button
                onClick={openCreateListModal}
                title="新建清单"
                aria-label="新建清单"
                className="p-1 rounded-md hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {showNewFolderInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newFolderName.trim()) {
                  addFolder(newFolderName);
                  setNewFolderName('');
                  setShowNewFolderInput(false);
                }
              }}
              className="mb-2 px-1 animate-popover"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="输入文件夹名称并回车…"
                autoFocus
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-zinc-900"
              />
            </form>
          )}

          {/* Folders */}
          <div className="space-y-1">
            {folders.map((folder) => {
              const folderLists = visibleLists.filter((l) => l.folderId === folder.id);
              const isEditingThisFolder = editingFolderId === folder.id;
              const isFolderMenuOpen = openMenu?.kind === 'folder' && openMenu.id === folder.id;

              return (
                <div key={folder.id} className="space-y-0.5">
                  {isEditingThisFolder ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editingFolderName.trim()) {
                          updateFolder(folder.id, editingFolderName);
                        }
                        setEditingFolderId(null);
                      }}
                      className="flex items-center gap-1 px-1.5 py-1 bg-white rounded-lg border border-zinc-300"
                    >
                      <input
                        type="text"
                        value={editingFolderName}
                        onChange={(e) => setEditingFolderName(e.target.value)}
                        autoFocus
                        className="flex-1 min-w-0 text-xs text-zinc-900 focus:outline-none"
                      />
                      <button
                        type="submit"
                        title="保存文件夹名称"
                        className="p-1 rounded bg-zinc-900 text-white"
                      >
                        <Check className="w-3 h-3" strokeWidth={2} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFolderId(null)}
                        title="取消"
                        className="p-1 rounded text-zinc-400 hover:bg-zinc-100"
                      >
                        <X className="w-3 h-3" strokeWidth={2} />
                      </button>
                    </form>
                  ) : (
                    <div
                      onClick={() => toggleFolderCollapse(folder.id)}
                      className="relative group flex items-center justify-between px-2 py-1.5 md:py-1 rounded-md text-xs font-semibold text-zinc-600 hover:bg-zinc-200/50 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 truncate min-w-0">
                        {folder.isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
                        )}
                        <span className="truncate">{folder.name}</span>
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenu(
                              isFolderMenuOpen ? null : { kind: 'folder', id: folder.id }
                            );
                          }}
                          title={`“${folder.name}”的文件夹操作`}
                          aria-label={`文件夹选项：${folder.name}`}
                          className={`p-1 rounded hover:bg-zinc-200/80 text-zinc-400 hover:text-zinc-800 transition-opacity ${
                            isFolderMenuOpen
                              ? 'opacity-100 bg-zinc-200/80 text-zinc-800'
                              : 'md:opacity-0 md:group-hover:opacity-100'
                          }`}
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        <span className="text-[10px] font-mono-num text-zinc-400">
                          {folderLists.length}
                        </span>
                      </div>

                      {isFolderMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-2 top-7 z-50 w-40 rounded-xl bg-zinc-900 text-zinc-100 shadow-2xl border border-zinc-800 py-1.5 text-xs font-normal animate-popover"
                        >
                          <button
                            type="button"
                            aria-label={`重命名文件夹：${folder.name}`}
                            onClick={() => {
                              setEditingFolderId(folder.id);
                              setEditingFolderName(folder.name);
                              setOpenMenu(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
                          >
                            <Pencil className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                            <span>编辑</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`删除文件夹：${folder.name}`}
                            onClick={() => {
                              deleteFolder(folder.id);
                              setOpenMenu(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-rose-500/20 text-rose-400 text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                            <span>删除</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {!folder.isCollapsed && (
                    <div className="pl-3 space-y-0.5">
                      {folderLists.map(renderListRow)}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Ungrouped Lists */}
            {ungroupedLists.map(renderListRow)}

            {/* Archived Lists Collapsible */}
            {archivedLists.length > 0 && (
              <div className="pt-2 border-t border-zinc-200/60 mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => setShowArchivedLists((v) => !v)}
                  className="flex items-center justify-between w-full px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-zinc-600 rounded transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {showArchivedLists ? (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                    )}
                    <span>已归档清单（{archivedLists.length}）</span>
                  </span>
                </button>
                {showArchivedLists && (
                  <div className="space-y-0.5 pl-3">
                    {archivedLists.map((list) => (
                      <div
                        key={list.id}
                        className="flex items-center justify-between px-2 py-1.5 rounded-lg text-xs text-zinc-500 hover:bg-zinc-200/50 group"
                      >
                        <span className="flex items-center gap-2 truncate min-w-0">
                          {list.emoji ? (
                            <span className="text-xs shrink-0">{list.emoji}</span>
                          ) : (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: list.color }}
                            />
                          )}
                          <span className="truncate line-through text-zinc-400">{list.name}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => updateList(list.id, { isArchived: false })}
                          className="text-[10px] font-medium text-blue-600 hover:text-blue-700 px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200/50 shrink-0"
                        >
                          取消归档
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-zinc-200/70 mx-4 my-1.5" />

        {/* Smart Custom Filters */}
        <div className="px-3 py-2.5">
          <div className="flex items-center justify-between px-2 mb-1">
            <button
              type="button"
              onClick={() => setIsFiltersCollapsed((v) => !v)}
              aria-label="展开或收起筛选"
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-700 transition-colors cursor-pointer"
            >
              {isFiltersCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
              )}
              <span>筛选（{customFilters.length}）</span>
            </button>
            <button
              onClick={() => {
                setIsFiltersCollapsed(false);
                setShowNewFilterModal(true);
              }}
              title="创建智能筛选"
              aria-label="创建智能筛选"
              className="p-1 rounded-md hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
          {!isFiltersCollapsed && (
            <div className="space-y-0.5 animate-accordion-down">
              {customFilters.length === 0 ? (
                <div className="px-2 py-1 text-[11px] text-zinc-400 italic">还没有自定义筛选</div>
              ) : (
                customFilters.map((flt) => {
                  const isSelected =
                    sidebarSelection.kind === 'filter' && sidebarSelection.id === flt.id;
                  return (
                    <div
                      key={flt.id}
                      className={`group flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm cursor-pointer ${
                        isSelected
                          ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                          : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
                      }`}
                      onClick={() => handleSelectAndCloseOnMobile({ kind: 'filter', id: flt.id })}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Filter
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: flt.color }}
                          strokeWidth={1.75}
                        />
                        <span className="truncate">{flt.name}</span>
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteCustomFilter(flt.id);
                        }}
                        title="删除筛选"
                        className="md:opacity-0 md:group-hover:opacity-100 text-zinc-400 hover:text-rose-500 p-0.5"
                      >
                        <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200/70 mx-4 my-1.5" />

        {/* Tags Section (with Accordion, Vertical & Horizontal Wrap Layouts, Three-Dots Menu) */}
        <div className="px-3 py-2.5">
          <div className="flex items-center justify-between px-2 mb-1.5">
            <button
              type="button"
              onClick={() => setIsTagsCollapsed((v) => !v)}
              aria-label="展开或收起标签"
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-700 transition-colors cursor-pointer"
            >
              {isTagsCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.75} />
              )}
              <span>标签（{tags.length}）</span>
            </button>

            <div className="flex items-center gap-1">
              {/* Layout Mode Segmented Control: Vertical List vs Horizontal Pills */}
              <div className="flex items-center bg-zinc-200/60 p-0.5 rounded-md">
                <button
                  type="button"
                  onClick={() => setTagLayout('vertical')}
                  title="纵向列表布局"
                  aria-label="纵向标签布局"
                  className={`p-1 rounded text-xs transition-colors ${
                    tagLayout === 'vertical'
                      ? 'bg-white text-zinc-900 shadow-2xs font-semibold'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                >
                  <ListIcon className="w-3 h-3" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setTagLayout('horizontal')}
                  title="横向胶囊布局"
                  aria-label="横向标签布局"
                  className={`p-1 rounded text-xs transition-colors ${
                    tagLayout === 'horizontal'
                      ? 'bg-white text-zinc-900 shadow-2xs font-semibold'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" strokeWidth={1.75} />
                </button>
              </div>

              <button
                onClick={() => {
                  setIsTagsCollapsed(false);
                  setShowNewTagInput((v) => !v);
                }}
                title="新建标签"
                aria-label="新建标签"
                className="p-1 rounded-md hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {!isTagsCollapsed && (
            <div className="animate-accordion-down">
              {showNewTagInput && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newTagName.trim()) {
                      addTag(newTagName, '#3b66f5');
                      setNewTagName('');
                      setShowNewTagInput(false);
                    }
                  }}
                  className="mb-2 px-1 animate-popover"
                >
                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="输入 #标签名并回车…"
                    autoFocus
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-zinc-900"
                  />
                </form>
              )}

              {/* Inline Tag Edit Form */}
              {editingTagId && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editingTagName.trim()) {
                      updateTag(editingTagId, editingTagName, editingTagColor);
                    }
                    setEditingTagId(null);
                  }}
                  className="mb-2 p-2 rounded-lg bg-white border border-zinc-300 space-y-2 animate-popover"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    编辑标签
                  </div>
                  <input
                    type="text"
                    value={editingTagName}
                    onChange={(e) => setEditingTagName(e.target.value)}
                    autoFocus
                    className="w-full px-2 py-1 text-xs rounded border border-zinc-200 focus:outline-none focus:border-zinc-900"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {['#2563eb', '#059669', '#d97706', '#e11d48', '#7c3aed', '#0d9488'].map(
                        (c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditingTagColor(c)}
                            style={{ backgroundColor: c }}
                            className={`w-4 h-4 rounded-full ${
                              editingTagColor === c ? 'ring-2 ring-offset-1 ring-zinc-900' : ''
                            }`}
                          />
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingTagId(null)}
                        className="px-2 py-0.5 rounded text-[10px] text-zinc-500 hover:bg-zinc-100"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-900 text-white"
                      >
                        保存
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {tags.length === 0 ? (
                <div className="mx-1 p-3 rounded-lg bg-zinc-200/50 text-[11px] text-zinc-500 leading-relaxed">
                  用标签给任务分类。添加任务时输入{' '}
                  <span className="font-mono font-semibold text-zinc-700">#</span>{' '}
                  即可快速选择标签。
                </div>
              ) : tagLayout === 'horizontal' ? (
                /* Horizontal Rectangle Cells Cloud */
                <div className="flex flex-wrap gap-1 px-0.5 py-1">
                  {tags.map((tag) => {
                    const isSelected =
                      sidebarSelection.kind === 'tag' && sidebarSelection.id === tag.name;
                    const isTagMenuOpen = openMenu?.kind === 'tag' && openMenu.id === tag.id;
                    return (
                      <div key={tag.id} className="relative inline-flex">
                        <div
                          onClick={() =>
                            handleSelectAndCloseOnMobile({ kind: 'tag', id: tag.name })
                          }
                          className={`group flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] text-[11px] font-medium cursor-pointer border transition-all ${
                            isSelected
                              ? 'bg-zinc-900 text-white border-zinc-900 shadow-2xs'
                              : 'bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200/90 shadow-2xs hover:border-zinc-300'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: tag.color }}
                          />
                          <span className="truncate max-w-[110px]">#{tag.name}</span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenu(isTagMenuOpen ? null : { kind: 'tag', id: tag.id });
                            }}
                            title={`标签 #${tag.name} 的选项`}
                            aria-label={`标签选项：${tag.name}`}
                            className={`p-0.5 rounded hover:bg-black/10 transition-colors ${
                              isSelected
                                ? 'text-zinc-300 hover:text-white'
                                : 'text-zinc-400 hover:text-zinc-800'
                            }`}
                          >
                            <MoreHorizontal className="w-2.5 h-2.5" strokeWidth={1.75} />
                          </button>
                        </div>

                        {isTagMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute left-0 top-full mt-1.5 z-50 w-36 rounded-xl bg-zinc-900 text-zinc-100 shadow-2xl border border-zinc-800 py-1.5 text-xs animate-popover"
                          >
                            <button
                              type="button"
                              aria-label={`编辑标签：${tag.name}`}
                              onClick={() => {
                                setEditingTagId(tag.id);
                                setEditingTagName(tag.name);
                                setEditingTagColor(tag.color);
                                setOpenMenu(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
                            >
                              <Pencil className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                              <span>编辑</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`删除标签：${tag.name}`}
                              onClick={() => {
                                deleteTag(tag.id);
                                setOpenMenu(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-rose-500/20 text-rose-400 text-left"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                              <span>删除</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Vertical List Rows */
                <div className="space-y-0.5">
                  {tags.map((tag) => {
                    const isSelected =
                      sidebarSelection.kind === 'tag' && sidebarSelection.id === tag.name;
                    const isTagMenuOpen = openMenu?.kind === 'tag' && openMenu.id === tag.id;
                    return (
                      <div
                        key={tag.id}
                        onClick={() => handleSelectAndCloseOnMobile({ kind: 'tag', id: tag.name })}
                        className={`relative group flex items-center justify-between px-2.5 py-1.5 md:py-1 rounded-lg text-xs cursor-pointer ${
                          isSelected
                            ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                            : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate min-w-0">
                          <Hash
                            className="w-3 h-3 shrink-0"
                            style={{ color: tag.color }}
                            strokeWidth={1.75}
                          />
                          <span className="truncate">{tag.name}</span>
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenu(isTagMenuOpen ? null : { kind: 'tag', id: tag.id });
                            }}
                            title={`标签 #${tag.name} 的选项`}
                            aria-label={`标签选项：${tag.name}`}
                            className={`p-1 rounded hover:bg-zinc-200/80 text-zinc-400 hover:text-zinc-800 transition-opacity ${
                              isTagMenuOpen
                                ? 'opacity-100 bg-zinc-200/80 text-zinc-800'
                                : 'md:opacity-0 md:group-hover:opacity-100'
                            }`}
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>

                        {isTagMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-2 top-7 z-50 w-40 rounded-xl bg-zinc-900 text-zinc-100 shadow-2xl border border-zinc-800 py-1.5 text-xs animate-popover"
                          >
                            <button
                              type="button"
                              aria-label={`编辑标签：${tag.name}`}
                              onClick={() => {
                                setEditingTagId(tag.id);
                                setEditingTagName(tag.name);
                                setEditingTagColor(tag.color);
                                setOpenMenu(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-zinc-800 text-left"
                            >
                              <Pencil className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
                              <span>编辑</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`删除标签：${tag.name}`}
                              onClick={() => {
                                deleteTag(tag.id);
                                setOpenMenu(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-3 py-1.5 hover:bg-rose-500/20 text-rose-400 text-left"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />
                              <span>删除</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Archive / Completed / Won't Do / Trash & Start Blank */}
        <div className="mt-auto p-3 border-t border-zinc-200/80 space-y-0.5">
          <button
            onClick={() => handleSelectAndCloseOnMobile({ kind: 'smart', id: 'completed' })}
            className={`w-full flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm ${
              sidebarSelection.kind === 'smart' && sidebarSelection.id === 'completed'
                ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
              已完成
            </span>
            <span className="text-[11px] font-mono-num">
              {tasks.filter((t) => t.status === 'completed').length}
            </span>
          </button>

          <button
            onClick={() => handleSelectAndCloseOnMobile({ kind: 'smart', id: 'wont_do' })}
            className={`w-full flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm ${
              sidebarSelection.kind === 'smart' && sidebarSelection.id === 'wont_do'
                ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <XCircle className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.75} />
              不做
            </span>
            <span className="text-[11px] font-mono-num">
              {tasks.filter((t) => t.status === 'wont_do').length}
            </span>
          </button>

          <button
            onClick={() => handleSelectAndCloseOnMobile({ kind: 'smart', id: 'trash' })}
            className={`w-full flex items-center justify-between px-2.5 py-2.5 md:py-2 rounded-lg text-sm ${
              sidebarSelection.kind === 'smart' && sidebarSelection.id === 'trash'
                ? 'bg-blue-500/10 text-zinc-900 font-semibold'
                : 'text-zinc-500 hover:bg-zinc-200/50 hover:text-zinc-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5 text-rose-500" strokeWidth={1.75} />
              回收站
            </span>
            <span className="text-[11px] font-mono-num">
              {tasks.filter((t) => t.status === 'trash').length}
            </span>
          </button>

          {/* Start Blank / Clear All Data Button */}
          <div className="pt-2 mt-1 border-t border-zinc-200/70">
            {!confirmBlankReset ? (
              <button
                type="button"
                onClick={() => setConfirmBlankReset(true)}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 bg-rose-50/70 hover:bg-rose-100/80 border border-rose-200/70"
              >
                <Eraser className="w-3.5 h-3.5" strokeWidth={1.75} />
                重置为空白工作区
              </button>
            ) : (
              <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 space-y-1.5 animate-popover">
                <div className="text-[10px] font-semibold text-rose-800">
                  清空所有任务、清单、习惯与记录？
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      clearAllWorkspaceData();
                      setConfirmBlankReset(false);
                    }}
                    className="flex-1 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-semibold"
                  >
                    确认，从空白开始
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmBlankReset(false)}
                    className="px-2 py-1 rounded bg-white text-zinc-600 text-[10px] font-medium border border-zinc-200"
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Rich 2-Column TickTick Modal: Edit List / Add List with Live Preview (Portaled to document.body) */}
        {showListModal &&
          createPortal(
            <div
              onClick={() => setShowListModal(false)}
              className="fixed inset-0 z-[100] bg-zinc-950/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop"
            >
              <form
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSaveList}
                className="surface-floating rounded-t-2xl sm:rounded-2xl w-full max-w-[680px] p-6 pb-8 sm:pb-6 animate-sheet-up sm:animate-modal bg-white border border-zinc-200 shadow-2xl overflow-hidden"
              >
                <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-300 mx-auto -mt-1 mb-3" />

                {/* Modal Header */}
                <div className="flex items-center justify-between mb-5">
                  <h3 className="text-base font-semibold text-zinc-900">
                    {editingListId ? '编辑清单' : '新建清单'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowListModal(false)}
                    aria-label="关闭弹窗"
                    className="p-1 rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>

                {/* 2-Column Body */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-stretch">
                  {/* Left Column: Form Controls */}
                  <div className="sm:col-span-7 space-y-4 min-w-0">
                    {/* Unified Emoji + Name Input */}
                    <div className="relative flex items-center rounded-lg border border-blue-500 ring-2 ring-blue-500/10 bg-white">
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        title="选择清单图标"
                        className="px-3 py-2 border-r border-zinc-200 text-sm hover:bg-zinc-50 flex items-center justify-center shrink-0"
                      >
                        {listEmoji || <Smile className="w-4 h-4 text-zinc-400" />}
                      </button>
                      <input
                        type="text"
                        required
                        autoFocus
                        value={listName}
                        onChange={(e) => setListName(e.target.value)}
                        placeholder="名称"
                        className="flex-1 min-w-0 px-3 py-2 text-xs text-zinc-900 focus:outline-none bg-transparent"
                      />

                      {showEmojiPicker && (
                        <div className="absolute left-0 top-11 z-30 p-2 rounded-xl bg-white border border-zinc-200 shadow-xl grid grid-cols-6 gap-1 animate-popover">
                          {LIST_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                setListEmoji(em);
                                setShowEmojiPicker(false);
                              }}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm hover:bg-zinc-100 ${
                                listEmoji === em ? 'bg-blue-50 ring-1 ring-blue-500' : ''
                              }`}
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* List Color Swatches */}
                    <div className="grid grid-cols-[115px_1fr] items-center gap-2">
                      <label className="text-xs font-medium text-zinc-600">清单颜色</label>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setListColor('')}
                          title="无颜色"
                          className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                            !listColor
                              ? 'border-zinc-900 text-zinc-900 ring-2 ring-offset-1 ring-zinc-300'
                              : 'border-zinc-300 text-zinc-400'
                          }`}
                        >
                          <Ban className="w-3 h-3" strokeWidth={2} />
                        </button>
                        {LIST_COLOR_PRESETS.map((c) => (
                          <button
                            type="button"
                            key={c}
                            onClick={() => setListColor(c)}
                            style={{ backgroundColor: c }}
                            className={`w-5 h-5 rounded-full transition-transform shrink-0 ${
                              listColor === c ? 'ring-2 ring-offset-2 ring-zinc-900 scale-105' : ''
                            }`}
                          />
                        ))}
                        <label
                          title="自定义颜色"
                          className="w-5 h-5 rounded-full cursor-pointer border border-zinc-300 bg-[conic-gradient(from_90deg,#ef4444,#f59e0b,#10b981,#3b82f6,#8b5cf6,#ef4444)] relative overflow-hidden shrink-0"
                        >
                          <input
                            type="color"
                            value={listColor || '#38bdf8'}
                            onChange={(e) => setListColor(e.target.value)}
                            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>

                    {/* View Type Visual Cards (List / Kanban / Timeline with Crown) */}
                    <div className="grid grid-cols-[115px_1fr] items-center gap-2">
                      <label className="text-xs font-medium text-zinc-600">视图类型</label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'list', label: '列表', icon: ListIcon, pro: false },
                            { id: 'kanban', label: '看板', icon: Columns3, pro: false },
                            { id: 'timeline', label: '时间线', icon: GanttChart, pro: true },
                          ] as const
                        ).map((v) => {
                          const Icon = v.icon;
                          const active = listViewMode === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => setListViewMode(v.id)}
                              title={`${v.label}视图`}
                              className={`relative h-10 rounded-lg border flex items-center justify-center transition-colors ${
                                active
                                  ? 'border-blue-600 bg-blue-50/70 text-blue-600 ring-1 ring-blue-600/30'
                                  : 'border-zinc-200 bg-zinc-50/60 text-zinc-500 hover:bg-zinc-100'
                              }`}
                            >
                              <Icon className="w-4 h-4" strokeWidth={1.75} />
                              {v.pro && (
                                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center">
                                  <Crown className="w-2.5 h-2.5 text-amber-600 fill-amber-500" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Folder Selector */}
                    <div className="grid grid-cols-[115px_1fr] items-center gap-2">
                      <label className="text-xs font-medium text-zinc-600">文件夹</label>
                      <select
                        value={listFolderId}
                        onChange={(e) => setListFolderId(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 bg-zinc-50/70 text-zinc-700 focus:outline-none focus:border-blue-500 truncate"
                      >
                        <option value="">无</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* List Type Selector */}
                    <div className="grid grid-cols-[115px_1fr] items-center gap-2">
                      <label className="text-xs font-medium text-zinc-600">清单类型</label>
                      <select
                        value={listType}
                        onChange={(e) => setListType(e.target.value as 'task' | 'note')}
                        className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 bg-zinc-50/70 text-zinc-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="task">任务清单</option>
                        <option value="note">笔记清单</option>
                      </select>
                    </div>

                    {/* Show in Smart List Selector */}
                    <div className="grid grid-cols-[115px_1fr] items-center gap-2">
                      <label className="text-xs font-medium text-zinc-600">
                        在智能清单中显示
                      </label>
                      <select
                        value={showInSmartList}
                        onChange={(e) => setShowInSmartList(e.target.value as 'all' | 'hidden')}
                        className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-200 bg-zinc-50/70 text-zinc-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="all">所有任务</option>
                        <option value="hidden">不显示</option>
                      </select>
                    </div>
                  </div>

                  {/* Right Column: Live Interactive Workspace Preview */}
                  <div className="sm:col-span-5 rounded-xl bg-zinc-100/80 border border-zinc-200/80 p-3.5 flex flex-col justify-between select-none min-w-0">
                    <div className="rounded-lg bg-white border border-zinc-200/80 p-3 shadow-xs space-y-2.5 flex-1">
                      {/* Preview Header */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs">{listEmoji}</span>
                          <span className="text-xs font-semibold text-zinc-900 truncate">
                            {listName.trim() || '欢迎'}
                          </span>
                        </div>
                        <MoreHorizontal className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                      </div>

                      {/* Preview Add Bar */}
                      <div className="h-5 rounded bg-zinc-100 px-2 flex items-center">
                        <Plus className="w-2.5 h-2.5 text-zinc-300" />
                      </div>

                      {/* Dynamic Preview Layout by View Mode */}
                      {listViewMode === 'list' && (
                        <div className="space-y-2 pt-1">
                          <div className="text-[8px] font-semibold uppercase tracking-wider text-zinc-400">
                            今天
                          </div>
                          {[1, 2, 3].map((idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-1">
                                <span
                                  className="w-2.5 h-2.5 rounded-[3px] border"
                                  style={{ borderColor: listColor || '#cbd5e1' }}
                                />
                                <div className="h-2 rounded bg-zinc-100 flex-1" />
                              </div>
                              <span
                                className="text-[8px] font-mono-num"
                                style={{ color: listColor || '#3b82f6' }}
                              >
                                今天
                              </span>
                            </div>
                          ))}
                          <div className="text-[8px] font-semibold uppercase tracking-wider text-zinc-400 pt-1">
                            已完成
                          </div>
                          {[1, 2].map((idx) => (
                            <div key={idx} className="flex items-center gap-1.5 opacity-60">
                              <span className="w-2.5 h-2.5 rounded-[3px] bg-zinc-300 flex items-center justify-center text-white">
                                <Check className="w-2 h-2" />
                              </span>
                              <div className="h-2 rounded bg-zinc-100 flex-1" />
                            </div>
                          ))}
                        </div>
                      )}

                      {listViewMode === 'kanban' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {['待办', '进行中'].map((col) => (
                            <div
                              key={col}
                              className="rounded bg-zinc-50 p-1.5 space-y-1.5 border border-zinc-100"
                            >
                              <div className="text-[8px] font-semibold text-zinc-400">{col}</div>
                              {[1, 2].map((card) => (
                                <div
                                  key={card}
                                  className="p-1.5 rounded bg-white border border-zinc-200/70 space-y-1"
                                >
                                  <div className="h-1.5 w-3/4 rounded bg-zinc-200" />
                                  <div
                                    className="h-1 w-1/3 rounded"
                                    style={{ backgroundColor: listColor || '#38bdf8' }}
                                  />
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}

                      {listViewMode === 'timeline' && (
                        <div className="space-y-2 pt-1">
                          <div className="grid grid-cols-4 gap-1 text-[8px] text-zinc-400 font-mono-num border-b border-zinc-100 pb-1">
                            <span>周一</span>
                            <span>周二</span>
                            <span>周三</span>
                            <span>周四</span>
                          </div>
                          {[
                            { start: 'ml-0 w-2/3', label: '阶段 1' },
                            { start: 'ml-4 w-3/4', label: '阶段 2' },
                            { start: 'ml-2 w-1/2', label: '发布' },
                          ].map((bar, i) => (
                            <div key={i} className="h-3.5 flex items-center">
                              <div
                                style={{ backgroundColor: listColor || '#38bdf8' }}
                                className={`h-2.5 rounded ${bar.start} opacity-80`}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="flex justify-end gap-2.5 pt-5 mt-5 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setShowListModal(false)}
                    className="px-4 py-1.5 rounded-lg text-xs font-medium text-zinc-600 border border-zinc-200 hover:bg-zinc-50"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-xs"
                  >
                    {editingListId ? '保存' : '创建'}
                  </button>
                </div>
              </form>
            </div>,
            document.body
          )}

        {/* Modal: Create Smart Filter (Portaled to document.body) */}
        {showNewFilterModal &&
          createPortal(
            <div
              onClick={() => setShowNewFilterModal(false)}
              className="fixed inset-0 z-[100] bg-zinc-950/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-backdrop"
            >
              <form
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleCreateFilter}
                className="surface-floating rounded-t-2xl sm:rounded-xl w-full max-w-sm p-5 pb-8 sm:pb-5 space-y-4 animate-sheet-up sm:animate-modal bg-white"
              >
                <div className="sm:hidden w-10 h-1 rounded-full bg-zinc-300 mx-auto -mt-1 mb-2" />
                <h3 className="text-sm font-semibold text-zinc-900">创建智能筛选</h3>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">
                     筛选名称
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={filterName}
                    onChange={(e) => setFilterName(e.target.value)}
                    placeholder="例如：本周紧急任务"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-300 focus:outline-none focus:border-zinc-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">优先级</label>
                    <select
                      value={filterPriority}
                      onChange={(e) =>
                        setFilterPriority(
                          e.target.value === 'all' ? 'all' : (Number(e.target.value) as Priority)
                        )
                      }
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-300 bg-white"
                    >
                      <option value="all">任意优先级</option>
                      <option value={5}>高优先级</option>
                      <option value={3}>中优先级</option>
                      <option value={1}>低优先级</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">截止日期</label>
                    <select
                      value={filterDateRange}
                      onChange={(e) =>
                        setFilterDateRange(
                          e.target.value as 'any' | 'today' | 'overdue' | 'next7days'
                        )
                      }
                      className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-300 bg-white"
                    >
                      <option value="any">任意日期</option>
                      <option value="today">今天</option>
                      <option value="overdue">已逾期</option>
                      <option value="next7days">未来 7 天</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 mb-1">清单</label>
                  <select
                    value={filterListId}
                    onChange={(e) => setFilterListId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-zinc-300 bg-white"
                  >
                    <option value="all">所有清单</option>
                    <option value="inbox">收集箱</option>
                    {visibleLists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                {tags.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 mb-1">
                      标签（可选）
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {tags.map((tg) => {
                        const isPicked = filterSelectedTags.includes(tg.name);
                        return (
                          <button
                            key={tg.id}
                            type="button"
                            onClick={() =>
                              setFilterSelectedTags((prev) =>
                                isPicked ? prev.filter((x) => x !== tg.name) : [...prev, tg.name]
                              )
                            }
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                              isPicked
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                            }`}
                          >
                            #{tg.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNewFilterModal(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800"
                  >
                    保存筛选
                  </button>
                </div>
              </form>
            </div>,
            document.body
          )}
      </aside>
    </>
  );
};
