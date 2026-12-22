let activeLocks = 0;
let savedBodyOverflowY: string | null = null;
let savedHtmlOverflowY: string | null = null;

/**
 * Reference-counted viewport scroll lock that locks overflowY on BOTH <html> and <body>
 * while leaving overflow-x: clip intact (preserving position: sticky and preventing
 * viewport scroll bleed behind drawers/modals on desktop & mobile).
 */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  if (activeLocks === 0) {
    savedHtmlOverflowY = document.documentElement.style.overflowY;
    savedBodyOverflowY = document.body.style.overflowY;
    document.documentElement.style.overflowY = "hidden";
    document.body.style.overflowY = "hidden";
  }
  activeLocks++;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.documentElement.style.overflowY = savedHtmlOverflowY ?? "";
      document.body.style.overflowY = savedBodyOverflowY ?? "";
      savedHtmlOverflowY = null;
      savedBodyOverflowY = null;
    }
  };
}
