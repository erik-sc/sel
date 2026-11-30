/**
 * Which variant of a sound plays next: any of them at random, but never the one that played
 * last when there are two or more ("usa todos, variando"). Pure: the random number comes in.
 */

/**
 * @param count how many variants the event has
 * @param last the variant played last for this event, or null
 * @param random a number in [0, 1), as Math.random gives
 * @returns the variant's index, or -1 when there is none
 */
export function pickVariant(count: number, last: number | null, random: () => number): number {
  if (count <= 0) return -1
  if (count === 1) return 0
  const clamp = (value: number, max: number): number => Math.min(max - 1, Math.max(0, Math.floor(value * max)))
  if (last === null || last < 0 || last >= count) return clamp(random(), count)
  // One of the others: draw among count - 1 and step over the last one.
  const index = clamp(random(), count - 1)
  return index >= last ? index + 1 : index
}
