/**
 * Local-only checks for the password reset page.
 *
 * Serves this repo on 127.0.0.1:8765 and a mock Auth server on 127.0.0.1:8787.
 * The browser is told to block every request that is not to 127.0.0.1.
 * The served HTML has the production Supabase URL replaced with the mock.
 *
 * Run:
 *   npm install --prefix /tmp/ppt puppeteer-core@24.15.0
 *   node tests/run.mjs
 *
 * Do not point this at the live page or the production Supabase project.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeJwt, startMock } from './mock-auth.mjs';

const require = createRequire('/tmp/ppt/node_modules/puppeteer-core/package.json');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_ORIGIN = 'http://127.0.0.1:8765';
const PROD_HOST = 'ztvrjnborprzzbeilicr.supabase.co';
const PROD_URL = `https://${PROD_HOST}`;
const EXPECTED_SRI = '52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
const EXPIRED = "This reset link has expired or was already used. Open the Dandee app, tap Forgot password? on the login screen, and we'll send you a new one.";
const OPEN_LINK = 'Open the reset link from your email to choose a new password.';
const LENGTH_MSG = 'Please use at least 8 characters.';
const MISMATCH_MSG = "Those passwords don't match.";
const WEAK_MSG = 'Please choose a stronger password (at least 8 characters).';
const CONNECTION_MSG = "We couldn't reach Dandee. Check your connection and try again.";
const REUSE_MSG = "Please choose a password you haven't used before.";
const LOAD_ERROR = "We couldn't load the reset page. Please refresh, or request a new reset email.";
const SUCCESS = 'Password updated. You can now sign in in the Dandee app.';
const NOSCRIPT = 'Please turn on JavaScript to reset your password. Then open the link in your email again.';

const results = [];

function record(name, ok, detail) {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function assertLocal(url) {
    if (!url.startsWith('http://127.0.0.1:')) {
        throw new Error(`Refusing to open a non-local URL: ${url.split('?')[0].split('#')[0]}`);
    }
    console.log('TARGET', url);
}

function contentType(filePath) {
    if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
    if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
    if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
    if (filePath.endsWith('.md')) return 'text/plain; charset=utf-8';
    return 'application/octet-stream';
}

function startStatic(port, rewriteIndex) {
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, `http://127.0.0.1:${port}`);
        let rel = decodeURIComponent(url.pathname);
        if (rel === '/') rel = '/index.html';
        const filePath = path.normalize(path.join(ROOT, rel));
        if (!filePath.startsWith(ROOT)) {
            res.writeHead(403);
            res.end('forbidden');
            return;
        }
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
            res.writeHead(404);
            res.end('not found');
            return;
        }
        let body = fs.readFileSync(filePath);
        if (rewriteIndex && (rel === '/index.html')) {
            let html = body.toString('utf8');
            if (!html.includes(PROD_URL)) {
                res.writeHead(500);
                res.end('source is missing the production URL; refusing to serve it');
                return;
            }
            html = html.split(PROD_URL).join('http://127.0.0.1:8787');
            html = html.replace(
                /const SUPABASE_ANON_KEY = '[^']*';/,
                "const SUPABASE_ANON_KEY = 'test-anon-key';"
            );
            if (html.includes(PROD_HOST) || html.includes('supabase.co') || html.includes('eyJ')) {
                res.writeHead(500);
                res.end('rewritten page still points at production; refusing to serve it');
                return;
            }
            body = Buffer.from(html);
        }
        res.setHeader('Content-Type', contentType(filePath));
        res.setHeader('Cache-Control', 'no-store');
        res.writeHead(200);
        res.end(body);
    });
    return new Promise((resolve, reject) => {
        server.on('error', reject);
        server.listen(port, '127.0.0.1', () => {
            resolve({
                close() {
                    return new Promise((done, fail) => {
                        server.close((err) => (err ? fail(err) : done()));
                    });
                }
            });
        });
    });
}

function checkSource() {
    const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const vendorPath = path.join(ROOT, 'vendor/supabase-js-2.120.0.umd.js');
    const vendor = fs.readFileSync(vendorPath);
    const sri = createHash('sha384').update(vendor).digest('base64');
    assert.equal(sri, EXPECTED_SRI);
    assert.ok(vendor.toString('utf8').startsWith('var supabase='));
    assert.ok(index.includes(PROD_URL));
    assert.ok(!index.includes('service_role'));
    assert.ok(!index.includes('jsdelivr'));
    assert.ok(!index.includes('@supabase/supabase-js@2"'));
    assert.ok(index.includes('./vendor/supabase-js-2.120.0.umd.js'));
    assert.ok(index.includes('<meta name="referrer" content="no-referrer">'));
    assert.ok(index.includes('<form id="passwordForm" method="post" action="#" novalidate>'));
    assert.ok(!index.includes('name="password"'));
    assert.ok(!index.includes('name="confirmPassword"'));
    assert.ok(!index.includes('onsubmit='));
    assert.ok(!index.includes('oninput='));
    assert.ok(!index.includes('onclick='));
    assert.equal((index.match(/autocomplete="new-password"/g) || []).length, 2);
    assert.ok(index.includes('id="resetBtn" disabled>') || index.includes('id="resetBtn" disabled'));
    assert.ok(index.includes('Loading…'));
    assert.ok(index.includes(NOSCRIPT));
    assert.ok(index.includes('role="status"'));
    assert.ok(index.includes('role="alert"'));
    assert.ok(index.includes('detectSessionInUrl: false'));
    assert.ok(!index.includes('flowType'));
    assert.ok(!index.includes('dandee://'));
    assert.ok(!/\b(const|let|var)\s+supabase\b/.test(index));
    assert.ok(index.includes('let sbClient = null'));
    assert.ok(index.includes('sbClient = window.supabase.createClient'));
    assert.ok(index.includes(SUCCESS));
    assert.ok(index.includes(EXPIRED));
}

async function fetchText(url) {
    assertLocal(url);
    const res = await fetch(url);
    return { status: res.status, text: await res.text() };
}

function attachGuards(page, blocked, consoleEvents, blockVendor) {
    page.on('pageerror', (err) => {
        consoleEvents.push({ type: 'pageerror', text: String(err && err.message ? err.message : err) });
    });
    page.on('console', (msg) => {
        consoleEvents.push({ type: msg.type(), text: msg.text() });
    });
    page.on('request', (req) => {
        let hostname = '';
        try {
            hostname = new URL(req.url()).hostname;
        } catch (err) {
            blocked.push('unparseable');
            req.abort();
            return;
        }
        if (hostname !== '127.0.0.1') {
            blocked.push(hostname);
            req.abort();
            return;
        }
        if (blockVendor && req.url().includes('supabase-js')) {
            req.abort();
            return;
        }
        req.continue();
    });
}

async function openPage(browser, url, { blockVendor = false, javaScript = true } = {}) {
    assertLocal(url);
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const blocked = [];
    const consoleEvents = [];
    await page.setRequestInterception(true);
    attachGuards(page, blocked, consoleEvents, blockVendor);
    if (!javaScript) {
        await page.setJavaScriptEnabled(false);
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
    return { context, page, blocked, consoleEvents };
}

function assertNoBadConsole(consoleEvents) {
    const text = consoleEvents.map((event) => `${event.type}: ${event.text}`).join('\n');
    assert.ok(!text.includes("Identifier 'supabase' has already been declared"), text);
    assert.ok(!/is not defined/.test(text), text);
    const pageErrors = consoleEvents.filter((event) => event.type === 'pageerror');
    assert.deepEqual(pageErrors, [], text);
}

function assertNotLeaked(consoleEvents, markers) {
    const text = consoleEvents.map((event) => event.text).join('\n');
    for (const marker of markers) {
        assert.ok(!text.includes(marker), `console contained ${marker}\n${text}`);
    }
}

async function waitForSettle(page) {
    await page.waitForFunction(() => {
        const button = document.getElementById('resetBtn');
        const status = document.getElementById('status');
        const error = document.getElementById('errorMessage');
        const statusText = status ? status.textContent : '';
        const errorText = error ? error.textContent : '';
        const ready = button && !button.disabled && button.textContent.includes('Reset Password');
        const decided = statusText.includes('Open the reset link') || (errorText && !statusText.includes('Checking your reset link'));
        return ready || decided;
    }, { timeout: 8000 });
}

async function urlParts(page) {
    return page.evaluate(() => ({
        href: window.location.href,
        search: window.location.search,
        hash: window.location.hash,
        pathname: window.location.pathname
    }));
}

async function run() {
    checkSource();
    record('source', true, 'pinned library, form, and client options');

    const mock = await startMock(8787);
    const site = await startStatic(8765, true);

    const served = await fetchText(`${PAGE_ORIGIN}/`);
    assert.equal(served.status, 200);
    assert.ok(served.text.includes('method="post"'));
    assert.ok(served.text.includes('content="no-referrer"'));
    assert.ok(!served.text.includes('name="password"'));
    assert.ok(!served.text.includes('name="confirmPassword"'));
    assert.ok(!served.text.includes(PROD_HOST));
    assert.ok(served.text.includes('http://127.0.0.1:8787'));
    assert.ok(served.text.includes("const SUPABASE_ANON_KEY = 'test-anon-key';"));
    record('L12', true, 'served HTML is post, nameless fields, no-referrer, local mock URL');

    const browser = await puppeteer.launch({
        executablePath: '/usr/bin/google-chrome',
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
    });

    try {
        await scenarioL1(browser, mock);
        await scenarioL2(browser, mock);
        await scenarioL3(browser, mock);
        await scenarioL4(browser, mock);
        await scenarioL5(browser, mock);
        await scenarioL6(browser, mock);
        await scenarioL7(browser, mock);
        await scenarioL8(browser, mock);
        await scenarioReuse(browser, mock);
        await scenarioL9(browser, mock);
        await scenarioL10(browser);
        await scenarioL11(browser);
    } finally {
        await browser.close();
        await site.close();
        if (mock.server.listening) await mock.close();
    }

    const failed = results.filter((item) => !item.ok);
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (failed.length) {
        process.exitCode = 1;
    }
}

async function scenarioL1(browser, mock) {
    const before = mock.state.requests.length;
    const url = `${PAGE_ORIGIN}/`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        assertNoBadConsole(opened.consoleEvents);
        assert.deepEqual(opened.blocked, []);
        const status = await opened.page.$eval('#status', (el) => el.textContent);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        assert.ok(status.includes(OPEN_LINK), status);
        assert.ok(status.includes('Forgot password?'), status);
        assert.equal(disabled, true);
        assert.equal(mock.state.requests.length, before);
        const parts = await urlParts(opened.page);
        assert.equal(parts.search, '');
        assert.equal(parts.hash, '');
        record('L1', true, 'no link, button disabled, no auth request');
    } catch (err) {
        record('L1', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL2(browser, mock) {
    const marker = 'th-LOCALTOKEN-9f3a';
    const url = `${PAGE_ORIGIN}/?token_hash=${marker}&type=recovery`;
    const before = mock.state.requests.length;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        assertNoBadConsole(opened.consoleEvents);
        assertNotLeaked(opened.consoleEvents, [marker]);
        assert.deepEqual(opened.blocked, []);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        const label = await opened.page.$eval('#resetBtn', (el) => el.textContent.trim());
        assert.equal(disabled, false);
        assert.equal(label, 'Reset Password');
        const parts = await urlParts(opened.page);
        assert.equal(parts.search, '');
        assert.equal(parts.hash, '');
        assert.ok(!parts.href.includes(marker));
        const calls = mock.state.requests.slice(before).map((item) => `${item.method} ${item.path}`);
        assert.ok(calls.includes('POST /auth/v1/verify'), calls.join(', '));
        record('L2', true, 'token_hash enables the form and cleans the URL');
    } catch (err) {
        record('L2', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL3(browser, mock) {
    const access = makeJwt();
    const refresh = 'refresh-LOCALTOKEN-9f3a';
    const url = `${PAGE_ORIGIN}/#access_token=${access}&refresh_token=${refresh}&expires_in=3600&token_type=bearer&type=recovery`;
    const before = mock.state.requests.length;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        assertNoBadConsole(opened.consoleEvents);
        assertNotLeaked(opened.consoleEvents, [refresh, access]);
        assert.deepEqual(opened.blocked, []);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        assert.equal(disabled, false);
        const parts = await urlParts(opened.page);
        assert.equal(parts.search, '');
        assert.equal(parts.hash, '');
        assert.ok(!parts.href.includes('access_token'));
        assert.ok(!parts.href.includes(refresh));
        const calls = mock.state.requests.slice(before).map((item) => `${item.method} ${item.path}`);
        assert.ok(calls.includes('GET /auth/v1/user'), calls.join(', '));
        record('L3', true, 'implicit hash link enables the form and cleans the URL');
    } catch (err) {
        record('L3', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL4(browser, mock) {
    const marker = 'code-LOCALTOKEN-9f3a';
    const url = `${PAGE_ORIGIN}/?code=${marker}`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        assertNoBadConsole(opened.consoleEvents);
        assertNotLeaked(opened.consoleEvents, [marker]);
        assert.deepEqual(opened.blocked, []);
        const error = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        assert.equal(error, EXPIRED);
        assert.equal(disabled, true);
        const warned = opened.consoleEvents.some((event) => {
            return (event.type === 'warn' || event.type === 'warning')
                && event.text.includes('Could not complete this reset link');
        });
        assert.ok(warned, JSON.stringify(opened.consoleEvents));
        const parts = await urlParts(opened.page);
        assert.equal(parts.search, '');
        assert.ok(!parts.href.includes(marker));
        record('L4', true, 'code link without a verifier shows the expired message');
    } catch (err) {
        record('L4', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL5(browser) {
    const url = `${PAGE_ORIGIN}/?error=access_denied&error_code=otp_expired`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        assertNoBadConsole(opened.consoleEvents);
        assert.deepEqual(opened.blocked, []);
        const error = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        assert.equal(error, EXPIRED);
        assert.equal(disabled, true);
        const parts = await urlParts(opened.page);
        assert.equal(parts.search, '');
        record('L5', true, 'otp_expired shows the expired message');
    } catch (err) {
        record('L5', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function fillAndSubmit(page, password, confirm) {
    await page.$eval('#password', (el) => { el.value = ''; });
    await page.$eval('#confirmPassword', (el) => { el.value = ''; });
    await page.type('#password', password);
    await page.type('#confirmPassword', confirm);
    await page.click('#resetBtn');
}

async function scenarioL6(browser, mock) {
    const url = `${PAGE_ORIGIN}/?token_hash=th-length&type=recovery`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        const before = mock.state.requests.length;
        await fillAndSubmit(opened.page, 'short7c', 'short7c');
        await opened.page.waitForFunction((msg) => {
            return document.getElementById('passwordHint').textContent.includes(msg);
        }, {}, LENGTH_MSG);
        const hint = await opened.page.$eval('#passwordHint', (el) => el.textContent);
        const error = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.ok(hint.includes(LENGTH_MSG), hint);
        assert.ok(error.includes(LENGTH_MSG), error);
        const puts = mock.state.requests.slice(before).filter((item) => item.method === 'PUT');
        assert.equal(puts.length, 0);
        const lengthValid = await opened.page.$eval('#req-length', (el) => el.classList.contains('valid'));
        assert.equal(lengthValid, false);
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='));
        assert.ok(!parts.href.includes('short7c'));
        assertNoBadConsole(opened.consoleEvents);
        record('L6', true, '7 characters stays on the page and does not call Auth');
    } catch (err) {
        record('L6', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL7(browser, mock) {
    const url = `${PAGE_ORIGIN}/?token_hash=th-mismatch&type=recovery`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        const before = mock.state.requests.length;
        await fillAndSubmit(opened.page, 'Testpass123', 'Testpass456');
        await opened.page.waitForFunction((msg) => {
            return document.getElementById('confirmHint').textContent.includes(msg);
        }, {}, MISMATCH_MSG);
        const hint = await opened.page.$eval('#confirmHint', (el) => el.textContent);
        const error = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.equal(hint, MISMATCH_MSG);
        assert.equal(error, MISMATCH_MSG);
        const puts = mock.state.requests.slice(before).filter((item) => item.method === 'PUT');
        assert.equal(puts.length, 0);
        const flags = await opened.page.evaluate(() => ({
            length: document.getElementById('req-length').classList.contains('valid'),
            match: document.getElementById('req-match').classList.contains('valid')
        }));
        assert.equal(flags.length, true);
        assert.equal(flags.match, false);
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='));
        assertNoBadConsole(opened.consoleEvents);
        record('L7', true, 'mismatched passwords stay on the page');
    } catch (err) {
        record('L7', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL8(browser, mock) {
    mock.state.mode = 'ok';
    const url = `${PAGE_ORIGIN}/?token_hash=th-success&type=recovery`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        const before = mock.state.requests.length;
        await fillAndSubmit(opened.page, 'Testpass123', 'Testpass123');
        await opened.page.waitForFunction((msg) => {
            const success = document.getElementById('successMessage');
            return success && success.classList.contains('show') && success.textContent.includes(msg);
        }, {}, SUCCESS);
        const successVisible = await opened.page.$eval('#successMessage', (el) => getComputedStyle(el).display !== 'none');
        const formHidden = await opened.page.$eval('#resetForm', (el) => getComputedStyle(el).display === 'none');
        const text = await opened.page.$eval('#successText', (el) => el.textContent);
        assert.equal(successVisible, true);
        assert.equal(formHidden, true);
        assert.equal(text, SUCCESS);
        const calls = mock.state.requests.slice(before);
        const put = calls.find((item) => item.method === 'PUT' && item.path === '/auth/v1/user');
        const logout = calls.find((item) => item.method === 'POST' && item.path === '/auth/v1/logout');
        assert.ok(put, calls.map((item) => item.path).join(', '));
        assert.ok(logout, calls.map((item) => `${item.method} ${item.path}${item.search}`).join(', '));
        assert.ok(logout.search.includes('scope=local'), logout.search);
        const cleared = await opened.page.evaluate(() => ({
            password: document.getElementById('password').value,
            confirm: document.getElementById('confirmPassword').value,
            stored: Object.keys(localStorage)
        }));
        assert.equal(cleared.password, '');
        assert.equal(cleared.confirm, '');
        assert.deepEqual(cleared.stored, []);
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='));
        assert.ok(!parts.href.includes('Testpass123'));
        const hrefs = await opened.page.evaluate(() => window.location.href);
        assert.ok(!hrefs.includes('dandee://'));
        assertNoBadConsole(opened.consoleEvents);
        record('L8', true, 'password saved, local sign-out, success message, no redirect');
    } catch (err) {
        record('L8', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioReuse(browser, mock) {
    mock.state.mode = 'reuse';
    const url = `${PAGE_ORIGIN}/?token_hash=th-reuse&type=recovery`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        await fillAndSubmit(opened.page, 'Testpass123', 'Testpass123');
        await opened.page.waitForFunction((msg) => document.getElementById('errorMessage').textContent.includes(msg), {}, REUSE_MSG);
        const text = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.equal(text, REUSE_MSG);
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='));
        assertNoBadConsole(opened.consoleEvents);
        record('reuse', true, 'same-password response uses the friendly message');
    } catch (err) {
        record('reuse', false, err.message);
    } finally {
        mock.state.mode = 'ok';
        await opened.context.close();
    }
}

async function scenarioL9(browser, mock) {
    mock.state.mode = 'weak';
    const url = `${PAGE_ORIGIN}/?token_hash=th-weak&type=recovery`;
    const opened = await openPage(browser, url);
    try {
        await waitForSettle(opened.page);
        await fillAndSubmit(opened.page, 'Testpass123', 'Testpass123');
        await opened.page.waitForFunction((msg) => document.getElementById('errorMessage').textContent.includes(msg), {}, WEAK_MSG);
        const weakText = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.equal(weakText, WEAK_MSG);
        const stillThere = await opened.page.$eval('#successMessage', (el) => el.classList.contains('show'));
        assert.equal(stillThere, false);

        await mock.close();
        await fillAndSubmit(opened.page, 'Testpass123', 'Testpass123');
        await opened.page.waitForFunction((msg) => document.getElementById('errorMessage').textContent.includes(msg), {}, CONNECTION_MSG);
        const networkText = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.equal(networkText, CONNECTION_MSG);
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='));
        assertNoBadConsole(opened.consoleEvents);
        assert.deepEqual(opened.blocked, []);
        record('L9', true, 'weak password message, then connection message');
    } catch (err) {
        record('L9', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL10(browser) {
    const url = `${PAGE_ORIGIN}/?token_hash=th-blocked&type=recovery`;
    const opened = await openPage(browser, url, { blockVendor: true });
    try {
        await opened.page.waitForFunction((msg) => document.getElementById('errorMessage').textContent.includes(msg), {}, LOAD_ERROR);
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        const error = await opened.page.$eval('#errorMessage', (el) => el.textContent);
        assert.equal(disabled, true);
        assert.equal(error, LOAD_ERROR);
        await opened.page.focus('#password');
        await opened.page.type('#password', 'Testpass123');
        await opened.page.keyboard.press('Enter');
        await opened.page.evaluate(() => {
            document.getElementById('confirmPassword').value = 'Testpass123';
            document.getElementById('passwordForm').submit();
        });
        await new Promise((resolve) => setTimeout(resolve, 400));
        const parts = await urlParts(opened.page);
        assert.ok(!parts.href.includes('password='), parts.href);
        assert.ok(!parts.href.includes('confirmPassword='), parts.href);
        assert.ok(!parts.href.includes('Testpass123'), parts.href);
        const pageErrors = opened.consoleEvents.filter((event) => event.type === 'pageerror');
        assert.deepEqual(pageErrors, []);
        const joined = opened.consoleEvents.map((event) => event.text).join('\n');
        assert.ok(!joined.includes("Identifier 'supabase' has already been declared"));
        assert.ok(!/is not defined/.test(joined), joined);
        record('L10', true, 'missing library keeps the button disabled and the password out of the URL');
    } catch (err) {
        record('L10', false, err.message);
    } finally {
        await opened.context.close();
    }
}

async function scenarioL11(browser) {
    const url = `${PAGE_ORIGIN}/`;
    const opened = await openPage(browser, url, { javaScript: false });
    try {
        const html = await opened.page.content();
        assert.ok(html.includes(NOSCRIPT), html.slice(0, 500));
        const disabled = await opened.page.$eval('#resetBtn', (el) => el.disabled);
        const method = await opened.page.$eval('#passwordForm', (el) => el.method);
        assert.equal(disabled, true);
        assert.equal(method, 'post');
        record('L11', true, 'noscript message and disabled button');
    } catch (err) {
        record('L11', false, err.message);
    } finally {
        await opened.context.close();
    }
}

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
