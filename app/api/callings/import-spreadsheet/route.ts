import { NextRequest } from 'next/server';
import { handleCallingsSpreadsheetImportPost } from '@/lib/server/callings-spreadsheet-import';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  return handleCallingsSpreadsheetImportPost(request);
}
