export const URLS = {
    USER: 'https://userbackend-civifix.onrender.com',
    MUNICIPAL: 'https://officer-backend-q3z2.onrender.com',
    CONTRACTOR: 'https://civifix-contractor-backend.onrender.com',
     USER_SINGAPORE:'https://civifix-1.onrender.com'
};

export const THRESHOLDS = {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000']
};