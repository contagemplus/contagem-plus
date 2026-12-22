import { NextRequest } from 'next/server';
import { handleGenerateRecoveryLink } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleGenerateRecoveryLink(request);
}
