import { Avatar } from '@/components/ui/kit'

/** Overlapping avatars (Figma project / brief cards). */
export default function AvatarStack({ people, max = 3, size = 28, ring = '#FFFFFF' }: { people: Array<{ id: string; name: string }>; max?: number; size?: number; ring?: string }) {
  if (people.length === 0) return null
  return (
    <span className="flex items-center">
      {people.slice(0, max).map((p, i) => (
        <span key={p.id} className="rounded-full" style={{ marginLeft: i ? -5 : 0, boxShadow: `0 0 0 2px ${ring}` }}>
          <Avatar name={p.name} size={size} />
        </span>
      ))}
      {people.length > max && <span className="ml-1 text-xs font-semibold text-[#475569]">+{people.length - max}</span>}
    </span>
  )
}
