# Lexio

Lexio is a desktop application designed to simplify legal document preparation for lawyers, paralegals, and other legal professionals. It provides a centralized workspace for organizing PDF documents and applying continuous page numbers across them without manually editing each file.

Lexio runs on macOS and Windows.

## Features

- **Import PDFs:** Choose PDFs from a file dialog or drag and drop them into the window. Each PDF becomes an "article" in the list.
- **Organize articles:** Drag articles by their handle to reorder them, replace a PDF in a slot, add empty slots, or remove articles.
- **Continuous page numbering:** Click **Merge** to number every page across all articles in order. Each article shows its page range (for example, `001–012`, then `013–020`).
- **Export individually:** Click **Export…** to save each article as its own numbered PDF in a folder you choose.
- **Save as one PDF:** Use **Save merged PDF…** to save all numbered articles combined into a single document.
- **Preview:** Open the merged, numbered PDF in your default PDF viewer before saving.
- **Clear feedback:** A progress bar shows long operations, and readable error messages explain files that can't be used (non-PDFs, damaged files, password-protected PDFs).

## How It Works

1. Add the individual PDF articles, either by clicking a slot or by dropping files into the window.
2. Drag the articles into the desired order.
3. Click **Merge** to apply continuous page numbers across all articles.
4. Click **Export…** to save each numbered article, or **Save merged PDF…** to save them as one file.

If you change the list after merging (by reordering, adding, or removing articles), the page ranges are marked as out of date. Merge again before exporting.

### Page numbering details

- Numbers are three digits (`001`, `002`, …) in 12 pt Times Roman, at the bottom center of each page.
- To make sure the number never overlaps anything, each page's content is shrunk slightly (about 5.5% on Letter paper) toward the top of the page. This leaves an empty 0.6-inch strip at the bottom for the number.
- Rotated pages and pages with crop boxes are handled, so the number always appears at the bottom center of the page as it is displayed. Link areas move along with the content they belong to.
- A set can have at most 999 pages.
- Exported files are named `<original name>_numbered.pdf`. If a file with that name already exists, Lexio adds a suffix such as ` (1)` rather than overwriting it. The original PDFs are never modified.

## Purpose

Legal professionals frequently work with multiple documents when preparing court filings, exhibits, briefs, and case materials. Manually combining and numbering these documents can be time-consuming and prone to errors.

Lexio aims to streamline this process, reduce repetitive administrative work, and improve consistency in legal document preparation.

## Development

Built with Electron, React, TypeScript, Tailwind CSS, and [pdf-lib](https://pdf-lib.js.org/). Requires Node.js 18+.

```bash
npm install        # install dependencies
npm run dev        # run the app with hot reload
npm test           # run the numbering tests (Vitest)
npm run typecheck  # type-check main, preload, and UI code
npm run build      # build the app into out/
npm run dist:mac   # build a macOS .dmg (Apple Silicon and Intel) into dist/
npm run dist:win   # build a Windows installer (x64, NSIS) into dist/
```

The Windows build skips editing the `.exe` metadata (`signAndEditExecutable: false` in [electron-builder.yml](electron-builder.yml)), because that step needs Wine, which can't run on Apple Silicon. The app works the same; the `.exe` just keeps Electron's default file details and icon. Builds are not code-signed yet.

### Project structure

```
src/
  main/            Electron main process: windows, dialogs, file I/O
    pdf/
      numbering.ts  page numbering, content shrinking, merging (pdf-lib)
      worker.ts     runs PDF work in a worker thread so the UI stays responsive
  preload/         the safe bridge between the UI and the main process
  renderer/        React UI (article list, footer actions, toasts)
  shared/          types shared by all processes
tests/             Vitest tests for numbering
```

## Development Status

Lexio is in early development (version 0.1.0). The core workflow (import, reorder, number, export, save merged) works.

## Future Enhancements

Potential future features include:

- PDF splitting and page extraction
- Reordering individual pages within an article
- Custom page numbering formats and placement
- Bates numbering
- Exhibit labeling
- In-app PDF previews and thumbnails
- Code signing and custom app icons

## Privacy and Security

Given the confidential nature of legal documents, all processing happens locally on your computer. No documents are uploaded anywhere. Working copies are kept in a temporary folder that is deleted when the app quits. The UI runs in a sandboxed window with no direct access to Node.js or the file system.
