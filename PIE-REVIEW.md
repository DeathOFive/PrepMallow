# Android review checklist

See [PIE 3.1.4](PIE-OFFLINE.md) for the current build and known limitations.

1. Start a fresh ARM64 install with a connection, confirm the setup gate appears and test retry after interruption. Wait for the model check to finish.
2. Restart offline. Open a file through Android sharing. Select **Suggest tools**. Try a different compatible action using **Browse tools**.
3. Attach a TXT file. Choose **Text to Word**, process, then **Use in next task**. Ask a question and check its source excerpt. Ask for PDF, process and save.
4. Attach a text PDF. Ask for Word. Repeat with a scanned page using **Scanned PDF to Word**. Check OCR spelling and paragraph layout.
5. Try a PDF with three pages. Remove page 2 from a copy. Reverse a copy. Draw a signature or mark an area. Confirm the original stays unchanged and reopen the saved outputs.
6. Test the file picker, Android save and share sheets, stop, return from background, and portrait layouts with a large font size.
7. Test an incorrect PDF password, an empty form, and a renamed image with the wrong extension. Check for actionable feedback.

## Advice and preparation

- Ask “Lossy or lossless?” with no attachment, then try the same question without punctuation. Both answers should immediately define the terms and give examples. Ask “Explain?” for more detail.
- Select Lossless PNG and attach a still image. Confirm the format before processing. If the filename and header disagree, inspect the detected format and confirm the corrected copy first.
- Ask for a JPEG under 100 KB at 640 × 480 and follow with “Actually 65 KB”. Verify the unchanged dimensions and the new limit before processing. Save the result and check it in Files.
- Request a full-size PNG under 5 KB from a large image. Check that a missed limit reports a useful size and offers no JPEG in its place.
- Ask about a numeric detail in an attached document. Compare the answer with Source text. Look for unsupported numbers or a claim that processing already happened.

## Sidebar checks on a phone

- Install alongside 3.1.3 and complete the model download in 3.1.4. Confirm the older app still opens.
- Scroll down, tap PIE, type a draft, minimize and open a tool. Tap PIE again. Confirm the draft, file choices and scroll position are still available.
- Try the minus button, swipe right on the drawer header, tap the shade, and use Android Back. With the menu open, Back dismisses the menu first.
- Attach a file. Check Stop, Clear chat, a long filename, the keyboard, rotation and enlarged text. Check that the chat can show a result that arrives while minimized.
- Compare first and follow-up reply times with the same file and questions on both app versions. Repeat with the phone cool. Verify the answer as well as the timing.

## Navigation and large files

- Start Merge PDFs. Back should return to the starter screen. Search in Browse tools, select an action and use Android Back. Confirm your search remains.
- Add one PDF, cancel the second file picker, then add the second file. Confirm the order and try Change order. The back arrow should return to PIE.
- Merge longer documents, save a copy and check that the first and last pages are present. Test a text-heavy document as well as an image-heavy one.
- In Organize PDF, enter the last page number. Rotate the page, switch groups and return. Export and check the result. Use Select, rotate or reorder for bulk edits.
- Ask about two different pages of the same attachment. Check the quoted text in each reply before relying on it.


## Motion on a phone

- Open SmartPrep, open a related tool and use Android Back. Check the direction reverses. Tap the header arrow and confirm the tool directory returns.
- Open PIE and try Merge PDFs. Go back, open Chat options, press Back again and minimize. Each completed transition should take 300 ms. Retry with quick taps, rotation and a draft.
- Change categories, bookmark a tool, reorder two files and open a PDF preview. Move between pages in both directions and dismiss with Android Back.
- With reduced motion turned on, repeat these actions. Check for immediate changes, restored focus and no stuck overlay.
