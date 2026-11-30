import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

function buildErrorResponse(status: number, code: string, message: string) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        details: {},
      },
    },
    { status }
  );
}

async function proxyRequest(req: NextRequest, context: RouteContext): Promise<NextResponse> {
  const backendOrigin = (process.env.TRIALO_BACKEND_ORIGIN || '').replace(/\/+$/, '');
  if (!backendOrigin) {
    return buildErrorResponse(
      500,
      'PROXY_NOT_CONFIGURED',
      'Backend API origin is not configured.'
    );
  }

  const { path } = await context.params;
  const joinedPath = Array.isArray(path) ? path.join('/') : '';
  const targetUrl = `${backendOrigin}/api/v1/${joinedPath}${req.nextUrl.search}`;

  const headers = new Headers();
  const authorization = req.headers.get('authorization');
  if (authorization) headers.set('authorization', authorization);

  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const accept = req.headers.get('accept');
  if (accept) headers.set('accept', accept);

  headers.set('ngrok-skip-browser-warning', 'true');

  const method = req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody && body && body.byteLength > 0 ? body : undefined,
      redirect: 'manual',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach backend service.';
    return buildErrorResponse(502, 'UPSTREAM_UNAVAILABLE', message);
  }

  const resHeaders = new Headers();
  for (const headerName of ['content-type', 'content-disposition', 'cache-control']) {
    const val = upstream.headers.get(headerName);
    if (val) resHeaders.set(headerName, val);
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new NextResponse(null, {
      status: upstream.status,
      headers: resHeaders,
    });
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export function GET(req: NextRequest, context: RouteContext) {
  return proxyRequest(req, context);
}

export function POST(req: NextRequest, context: RouteContext) {
  return proxyRequest(req, context);
}

export function PUT(req: NextRequest, context: RouteContext) {
  return proxyRequest(req, context);
}

export function PATCH(req: NextRequest, context: RouteContext) {
  return proxyRequest(req, context);
}

export function DELETE(req: NextRequest, context: RouteContext) {
  return proxyRequest(req, context);
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}
