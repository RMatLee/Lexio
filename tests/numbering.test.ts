import { describe, expect, it } from 'vitest'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, degrees } from 'pdf-lib'
// pdfjs v3 legacy build runs in Node with a fake worker.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.js'
import {
  BOTTOM_MARGIN,
  FONT_SIZE,
  FOOTER_BAND,
  TooManyPagesError,
  combineDocuments,
  computeRanges,
  formatPageNumber,
  stampDocument
} from '../src/main/pdf/numbering'

async function makePdf(pages: number, opts: { rotate?: number; cropBox?: [number, number, number, number] } = {}) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([612, 792])
    if (opts.rotate) p.setRotation(degrees(opts.rotate))
    if (opts.cropBox) p.setCropBox(...opts.cropBox)
  }
  return doc.save()
}

interface Found {
  str: string
  x: number
  y: number
}

/** Returns, per page, every text run with its position in PDF user space. */
async function extract(bytes: Uint8Array): Promise<Found[][]> {
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
  const out: Found[][] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const items = content.items as { str?: string; transform: number[] }[]
    out.push(items.filter((it) => it.str?.trim()).map((it) => ({ str: it.str!, x: it.transform[4], y: it.transform[5] })))
  }
  return out
}

describe('formatPageNumber', () => {
  it('pads to 3 digits', () => {
    expect(formatPageNumber(1)).toBe('001')
    expect(formatPageNumber(42)).toBe('042')
    expect(formatPageNumber(102)).toBe('102')
    expect(formatPageNumber(999)).toBe('999')
  })
})

describe('computeRanges', () => {
  it('continues numbering across articles', () => {
    expect(computeRanges([5, 5])).toEqual([
      { start: 1, end: 5 },
      { start: 6, end: 10 }
    ])
    expect(computeRanges([3, 1, 200])).toEqual([
      { start: 1, end: 3 },
      { start: 4, end: 4 },
      { start: 5, end: 204 }
    ])
  })
  it('allows exactly 999 pages and rejects more', () => {
    expect(computeRanges([500, 499])[1].end).toBe(999)
    expect(() => computeRanges([500, 500])).toThrow(TooManyPagesError)
  })
})

