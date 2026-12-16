// SPDX-License-Identifier: GPL-3.0-only
// The same action definitions drive the tool directory, chat choices and execution checks.
const pdf = ["pdf"];
const word = ["docx", "odt"];
const notes = ["txt", "md", "log", "json", "html", "xml", "csv", "tsv"];
const office = [...word, "pptx", "xlsx", ...notes];

function tool(slug, title, short, accepts, action, fields = [], options = {}) {
  const onlyPdf = accepts === pdf;
  return {slug, title, short, action, fields, accepts,
    group: onlyPdf ? "PDF" : "Documents", intake: onlyPdf ? "pdf" : "any",
    description: short, single: true, seoTitle: title,
    steps: ["Choose "+accepts.join(", ").toUpperCase()+".","Review the options.",action+" and save your copy."],
    faq: ["How does "+title+" work?", short], ...options};
}
const pages = ["range"];
export const documentTools = [
  tool("pdf-word","PDF to Word","Make the text editable in Word. The layout may change.",pdf,"Create Word file",pages),
  tool("word-pdf","Word to PDF","Save the text from a Word file as a PDF.",word,"Create PDF"),
  tool("text-word","Text to Word","Turn text into an editable Word file.",notes,"Create Word file"),
  tool("text-pdf","Text to PDF","Save text as a printable PDF.",notes,"Create PDF"),
  tool("office-text","Document to text","Copy the words from a document or spreadsheet.",office,"Extract text"),
  tool("office-html","Document to HTML","Turn your document’s text into a web page.",[...office,"pdf"],"Create HTML"),
  tool("word-replace","Replace text in Word","Find and replace words in a Word file.",["docx"],"Replace text",["find","replace"]),
  tool("combine-word","Combine Word files","Join the text from several documents in order.",word,"Combine documents",[],{single:false,minimum:2}),
  tool("slides-pdf","PowerPoint to PDF","Save slide text as a PDF without the artwork.",["pptx"],"Create PDF"),
  tool("pdf-slides","PDF to PowerPoint","Make each page a picture on its own slide.",pdf,"Create slides",pages),
  tool("excel-pdf","Excel to PDF","Print the values from the first sheet.",["xlsx","csv","tsv"],"Create PDF"),
  tool("excel-csv","Excel to CSV","Save the values from the first sheet as CSV.",["xlsx"],"Create CSV"),
  tool("csv-excel","CSV to Excel","Turn a CSV or TSV file into a spreadsheet.",["csv","tsv"],"Create workbook"),
  tool("pdf-excel","PDF to Excel","List the text and page numbers in a spreadsheet.",pdf,"Create workbook",pages),
  tool("pdf-ocr","Scan PDF to text","Copy printed English from up to 12 scanned pages.",pdf,"Recognize text",pages),
  tool("pdf-ocr-word","Scanned PDF to Word","Make printed English editable in Word, up to 12 pages.",pdf,"Create Word file",pages),
  tool("pdf-extract","Extract pages","Choose pages to save in a new PDF.",pdf,"Extract pages",["selected"]),
  tool("pdf-delete","Delete pages","Remove selected pages from a copy of the PDF.",pdf,"Remove pages",["selected"]),
  tool("pdf-rotate","Rotate pages","Turn the whole PDF or selected pages.",pdf,"Rotate pages",["range","angle"]),
  tool("pdf-reverse","Reverse PDF","Put the pages in reverse order.",pdf,"Reverse pages"),
  tool("pdf-duplicate","Duplicate pages","Make a copy of each page you pick.",pdf,"Duplicate pages",["selected"]),
  tool("pdf-blank","Insert blank page","Add a blank page where you need it.",pdf,"Insert page",["insertAfter"]),
  tool("pdf-crop","Crop PDF","Hide the edges. Cropping won’t remove hidden text.",pdf,"Crop pages",["range","trim"]),
  tool("pdf-resize","Resize PDF","Fit A4, Letter or A5. Forms and notes are left out.",pdf,"Resize pages",["paper"]),
  tool("pdf-note","Add text to PDF","Add a note to the pages you choose.",pdf,"Add text",["note","range","position","fontSize"]),
  tool("pdf-sign","Sign PDF","Draw your signature and add it as a picture.",pdf,"Add signature",["signature","signPage","position"]),
  tool("pdf-highlight","Highlight PDF","Mark a section in yellow.",pdf,"Highlight",["signPage","area"]),
  tool("pdf-redact","Redact an area","Black out one area. Check the image-only copy before sharing.",pdf,"Create redacted PDF",["signPage","area"]),
  tool("pdf-fill","Fill PDF fields","Fill in a PDF form and save a copy.",pdf,"Save filled PDF",["formValues"]),
  tool("pdf-flatten","Flatten PDF forms","Lock in your answers so the form fields stop changing.",pdf,"Flatten forms"),
  tool("pdf-clean","Remove PDF properties","Clear file details. Notes and page content stay.",pdf,"Clear properties"),
  tool("pdf-raster","PDF to flattened copy","Save up to 40 pages as pictures in a new PDF.",pdf,"Rebuild PDF",pages),
  tool("pdf-unlock","Open protected PDF","Use the password to save a copy with pages as images.",pdf,"Create unlocked copy",["password","range"]),
  tool("file-summary","Summarize document","Save the key sentences from your document.",[...office,"pdf"],"Create summary"),
  tool("file-statistics","Count words","Count words, characters and lines with text.",[...office,"pdf"],"Count words"),
  tool("file-compare","Compare documents","See which lines were added or removed.",[...office,"pdf"],"Compare text",[],{single:false,minimum:2,maximum:2}),
];
export const documentBySlug = new Map(documentTools.map(t => [t.slug,t]));
export const fieldDefinitions = {
  range: ["Pages","All or 1, 3–5"], selected:["Page numbers","1, 3–5"],
  angle:["Turn by",[["90","90° clockwise"],["180","180°"],["270","90° left"]]],
  trim:["Trim on each edge (%)","5"], insertAfter:["Insert after page","End or 0 for start"],
  paper:["Paper size",[["a4","A4"],["letter","Letter"],["a5","A5"]]],
  position:["Placement",[["bottom-right","Bottom right"],["bottom-left","Bottom left"],["center","Center"],["top-left","Top left"],["top-right","Top right"]]],
  signPage:["Page number","1"], note:["Text to add","Type your note"], fontSize:["Text size (pt)","14"],
  find:["Find","Exact text"], replace:["Replace with","Leave blank to remove"],
  password:["Document password","Enter password"],
};
export const documentDefaults = {angle:"90",trim:"5",paper:"a4",signPage:"1",position:"bottom-right",fontSize:"14",selected:"",note:"",insertAfter:"",password:"",area:null,signature:"",formValues:null};
