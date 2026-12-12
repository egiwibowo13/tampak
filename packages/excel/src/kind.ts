import { AppError } from '@tampak/core';
import { fileError } from './errors';

/**
 * The kind is decided from the content of the file, not the extension. People often rename files,
 * and cashier apps save HTML pages with an .xls name.
 */
export type FileKind = 'xlsx' | 'xls' | 'html' | 'xml_excel' | 'csv';

export type FileKindResult = { kind: FileKind; text?: string };

const latin1 = new TextDecoder('latin1');

const hasBytes = (data: Uint8Array, ...bytes: number[]) => bytes.every((b, i) => data[i] === b);

function find(data: Uint8Array, word: string, utf16 = false): boolean {
  const pattern = utf16
    ? [...word].flatMap((c) => [c.charCodeAt(0), 0])
    : [...word].map((c) => c.charCodeAt(0));
  const first = pattern[0] as number;
  const last = data.length - pattern.length;
  for (let i = data.indexOf(first); i !== -1 && i <= last; i = data.indexOf(first, i + 1)) {
    let match = true;
    for (let j = 1; j < pattern.length; j++) {
      if (data[i + j] !== pattern[j]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

/** UTF 8 (with or without BOM) first, then Windows 1252 if there are bytes that are not valid UTF 8. */
export function decodeText(data: Uint8Array): string {
  if (hasBytes(data, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(data.subarray(2));
  if (hasBytes(data, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(data.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(data);
  } catch {
    return new TextDecoder('windows-1252').decode(data);
  }
}

export function detectFileKind(data: Uint8Array): FileKindResult {
  if (data.length === 0) throw fileError.empty();

  // ZIP: xlsx, or other documents that are also ZIP (docx, pptx, plain zip).
  if (hasBytes(data, 0x50, 0x4b, 0x03, 0x04) || hasBytes(data, 0x50, 0x4b, 0x05, 0x06)) {
    const listing =
      latin1.decode(data.subarray(0, 65_536)) + latin1.decode(data.subarray(-524_288));
    if (listing.includes('xl/workbook') || listing.includes('xl/_rels/workbook')) {
      return { kind: 'xlsx' };
    }
    throw fileError.unsupported();
  }

  // OLE2: old .xls, or xlsx that asks for a password (wrapped in OLE2), or .doc and the like.
  if (hasBytes(data, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) {
    if (find(data, 'EncryptedPackage', true)) throw fileError.locked();
    if (find(data, 'Workbook', true) || find(data, 'Book', true)) return { kind: 'xls' };
    throw fileError.unsupported();
  }

  // Other binary formats that are often uploaded by mistake.
  if (
    hasBytes(data, 0x25, 0x50, 0x44, 0x46) || // PDF
    hasBytes(data, 0x89, 0x50, 0x4e, 0x47) || // PNG
    hasBytes(data, 0xff, 0xd8, 0xff) || // JPEG
    hasBytes(data, 0x47, 0x49, 0x46, 0x38) || // GIF
    hasBytes(data, 0x1f, 0x8b) || // gzip
    hasBytes(data, 0x52, 0x61, 0x72, 0x21) || // RAR
    hasBytes(data, 0x37, 0x7a, 0xbc, 0xaf) // 7z
  ) {
    throw fileError.unsupported();
  }

  const utf16 = hasBytes(data, 0xff, 0xfe) || hasBytes(data, 0xfe, 0xff);
  if (!utf16 && data.subarray(0, 4096).includes(0)) throw fileError.unsupported();

  const text = decodeText(data);
  const start = text.replace(/^﻿/, '').trimStart();
  const head = start.slice(0, 2000);

  if (start.startsWith('<')) {
    if (/urn:schemas-microsoft-com:office:spreadsheet/i.test(head)) {
      return { kind: 'xml_excel', text };
    }
    if (/<table[\s>]/i.test(start)) return { kind: 'html', text };
    throw fileError.unsupported();
  }
  if (start.startsWith('{\\rtf')) throw fileError.unsupported();
  if (start.startsWith('{') || start.startsWith('[')) {
    try {
      JSON.parse(start);
      throw fileError.unsupported();
    } catch (e) {
      if (e instanceof AppError) throw e;
    }
  }
  return { kind: 'csv', text };
}
