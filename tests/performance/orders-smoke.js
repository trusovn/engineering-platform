import http from 'k6/http';
import { check } from 'k6';

export const options = {
    vus: 1,
    iterations: 1,
    thresholds: {
        checks: ['rate==1'],
        http_req_failed: ['rate==0'],
    },
};

const baseUrl = __ENV.BASE_URL || 'http://host.docker.internal:8081';

export default function () {
    const isbn = `perf-${Date.now()}-${__VU}-${__ITER}`;

    const response = http.post(
        `${baseUrl}/v1/orders`,
        JSON.stringify({
            customerId: 'performance-smoke',
            isbn,
            quantity: 1,
        }),
        {
            headers: { 'Content-Type': 'application/json' },
        }
    );

    check(response, {
        'status is 200': (r) => r.status === 200,
        'response contains an order id': (r) => Number.isInteger(r.json('id')),
        'ISBN is returned unchanged': (r) => r.json('isbn') === isbn,
        'quantity is returned unchanged': (r) => r.json('quantity') === 1,
    });
}
