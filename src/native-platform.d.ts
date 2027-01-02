// Capacitor injects this optional bridge into packaged WebViews only.
// The ordinary browser build does not need the native runtime dependency.
interface Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}
