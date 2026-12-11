import { PDFDocument, StandardFonts, degrees, rgb, EncryptedPDFError } from 'pdf-lib'

export const MAX_PAGES = 999
export const FONT_SIZE = 12
/** Distance of the number's baseline from the visible bottom edge (0.5 in). */
export const BOTTOM_MARGIN = 36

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

/**
 * Stamps a 3-digit page number at the bottom center of every page, starting at
 * `startNumber`. Respects the crop box and the page's /Rotate so the number sits
 * at the bottom center as the page is displayed.
 */
export async function stampDocument(bytes: Uint8Array, startNumber: number): Promise<Uint8Array> {
  const doc = await loadPdf(bytes)
  const font = await doc.embedFont(StandardFonts.TimesRoman)

  doc.getPages().forEach((page, i) => {
    const text = formatPageNumber(startNumber + i)
    const tw = font.widthOfTextAtSize(text, FONT_SIZE)
    const { x, y, width: w, height: h } = page.getCropBox()
    const rotation = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270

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
