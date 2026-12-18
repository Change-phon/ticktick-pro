import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { Task } from '../types';
import { reminderLabelText } from './labels';

export const CHANNEL_REMINDERS = 'ticktick-reminders';
export const CHANNEL_TIMER = 'ticktick-timer';
export const CHANNEL_STOPWATCH = 'ticktick-stopwatch';
export const CHANNEL_LIVE_CLOCK = 'ticktick-live-clock';

export const ACTION_TYPE_POMO = 'TICKTICK_POMO_LIVE';
export const ACTION_TYPE_STOPWATCH = 'TICKTICK_STOPWATCH_LIVE';

export const POMO_COMPLETE_ID = 900101;
export const POMO_ONGOING_ID = 900102;
export const STOPWATCH_ONGOING_ID = 900201;
export const STOPWATCH_COMPLETE_ID = 900202;

export function formatClockTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const TASK_REMINDER_ID_MIN = 100000;
const TASK_REMINDER_ID_SPAN = 799999;

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function hashReminderNotificationId(taskId: string, reminderLabel: string): number {
  const input = `${taskId}::${reminderLabel}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return TASK_REMINDER_ID_MIN + (Math.abs(hash) % TASK_REMINDER_ID_SPAN);
}

export function parseReminderOffsetMinutes(label: string): number {
  const normalized = label.trim().toLowerCase();
  if (normalized === 'on time' || normalized === 'at time' || normalized === '0m') return 0;
  const minMatch = normalized.match(/(\d+)\s*m/);
  if (minMatch) return Number(minMatch[1]);
  const hourMatch = normalized.match(/(\d+)\s*h/);
  if (hourMatch) return Number(hourMatch[1]) * 60;
  const dayMatch = normalized.match(/(\d+)\s*d/);
  if (dayMatch) return Number(dayMatch[1]) * 1440;
  return 0;
}

/**
 * Computes the exact trigger Date for a task reminder. Returns null if the task has no dueDate
 * or the computed trigger time is already in the past.
 */
export function computeReminderTriggerDate(
  task: Pick<Task, 'dueDate' | 'startTime' | 'status'>,
  reminderLabel: string,
  now: Date = new Date()
): Date | null {
  if (!task.dueDate || task.status === 'completed' || task.status === 'trash' || task.status === 'wont_do') {
    return null;
  }
  const datePart = task.dueDate.slice(0, 10);
  const timePart = task.startTime && /^\d{2}:\d{2}/.test(task.startTime) ? task.startTime.slice(0, 5) : '09:00';
  const baseDate = new Date(`${datePart}T${timePart}:00`);
  if (Number.isNaN(baseDate.getTime())) return null;

  const offsetMinutes = parseReminderOffsetMinutes(reminderLabel);
  const triggerMs = baseDate.getTime() - offsetMinutes * 60_000;
  if (triggerMs <= now.getTime()) return null;
  return new Date(triggerMs);
}

let channelsInitialized = false;

export async function initNativeNotificationChannels(): Promise<void> {
  if (!isNativePlatform() || channelsInitialized) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_REMINDERS,
      name: '任务提醒',
      description: '在预定时间和截止时间准时提醒',
      importance: 5,
      visibility: 1,
      vibration: true,
      sound: 'default',
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_TIMER,
      name: '番茄钟专注计时',
      description: '持续显示专注计时状态，并在结束时提醒',
      importance: 5,
      visibility: 1,
      vibration: true,
      sound: 'default',
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_STOPWATCH,
      name: '秒表专注计时',
      description: '秒表计时汇总通知',
      importance: 3,
      visibility: 1,
      vibration: false,
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_LIVE_CLOCK,
      name: '运行中的计时器与秒表',
      description: '在状态栏静默显示实时倒计时与秒表',
      importance: 2,
      visibility: 1,
      vibration: false,
    });
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: ACTION_TYPE_POMO,
          actions: [
            { id: 'pause_pomo', title: '暂停' },
            { id: 'complete_pomo', title: '完成' },
          ],
        },
        {
          id: ACTION_TYPE_STOPWATCH,
          actions: [
            { id: 'pause_stopwatch', title: '暂停' },
            { id: 'complete_stopwatch', title: '保存记录' },
          ],
        },
      ],
    });
    channelsInitialized = true;
  } catch (err) {
    console.warn('[NativeNotifications] Failed to create Android channels:', err);
  }
}

export async function checkNativeNotificationPermission(): Promise<NotificationPermission> {
  if (!isNativePlatform()) return 'default';
  try {
    const res = await LocalNotifications.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'default';
  } catch {
    return 'default';
  }
}

export async function requestNativeNotificationPermission(): Promise<{
  granted: boolean;
  status: NotificationPermission;
  message: string;
}> {
  if (!isNativePlatform()) {
    return { granted: false, status: 'default', message: '当前不在 Android 原生应用中运行。' };
  }
  try {
    await initNativeNotificationChannels();
    const res = await LocalNotifications.requestPermissions();
    if (res.display === 'granted') {
      return {
        granted: true,
        status: 'granted',
        message: 'Android 通知已开启，可用于任务、计时器与秒表。',
      };
    }
    return {
      granted: false,
      status: 'denied',
      message: '请在 Android 系统设置中允许 Cayzify 发送通知。',
    };
  } catch (err) {
    return {
      granted: false,
      status: 'denied',
      message: `Android 通知权限出错：${String(err)}`,
    };
  }
}

export async function sendNativeNotificationNow(params: {
  title: string;
  body: string;
  channelId?: string;
  id?: number;
}): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return false;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: params.id ?? Math.floor(910000 + (Date.now() % 80000)),
          title: params.title,
          body: params.body,
          channelId: params.channelId || CHANNEL_REMINDERS,
          schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
        },
      ],
    });
    return true;
  } catch (err) {
    console.warn('[NativeNotifications] Immediate notification failed:', err);
    return false;
  }
}

export async function scheduleNativePomodoroNotifications(params: {
  targetTimestamp: number;
  taskTitle: string;
  phase: 'work' | 'short_break' | 'long_break';
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    await LocalNotifications.cancel({
      notifications: [{ id: POMO_COMPLETE_ID }, { id: POMO_ONGOING_ID }],
    });

    const endDate = new Date(params.targetTimestamp);
    const finishTimeLabel = endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const phaseLabel =
      params.phase === 'work'
        ? '专注中'
        : params.phase === 'short_break'
          ? '短休息'
          : '长休息';

    const remainingSecs = Math.max(0, Math.ceil((params.targetTimestamp - Date.now()) / 1000));
    const notifications: LocalNotificationSchema[] = [
      {
        id: POMO_ONGOING_ID,
        title: `⏱️ ${formatClockTime(remainingSecs)} • ${phaseLabel}`,
        body: `${params.taskTitle} · ${finishTimeLabel} 结束`,
        channelId: CHANNEL_LIVE_CLOCK,
        actionTypeId: ACTION_TYPE_POMO,
        ongoing: true,
        autoCancel: false,
      },
    ];

    if (params.targetTimestamp > Date.now() + 500) {
      notifications.push({
        id: POMO_COMPLETE_ID,
        title: params.phase === 'work' ? '🎉 专注完成！' : '⚡ 休息结束！',
        body:
          params.phase === 'work'
            ? `已完成“${params.taskTitle}”，做得很好，休息一下吧！`
            : `休息结束，准备继续专注“${params.taskTitle}”吧？`,
        channelId: CHANNEL_TIMER,
        schedule: { at: endDate, allowWhileIdle: true },
      });
    }

    await LocalNotifications.schedule({ notifications });
  } catch (err) {
    console.warn('[NativeNotifications] Failed to schedule Pomodoro notifications:', err);
  }
}

export async function cancelNativePomodoroNotifications(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: POMO_COMPLETE_ID }, { id: POMO_ONGOING_ID }],
    });
  } catch {
    // ignore
  }
}

export async function showNativeStopwatchNotification(params: {
  taskTitle: string;
  startedAtMs?: number;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const startedStr = new Date(params.startedAtMs || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    await LocalNotifications.schedule({
      notifications: [
        {
          id: STOPWATCH_ONGOING_ID,
          title: '⏱️ 00:00 · 秒表计时中',
          body: `${params.taskTitle} · 开始于 ${startedStr}`,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_STOPWATCH,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch (err) {
    console.warn('[NativeNotifications] Failed to show Stopwatch notification:', err);
  }
}

export async function updateNativePomodoroLiveNotification(params: {
  secondsLeft: number;
  taskTitle: string;
  phase: 'work' | 'short_break' | 'long_break';
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const phaseLabel =
      params.phase === 'work'
        ? '专注计时'
        : params.phase === 'short_break'
          ? '短休息'
          : '长休息';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: POMO_ONGOING_ID,
          title: `⏱️ ${formatClockTime(params.secondsLeft)} • ${phaseLabel}`,
          body: params.taskTitle,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_POMO,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch {
    // ignore tick update failures
  }
}

export async function updateNativeStopwatchLiveNotification(params: {
  elapsedSeconds: number;
  taskTitle: string;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: STOPWATCH_ONGOING_ID,
          title: `⏱️ ${formatClockTime(params.elapsedSeconds)} · 秒表`,
          body: params.taskTitle,
          channelId: CHANNEL_LIVE_CLOCK,
          actionTypeId: ACTION_TYPE_STOPWATCH,
          ongoing: true,
          autoCancel: false,
        },
      ],
    });
  } catch {
    // ignore tick update failures
  }
}

export async function registerNativeTimerNotificationActionListener(handlers: {
  onPausePomo: () => void;
  onCompletePomo: () => void;
  onPauseStopwatch: () => void;
  onCompleteStopwatch: () => void;
}): Promise<(() => Promise<void>) | null> {
  if (!isNativePlatform()) return null;
  try {
    const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
      const actionId = event.actionId;
      if (actionId === 'pause_pomo') handlers.onPausePomo();
      else if (actionId === 'complete_pomo') handlers.onCompletePomo();
      else if (actionId === 'pause_stopwatch') handlers.onPauseStopwatch();
      else if (actionId === 'complete_stopwatch') handlers.onCompleteStopwatch();
    });
    return () => handle.remove();
  } catch {
    return null;
  }
}

export async function clearNativeStopwatchNotification(summary?: {
  taskTitle: string;
  durationMinutes: number;
}): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: STOPWATCH_ONGOING_ID }],
    });
    if (summary && summary.durationMinutes > 0) {
      await sendNativeNotificationNow({
        id: STOPWATCH_COMPLETE_ID,
        title: '✅ 秒表记录已保存',
        body: `已在“${summary.taskTitle}”上记录 ${summary.durationMinutes} 分钟。`,
        channelId: CHANNEL_STOPWATCH,
      });
    }
  } catch {
    // ignore
  }
}

/**
 * Syncs all upcoming task reminders to Android's native AlarmManager via Capacitor LocalNotifications.
 * Ensures reminders ring even when the app is completely closed or the phone is locked.
 */
export async function syncAllNativeTaskReminders(tasks: Task[]): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await initNativeNotificationChannels();
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    // Cancel previously scheduled task reminders (leaving timer/stopwatch IDs untouched)
    const pending = await LocalNotifications.getPending();
    const existingTaskIds = (pending.notifications || [])
      .map((n) => n.id)
      .filter((id) => id >= TASK_REMINDER_ID_MIN && id <= TASK_REMINDER_ID_MIN + TASK_REMINDER_ID_SPAN);

    if (existingTaskIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: existingTaskIds.map((id) => ({ id })),
      });
    }

    const now = new Date();
    const upcoming: { id: number; at: Date; title: string; body: string }[] = [];

    for (const task of tasks) {
      if (task.status === 'completed' || task.status === 'trash' || task.status === 'wont_do') {
        continue;
      }
      if (!task.dueDate) continue;

      const reminderLabels =
        task.reminders && task.reminders.length > 0
          ? task.reminders
          : task.startTime
            ? ['On time']
            : [];

      for (const label of reminderLabels) {
        const triggerDate = computeReminderTriggerDate(task, label, now);
        if (!triggerDate) continue;
        upcoming.push({
          id: hashReminderNotificationId(task.id, label),
          at: triggerDate,
          title: `⏰ ${task.title}`,
          body:
            label.toLowerCase() === 'on time'
              ? `任务已到期${task.startTime ? `（${task.startTime}）` : ''}`
              : `提醒（${reminderLabelText(label)}） · 截止 ${task.dueDate}${task.startTime ? ` ${task.startTime}` : ''}`,
        });
      }
    }

    // Sort soonest first and cap at 60 to stay safely within Android AlarmManager limits
    upcoming.sort((a, b) => a.at.getTime() - b.at.getTime());
    const toSchedule = upcoming.slice(0, 60);

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({
        notifications: toSchedule.map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          channelId: CHANNEL_REMINDERS,
          schedule: { at: item.at, allowWhileIdle: true },
        })),
      });
    }
  } catch (err) {
    console.warn('[NativeNotifications] Failed to sync task reminders:', err);
  }
}
