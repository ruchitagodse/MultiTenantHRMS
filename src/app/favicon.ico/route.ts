import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveTenantBrandingFromHost } from '@/shared/pwa/tenant-branding';

export async function GET(request: NextRequest) {
  const hostHeader =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '';
  const branding = resolveTenantBrandingFromHost(hostHeader);
  const relativePath = branding.faviconPath.replace(/^\//, '').replace(/\//g, path.sep);
  const absolutePath = path.join(process.cwd(), 'public', relativePath);
  const fallbackPath = path.join(process.cwd(), 'public', 'icons', 'default', 'favicon.png');

  try {
    const icon = await readFile(absolutePath);
    return new NextResponse(icon, {
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=300, stale-while-revalidate=86400'
      }
    });
  } catch {
    const fallback = await readFile(fallbackPath);
    return new NextResponse(fallback, {
      headers: {
        'content-type': 'image/png',
        'cache-control': 'public, max-age=300, stale-while-revalidate=86400'
      }
    });
  }
}
