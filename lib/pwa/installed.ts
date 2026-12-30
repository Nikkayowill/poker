export interface WindowKind {
  /** `(display-mode: standalone)`: an installed app with the phone's status bar. */
  standalone: boolean;
  /** `(display-mode: fullscreen)`: an installed app without it, but also F11, and a page that asked for full screen. */
  fullscreen: boolean;
  /** Whether something on the page asked for full screen itself. */
  askedForFullscreen: boolean;
  /** Whether a finger is the main pointer. F11 needs a keyboard, and belongs to a computer. */
  touch: boolean;
  /** Safari's own word for a page opened from the home screen. */
  iosHomeScreen: boolean;
}

/** Whether this window is the installed app and not a browser tab. */
export function isInstalledWindow(kind: WindowKind): boolean {
  if (kind.standalone || kind.iosHomeScreen) return true;
  return kind.fullscreen && !kind.askedForFullscreen && kind.touch;
}

/** The same, asked of the page. Browser only. */
export function openedAsApp(): boolean {
  const matches = (query: string) => window.matchMedia(query).matches;
  return isInstalledWindow({
    standalone: matches("(display-mode: standalone)"),
    fullscreen: matches("(display-mode: fullscreen)"),
    askedForFullscreen: !!document.fullscreenElement,
    touch: matches("(pointer: coarse)"),
    iosHomeScreen: (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
  });
}
