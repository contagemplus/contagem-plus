import { NextRequest } from 'next/server';
import { handleAuthMe } from '@/lib/server/auth-handlers';

export async function GET(request: NextRequest) {
  return handleAuthMe(request);
}
