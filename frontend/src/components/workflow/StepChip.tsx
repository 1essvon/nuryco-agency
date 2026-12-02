import { ChevronRight } from 'lucide-react'

/** Small "1 … › 2 … › 3 …" guide chip used in Figma page headers (FH-10, FH-11). */
export default function StepChip({ steps }: { steps: string[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1.5 rounded-full border border-[#C4B5FD] bg-[#F3EEFD] px-2 py-1 text-[11px] font-semibold text-[#6C2BD9]">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#6C2BD9] text-[10px] text-white">{i + 1}</span>
          {s}
          {i < steps.length - 1 && <ChevronRight size={12} />}
        </li>
      ))}
    </ol>
  )
}
