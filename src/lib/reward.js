/**
 * Reward pictures (Lee, Dec 23, 2026): when a family member reacts ❤️ Looks good or 🤠 Looking better!, she sees a
 * small painting with it, and they can text the same painting. Lee makes the paintings himself and approves each one.
 * No picture for 🧐 or 😳, and none for a very high or low reading: a reward stays a reward.
 */
import { tipLevel } from './reactText.js'

/** File names in public/rewards, by reaction. `alt` says what the painting shows. */
export const REWARDS = {
  heart: [
    { file: 'heart-flowers.jpg', alt: 'A painting of wildflowers in a jar on a sunny porch rail' },
    { file: 'heart-cardinal.jpg', alt: 'A painting of a red cardinal on a snowy pine branch at sunrise' },
    { file: 'heart-coffee.jpg', alt: 'A painting of a cup of coffee on a dock rail by a calm lake' },
    { file: 'heart-chair.jpg', alt: 'A painting of a rocking chair with a quilt on a porch in morning light' },
  ],
  better: [
    { file: 'better-hat.jpg', alt: 'A painting of a straw cowboy hat on a fence post at sunrise' },
    { file: 'better-boat.jpg', alt: 'A painting of a rowboat on a calm lake with a fish on the line' },
    { file: 'better-bike.jpg', alt: 'A painting of a blue bicycle leaning on a tree by a lake path' },
    { file: 'better-ribbon.jpg', alt: 'A painting of a gold ribbon tied to a fishing rod on a dock' },
  ],
}

/**
 * Seasonal paintings (Lee, Dec 23): on these reading days they take the place of the usual ones for ❤️ and 🤠.
 * Christmas 2026 = "this week and next week": Sunday Dec 20 to Saturday Jan 2.
 */
export const SEASONS = [
  {
    from: '2026-12-20', to: '2027-01-02',
    list: [
      { file: 'xmas-nativity.jpg', alt: 'A painting of the Nativity: Mary and Joseph beside the baby in the manger' },
      { file: 'xmas-church.jpg', alt: 'A painting of families walking to a snowy white church at Christmas' },
      { file: 'xmas-tree.jpg', alt: 'A painting of a Christmas tree with presents beside a fireplace' },
      { file: 'xmas-santa.jpg', alt: 'A painting of Santa holding a toy rocking horse' },
      { file: 'xmas-village.jpg', alt: 'A painting of a snowy Christmas village with a sleigh and two reindeer' },
      { file: 'xmas-yorkie.jpg', alt: 'A painting of a little Yorkie in a Santa hat beside a Christmas tree' },
    ],
  },
]

/** The seasonal list for a reading's day (YYYY-MM-DD), or null. */
export const seasonOf = (day) => SEASONS.find((s) => day && day >= s.from && day <= s.to)?.list || null

const hash = (text) => {
  let h = 0
  for (const ch of String(text || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return h
}

/** The painting for a reaction to a reading (the same one on her device and theirs), or null when there is none. */
export function rewardFor(emoji, reading) {
  if (!REWARDS[emoji]?.length || !reading) return null
  const list = seasonOf(reading.date) || REWARDS[emoji]
  const level = tipLevel(reading.sys, reading.dia)
  if (level === 'crisis' || level === 'low') return null
  const r = list[hash(reading.id) % list.length]
  return { ...r, src: `${import.meta.env?.BASE_URL || './'}rewards/${r.file}` }
}

/** Her card: the kindest reaction with a painting (❤️ first, then 🤠) and who sent it. Null when there is none. */
export function rewardOf(reading, reactions) {
  for (const emoji of ['heart', 'better']) {
    const from = (reactions || []).filter((r) => r.emoji === emoji)
    const pic = from.length ? rewardFor(emoji, reading) : null
    if (pic) return { emoji, pic, names: from.map((r) => r.name || 'A family member') }
  }
  return null
}

/** "Lee", "Lee and Ann", "Lee, Ann and Sam" */
export const nameList = (names) =>
  names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** Opens the share sheet with the painting and the words. → 'shared' | 'cancelled' | 'no' (this device can't). */
export async function sharePicture(pic, text) {
  try {
    const blob = await (await fetch(pic.src)).blob()
    const file = new File([blob], 'bp-diary-reward.jpg', { type: 'image/jpeg' })
    if (!navigator.canShare?.({ files: [file] })) return 'no'
    await navigator.share({ files: [file], text })
    return 'shared'
  } catch (e) {
    return e?.name === 'AbortError' ? 'cancelled' : 'no'
  }
}
