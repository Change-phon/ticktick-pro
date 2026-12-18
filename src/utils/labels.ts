export const HABIT_SECTION_LABELS: Record<string, string> = {
  morning: '早晨',
  afternoon: '下午',
  evening: '晚上',
  anytime: '随时',
};

export const COUNTDOWN_CATEGORY_LABELS: Record<string, string> = {
  milestone: '里程碑',
  birthday: '生日',
  anniversary: '纪念日',
  holiday: '节日',
  exam: '考试',
  work: '工作发布',
};

export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const WEEKDAY_SHORT_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

export const PRIORITY_LABELS: Record<number, string> = {
  0: '无',
  1: '低',
  3: '中',
  5: '高',
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  completed: '已完成',
  wont_do: '不做',
  trash: '回收站',
};

export const HABIT_UNIT_LABELS: Record<string, string> = {
  glasses: '杯',
  mins: '分钟',
  pages: '页',
  times: '次',
  ml: '毫升',
  steps: '步',
  session: '次',
  day: '天',
};

export const habitUnitLabel = (unit: string): string => HABIT_UNIT_LABELS[unit] ?? unit;

export const HABIT_MOOD_LABELS: Record<string, string> = {
  great: '很棒',
  good: '不错',
  neutral: '平静',
  tired: '疲惫',
  stressed: '有压力',
};

export const reminderLabelText = (label: string): string => {
  if (label === 'On time') return '准时';
  if (label === 'Test Alert') return '测试提醒';
  const before = /^(\d+)(m|h|d) before$/.exec(label);
  if (before) {
    const unit = before[2] === 'm' ? '分钟' : before[2] === 'h' ? '小时' : '天';
    return `提前 ${before[1]} ${unit}`;
  }
  const snooze = /^Snoozed \((\d+)m\)$/.exec(label);
  if (snooze) return `稍后提醒（${snooze[1]} 分钟）`;
  return label;
};

export const RECURRENCE_LABELS: Record<string, string> = {
  daily: '每天',
  weekly: '每周',
  weekdays: '工作日',
  monthly: '每月',
  yearly: '每年',
  custom: '自定义',
};

export const THEME_LABELS: Record<string, string> = {
  'classic-blue': '钴蓝线性',
  'dark-obsidian': '曜石锌灰',
  'forest-emerald': '森林翡翠',
  'sunset-amber': '暖意陶土',
  'sakura-rose': '绯红工坊',
  'nordic-slate': '北欧岩灰',
};
