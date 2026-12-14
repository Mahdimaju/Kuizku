"use client";

const STEPS = [
  { short: "Monitoring", index: 0 },
  { short: "Backup", index: 1 },
  { short: "DRP", index: 2 },
  { short: "RPO", index: 3 },
  { short: "RTO", index: 4 },
] as const;

interface TimelineProgressProps {
  activeIndex: number;
  completedThrough?: number;
  emphasis?: "crisis" | "normal";
}

export function TimelineProgress({
  activeIndex,
  completedThrough = -1,
  emphasis = "crisis",
}: TimelineProgressProps) {
  return (
    <div
      className="w-full"
      role="group"
      aria-label="Progres topik kuis Kelompok 3"
    >
      <div className="relative flex items-center justify-between">
        <div
          aria-hidden="true"
          className="absolute left-4 right-4 top-4 h-0.5 bg-[#d6d0c4]"
        />
        {STEPS.map((step) => {
          const isActive = step.index === activeIndex;
          const isDone = step.index <= completedThrough && !isActive;

          const circleClass = isActive
            ? emphasis === "crisis"
              ? "bg-[#c2410c] text-white border-[#c2410c] ring-4 ring-[#fceee8]"
              : "bg-[#115e59] text-white border-[#115e59] ring-4 ring-[#e6f2f1]"
            : isDone
            ? "bg-[#115e59] text-white border-[#115e59]"
            : "bg-white text-[#57534e] border-[#78716c]";

          return (
            <div
              key={step.index}
              className="relative z-10 flex flex-col items-center gap-1.5"
            >
              <span
                aria-current={isActive ? "step" : undefined}
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${circleClass}`}
              >
                {step.index + 1}
              </span>
              <span
                className={`hidden text-xs sm:block ${
                  isActive
                    ? "font-semibold text-[#1c1917]"
                    : "font-medium text-[#57534e]"
                }`}
              >
                {step.short}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
