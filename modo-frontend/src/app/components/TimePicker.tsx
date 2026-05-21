import { useRef, useEffect, useCallback, useState } from "react";
import { motion } from "motion/react";
import { Clock } from "lucide-react";

interface TimePickerProps {
  value: string | null;
  onChange: (time: string | null) => void;
  compact?: boolean;
}

const ITEM_H = 32;
const VISIBLE = 5;
const WINDOW_H = ITEM_H * VISIBLE;
const PADDING = ITEM_H * Math.floor(VISIBLE / 2);

function WheelColumn({ items, selected, onSelect }: {
  items: number[];
  selected: number;
  onSelect: (v: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const animRef = useRef<number>(0);
  const [dragStart, setDragStart] = useState<{ y: number; top: number } | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  const scrollTo = useCallback((idx: number, animate: boolean) => {
    const el = ref.current;
    if (!el) return;
    const target = idx * ITEM_H;

    if (!animate) {
      el.scrollTop = target;
      return;
    }

    cancelAnimationFrame(animRef.current);
    const start = el.scrollTop;
    const diff = target - start;
    if (Math.abs(diff) < 1) { el.scrollTop = target; return; }

    const duration = 200;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      el.scrollTop = start + diff * ease;
      if (p < 1) animRef.current = requestAnimationFrame(step);
    };
    animRef.current = requestAnimationFrame(step);
  }, []);

  // initial scroll
  useEffect(() => {
    const idx = items.indexOf(selected);
    if (idx >= 0) scrollTo(idx, false);
  }, [selected, items, scrollTo]);

  // non-passive wheel listener to block page scroll
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : e.deltaY < 0 ? -1 : 0;
      if (dir === 0) return;
      const curIdx = Math.round(el.scrollTop / ITEM_H);
      const next = Math.max(0, Math.min(items.length - 1, curIdx + dir));
      scrollTo(next, true);
      if (items[next] !== selectedRef.current) onSelect(items[next]);
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [items, onSelect, scrollTo]);

  const snapNearest = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const idx = Math.round(el.scrollTop / ITEM_H);
    const clamped = Math.max(0, Math.min(items.length - 1, idx));
    scrollTo(clamped, true);
    if (items[clamped] !== selected) onSelect(items[clamped]);
  }, [items, selected, onSelect, scrollTo]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(animRef.current);
    setDragStart({ y: e.clientY, top: el.scrollTop });
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragStart) return;
    const el = ref.current;
    if (!el) return;
    el.scrollTop = dragStart.top - (e.clientY - dragStart.y);
  }, [dragStart]);

  const handlePointerUp = useCallback(() => {
    setDragStart(null);
    snapNearest();
  }, [snapNearest]);

  return (
    <div className="relative select-none" style={{ height: WINDOW_H }}>
      {/* center highlight */}
      <div
        className="pointer-events-none absolute inset-x-0 z-10 rounded-lg border border-orange-200/60 bg-orange-50/40"
        style={{ top: PADDING, height: ITEM_H }}
      />
      {/* fade edges */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-7 bg-gradient-to-b from-white/90 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-7 bg-gradient-to-t from-white/90 to-transparent" />

      <div
        ref={ref}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="h-full overflow-hidden cursor-grab active:cursor-grabbing"
        style={{ paddingTop: PADDING, paddingBottom: PADDING }}
      >
        {items.map((v) => {
          const active = v === selected;
          return (
            <div
              key={v}
              className="flex items-center justify-center"
              style={{ height: ITEM_H }}
              onClick={() => { onSelect(v); scrollTo(items.indexOf(v), true); }}
            >
              <span
                className={`text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-transparent"
                    : "text-stone-400"
                }`}
              >
                {String(v).padStart(2, "0")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

export function TimePicker({ value, onChange, compact }: TimePickerProps) {
  const currentHour = value ? parseInt(value.split(":")[0]) : 9;
  const currentMinute = value ? parseInt(value.split(":")[1]) : 0;

  const buildTime = (h: number, m: number) => {
    onChange(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.97 }}
      transition={{ duration: 0.15 }}
      className={`overflow-hidden rounded-2xl border border-orange-100 bg-white/95 shadow-lg shadow-orange-200/20 backdrop-blur ${compact ? "p-2" : "p-3"}`}
    >
      <div className="mb-1.5 flex items-center gap-1.5 px-1">
        <Clock className="h-3 w-3 text-orange-400" />
        <span className="text-[10px] tracking-wider text-orange-400/80 uppercase">选择时间</span>
        <span className="ml-auto rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-2 py-0.5 text-[11px] font-medium text-white">
          {String(currentHour).padStart(2, "0")}:{String(currentMinute).padStart(2, "0")}
        </span>
      </div>

      <div className="flex gap-1">
        <div className="flex-1">
          <div className="mb-1 text-center text-[10px] text-stone-400">时</div>
          <WheelColumn items={HOURS} selected={currentHour} onSelect={(h) => buildTime(h, currentMinute)} />
        </div>
        <div className="w-px bg-orange-100" style={{ height: WINDOW_H }} />
        <div className="flex-1">
          <div className="mb-1 text-center text-[10px] text-stone-400">分</div>
          <WheelColumn items={MINUTES} selected={currentMinute} onSelect={(m) => buildTime(currentHour, m)} />
        </div>
      </div>
    </motion.div>
  );
}
