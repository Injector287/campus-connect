/**
 * `POST /api/logout`
 * Clears all ERP authentication cookies (`JSESSIONID`, `ERP_USERNAME`, `ERP_AUTH_VERSION`, `ERP_CREDS`).
 */
import { NextResponse } from 'next/server';
import { clearAuthCookies } from '@/utils/auth';

export async function POST(request) {
    const response = NextResponse.json({ success: true });
    return clearAuthCookies(response);
}
