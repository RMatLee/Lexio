import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { restrictToVerticalAxis } from './restrictToVerticalAxis'
import ArticleSlot from './ArticleSlot'
import type { Slot } from '../types'
import type { PageRange } from '../../../shared/types'

interface Props {
  slots: Slot[]
  ranges: Map<string, PageRange> | null
  rangesStale: boolean
  disabled: boolean
  onReorder: (slots: Slot[]) => void
  onPick: (slotId: string) => void
  onDropFiles: (files: File[], slotId: string) => void
  onRemove: (slotId: string) => void
}

export default function SlotList({ slots, ranges, rangesStale, disabled, onReorder, ...slotHandlers }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = slots.findIndex((s) => s.id === active.id)
    const to = slots.findIndex((s) => s.id === over.id)
    onReorder(arrayMove(slots, from, to))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
      <SortableContext items={slots.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2.5">
          {slots.map((slot, i) => (
            <ArticleSlot
              key={slot.id}
              slot={slot}
              index={i}
              range={ranges?.get(slot.id)}
              rangeStale={rangesStale}
              disabled={disabled}
              {...slotHandlers}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
