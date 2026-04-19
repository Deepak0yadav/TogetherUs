export function detectTabletLikeDevice() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  const viewportWidth = Math.min(
    window.innerWidth || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
  );
  const viewportHeight = Math.min(
    window.innerHeight || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.height || Number.MAX_SAFE_INTEGER,
  );

  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
  const ipadOsDesktopMode =
    platform === "MacIntel" && maxTouchPoints > 1;
  const explicitTabletUa =
    /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua);

  const isTabletSizedViewport =
    viewportWidth >= 768 &&
    viewportWidth <= 1366 &&
    viewportHeight >= 700;

  const likelyTabletViewport =
    viewportWidth >= 768 &&
    viewportWidth <= 1180 &&
    viewportHeight >= 700;

  return Boolean(
    isTabletSizedViewport &&
      (
        coarsePointer ||
        explicitTabletUa ||
        ipadOsDesktopMode ||
        likelyTabletViewport
      ),
  );
}
