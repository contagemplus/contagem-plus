import { NextRequest } from 'next/server';
import {
  handleSpreadsheetImportPost,
  handleSpreadsheetTemplateDownload,
} from '@/lib/server/members-spreadsheet-import';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return handleSpreadsheetTemplateDownload(request);
}

export async function POST(request: NextRequest) {
  return handleSpreadsheetImportPost(request);
}
