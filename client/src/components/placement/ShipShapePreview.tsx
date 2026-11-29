import React from 'react';
import {
  SHIP_DEFINITIONS,
  transformShipShape,
  type Rotation,
  type ShipClassId,
} from '@naval-command/shared';

interface ShipShapePreviewProps {
  classId: ShipClassId;
  rotation?: Rotation;
  flipped?: boolean;
  cellSize?: number;
  dimmed?: boolean;
}

export const ShipShapePreview: React.FC<ShipShapePreviewProps> = ({
  classId,
  rotation = 0,
  flipped = false,
  cellSize = 11,
  dimmed = false,
}) => {
  const def = SHIP_DEFINITIONS[classId];
  const cells = transformShipShape(classId, rotation, flipped);
  const rows = Math.max(...cells.map((c) => c.offset.r)) + 1;
  const cols = Math.max(...cells.map((c) => c.offset.c)) + 1;

  const map = new Map<string, number>();
  for (const item of cells) {
    map.set(`${item.offset.r},${item.offset.c}`, item.maxHp);
  }

  return (
    <div
      className={`inline-grid gap-[2px] ${dimmed ? 'opacity-45' : ''}`}
      style={{
        gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
      }}
    >
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((__, c) => {
          const maxHp = map.get(`${r},${c}`);
          if (!maxHp) {
            return <div key={`${r}-${c}`} style={{ width: cellSize, height: cellSize }} />;
          }
          return (
            <div
              key={`${r}-${c}`}
              style={{
                width: cellSize,
                height: cellSize,
                backgroundColor: maxHp > 1 ? '#f59e0b' : def.color,
              }}
              className="rounded-[2px]"
            />
          );
        })
      )}
    </div>
  );
};
