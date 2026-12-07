export const COMMAND_PALETTE_OPEN_EVENT = "seu:open-command-palette";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(COMMAND_PALETTE_OPEN_EVENT));
  }
}
