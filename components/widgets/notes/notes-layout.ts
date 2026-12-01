export function notesLayout(width: number, height: number, zoom: number) {
  const screenWidth = Math.max(1, width * zoom);
  const screenHeight = Math.max(1, height * zoom);
  const growth = Math.max(screenWidth / 420, screenHeight / 480);

  // Size the note as it appears on screen, then account for the board's transform.
  const toolbarSize = Math.min(26, Math.max(12, 13 * growth), screenWidth / 22, screenHeight / 6);
  const textSize = Math.min(36, Math.max(15, 16 * growth), screenWidth / 10, screenHeight / 5);

  return {
    toolbarSize: toolbarSize / zoom,
    textSize: textSize / zoom,
  };
}
