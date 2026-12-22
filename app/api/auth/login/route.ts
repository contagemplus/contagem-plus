import { NextRequest } from 'next/server';
import { handleAuthLogin } from '@/lib/server/auth-handlers';

export async function POST(request: NextRequest) {
  return handleAuthLogin(request);
}
