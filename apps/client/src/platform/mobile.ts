/** Nhận diện thiết bị cảm ứng và điều khiển chế độ toàn màn hình / xoay ngang cho mobile. */

export interface TouchEnv {
  coarsePointer?: boolean;
  maxTouchPoints?: number;
  minSide?: number;
}

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableOrientation {
  lock?: (orientation: 'landscape' | 'portrait') => Promise<void>;
}

/** Trả true nếu là thiết bị cảm ứng chính (điện thoại / tablet). */
export function isTouchDevice(env?: TouchEnv): boolean {
  if (env) {
    if (env.coarsePointer) return true;
    const points = env.maxTouchPoints ?? 0;
    const minSide = env.minSide ?? Number.POSITIVE_INFINITY;
    return points > 0 && minSide <= 1024;
  }
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const points = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const minSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
  return isTouchDevice({ coarsePointer: coarse, maxTouchPoints: points, minSide });
}

/** Trả true khi khung nhìn đang ở chiều dọc. */
export function isPortraitViewport(width: number, height: number): boolean {
  return height > width;
}

/** Chỉ hiện gợi ý xoay ngang trên thiết bị cảm ứng khi đang cầm dọc và chưa bị người dùng ẩn. */
export function shouldShowRotateHint(touch: boolean, width: number, height: number, dismissed: boolean): boolean {
  return touch && isPortraitViewport(width, height) && !dismissed;
}

/** Kiểm tra trình duyệt có đang ở chế độ toàn màn hình hay không. */
export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/** Bật toàn màn hình và thử khóa xoay ngang (bỏ qua nếu trình duyệt/iOS không hỗ trợ). */
export async function enterMobileFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as WebkitElement;
  try {
    if (!isFullscreen()) {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
      }
    }
  } catch {
    return false;
  }
  try {
    const orientation = typeof screen !== 'undefined' ? (screen.orientation as unknown as LockableOrientation | undefined) : undefined;
    await orientation?.lock?.('landscape');
  } catch {
    // iOS Safari hoặc một số trình duyệt không cho phép khóa hướng màn hình.
  }
  return true;
}

/** Thoát chế độ toàn màn hình. */
export async function exitMobileFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !isFullscreen()) return;
  const doc = document as WebkitDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Bỏ qua nếu trình duyệt từ chối thoát fullscreen theo ngữ cảnh.
  }
}

/** Bật/tắt toàn màn hình và trả về trạng thái mới. */
export async function toggleMobileFullscreen(): Promise<boolean> {
  if (isFullscreen()) {
    await exitMobileFullscreen();
    return false;
  }
  await enterMobileFullscreen();
  return isFullscreen();
}

/** Đồng bộ các class mobile-touch / mobile-portrait / mobile-fullscreen trên thẻ html. */
export function bindMobileClasses(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const root = document.documentElement;
  const sync = () => {
    root.classList.toggle('mobile-touch', isTouchDevice());
    root.classList.toggle('mobile-portrait', isPortraitViewport(window.innerWidth, window.innerHeight));
    root.classList.toggle('mobile-fullscreen', isFullscreen());
  };
  sync();
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', sync);
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  return () => {
    window.removeEventListener('resize', sync);
    window.removeEventListener('orientationchange', sync);
    document.removeEventListener('fullscreenchange', sync);
    document.removeEventListener('webkitfullscreenchange', sync);
  };
}
