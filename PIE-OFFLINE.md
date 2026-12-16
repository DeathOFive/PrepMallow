# PrepMallow PIE 3.1.4 preview

## Install

This ARM64 preview requires Android 10 or newer with WebView 110 or newer. Version code 16 uses a separate review signature and application ID ending in `.pie314`. It can coexist with 3.1.3. Open **PrepMallow PIE 3.1.4** after installation. Its app storage starts empty.

**Upgrading from an earlier preview**  
This APK uses a different Android application ID and signing certificate from 3.1.3. Install it alongside your previous version. Save any results you need before removing an older app. Keep 3.1.4 installed to receive subsequent builds signed for this preview channel. See the [preview signing procedure](BUILDING.md#signing-future-pie-preview-updates).

Setup downloads the same SmolLM2 135M Instruct Q8_0 model once, about 145 MB. Allow 180 MB of free space. PrepMallow verifies the SHA-256 digest before loading the model. Subsequent chats and file operations run locally.

## Advice on the first turn

Ask “Lossy or lossless?” with or without punctuation. PIE immediately explains both methods, gives photo and screenshot examples, and suggests a format. The buttons below the answer open editable settings. Asking “Explain?” gives a second example. A bare “Yes” cannot start a job or silently select one of several choices.

For an upload limit, try “Make this a JPEG under 100 KB at 640 × 480” followed by “Actually 65 KB”. SmartPrep can keep the whole image by padding it. Review settings and tap **Process on device**, then **Save file** or **Use in next task**. For a still PNG, the compression tool preserves full dimensions and reports when it cannot meet the requested limit. A PNG cannot recover earlier JPEG losses or preserve all original metadata. For byte-identical originals choose ZIP.

A mislabeled single JPEG, WebP or PNG with a recognizable image header can be relabelled as an in-memory copy after confirmation. This leaves the original in place. A signature alone cannot guarantee that a damaged file will decode.

## Motion

Opening a tool slides it in from the right. Back reverses the slide. PIE and file previews stay open until their exit animation finishes. Filters, chat steps, menus, file reordering, PDF paging and tap feedback follow the same 300 ms timing. Tapping a control starts its action immediately. A new action can interrupt a transition.

The workspace respects the WebView reduced-motion preference. Older WebViews without the View Transition API use a shorter travel distance with the same duration. Startup, idle movement and ongoing progress loops keep their own pacing.

## Use PIE

Tap **PIE** in the top right. **Back** returns to the previous choices. Android Back also dismisses an open menu first. **Browse tools** lists tasks compatible with your files. Use the minus button, swipe right on the header or tap the shade to minimize PIE. Drafts, files and results stay in memory during this session. Save any results you need before clearing chat, replacing an input or closing the app.

Choose **Merge PDFs** and add files together or one at a time. To change their order, tap **Change order**. The arrow in the full tool returns to PIE. In **Organize PDF**, the preview shows up to eight pages at once. Jump by original page number. Use **Select, rotate or reorder** for bulk edits. The export includes every kept page.

Attach one or more files or share them to PrepMallow. Choose **Prepare file** for a searchable list, **Suggest tools** for a short poll, or **Just chat**. Enter a request such as “Rotate page 2 left” or “Convert this PDF to Word.” Confirm **Process on device** to run. Choose **Save file**, **Share**, or **Use in next task**. Save wanted results before changing the input. The originals remain unchanged.

The local guide handles the 60 tool names and their published FAQs directly. It separates advice from commands and filters tool choices by input type. **Suggest tools** can use the model to rank compatible actions. Only a confirmed settings card runs an action. The file executor validates inputs, limits and settings.

For open questions, the model gets a short prompt. For document questions, the app ranks text, provides excerpts from up to two inputs and displays the source. An output check rejects echoes, repeated headings and several common false success claims. If a generated number is absent from the top passage, PIE shows the passage. These checks cannot establish that every answer is correct. The language model is unchanged. English file-preparation requests have the most coverage.

## Supported workflows and limits

- PDF editing includes page selection, deletion, rotation, reversal, duplication, blank pages, cropping, paper sizing, notes, drawn signatures, rectangular highlights and redaction, form filling and flattening, and property removal. The existing merge, split, compress, watermark, numbering, image, and text tools remain available.
- Cropping hides margins. For redaction draw one rectangle on one page. That action rebuilds every page as an image and discards text, form interactivity and links. Inspect the resulting file before sharing. Use the result again to redact another area. The clean action removes document properties and catalog XMP only.
- Signatures are visual marks. Editing can invalidate digital signatures. Some rotated-page operations require a flattened copy. Notes and editable field appearances use built-in PDF fonts. Non-Latin text in text-to-PDF conversions may render as images.
- Encrypted PDFs need the existing password. The unlocked copy is image-only. Adding passwords and certificate-based signing are outside this build.
- PDF to Word uses selectable text, with separate printed-English OCR options for scans. Word and ODT to PDF, slide text to PDF and Excel to PDF use reflowed text. Word replacement handles DOCX body paragraphs. DOC, XLS and PPT legacy formats are unsupported.
- Spreadsheet processing uses values from the first sheet. PDF to Excel exports text lines with page numbers. PDF to PowerPoint creates page images. Text tools support UTF-8 TXT, Markdown, LOG, CSV, TSV, JSON, HTML and XML. Other Office support includes DOCX, XLSX, PPTX and ODT.
- Import limits are 40 files, 80 MB each and 160 MB in total. Merging, organizing, splitting into up to 40 parts, common page edits and combined text extraction have no fixed input page limit. Actual capacity depends on phone memory, file complexity and available storage. A PDF with many scanned images can take more memory than a much longer text PDF.
- Combined text export accepts up to eight million characters. PIE and document conversion read up to two million characters. The ranking step handles up to 40,000 text fragments. Separate page outputs, image rebuilds, compression and slide export process up to 40 pages per batch. PDF OCR processes up to 12 pages at a time. Watermarking accepts up to 250 pages.

## Build and validation

See [BUILDING.md](BUILDING.md) for the Gradle build. The preview APK was compiled directly with Android SDK 36, AAPT2, javac targeting Java 17, D8, zipalign and apksigner. It includes the existing ARM64 library. The separate 3.1.4 release source ZIP includes the web source, the matching generated workspace, and tests. It excludes the signing key and model weights.

The test suite ran on a desktop. Android picker, share and save callbacks used a test bridge. The on-device model was exercised through its portable Java path with the pinned GGUF. The physical Android installation, ARM64 performance and the Android download flow still need a device check. A clean Gradle build was not part of this run.

Run these from the source root with Node 24, JDK 21, Python Playwright, PyMuPDF, Pillow and Chromium installed. Set CHROMIUM to the local executable path and MODEL to the pinned GGUF.

```sh
(cd web && npm ci && npm run build && npm test)
python3 web/tests/advice-review.py
python3 web/tests/real-model-review.py "$MODEL"
python3 web/tests/browser-review.py --chromium "$CHROMIUM"
python3 web/tests/drawer-review.py
python3 web/tests/long-pdf-review.py
python3 web/tests/motion-review.py
```

[Review results](review/TEST-RESULTS.txt) include the export measurements and model checks. The example screenshots used during review are excluded. The advice test uses the bundled icon when no examples are supplied.

APK SHA-256  57e0b92743d1174637616245264558374a6be026cf9a3034f46952509766045c
