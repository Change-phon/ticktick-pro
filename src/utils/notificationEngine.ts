/**
 * Precision Cross-Platform Notification Dispatcher for Web & PWA
 * Handles Android ServiceWorker, iOS Standalone Web Push, Desktop & In-App Fallbacks
 */
import { soundEngine } from './soundEngine';
import {
  checkNativeNotificationPermission,
  isNativePlatform,
  requestNativeNotificationPermission,
  sendNativeNotificationNow,
} from './nativeNotifications';

export interface NotificationDiagnostic {
  supported: boolean;
  permission: NotificationPermission;
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  hasServiceWorker: boolean;
  serviceWorkerActive: boolean;
  reason?: string;
}

export function isIOSDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return (
    /iphone|ipad|ipod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isAndroidDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /android/.test(window.navigator.userAgent.toLowerCase());
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    document.referrer.includes('android-app://')
  );
}

export async function checkNotificationDiagnostic(): Promise<NotificationDiagnostic> {
  const isIOS = isIOSDevice();
  const isAndroid = isAndroidDevice();
  const isStandalone = isRunningStandalone();

  if (isNativePlatform()) {
    const nativePerm = await checkNativeNotificationPermission();
    return {
      supported: true,
      permission: nativePerm,
      isStandalone: true,
      isIOS,
      isAndroid: true,
      hasServiceWorker: false,
      serviceWorkerActive: false,
      reason:
        nativePerm === 'granted'
          ? 'Android 原生通知已开启，可用于任务、番茄钟和秒表提醒。'
          : nativePerm === 'denied'
            ? 'Android 通知已被禁用，请在系统设置 → 应用 → Cayzify 中开启。'
            : '请点击“允许通知”，以开启任务、计时器与秒表的 Android 原生提醒。',
    };
  }

  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const hasServiceWorker = typeof window !== 'undefined' && 'serviceWorker' in navigator;

  let serviceWorkerActive = false;
  if (hasServiceWorker) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      serviceWorkerActive = !!reg?.active;
    } catch {
      serviceWorkerActive = false;
    }
  }

  const permission: NotificationPermission = supported
    ? Notification.permission
    : 'default';

  let reason = '';
  if (!supported) {
    if (isIOS && !isStandalone) {
      reason = 'iPhone 的 Safari 浏览器标签页不支持通知。请点击“分享” ➔ “添加到主屏幕”，然后从主屏幕打开应用。';
    } else {
      reason = '当前浏览器或 WebView 不支持通知功能。';
    }
  } else if (permission === 'denied') {
    reason = '通知已被浏览器或系统权限拦截，请点击地址栏的锁形图标并允许通知。';
  } else if (permission === 'default') {
    reason = '尚未请求通知权限。';
  } else {
    reason = '通知权限已授予并生效。';
  }

  return {
    supported,
    permission,
    isStandalone,
    isIOS,
    isAndroid,
    hasServiceWorker,
    serviceWorkerActive,
    reason,
  };
}

export async function requestDeviceNotificationPermission(): Promise<{
  granted: boolean;
  status: NotificationPermission;
  message: string;
}> {
  if (isNativePlatform()) {
    return requestNativeNotificationPermission();
  }

  if (typeof window === 'undefined') {
    return { granted: false, status: 'denied', message: '窗口尚未初始化' };
  }

  const isIOS = isIOSDevice();
  const isStandalone = isRunningStandalone();

  if (!('Notification' in window)) {
    if (isIOS && !isStandalone) {
      return {
        granted: false,
        status: 'denied',
        message: '在 iPhone 上，需要先添加到主屏幕：打开 Safari ➔ 分享 ➔ 添加到主屏幕。',
      };
    }
    return {
      granted: false,
      status: 'denied',
      message: '当前浏览器不支持通知。',
    };
  }

  try {
    const status = await Notification.requestPermission();
    if (status === 'granted') {
      return {
        granted: true,
        status,
        message: '通知权限已开启，你会收到任务提醒。',
      };
    } else if (status === 'denied') {
      return {
        granted: false,
        status,
        message: '通知已被拦截，请点击地址栏附近的锁形/设置图标，把“通知”设为“允许”。',
      };
    }
    return {
      granted: false,
      status,
      message: '已关闭通知授权请求。',
    };
  } catch (err) {
    return {
      granted: false,
      status: 'denied',
      message: `请求权限失败：${String(err)}`,
    };
  }
}

export async function sendDeviceNotification(
  title: string,
  options: {
    body: string;
    icon?: string;
    tag?: string;
    playSound?: boolean;
  }
): Promise<{ success: boolean; method: string; message: string }> {
  // 1. Play audio chime if requested
  if (options.playSound !== false) {
    soundEngine.playReminderAlarm();
  }

  // 2. Try vibrating on mobile devices
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([200, 100, 200]);
    } catch {}
  }

  // 2.5 Native Android LocalNotifications (APK)
  if (isNativePlatform()) {
    const sent = await sendNativeNotificationNow({
      title,
      body: options.body,
    });
    if (sent) {
      return {
        success: true,
        method: 'capacitor-local-notifications',
        message: '已发送 Android 原生通知。',
      };
    }
  }

  const notifOptions: NotificationOptions = {
    body: options.body,
    icon: options.icon || './icon-192.png',
    badge: './icon-192.png',
    tag: options.tag || `ticktick-${Date.now()}`,
  };

  // If Notification API is available and granted
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    // A. Priority 1: Service Worker Registration (Required for Android & iOS PWA)
    if ('serviceWorker' in navigator) {
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.getRegistration(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
        ]);

        if (reg && reg.showNotification) {
          await reg.showNotification(title, notifOptions);
          return {
            success: true,
            method: 'service-worker',
            message: '已通过 Service Worker 发送系统通知。',
          };
        }
      } catch (err) {
        console.warn('[NotificationEngine] ServiceWorker showNotification failed, trying fallback:', err);
      }
    }

    // B. Priority 2: Standard Window Notification (Desktop browsers)
    try {
      new Notification(title, notifOptions);
      return {
        success: true,
        method: 'window-notification',
        message: '已通过系统通知 API 发送通知。',
      };
    } catch (err) {
      console.warn('[NotificationEngine] Window Notification failed:', err);
    }
  }

  const diag = await checkNotificationDiagnostic();
  return {
    success: false,
    method: 'none',
    message: diag.reason || '无法显示系统通知。',
  };
}
