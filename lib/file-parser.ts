import type * as PDFJS from 'pdfjs-dist';

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function parseWord(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

export async function parseExcel(file: File): Promise<string> {
  const XLSX = await import('xlsx');
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  let text = '';
  workbook.SheetNames.forEach((name: string) => {
    const sheet = workbook.Sheets[name];
    const csv = XLSX.utils.sheet_to_csv(sheet);
    text += `\n--- Sheet: ${name} ---\n${csv}`;
  });
  return text.trim();
}

export async function parsePDF(file: File): Promise<string> {
  const pdfjsLib: typeof PDFJS = await import('pdfjs-dist');
  const existingWorker = pdfjsLib.GlobalWorkerOptions.workerSrc;
  if (!existingWorker) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.1.200/build/pdf.worker.min.mjs`;
  }
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let text = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map((item) => 'str' in item ? item.str : '').join(' ');
    text += `\n--- Page ${i} ---\n${pageText}`;
  }
  return text.trim();
}

export async function parseTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });
}

export interface ParsedFile {
  fileUIPart: {
    type: 'file';
    mediaType: string;
    filename: string;
    url: string;
  } | null;
  extractedText: string;
}

export async function processFile(file: File): Promise<ParsedFile> {
  const isImage = file.type.startsWith('image/');
  const isPDF = file.type === 'application/pdf';
  const isWord = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isExcel = file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (isImage || isPDF) {
    const dataUrl = await fileToDataUrl(file);
    return {
      fileUIPart: {
        type: 'file',
        mediaType: file.type,
        filename: file.name,
        url: dataUrl,
      },
      extractedText: isImage
        ? `[Image attached: ${file.name}]`
        : await parsePDF(file).then(
            (text) => `[PDF attached: ${file.name}]\n${text}`,
            () => `[PDF attached: ${file.name}]`,
          ),
    };
  }

  if (isWord) {
    const text = await parseWord(file);
    return {
      fileUIPart: null,
      extractedText: `[Document attached: ${file.name}]\n${text}`,
    };
  }

  if (isExcel) {
    const text = await parseExcel(file);
    return {
      fileUIPart: null,
      extractedText: `[Spreadsheet attached: ${file.name}]\n${text}`,
    };
  }

  const text = await parseTextFile(file);
  return {
    fileUIPart: null,
    extractedText: `[File attached: ${file.name}]\n${text}`,
  };
}
