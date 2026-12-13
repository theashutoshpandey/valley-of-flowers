import React, { useEffect, useRef, useState } from 'react';

interface MobileWalkJoystickProps {
  hidden: boolean;
  onInteractStart: () => void;
  onMove: (fwd: number, strafe: number) => void;
}

/**
 * Touch thumb-pad rendered strictly on mobile viewports (< 768px) in Walk Mode.
 * Supports simultaneous dual-thumb walking + looking around without interfering with desktop.
 */
export const MobileWalkJoystick: React.FC<MobileWalkJoystickProps> = ({
  hidden,
  onInteractStart,
  onMove,
}) => {
  const [thumb, setThumb] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ cx: number; cy: number }>({ cx: 0, cy: 0 });
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  // Ensure movement always stops cleanly if component unmounts or hides
  useEffect(() => {
    if (hidden && pointerIdRef.current !== null) {
      pointerIdRef.current = null;
      setThumb({ x: 0, y: 0 });
      onMoveRef.current(0, 0);
    }
  }, [hidden]);

  useEffect(() => {
    return () => {
      onMoveRef.current(0, 0);
    };
  }, []);

  const updateFromPointer = (clientX: number, clientY: number, width: number) => {
    const maxR = Math.max(28, width * 0.31);
    const dx = clientX - originRef.current.cx;
    const dy = clientY - originRef.current.cy;
    const len = Math.hypot(dx, dy);
    const clampedX = len > maxR ? (dx / len) * maxR : dx;
    const clampedY = len > maxR ? (dy / len) * maxR : dy;
    setThumb({ x: clampedX, y: clampedY });
    onMove(-clampedY / maxR, clampedX / maxR);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onInteractStart();
    const rect = e.currentTarget.getBoundingClientRect();
    originRef.current = { cx: rect.left + rect.width * 0.5, cy: rect.top + rect.height * 0.5 };
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY, rect.width);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    updateFromPointer(e.clientX, e.clientY, rect.width);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setThumb({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const isActive = thumb.x !== 0 || thumb.y !== 0;

  return (
    <div
      className={`md:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-4 z-20 flex flex-col items-center gap-1 select-none transition-opacity duration-200 ${
        hidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div
        role="application"
        aria-label="Mobile walk joystick — drag to walk along the valley trail"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-28 h-28 rounded-full bg-[#0c1512]/80 border shadow-xl touch-none flex items-center justify-center cursor-grab active:cursor-grabbing transition-colors ${
          isActive ? 'border-emerald-300/55' : 'border-white/20'
        }`}
      >
        <span className="absolute top-2 text-[9px] font-medium text-stone-400 pointer-events-none">
          ▲
        </span>
        <span className="absolute bottom-2 text-[9px] font-medium text-stone-400 pointer-events-none">
          ▼
        </span>
        <span className="absolute left-2.5 text-[9px] font-medium text-stone-400 pointer-events-none">
          ◀
        </span>
        <span className="absolute right-2.5 text-[9px] font-medium text-stone-400 pointer-events-none">
          ▶
        </span>
        <div
          className="w-11 h-11 rounded-full bg-[#245c46] border border-emerald-300/65 shadow-md pointer-events-none transition-transform duration-75"
          style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
        />
      </div>
      <span className="text-[10px] font-medium text-stone-200/90 bg-[#0c1512]/80 px-2 py-0.5 rounded-md border border-white/10">
        Drag to Walk
      </span>
    </div>
  );
};
