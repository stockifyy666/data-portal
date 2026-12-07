// Stockifyy editorial design tokens (direction: a PSX yearbook). Used by the Dashboard and the Knowledge Base.
// Quiet chrome, an editorial serif for headlines and figures, gold only where it means something.
// Design pass: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.

import { Carlito } from 'next/font/google'

/** Headline font: page headlines and figures only, never labels or buttons */
// TRIAL: Calibri in place of Newsreader, to compare the look (Poppins, Inter, Montserrat, Helvetica tried before). To go back, restore this:
//   import { Newsreader } from 'next/font/google'
//   export const serif = Newsreader({
//     subsets: ['latin'], weight: ['400', '500'], display: 'swap',
//     adjustFontFallback: false, fallback: ['Georgia', 'Times New Roman', 'serif'],
//   })
// Calibri is a Microsoft system font (Windows, and Macs with Office). Everyone else gets
// Carlito, a free font drawn to the same shapes and widths, loaded from Google Fonts.
const carlito = Carlito({ subsets: ['latin'], weight: ['400', '700'], display: 'swap', variable: '--font-carlito' })
// Calibri has no medium weight (only 400 and 700), so a hair-thin stroke in the text's own
// colour makes headlines a touch heavier than regular. Raise to 0.4px for more, 0 for none.
export const serif = { className: `${carlito.variable} font-[Calibri,var(--font-carlito),Arial,sans-serif] [-webkit-text-stroke:0.25px_currentColor]` }
/** Serif figures with lining, tabular numerals */
export const FIG = `${serif.className} [font-variant-numeric:lining-nums_tabular-nums]`

/** Brand gold on dark; its darker shade on light so text keeps 4.5:1 */
export const ACCENT       = 'text-[#986300] dark:text-[#FEA500]'
export const ACCENT_HOVER = 'group-hover:text-[#986300] dark:group-hover:text-[#FEA500]'
/** One easing curve for every transition */
export const EASE  = 'ease-[cubic-bezier(0.22,1,0.36,1)]'
export const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEA500]'
/** Quiet dashed / dotted rule colour */
export const HAIR  = 'color-mix(in srgb, var(--text-secondary) 22%, transparent)'
/** Depth: soft neutral shadow on light, a faint top highlight on dark */
export const RAISED = 'shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
/** Raised card surface used across the Knowledge Base */
export const PANEL = `rounded-2xl border border-[var(--bg-border)] bg-[var(--bg-card)] ${RAISED}`
