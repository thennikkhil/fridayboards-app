import type { LiveList, LiveMap, LiveObject, LsonObject } from '@liveblocks/client';
import type { BoardShape, ShapeColor } from './board-shapes';
import type { DrawingStyle, DrawingTool } from './board-drawing';
import type { ErasureCut } from './board-eraser';
export type Layer = {
  kind: 'path' | BoardShape | 'text' | 'note' | 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  text?: string;
  textBox?: boolean;
  shapeColor?: ShapeColor;
  fileId?: string;
  fileName?: string;
  points?: number[]; // flat [x,y,x,y...] relative to (x,y), paths only
  pathWidth?: number; // original point bounds before resizing
  pathHeight?: number;
  drawingTool?: DrawingTool;
  strokeWidth?: number;
  erasures?: LiveList<ErasureCut>;
  createdAt: number;
};

export type WidgetLayer = {
  widgetType: string
  x: number; y: number; w: number; h: number
  title: string
  isCollapsed: boolean
  isLocked: boolean
  createdBy: string
  z: number
  data: LiveObject<LsonObject>
}

declare global {
  interface Liveblocks {
    Presence: {
      cursor: { x: number; y: number } | null;
      pen: number[] | null;
      penStyle?: DrawingStyle | null;
      selection: string[];
    };
    Storage: { layers: LiveMap<string, LiveObject<Layer>>; widgets?: LiveMap<string, LiveObject<WidgetLayer>> };
    UserMeta: { id: string; info: { name: string; color: string } };
  }
}
