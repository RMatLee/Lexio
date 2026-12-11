import type { Modifier } from '@dnd-kit/core'

/** Keeps dragged slots moving straight up and down. */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })
