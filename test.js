const assert = require('node:assert/strict');
const test = require('node:test');
const app = require('./server');

let server;
let baseUrl;

test.before(async () => {
    process.env.NODE_ENV = 'test';
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.beforeEach(async () => {
    await request('/api/dev/reset', { method: 'POST' });
});

test.after(async () => {
    await new Promise((resolve) => server.close(resolve));
});

async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        },
        ...options
    });
    const body = await response.json();
    return { response, body };
}

test('GET /api/transactions retourne les transactions de depart', async () => {
    const { response, body } = await request('/api/transactions');

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.count, 4);
});

test('POST /api/transactions cree une transaction valide', async () => {
    const { response, body } = await request('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
            title: 'Formation Node.js',
            amount: 180,
            type: 'expense',
            category: 'Education'
        })
    });

    assert.equal(response.status, 201);
    assert.equal(body.success, true);
    assert.equal(body.transaction.title, 'Formation Node.js');
    assert.equal(body.transaction.amount, 180);
});

test('POST /api/transactions rejette les donnees invalides', async () => {
    const { response, body } = await request('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
            title: '',
            amount: -10,
            type: 'bonus'
        })
    });

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.errors.length, 3);
});

test('PUT /api/transactions/:id met a jour une transaction', async () => {
    const { response, body } = await request('/api/transactions/1', {
        method: 'PUT',
        body: JSON.stringify({
            amount: 2600,
            category: 'Clients VIP'
        })
    });

    assert.equal(response.status, 200);
    assert.equal(body.transaction.amount, 2600);
    assert.equal(body.transaction.category, 'Clients VIP');
    assert.ok(body.transaction.updatedAt);
});

test('DELETE /api/transactions/:id supprime une transaction', async () => {
    const { response, body } = await request('/api/transactions/2', {
        method: 'DELETE'
    });

    assert.equal(response.status, 200);
    assert.equal(body.success, true);

    const list = await request('/api/transactions');
    assert.equal(list.body.count, 3);
});

test('GET /api/stats/summary calcule le resume', async () => {
    const { response, body } = await request('/api/stats/summary');

    assert.equal(response.status, 200);
    assert.equal(body.summary.totalIncome, 3350);
    assert.equal(body.summary.totalExpenses, 906.5);
    assert.equal(body.summary.balance, 2443.5);
});
