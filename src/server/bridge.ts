import http from 'node:http';
import { Socket } from 'node:net';
import { createApp } from './app.js';

let cachedApp: ReturnType<typeof createApp> | null = null;

function getApp() {
  if (!cachedApp) cachedApp = createApp();
  return cachedApp;
}

/**
 * Bridges Web Standard Request (Astro SSR / Vercel Serverless Functions)
 * directly into the Express application with zero network hop.
 */
export async function handleExpressRequest(request: Request): Promise<Response> {
  const app = getApp();
  const parsedUrl = new URL(request.url);
  const method = request.method.toUpperCase();

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const bodyBytes = method === 'GET' || method === 'HEAD'
    ? null
    : Buffer.from(await request.arrayBuffer());

  // Fetch already de-chunks & decompresses request bodies, so strip transport framing headers
  // and set exact byte length for express.json().
  delete headers['transfer-encoding'];
  delete headers['content-encoding'];
  if (bodyBytes && bodyBytes.length > 0) {
    headers['content-length'] = String(bodyBytes.length);
  } else {
    delete headers['content-length'];
  }

  const clientIp =
    headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    headers['x-real-ip'] ||
    '127.0.0.1';

  // Minimal virtual socket so Express, Morgan, and express-rate-limit read remoteAddress safely.
  const socket = new Socket();
  Object.defineProperties(socket, {
    remoteAddress: { value: clientIp, configurable: true },
    encrypted: { value: parsedUrl.protocol === 'https:', configurable: true },
  });

  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = `${parsedUrl.pathname}${parsedUrl.search}`;
  req.httpVersion = '1.1';
  req.httpVersionMajor = 1;
  req.httpVersionMinor = 1;
  req.headers = headers;

  // Feed request body into IncomingMessage readable stream for express.json().
  if (bodyBytes && bodyBytes.length > 0) {
    req.push(bodyBytes);
  }
  req.push(null);

  return new Promise<Response>((resolve, reject) => {
    const res = new http.ServerResponse(req);
    const outHeaders = new Map<string, string | string[]>();
    const chunks: Buffer[] = [];
    let settled = false;
    let headersSentFlag = false;
    let endedFlag = false;

    Object.defineProperties(res, {
      headersSent: { get: () => headersSentFlag, configurable: true },
      writableEnded: { get: () => endedFlag, configurable: true },
    });

    const finish = () => {
      if (settled) return;
      settled = true;
      endedFlag = true;
      res.emit('finish');
      res.emit('close');

      const status = res.statusCode || 200;
      const webHeaders = new Headers();
      for (const [k, v] of outHeaders.entries()) {
        if (Array.isArray(v)) {
          for (const item of v) webHeaders.append(k, item);
        } else {
          webHeaders.set(k, v);
        }
      }

      const noBody = status === 204 || status === 304 || method === 'HEAD';
      const body = noBody ? null : Buffer.concat(chunks);
      resolve(new Response(body, { status, headers: webHeaders }));
    };

    const setHeaderImpl = (name: string, value: number | string | readonly string[]) => {
      const key = name.toLowerCase();
      if (Array.isArray(value)) {
        outHeaders.set(key, value.map(String));
      } else {
        outHeaders.set(key, String(value));
      }
      return res;
    };

    // Assign as OWN properties so Express's Object.setPrototypeOf(res, app.response) preserves them.
    Object.assign(res, {
      setHeader: setHeaderImpl,
      getHeader: (name: string) => outHeaders.get(name.toLowerCase()),
      getHeaders: () => Object.fromEntries(outHeaders.entries()),
      getHeaderNames: () => Array.from(outHeaders.keys()),
      hasHeader: (name: string) => outHeaders.has(name.toLowerCase()),
      removeHeader: (name: string) => { outHeaders.delete(name.toLowerCase()); },
      flushHeaders: () => { headersSentFlag = true; },
      writeHead: (
        statusCode: number,
        reasonOrHeaders?: string | http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
        maybeHeaders?: http.OutgoingHttpHeaders | http.OutgoingHttpHeader[],
      ) => {
        res.statusCode = statusCode;
        const hdrs = typeof reasonOrHeaders === 'string' ? maybeHeaders : reasonOrHeaders;
        if (hdrs && !Array.isArray(hdrs)) {
          for (const [k, v] of Object.entries(hdrs)) {
            if (v !== undefined) setHeaderImpl(k, v);
          }
        }
        headersSentFlag = true;
        return res;
      },
      write: (chunk: unknown, encoding?: BufferEncoding | (() => void), cb?: () => void) => {
        headersSentFlag = true;
        if (chunk !== undefined && chunk !== null) {
          const enc = typeof encoding === 'string' ? encoding : 'utf8';
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), enc));
        }
        const callback = typeof encoding === 'function' ? encoding : cb;
        if (callback) callback();
        return true;
      },
      end: (chunk?: unknown, encoding?: BufferEncoding | (() => void), cb?: () => void) => {
        headersSentFlag = true;
        if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
          const enc = typeof encoding === 'string' ? encoding : 'utf8';
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), enc));
        }
        const callback = typeof chunk === 'function' ? chunk : typeof encoding === 'function' ? encoding : cb;
        if (callback) callback();
        finish();
        return res;
      },
    });

    try {
      app(req, res);
    } catch (err) {
      if (!settled) {
        settled = true;
        reject(err);
      }
    }
  });
}
