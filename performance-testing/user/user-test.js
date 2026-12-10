
import http from 'k6/http';
import { check } from 'k6';
import { URLS, THRESHOLDS } from '../config.js';

export const options = {
    vus: 10,
    duration: '30s',
    thresholds: THRESHOLDS
};

export default function () {

    const response = http.get(
        `${URLS.USER}/api/health`
    );

    check(response, {
        'Status is 200': (r) => r.status === 200
    });
}
