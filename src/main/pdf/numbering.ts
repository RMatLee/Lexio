import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  StandardFonts,
  degrees,
  rgb,
  EncryptedPDFError,
  type PDFPage
} from 'pdf-lib'

export const MAX_PAGES = 999
export const FONT_SIZE = 12
/**
 * Height of the strip reserved for the page number at the displayed bottom (0.6 in).
 * Every page's content is scaled down just enough to leave this strip empty, so the
 * number can never overlap anything on the page.
 */
export const FOOTER_BAND = 43.2
/** Distance of the number's baseline from the visible bottom edge (0.3 in). */
export const BOTTOM_MARGIN = 21.6

export class TooManyPagesError extends Error {
  constructor(total: number) {
    super(`The combined articles have ${total} pages. Lexio numbers up to ${MAX_PAGES} pages (001–999).`)
    this.name = 'TooManyPagesError'
  }
}

/** 1 -> "001", 102 -> "102". */
export function formatPageNumber(n: number): string {
  return String(n).padStart(3, '0')
}

/** Continuous 1-based page ranges for articles with the given page counts. */
export function computeRanges(pageCounts: number[]): { start: number; end: number }[] {
  const total = pageCounts.reduce((a, b) => a + b, 0)
  if (total > MAX_PAGES) throw new TooManyPagesError(total)
  let next = 1
  return pageCounts.map((count) => {
    const range = { start: next, end: next + count - 1 }
    next += count
    return range
  })
}

/** Loads a PDF, turning pdf-lib's errors into messages a user can act on. */
export async function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (e) {
    if (e instanceof EncryptedPDFError) {
      throw new Error('This PDF is password-protected or encrypted. Remove the protection and try again.')
    }
    throw new Error('This file could not be read as a PDF. It may be damaged.')
  }
}

export async function countPages(bytes: Uint8Array): Promise<number> {
  return (await loadPdf(bytes)).getPageCount()
}

type Rotation = 0 | 90 | 180 | 270

const fmt = (n: number): string => (Math.abs(n) < 1e-9 ? '0' : n.toFixed(4).replace(/\.?0+$/, ''))

/**
 * Scales the page's existing content toward its displayed top so an empty band of
 * FOOTER_BAND points opens at its displayed bottom. Content is clipped to the original
 * visible box so nothing that used to be hidden can show up in the band.
 * Returns the affine map [s, tx, ty] (x' = s·x + tx, y' = s·y + ty).
 */
function shrinkContent(doc: PDFDocument, page: PDFPage, rotation: Rotation): [number, number, number] {
  const { x, y, width: w, height: h } = page.getCropBox()
  // The band runs along the edge that is displayed at the bottom; scale about the
  // midpoint of the opposite edge so the content stays horizontally centered.
  const vertical = rotation === 0 || rotation === 180
  const s = vertical ? (h - FOOTER_BAND) / h : (w - FOOTER_BAND) / w
  const [px, py] = {
    0: [x + w / 2, y + h],
    90: [x, y + h / 2],
    180: [x + w / 2, y],
    270: [x + w, y + h / 2]
  }[rotation]
  const tx = px * (1 - s)
  const ty = py * (1 - s)

  const ctx = doc.context
  const prefix = ctx.register(
    ctx.stream(`q ${fmt(s)} 0 0 ${fmt(s)} ${fmt(tx)} ${fmt(ty)} cm ${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re W n\n`)
  )
  const suffix = ctx.register(ctx.stream('\nQ\n'))

  const raw = page.node.get(PDFName.of('Contents'))
  let existing: (PDFRef | PDFStream)[] = []
  if (raw instanceof PDFRef) {
    const target = ctx.lookup(raw)
    existing = target instanceof PDFArray ? (target.asArray() as PDFRef[]) : [raw]
  } else if (raw instanceof PDFArray) existing = raw.asArray() as PDFRef[]
  else if (raw instanceof PDFStream) existing = [ctx.register(raw)]
  page.node.set(PDFName.of('Contents'), ctx.obj([prefix, ...existing, suffix]))

  // Move link and other annotation hit areas along with the content they belong to.
  const annots = page.node.Annots()
  for (let i = 0; annots && i < annots.size(); i++) {
    const annot = annots.lookup(i)
    if (!annot || !('get' in annot)) continue
    for (const key of ['Rect', 'QuadPoints']) {
      const arr = (annot as unknown as { lookup(k: PDFName): unknown }).lookup(PDFName.of(key))
      if (!(arr instanceof PDFArray)) continue
      const mapped = arr.asArray().map((v, j) => {
        const n = (ctx.lookup(v) as PDFNumber).asNumber()
        return PDFNumber.of(j % 2 === 0 ? s * n + tx : s * n + ty)
      })
      ;(annot as unknown as { set(k: PDFName, v: unknown): void }).set(PDFName.of(key), ctx.obj(mapped))
    }
  }
  return [s, tx, ty]
}

/**
 * Stamps a 3-digit page number at the bottom center of every page, starting at
 * `startNumber`. Each page's content is first shrunk slightly to open an empty footer
 * band, and the number is drawn inside that band, so it never overlaps content.
 * Respects the crop box and the page's /Rotate so the number sits at the bottom
 * center as the page is displayed.
 */
export async function stampDocument(bytes: Uint8Array, startNumber: number): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  const font = await doc.embedFont(StandardFonts.TimesRoman)

  doc.getPages().forEach((page, i) => {
    const text = formatPageNumber(startNumber + i)
    const tw = font.widthOfTextAtSize(text, FONT_SIZE)
    const { x, y, width: w, height: h } = page.getCropBox()
    const rotation = (((page.getRotation().angle % 360) + 360) % 360) as Rotation

    shrinkContent(doc, page, rotation)

    // (px, py) is the text origin in unrotated page space; `angle` turns the text so
    // it reads left-to-right once the viewer applies /Rotate (clockwise).
    let px: number, py: number, angle: number
    switch (rotation) {
      case 90: // displayed bottom = right edge
        px = x + w - BOTTOM_MARGIN
        py = y + h / 2 - tw / 2
        angle = 90
        break
      case 180: // displayed bottom = top edge
        px = x + w / 2 + tw / 2
        py = y + h - BOTTOM_MARGIN
        angle = 180
        break
      case 270: // displayed bottom = left edge
        px = x + BOTTOM_MARGIN
        py = y + h / 2 + tw / 2
        angle = 270
        break
      default:
        px = x + w / 2 - tw / 2
        py = y + BOTTOM_MARGIN
        angle = 0
    }

    page.drawText(text, { x: px, y: py, size: FONT_SIZE, font, color: rgb(0, 0, 0), rotate: degrees(angle) })
  })

  return doc.save({ useObjectStreams: true })
}

/** Concatenates already-stamped PDFs into a single document. */
export async function combineDocuments(parts: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  for (const bytes of parts) {
    const src = await loadPdf(bytes)
    const pages = await out.copyPages(src, src.getPageIndices())
    pages.forEach((p) => out.addPage(p))
  }
  return out.save({ useObjectStreams: true })
}
