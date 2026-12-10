/**
 * Local stand-in for Supabase Auth. Bind to 127.0.0.1 only.
 * Never point this at a real project.
 */
import http from 'node:http';
import { Buffer } from 'node:buffer';

const JWT_PART = /^([a-z0-9_-]{4})*($|[a-z0-9_-]{3}$|[a-z0-9_-]{2}$)$/i;

export function makeJwt() {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = encode({ alg: 'none', typ: 'JWT' });
    const payload = encode({
        exp: Math.floor(Date.now() / 1000) + 60 * 60,
        sub: '11111111-1111-1111-1111-111111111111',
        role: 'authenticated',
        aud: 'authenticated',
        email: 'reset-test@example.com'
    });
    const token = `${header}.${payload}.e30`;
    for (const part of token.split('.')) {
        if (!JWT_PART.test(part)) {
            throw new Error(`JWT part failed the base64url check: ${part}`);
        }
    }
    return token;
}

function userRecord() {
    return {
        id: '11111111-1111-1111-1111-111111111111',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'reset-test@example.com'
    };
}

function sessionBody() {
    return {
        access_token: makeJwt(),
        refresh_token: 'mock-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: userRecord()
    };
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        req.on('data', (chunk) => chunks.push(chunk));
        req.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            if (!raw) {
                resolve({ raw: '', json: null });
                return;
            }
            try {
                resolve({ raw, json: JSON.parse(raw) });
            } catch (err) {
                resolve({ raw, json: null });
            }
        });
        req.on('error', reject);
    });
}

function send(req, res, status, body) {
    const origin = req.headers.origin || 'http://127.0.0.1:8765';
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
    res.setHeader('Vary', 'Origin');
    if (body === undefined) {
        res.writeHead(status);
        res.end();
        return;
    }
    const payload = JSON.stringify(body);
    res.setHeader('Content-Type', 'application/json');
    res.writeHead(status);
    res.end(payload);
}

export function startMock(port = 8787) {
    const state = {
        mode: 'ok',
        requests: []
    };

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, `http://127.0.0.1:${port}`);
        if (req.method === 'OPTIONS') {
            send(req, res, 204);
            return;
        }

        let parsed = { raw: '', json: null };
        if (req.method !== 'GET' && req.method !== 'HEAD') {
            parsed = await readBody(req);
        }

        state.requests.push({
            method: req.method,
            path: url.pathname,
            search: url.search
        });

        if (req.method === 'GET' && url.pathname === '/health') {
            send(req, res, 200, { ok: true });
            return;
        }

        if (req.method === 'POST' && url.pathname === '/auth/v1/verify') {
            send(req, res, 200, sessionBody());
            return;
        }

        if (req.method === 'POST' && url.pathname === '/auth/v1/token') {
            send(req, res, 400, {
                code: 'invalid_grant',
                error: 'invalid_grant',
                msg: 'PKCE code verifier not found',
                message: 'PKCE code verifier not found'
            });
            return;
        }

        if (req.method === 'GET' && url.pathname === '/auth/v1/user') {
            send(req, res, 200, userRecord());
            return;
        }

        if (req.method === 'PUT' && url.pathname === '/auth/v1/user') {
            if (state.mode === 'weak') {
                send(req, res, 422, {
                    code: 'weak_password',
                    error_code: 'weak_password',
                    msg: 'Password should be at least 8 characters',
                    message: 'Password should be at least 8 characters',
                    weak_password: {
                        reasons: ['length'],
                        message: 'Password should be at least 8 characters'
                    }
                });
                return;
            }
            if (state.mode === 'reuse') {
                send(req, res, 422, {
                    code: 'same_password',
                    msg: 'New password should be different from the old password',
                    message: 'New password should be different from the old password'
                });
                return;
            }
            send(req, res, 200, userRecord());
            return;
        }

        if (req.method === 'POST' && url.pathname === '/auth/v1/logout') {
            send(req, res, 204);
            return;
        }

        send(req, res, 404, { msg: 'not found' });
    });

    return new Promise((resolve, reject) => {
        server.on('error', reject);
        server.listen(port, '127.0.0.1', () => {
            resolve({
                server,
                state,
                port,
                close() {
                    return new Promise((done, fail) => {
                        server.close((err) => (err ? fail(err) : done()));
                    });
                }
            });
        });
    });
}
