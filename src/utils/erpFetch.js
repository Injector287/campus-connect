/**
 * Low-level HTTP client for the Loyola College ERP (`erp.loyolacollege.edu`).
 * Handles automated CAPTCHA-assisted login and transparent session re-authentication.
 */
import axios from 'axios';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';
import { decrypt } from './crypto';
import { db } from '@/lib/db';

const BASE_URL = 'https://erp.loyolacollege.edu';

/**
 * Authenticates against the Loyola ERP login form using an isolated cookie jar
 * and returns a fresh `JSESSIONID` cookie value.
 *
 * @param {string} username - Normalized register number.
 * @param {string} password - Plaintext ERP password.
 * @returns {Promise<string>} Fresh `JSESSIONID` token.
 */
export async function loginToERP(username, password) {
    const jar = new CookieJar();
    const client = wrapper(axios.create({ jar, timeout: 15000 }));

    await client.get(`${BASE_URL}/loyolaonline/students/loginManager/youLogin.jsp`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });

    const captchaRes = await client.post(`${BASE_URL}/loyolaonline/captchas`, {}, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    
    const captchaText = captchaRes.data.trim();

    const payload = new URLSearchParams();
    payload.append('txtSK', encodeURIComponent(password));
    payload.append('txtAN', encodeURIComponent(username));
    payload.append('_tries', '1');
    payload.append('_md5', '');
    payload.append('txtPageAction', '1');
    payload.append('hdnContextPath', 'https://erp.loyolacollege.edu/loyolaonline/students/loginManager/studentslRegistrationtMailVerification.jsp');
    payload.append('login', 'iamalsouser');
    payload.append('passwd', 'haveaniceday');
    payload.append('ccode', captchaText);
    payload.append('hdnId', '0');
    payload.append('_save', 'Log In');

    const loginRes = await client.post(`${BASE_URL}/loyolaonline/students/loginManager/youLogin.jsp`, payload.toString(), {
        headers: { 
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Content-Type': 'application/x-www-form-urlencoded'
        }
    });

    const responseHtml = loginRes.data;
    if (responseHtml.includes('Invalid') || responseHtml.includes('incorrect') || responseHtml.includes('Wrong')) {
        throw new Error('Invalid credentials during background re-authentication.');
    }

    const cookies = await jar.getCookies(`${BASE_URL}/loyolaonline`);
    const jsessionIdCookie = cookies.find(c => c.key === 'JSESSIONID');

    if (!jsessionIdCookie) {
        throw new Error('Failed to establish a new session.');
    }

    return jsessionIdCookie.value;
}

/**
 * Perform a GET or POST request to the ERP, automatically re-authenticating if the session is invalid.
 * @param {Request} request The Next.js API Request object (to read cookies)
 * @param {string} url The ERP URL to fetch
 * @param {object} options Axios options (e.g. { method: 'GET', data: ... }) and overrideJsessionId
 * @returns {object} { data: string, newSessionCookie: object|null, status: number, jsessionId: string }
 */
export async function fetchWithReauth(request, url, options = { method: 'GET' }) {
    const jsessionId = options.overrideJsessionId || request.cookies.get('JSESSIONID')?.value;
    
    // First try with the existing JSESSIONID
    const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        ...options.headers
    };
    
    if (jsessionId) {
        headers['Cookie'] = `JSESSIONID=${jsessionId}`;
    }

    let res;
    try {
        res = await axios({
            url,
            ...options,
            headers,
            timeout: 15000,
            validateStatus: (status) => status < 500 // Allow redirects to pass through
        });
    } catch (e) {
        throw new Error('ERP request failed: ' + e.message);
    }

    // Check if the ERP returned a login page (indicating an expired or missing session)
    let isLoginRedirect = false;
    if (typeof res.data === 'string') {
        isLoginRedirect = res.data.includes('youLogin.jsp') || res.data.includes('loginManager');
    } else if (res.data) {
        try {
            // Handle arraybuffer/Buffer response types safely
            const buf = Buffer.isBuffer(res.data) ? res.data : Buffer.from(res.data);
            const snippet = buf.toString('utf-8', 0, Math.min(buf.length, 4096));
            isLoginRedirect = snippet.includes('youLogin.jsp') || snippet.includes('loginManager');
        } catch (e) {
            // Ignore parsing errors for binary data
            isLoginRedirect = false;
        }
    }
    
    if (!isLoginRedirect && jsessionId) {
        // Success!
        return { data: res.data, newSessionCookie: null, status: res.status, jsessionId, headers: res.headers };
    }

    // Session is invalid. Try to re-authenticate if we have credentials.
    const username = request.cookies.get('ERP_USERNAME')?.value;
    if (!username) {
        throw new Error('Unauthorized. No valid session or credentials found.');
    }

    const user = await db.user.findUnique({ where: { registerNum: username } });
    if (!user || !user.password) {
        throw new Error('Unauthorized. User not found in database.');
    }

    const password = decrypt(user.password);
    if (!password) {
        throw new Error('Failed to decrypt credentials.');
    }

    const newJsessionId = await loginToERP(username, password);

    // Retry the original request with the new JSESSIONID
    const retryHeaders = {
        ...headers,
        'Cookie': `JSESSIONID=${newJsessionId}`
    };

    let retryRes;
    try {
        retryRes = await axios({
            url,
            ...options,
            headers: retryHeaders,
            timeout: 15000
        });
    } catch (e) {
        throw new Error('Retry ERP request failed: ' + e.message);
    }

    return { 
        data: retryRes.data, 
        newSessionCookie: { name: 'JSESSIONID', value: newJsessionId, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' },
        status: retryRes.status,
        jsessionId: newJsessionId,
        headers: retryRes.headers
    };
}
