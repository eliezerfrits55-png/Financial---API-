//1.express est plus simple que le module natif HTTP car 
// express simplifie enormement le developpement backend avec
// - Routing intuitif
// -middlewares qui gere automatiquement le parsing des corps de requetes, alors que hTTo natif assemble manuellement les chunks de donnees
// -error handling
//2. la difference entre  req.params et req.query est : 
// req.params : capture des segments dynamiques dans  le chemin de l'URl
// req.query : capture les parametres apres  le ?  dans l'URL
// 3. on utilise express.json() car :
// c'est un middleware interger qui parse automatiquement le corps  des requetes entrantes au format JSON, elle rend les donnees disponibles via req.body et elle gere les erreurs de parsing JSON invalible, sans ce middleware  req.body serait undefined  pour les requetes POST/PUT//

const express = require('express');
const path = require('path');

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const initialTransactions = [
    {
        id: 1,
        title: 'Salaire freelance',
        amount: 2400,
        type: 'income',
        category: 'Revenus',
        createdAt: '2026-05-01T09:00:00.000Z'
    },
    {
        id: 2,
        title: 'Loyer',
        amount: 780,
        type: 'expense',
        category: 'Logement',
        createdAt: '2026-05-03T11:30:00.000Z'
    },
    {
        id: 3,
        title: 'Courses',
        amount: 126.5,
        type: 'expense',
        category: 'Alimentation',
        createdAt: '2026-05-06T17:15:00.000Z'
    },
    {
        id: 4,
        title: 'Projet web',
        amount: 950,
        type: 'income',
        category: 'Clients',
        createdAt: '2026-05-12T14:45:00.000Z'
    }
];

let transactions = initialTransactions.map((transaction) => ({ ...transaction }));
let currentId = Math.max(...transactions.map((transaction) => transaction.id)) + 1;

const validTypes = ['income', 'expense'];

function parseId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function parseAmount(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
}

function validateTransactionPayload(payload, { partial = false } = {}) {
    const errors = [];
    const sanitized = {};

    if (!partial || Object.prototype.hasOwnProperty.call(payload, 'title')) {
        if (typeof payload.title !== 'string' || payload.title.trim().length === 0) {
            errors.push("Le champ 'title' est obligatoire et doit etre un texte non vide.");
        } else {
            sanitized.title = payload.title.trim();
        }
    }

    if (!partial || Object.prototype.hasOwnProperty.call(payload, 'amount')) {
        const amount = parseAmount(payload.amount);
        if (amount === null || amount <= 0) {
            errors.push("Le champ 'amount' est obligatoire et doit etre un nombre positif.");
        } else {
            sanitized.amount = amount;
        }
    }

    if (!partial || Object.prototype.hasOwnProperty.call(payload, 'type')) {
        if (!validTypes.includes(payload.type)) {
            errors.push("Le champ 'type' doit etre 'income' ou 'expense'.");
        } else {
            sanitized.type = payload.type;
        }
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'category')) {
        if (typeof payload.category !== 'string' || payload.category.trim().length === 0) {
            errors.push("Le champ 'category' doit etre un texte non vide.");
        } else {
            sanitized.category = payload.category.trim();
        }
    }

    return { errors, sanitized };
}

function getSummary() {
    const totalIncome = transactions
        .filter((transaction) => transaction.type === 'income')
        .reduce((sum, transaction) => sum + transaction.amount, 0);

    const totalExpenses = transactions
        .filter((transaction) => transaction.type === 'expense')
        .reduce((sum, transaction) => sum + transaction.amount, 0);

    return {
        totalIncome,
        totalExpenses,
        balance: totalIncome - totalExpenses,
        totalTransactions: transactions.length
    };
}

function listTransactions(req, res) {
    let result = [...transactions];
    const { type, minAmount, maxAmount, search } = req.query;

    if (type) {
        const normalizedType = String(type).toLowerCase();
        if (!validTypes.includes(normalizedType)) {
            return res.status(400).json({
                success: false,
                error: "Le filtre 'type' doit etre 'income' ou 'expense'."
            });
        }
        result = result.filter((transaction) => transaction.type === normalizedType);
    }

    if (minAmount) {
        const amount = parseAmount(minAmount);
        if (amount === null) {
            return res.status(400).json({
                success: false,
                error: "Le filtre 'minAmount' doit etre un nombre valide."
            });
        }
        result = result.filter((transaction) => transaction.amount >= amount);
    }

    if (maxAmount) {
        const amount = parseAmount(maxAmount);
        if (amount === null) {
            return res.status(400).json({
                success: false,
                error: "Le filtre 'maxAmount' doit etre un nombre valide."
            });
        }
        result = result.filter((transaction) => transaction.amount <= amount);
    }

    if (search) {
        const term = String(search).trim().toLowerCase();
        result = result.filter((transaction) =>
            transaction.title.toLowerCase().includes(term) ||
            transaction.category.toLowerCase().includes(term)
        );
    }

    result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.status(200).json({
        success: true,
        count: result.length,
        transactions: result
    });
}

