/**
 * Languages: English (the source), Russian and Kazakh.
 *
 * The screens are written in English. After React draws a screen, this module swaps every English
 * text on the page (and the placeholder / title of inputs and buttons) for the chosen language,
 * using the dictionary in ./i18n/dict.ts. Messages from the server (toasts) are
 * translated the same way. A text with no translation stays in English.
 *
 * Why this way: one dictionary per language, no change to the 30 screens, and a new screen is
 * translated by adding its texts to the dictionary.
 */
import { useSyncExternalStore } from 'react'
import { PATTERNS, W } from './i18n/dict'

export type Lang = 'en' | 'ru' | 'kk'
export const LANGS: { value: Lang; label: string; name: string }[] = [
  { value: 'en', label: 'EN', name: 'English' },
  { value: 'ru', label: 'RU', name: 'Русский' },
  { value: 'kk', label: 'KZ', name: 'Қазақша' },
]

let lang: Lang = (() => {
  const saved = localStorage.getItem('lang')
  return saved === 'ru' || saved === 'kk' ? saved : 'en'
})()
const listeners = new Set<() => void>()

export const getLang = () => lang
export function setLang(next: Lang) {
  lang = next
  localStorage.setItem('lang', next)
  document.documentElement.lang = next === 'kk' ? 'kk' : next
  retranslate()
  listeners.forEach((l) => l())
}
export function useLang() {
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => lang,
  )
}

/** Translate one English text to the current language. Spaces at the start and end stay. */
export function tr(text: string, to: Lang = lang): string {
  if (to === 'en') return text
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!
  const core = m[2]
  if (!core || !/[A-Za-z]/.test(core)) return text
  const words = W[to]
  let out = words[core]
  if (out === undefined) {
    for (const [re, ru, kk] of PATTERNS) {
      const hit = re.exec(core)
      if (!hit) continue
      const rep = to === 'ru' ? ru : kk
      // {x}: a word inside the text that is translated too, e.g. a status or a category
      out = typeof rep === 'string' ? core.replace(re, rep).replace(/\{([^{}]+)\}/g, (_, w: string) => words[w] ?? w) : rep(hit)
      break
    }
  }
  if (out === undefined) {
    if (debug) missing.add(core)
    return text
  }
  return m[1] + out + m[3]
}

// ---------------------------------------------------------------- page translation
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt']
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE'])
const source = new WeakMap<Node, string>() // the English text React wrote
const shown = new WeakMap<Node, string>() // the text this module put there
const attrSource = new WeakMap<Element, Record<string, string>>()
const attrShown = new WeakMap<Element, Record<string, string>>()
const missing = new Set<string>()
// texts with no translation yet: open the site with localStorage 'i18n-debug' = '1' and read window.i18nMissing
const debug = import.meta.env.DEV || localStorage.getItem('i18n-debug') === '1'
if (debug) (window as unknown as { i18nMissing: Set<string> }).i18nMissing = missing

function skipped(el: Element | null) {
  return !el || SKIP.has(el.tagName) || !!el.closest('[translate="no"]')
}

function doText(node: Text) {
  if (skipped(node.parentElement)) return
  const now = node.nodeValue ?? ''
  if (shown.get(node) !== now) source.set(node, now) // new text from React
  const out = tr(source.get(node)!)
  if (out !== now) node.nodeValue = out
  shown.set(node, out)
}

function doAttrs(el: Element) {
  if (skipped(el)) return
  const src = attrSource.get(el) ?? {}
  const vis = attrShown.get(el) ?? {}
  for (const a of ATTRS) {
    const now = el.getAttribute(a)
    if (now === null) continue
    if (vis[a] !== now) src[a] = now
    const out = tr(src[a])
    if (out !== now) el.setAttribute(a, out)
    vis[a] = out
  }
  attrSource.set(el, src)
  attrShown.set(el, vis)
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text)
  if (root.nodeType !== Node.ELEMENT_NODE) return
  doAttrs(root as Element)
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text)
    else doAttrs(n as Element)
  }
}

function retranslate() {
  walk(document.body)
  document.title = tr('Home Goods · Shop IS')
}

/** Start once: translate the page now and every change that React makes later. */
export function startTranslation() {
  document.documentElement.lang = lang
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') doText(r.target as Text)
      else if (r.type === 'attributes') doAttrs(r.target as Element)
      else r.addedNodes.forEach(walk)
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  retranslate()
}
