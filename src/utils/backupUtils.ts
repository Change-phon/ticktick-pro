import type { Task, TaskList } from '../types';
import type { MergeableWorkspaceSnapshot } from './syncMerge';
import { TASK_STATUS_LABELS } from './labels';

export interface WorkspaceBackupPayload {
  app: 'Cayzify';
  version: number;
  exportedAt: string;
  data: MergeableWorkspaceSnapshot;
}

export function serializeWorkspaceBackup(snapshot: MergeableWorkspaceSnapshot): string {
  const payload: WorkspaceBackupPayload = {
    app: 'Cayzify',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: snapshot,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(rawJson: string): MergeableWorkspaceSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('JSON 文件无效，请选择有效的 Cayzify 备份文件。');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件为空或格式不正确。');
  }

  const record = parsed as Record<string, unknown>;
  const dataObj =
    record.data && typeof record.data === 'object'
      ? (record.data as MergeableWorkspaceSnapshot)
      : (record as MergeableWorkspaceSnapshot);

  if (
    !Array.isArray(dataObj.tasks) &&
    !Array.isArray(dataObj.habits) &&
    !Array.isArray(dataObj.lists)
  ) {
    throw new Error('备份文件中没有可识别的任务、清单或习惯数据。');
  }

  return dataObj;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function priorityLabel(p: Task['priority']): string {
  if (p === 5) return '高';
  if (p === 3) return '中';
  if (p === 1) return '低';
  return '无';
}

export function tasksToCsv(tasks: Task[], lists: TaskList[]): string {
  const listNameById = new Map(lists.map((l) => [l.id, l.name]));
  const headers = [
    '编号',
    '标题',
    '清单',
    '状态',
    '优先级',
    '截止日期',
    '开始时间',
    '标签',
    '备注',
    '完成时间',
    '创建时间',
  ];

  const rows = tasks
    .filter((t) => t.status !== 'trash')
    .map((t) => [
      t.id,
      t.title,
      t.listId === 'inbox' ? '收集箱' : listNameById.get(t.listId) || t.listId,
      TASK_STATUS_LABELS[t.status] ?? t.status,
      priorityLabel(t.priority),
      t.dueDate || '',
      t.startTime || '',
      (t.tags || []).join('; '),
      t.content || '',
      t.completedAt || '',
      t.createdAt || '',
    ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function triggerBrowserDownload(content: string, filename: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
