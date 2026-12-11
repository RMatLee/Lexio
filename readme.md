# Lexio

Lexio is a desktop application designed to simplify legal document preparation for lawyers, paralegals, and other legal professionals. It provides a centralized workspace for combining, organizing, and numbering PDF documents without the need to manually edit each file.

## Features

- **Import PDFs:** Select multiple individual PDF documents from your computer.
- **Organize documents:** Arrange imported documents in the desired order.
- **Merge PDFs:** Combine multiple PDF documents into a single document.
- **Page numbering:** Apply sequential page numbers across the merged document.
- **Export PDFs:** Save the merged and numbered PDF for filing, review, or distribution.

## How It Works

1. Import the individual PDF documents.
2. Arrange the documents in the desired order.
3. Merge the documents into a single PDF.
4. Apply sequential page numbering to the combined document.
5. Export the final PDF to your computer.

## Purpose

Legal professionals frequently work with multiple documents when preparing court filings, exhibits, briefs, and case materials. Manually combining and numbering these documents can be time-consuming and prone to errors.

Lexio aims to streamline this process, reduce repetitive administrative work, and improve consistency in legal document preparation.

## Development

Requires Node.js 18+.

```bash
npm install        # install dependencies
npm run dev        # run the app with hot reload
npm test           # run the numbering tests
npm run typecheck  # type-check main, preload, and UI code
npm run dist:mac   # build a macOS .dmg into dist/
npm run dist:win   # build a Windows installer into dist/
```

Page numbers are stamped at the bottom center of each page as three digits (`001`, `002`, …), continuing across articles. To guarantee the number never overlaps anything, each page's content is shrunk slightly (about 5.5% on Letter paper) toward the top of the page. This leaves an empty 0.6-inch strip at the bottom for the number. Exported files are saved as `<original name>_numbered.pdf`, and the originals are never modified. A set can have at most 999 pages.

## Development Status

Lexio is currently in the early stages of development. The features described above represent the intended initial functionality of the application.

## Future Enhancements

Potential future features include:

- PDF splitting and page extraction
- Drag-and-drop page reordering
- Custom page numbering formats and placement
- Bates numbering
- Exhibit labeling
- PDF previews

## Privacy and Security

Given the confidential nature of legal documents, Lexio aims to prioritize local document processing and protect sensitive information. Privacy and security requirements will be considered throughout development.
