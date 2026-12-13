import React from 'react';
import { FLORA_SPECIES } from '../world/floraData';
import type { BouquetItem, FloraSpeciesId } from '../world/types';

interface BouquetVisualProps {
  items: BouquetItem[];
}

function BlossomSvg({ speciesId, x, y, scale }: { speciesId: FloraSpeciesId; x: number; y: number; scale: number }) {
  const color = FLORA_SPECIES[speciesId]?.swatchHex ?? '#f4c430';

  if (speciesId === 'drumstick-primula') {
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        {[0, 60, 120, 180, 240, 300].map((deg) => (
          <circle
            key={deg}
            cx={Math.cos((deg * Math.PI) / 180) * 5}
            cy={Math.sin((deg * Math.PI) / 180) * 5}
            r={3.5}
            fill={color}
          />
        ))}
        <circle cx={0} cy={0} r={4} fill="#b796f8" />
        <circle cx={0} cy={0} r={1.6} fill="#f7e38c" />
      </g>
    );
  }

  if (speciesId === 'brahma-kamal') {
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        <ellipse cx={-4.5} cy={1} rx={4.5} ry={8.5} transform="rotate(-22 -4.5 1)" fill={color} opacity={0.92} />
        <ellipse cx={4.5} cy={1} rx={4.5} ry={8.5} transform="rotate(22 4.5 1)" fill={color} opacity={0.92} />
        <ellipse cx={0} cy={0} rx={4.5} ry={9.5} fill="#eef3dc" />
        <circle cx={0} cy={1.5} r={3.2} fill="#5e2d55" />
      </g>
    );
  }

  // Cupped 5-petal blossom (Blue Poppy, Cinquefoil, Anemone, Rhododendron)
  const petalCount = speciesId === 'blue-poppy' ? 4 : 5;
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {Array.from({ length: petalCount }).map((_, idx) => {
        const ang = (idx / petalCount) * 360;
        return (
          <ellipse
            key={idx}
            cx={0}
            cy={-6}
            rx={4.6}
            ry={6.4}
            transform={`rotate(${ang})`}
            fill={color}
            opacity={0.95}
          />
        );
      })}
      <circle cx={0} cy={0} r={2.8} fill="#f5c842" />
    </g>
  );
}

/**
 * Hand-arranged inline botanical SVG bouquet that grows as she touches and gathers wildflowers.
 */
export const BouquetVisual: React.FC<BouquetVisualProps> = ({ items }) => {
  // Fan positions arranged naturally in an organic hand-tied spray
  const slots: { x: number; y: number; ctrlX: number; scale: number }[] = [
    { x: 64, y: 24, ctrlX: 64, scale: 1.05 },
    { x: 46, y: 31, ctrlX: 54, scale: 0.96 },
    { x: 82, y: 31, ctrlX: 74, scale: 0.96 },
    { x: 32, y: 44, ctrlX: 46, scale: 0.92 },
    { x: 96, y: 44, ctrlX: 82, scale: 0.92 },
    { x: 54, y: 40, ctrlX: 59, scale: 0.95 },
    { x: 74, y: 40, ctrlX: 69, scale: 0.95 },
    { x: 40, y: 55, ctrlX: 50, scale: 0.88 },
    { x: 88, y: 55, ctrlX: 78, scale: 0.88 },
    { x: 64, y: 48, ctrlX: 64, scale: 0.95 },
    { x: 24, y: 58, ctrlX: 42, scale: 0.84 },
    { x: 104, y: 58, ctrlX: 86, scale: 0.84 },
  ];

  return (
    <svg
      viewBox="0 0 128 112"
      className="w-24 h-20 shrink-0"
      role="img"
      aria-label={`Wildflower bouquet with ${items.length} blossoms`}
    >
      {/* Delicate stems curving into silk wrap */}
      {items.slice(0, 12).map((item, idx) => {
        const s = slots[idx];
        return (
          <path
            key={`stem-${item.uid}`}
            d={`M ${s.x} ${s.y} Q ${s.ctrlX} 68 64 98`}
            fill="none"
            stroke="#59835b"
            strokeWidth={1.7}
            strokeLinecap="round"
          />
        );
      })}

      {/* Soft alpine fern foliage accents */}
      {items.length > 0 && (
        <g fill="#3f6e48" opacity={0.85}>
          <ellipse cx={45} cy={65} rx={11} ry={4} transform="rotate(-38 45 65)" />
          <ellipse cx={83} cy={65} rx={11} ry={4} transform="rotate(38 83 65)" />
          <ellipse cx={64} cy={62} rx={9} ry={3.5} transform="rotate(-90 64 62)" />
        </g>
      )}

      {/* Collected blossoms */}
      {items.slice(0, 12).map((item, idx) => {
        const s = slots[idx];
        return (
          <BlossomSvg
            key={item.uid}
            speciesId={item.speciesId}
            x={s.x}
            y={s.y}
            scale={s.scale}
          />
        );
      })}

      {/* Silk ribbon tie */}
      {items.length > 0 ? (
        <g>
          <path d="M 55 84 Q 64 88 73 84 L 71 91 Q 64 94 57 91 Z" fill="#e5d3b3" />
          <path d="M 60 88 L 52 103" stroke="#d9c19a" strokeWidth={2.2} strokeLinecap="round" />
          <path d="M 68 88 L 76 103" stroke="#d9c19a" strokeWidth={2.2} strokeLinecap="round" />
        </g>
      ) : (
        <g opacity={0.45}>
          <circle cx={64} cy={52} r={24} fill="none" stroke="#9ab4a2" strokeDasharray="3 4" />
          <path d="M 64 42 L 64 62 M 54 52 L 74 52" stroke="#9ab4a2" strokeWidth={1.5} strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
