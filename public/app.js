const formatter = new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR'
});

const elements = {
    apiStatus: document.querySelector('#apiStatus'),
    incomeValue: document.querySelector('#incomeValue'),
    expenseValue: document.querySelector('#expenseValue'),
    balanceValue: document.querySelector('#balanceValue'),
    countValue: document.querySelector('#countValue'),
    transactionList: document.querySelector('#transactionList'),
    transactionForm: document.querySelector('#transactionForm'),
    formMessage: document.querySelector('#formMessage'),
    typeFilter: document.querySelector('#typeFilter'),
    runTestsButton: document.querySelector('#runTestsButton'),
    testList: document.querySelector('#testList')
};

async function request(path, options = {}) {
    const response = await fetch(path, {
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        },
        ...options
    });
    const data = await response.json();

    if (!response.ok) {
        const message = data.errors ? data.errors.join(' ') : data.error;
        throw new Error(message || 'Erreur API');
    }

    return data;
}

function renderSummary(summary) {
    elements.incomeValue.textContent = formatter.format(summary.totalIncome);
    elements.expenseValue.textContent = formatter.format(summary.totalExpenses);
    elements.balanceValue.textContent = formatter.format(summary.balance);
    elements.countValue.textContent = summary.totalTransactions;
}

function renderTransactions(transactions) {
    if (transactions.length === 0) {
        elements.transactionList.innerHTML = '<div class="transaction-row">Aucune transaction trouvee.</div>';
        return;
    }

    elements.transactionList.innerHTML = transactions.map((transaction) => {
        const sign = transaction.type === 'income' ? '+' : '-';
        const date = new Date(transaction.createdAt).toLocaleDateString('fr-FR');

        return `
            <article class="transaction-row">
                <div>
                    <div class="transaction-title">${transaction.title}</div>
                    <div class="transaction-meta">${transaction.category} · ${date}</div>
                </div>
                <div class="amount ${transaction.type}">
                    ${sign}${formatter.format(transaction.amount)}
                </div>
                <button class="delete-button" type="button" data-delete-id="${transaction.id}" aria-label="Supprimer ${transaction.title}">
                    X
                </button>
            </article>
        `;
    }).join('');
}

async function refreshDashboard() {
    try {
        const filter = elements.typeFilter.value;
        const query = filter ? `?type=${filter}` : '';
        const [summaryData, transactionData] = await Promise.all([
            request('/api/stats/summary'),
            request(`/api/transactions${query}`)
        ]);

        renderSummary(summaryData.summary);
        renderTransactions(transactionData.transactions);
        elements.apiStatus.textContent = 'API active';
    } catch (error) {
        elements.apiStatus.textContent = 'API indisponible';
        elements.formMessage.textContent = error.message;
    }
}

async function handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(elements.transactionForm);
    const payload = {
        title: formData.get('title'),
        amount: Number(formData.get('amount')),
        category: formData.get('category') || 'General',
        type: formData.get('type')
    };

    try {
        await request('/api/transactions', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        elements.transactionForm.reset();
        elements.formMessage.textContent = 'Transaction ajoutee.';
        await refreshDashboard();
    } catch (error) {
        elements.formMessage.textContent = error.message;
    }
}

async function handleDelete(event) {
    const button = event.target.closest('[data-delete-id]');
    if (!button) {
        return;
    }

    await request(`/api/transactions/${button.dataset.deleteId}`, {
        method: 'DELETE'
    });
    await refreshDashboard();
}

function renderTest(name, detail, passed) {
    return `
        <article class="test-row">
            <span class="dot ${passed ? 'pass' : 'fail'}"></span>
            <div>
                <div class="test-name">${name}</div>
                <div class="test-detail">${detail}</div>
            </div>
            <strong>${passed ? 'OK' : 'FAIL'}</strong>
        </article>
    `;
}

async function runVisualTests() {
    elements.testList.innerHTML = renderTest('Execution', 'Tests en cours...', true);

    const tests = [];

    try {
        const root = await request('/api');
        tests.push({
            name: 'Documentation API',
            detail: `${root.endpoints.length} routes exposees`,
            passed: root.success && root.endpoints.length >= 6
        });

        const created = await request('/api/transactions', {
            method: 'POST',
            body: JSON.stringify({
                title: 'Test visuel',
                amount: 12.34,
                type: 'expense',
                category: 'Controle'
            })
        });
        tests.push({
            name: 'Creation',
            detail: `Transaction #${created.transaction.id} creee`,
            passed: created.success && created.transaction.amount === 12.34
        });

        const found = await request(`/api/transactions/${created.transaction.id}`);
        tests.push({
            name: 'Lecture par id',
            detail: found.transaction.title,
            passed: found.transaction.id === created.transaction.id
        });

        const updated = await request(`/api/transactions/${created.transaction.id}`, {
            method: 'PUT',
            body: JSON.stringify({ amount: 20 })
        });
        tests.push({
            name: 'Mise a jour',
            detail: formatter.format(updated.transaction.amount),
            passed: updated.transaction.amount === 20
        });

        const deleted = await request(`/api/transactions/${created.transaction.id}`, {
            method: 'DELETE'
        });
        tests.push({
            name: 'Suppression',
            detail: deleted.message,
            passed: deleted.success
        });
    } catch (error) {
        tests.push({
            name: 'Erreur',
            detail: error.message,
            passed: false
        });
    }

    elements.testList.innerHTML = tests
        .map((test) => renderTest(test.name, test.detail, test.passed))
        .join('');

    await refreshDashboard();
}

elements.transactionForm.addEventListener('submit', handleSubmit);
elements.transactionList.addEventListener('click', handleDelete);
elements.typeFilter.addEventListener('change', refreshDashboard);
elements.runTestsButton.addEventListener('click', runVisualTests);

refreshDashboard();