describe('stampDocument', () => {
  it('numbers article 2 from 006 when article 1 has 5 pages', async () => {
    const [r1, r2] = computeRanges([5, 5])
    const a1 = await extract(await stampDocument(await makePdf(5), r1.start))
    const a2 = await extract(await stampDocument(await makePdf(5), r2.start))
    expect(a1.map((p) => p.map((t) => t.str).join(''))).toEqual(['001', '002', '003', '004', '005'])
    expect(a2.map((p) => p.map((t) => t.str).join(''))).toEqual(['006', '007', '008', '009', '010'])
  })

  it('places the number at the bottom center', async () => {
    const [[t]] = await extract(await stampDocument(await makePdf(1), 1))
    expect(t.y).toBeCloseTo(BOTTOM_MARGIN, 0)
    expect(Math.abs(t.x + 8 - 306)).toBeLessThan(6) // "001" is ~18pt wide; centered on 306
  })

  it('respects a crop box with a non-zero origin', async () => {
    const [[t]] = await extract(await stampDocument(await makePdf(1, { cropBox: [100, 200, 300, 400] }), 1))
    expect(t.y).toBeCloseTo(200 + BOTTOM_MARGIN, 0)
    expect(t.x).toBeGreaterThan(100 + 130)
    expect(t.x).toBeLessThan(100 + 150)
  })

  it('never overlaps content that runs to the bottom edge', async () => {
    // Body text on every line from the very bottom of the page to the top, like a
    // resume whose last bullet sits right above the edge.
    const doc = await PDFDocument.create()
    const font = await doc.embedFont('Helvetica')
    const page = doc.addPage([612, 792])
    for (let yy = 2; yy < 780; yy += 12) page.drawText('Body text that fills the page width edge to edge', { x: 0, y: yy, size: 10, font })
    const [items] = await extract(await stampDocument(await doc.save(), 2))

    const number = items.find((t) => t.str === '002')!
    const body = items.filter((t) => t.str !== '002')
    expect(body.length).toBeGreaterThan(50)
    // Number glyphs (baseline .. cap height) sit wholly inside the footer band…
    expect(number.y).toBeCloseTo(BOTTOM_MARGIN, 0)
    expect(number.y + FONT_SIZE).toBeLessThanOrEqual(FOOTER_BAND)
    // …and the original page's bottom edge (y = 0) now maps to the top of the band, so
    // anything that was visible on the page sits above the number. The lowest line had
    // its baseline at y = 2.
    const s = (792 - FOOTER_BAND) / 792
    const lowestBody = Math.min(...body.map((t) => t.y))
    expect(lowestBody).toBeCloseTo(FOOTER_BAND + 2 * s, 1)
    expect(s).toBeGreaterThan(0.94) // only a slight shrink
  })

  it('keeps the top of the page in place when shrinking', async () => {
    const doc = await PDFDocument.create()
    const font = await doc.embedFont('Helvetica')
    doc.addPage([612, 792]).drawText('Title', { x: 306, y: 750, size: 12, font })
    const [items] = await extract(await stampDocument(await doc.save(), 1))
    const title = items.find((t) => t.str === 'Title')!
    // Scaled about the top center: y' = 792 - s·(792 - 750); x' = 306 + s·(306 - 306)
    const s = (792 - FOOTER_BAND) / 792
    expect(title.y).toBeCloseTo(792 - s * 42, 1)
    expect(title.x).toBeCloseTo(306, 1)
  })

  it('moves link hit areas with the content', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([612, 792])
    const link = doc.context.register(
      doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [100, 0, 200, 20], Border: [0, 0, 0] })
    )
    page.node.set(PDFName.of('Annots'), doc.context.obj([link]))
    const out = await PDFDocument.load(await stampDocument(await doc.save(), 1))
    const rect = (out.getPage(0).node.Annots()!.lookup(0) as PDFDict).lookup(PDFName.of('Rect')) as PDFArray
    const [, y1, , y2] = rect.asArray().map((n) => (n as PDFNumber).asNumber())
    expect(y1).toBeGreaterThanOrEqual(FOOTER_BAND - 0.01)
    expect(y2).toBeGreaterThan(y1)
  })

  it('stamps the visual bottom of rotated pages', async () => {
    // /Rotate 90: displayed bottom is the right edge of the unrotated page.
    const [[r90]] = await extract(await stampDocument(await makePdf(1, { rotate: 90 }), 7))
    expect(r90.str).toBe('007')
    expect(r90.x).toBeCloseTo(612 - BOTTOM_MARGIN, 0)
    // /Rotate 180: displayed bottom is the top edge.
    const [[r180]] = await extract(await stampDocument(await makePdf(1, { rotate: 180 }), 8))
    expect(r180.y).toBeCloseTo(792 - BOTTOM_MARGIN, 0)
    // /Rotate 270: displayed bottom is the left edge.
    const [[r270]] = await extract(await stampDocument(await makePdf(1, { rotate: 270 }), 9))
    expect(r270.x).toBeCloseTo(BOTTOM_MARGIN, 0)
  })

  it('rejects files that are not PDFs', async () => {
    await expect(stampDocument(new TextEncoder().encode('hello'), 1)).rejects.toThrow(/could not be read/)
  })
})

describe('combineDocuments', () => {
  it('keeps the numbers when stamped articles are merged', async () => {
    const parts = [await stampDocument(await makePdf(2), 1), await stampDocument(await makePdf(3), 3)]
    const pages = await extract(await combineDocuments(parts))
    expect(pages.map((p) => p.map((t) => t.str).join(''))).toEqual(['001', '002', '003', '004', '005'])
  })
})

describe('performance', () => {
  it('stamps 5 × 199 text-filled pages quickly', async () => {
    const doc = await PDFDocument.create()
    const font = await doc.embedFont('Times-Roman')
    for (let i = 0; i < 199; i++) {
      const page = doc.addPage([612, 792])
      for (let line = 0; line < 45; line++) {
        page.drawText(`Line ${line} of a long legal brief with plenty of body text on page ${i}.`, { x: 72, y: 720 - line * 14, size: 11, font })
      }
    }
    const src = await doc.save()
    const t0 = Date.now()
    const ranges = computeRanges([199, 199, 199, 199, 199])
    for (const r of ranges) await stampDocument(src, r.start)
    const ms = Date.now() - t0
    console.log(`stamped 995 pages in ${ms} ms`)
    expect(ms).toBeLessThan(15000)
  }, 30000)
})
