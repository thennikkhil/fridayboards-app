export type DrawingTool = 'pen' | 'pencil';

export type DrawingStyle = {
  tool: DrawingTool;
  color: string;
  width: number;
};

export const MAX_STROKE_WIDTH = 24;
export const DEFAULT_DRAWING_STYLE: DrawingStyle = { tool: 'pen', color: '#24231f', width: 5 };
export const DRAWING_COLORS = [
  { label: 'Black', value: '#24231f' },
  { label: 'Blue', value: '#345fa1' },
  { label: 'Green', value: '#326957' },
  { label: 'Gold', value: '#a26a28' },
  { label: 'Coral', value: '#b24d48' },
  { label: 'Purple', value: '#7255a2' },
] as const;
