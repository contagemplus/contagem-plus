import { NextRequest } from 'next/server';
import { handleAuthLogout } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleAuthLogout(request);
}
