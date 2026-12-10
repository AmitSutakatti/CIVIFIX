
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { URLS } from '../config.js';

// Track HTTP error status codes
const status429 = new Counter('http_429');
const status500 = new Counter('http_500');
const status503 = new Counter('http_503');
const otherErrors = new Counter('http_other_errors');

// Short diagnostic test
export const options = {
    stages: [
        { duration: '15s', target: 5 },
        { duration: '15s', target: 10 },
        { duration: '10s', target: 0 },
    ],

    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<1800']
    }
};

const BASE_URL = URLS.USER;

// Login once before virtual users start
export function setup() {
    const payload = JSON.stringify({
        email: __ENV.USER_EMAIL,
        password: __ENV.USER_PASSWORD
    });

    const response = http.post(
        `${BASE_URL}/api/auth/login`,
        payload,
        {
            headers: {
                'Content-Type': 'application/json'
            }
        }
    );

    check(response, {
        'Login returns HTTP 200': r => r.status === 200
    });

    if (response.status !== 200) {
        throw new Error(
            `Login failed. Status: ${response.status}`
        );
    }

    const body = response.json();
    const token = body.data?.token;

    if (!token) {
        throw new Error('JWT token not found in data.token');
    }

    return { token };
}

// Each virtual user tests the profile endpoint
export default function (data) {
    const response = http.get(
        `${BASE_URL}/api/auth/me`,
        {
            headers: {
                Authorization: `Bearer ${data.token}`
            }
        }
    );

    // Temporary performance diagnostics
    console.log(
        `Status: ${response.status} | ` +
        `Waiting: ${response.timings.waiting.toFixed(2)}ms | ` +
        `Connecting: ${response.timings.connecting.toFixed(2)}ms | ` +
        `TLS: ${response.timings.tls_handshaking.toFixed(2)}ms`
    );

    // Count HTTP errors
    if (response.status === 429) {
        status429.add(1);
    } else if (response.status === 500) {
        status500.add(1);
    } else if (response.status === 503) {
        status503.add(1);
    } else if (response.status !== 200) {
        otherErrors.add(1);
    }

    // Validate response
    check(response, {
        'Profile returns HTTP 200': r => r.status === 200,

        'Profile contains user data': r => {
            if (r.status !== 200) return false;

            const body = r.json();
            return !!body.data?.user?.email;
        }
    });

    sleep(1);
}

/*
Run from the CivicFix project root:

k6 run `
-e USER_EMAIL="your_test_email" `
-e USER_PASSWORD="your_test_password" `
performance-testing/user/user-auth-test.js
*/
