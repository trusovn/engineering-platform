import http from 'k6/http';
import { check } from 'k6';

const baseUrl = __ENV.BASE_URL || 'http://host.docker.internal:8081';
const runId = __ENV.RUN_ID;
const rate = Number(__ENV.RATE || 5);
const duration = __ENV.DURATION || '30s';
const preAllocatedVUs = Number(__ENV.PREALLOCATED_VUS || 10);
const maxVUs = Number(__ENV.MAX_VUS || 50);

if (!runId) {
    throw new Error('RUN_ID is required so created orders remain traceable');
}

export const options = {
    scenarios: {
        orders: {
            executor: 'constant-arrival-rate',
            rate,
            timeUnit: '1s',
            duration,
            preAllocatedVUs,
            maxVUs,
        },
    },
    thresholds: {
        checks: ['rate==1'],
        http_req_failed: ['rate==0'],
        dropped_iterations: ['count==0'],
    },
    summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export default function () {
    const isbn = `perf-${runId}-${__VU}-${__ITER}`;

    const response = http.post(
        `${baseUrl}/v1/orders`,
        JSON.stringify({
            customerId: 'performance-load',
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
