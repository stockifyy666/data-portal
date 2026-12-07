// Stockifyy editorial design tokens (direction: a PSX yearbook). Used by the Dashboard and the Knowledge Base.
// Quiet chrome, an editorial serif for headlines and figures, gold only where it means something.
// Design pass: unslop by Damir Sokolovsky (@heydamir), CC BY 4.0.

/** Headline font: page headlines and figures only, never labels or buttons */
// TRIAL: Helvetica in place of Newsreader, to compare the look (Poppins, Inter, Montserrat tried before). To go back, restore this:
//   import { Newsreader } from 'next/font/google'
//   export const serif = Newsreader({
//     subsets: ['latin'], weight: ['400', '500'], display: 'swap',
//     adjustFontFallback: false, fallback: ['Georgia', 'Times New Roman', 'serif'],
//   })
// Helvetica is a system font (not on Google Fonts): Macs and iPhones have it; Windows and
// Android don't, so they show Arial, its closest common stand-in.
export const serif = { className: "font-['Helvetica_Neue',Helvetica,Arial,sans-serif]" }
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