function getTransaction(req, res) {
    const id = parseId(req.params.id);
    const transaction = transactions.find((item) => item.id === id);

    if (!id || !transaction) {
        return res.status(404).json({
            success: false,
            error: `Transaction avec l'id ${req.params.id} non trouvee.`
        });
    }

    res.status(200).json({
        success: true,
        transaction
    });
}

function createTransaction(req, res) {
    const { errors, sanitized } = validateTransactionPayload(req.body);

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            errors
        });
    }

    const newTransaction = {
        id: currentId++,
        title: sanitized.title,
        amount: sanitized.amount,
        type: sanitized.type,
        category: sanitized.category || 'General',
        createdAt: new Date().toISOString()
    };

    transactions.push(newTransaction);

    res.status(201).json({
        success: true,
        transaction: newTransaction
    });
}

function updateTransaction(req, res) {
    const id = parseId(req.params.id);
    const transactionIndex = transactions.findIndex((item) => item.id === id);

    if (!id || transactionIndex === -1) {
        return res.status(404).json({
            success: false,
            error: `Transaction avec l'id ${req.params.id} non trouvee.`
        });
    }

    const { errors, sanitized } = validateTransactionPayload(req.body, { partial: true });

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            errors
        });
    }

    transactions[transactionIndex] = {
        ...transactions[transactionIndex],
        ...sanitized,
        updatedAt: new Date().toISOString()
    };

    res.status(200).json({
        success: true,
        transaction: transactions[transactionIndex]
    });
}

function deleteTransaction(req, res) {
    const id = parseId(req.params.id);
    const transactionIndex = transactions.findIndex((item) => item.id === id);

    if (!id || transactionIndex === -1) {
        return res.status(404).json({
            success: false,
            error: `Transaction avec l'id ${req.params.id} non trouvee.`
        });
    }

    const [deletedTransaction] = transactions.splice(transactionIndex, 1);

    res.status(200).json({
        success: true,
        message: `Transaction "${deletedTransaction.title}" supprimee avec succes.`,
        deletedTransaction
    });
}

function getSummaryRoute(req, res) {
    res.status(200).json({
        success: true,
        summary: getSummary()
    });
}

app.get('/api', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Finance API',
        endpoints: [
            'GET /api/transactions',
            'GET /api/transactions/:id',
            'POST /api/transactions',
            'PUT /api/transactions/:id',
            'DELETE /api/transactions/:id',
            'GET /api/stats/summary'
        ]
    });
});

app.get('/api/transactions', listTransactions);
app.get('/api/transactions/:id', getTransaction);
app.post('/api/transactions', createTransaction);
app.put('/api/transactions/:id', updateTransaction);
app.delete('/api/transactions/:id', deleteTransaction);
app.get('/api/stats/summary', getSummaryRoute);

app.get('/transactions', listTransactions);
app.get('/transactions/:id', getTransaction);
app.post('/transactions', createTransaction);
app.put('/transactions/:id', updateTransaction);
app.delete('/transactions/:id', deleteTransaction);
app.get('/stats/summary', getSummaryRoute);

app.post('/api/dev/reset', (req, res) => {
    if (process.env.NODE_ENV !== 'test') {
        return res.status(403).json({
            success: false,
            error: 'Reset disponible uniquement en environnement de test.'
        });
    }

    transactions = initialTransactions.map((transaction) => ({ ...transaction }));
    currentId = Math.max(...transactions.map((transaction) => transaction.id)) + 1;

    res.status(200).json({
        success: true,
        count: transactions.length
    });
});

app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({
            success: false,
            error: 'Le corps JSON est invalide.'
        });
    }

    next(err);
});

app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: `Route ${req.method} ${req.originalUrl} non trouvee.`
    });
});

if (require.main === module) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`Finance API demarree sur http://localhost:${PORT}`);
        console.log(`Dashboard disponible sur http://localhost:${PORT}`);
    });
}

module.exports = app;
