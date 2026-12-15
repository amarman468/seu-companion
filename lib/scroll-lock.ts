let activeLocks = 0;
let savedOverflow: string | null = null;

/**
 * Reference-counted body scroll lock so stacked overlays (e.g., PublicNavbar mobile drawer
 * + CommandPalette or modal + CommandPalette) never clobber each other or leave scroll stuck.
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  if (activeLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeLocks++;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.body.style.overflow = savedOverflow ?? "";
      savedOverflow = null;
    }
  };
}
