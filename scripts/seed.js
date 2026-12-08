// Cria as tabelas e popula os dados de exemplo.
const {
  DynamoDBClient,
  CreateTableCommand,
  DeleteTableCommand,
  ListTablesCommand,
} = require('@aws-sdk/client-dynamodb');
const cfg = require('../src/lib/config');
const db = require('../src/lib/db');
const { hashPassword } = require('../src/lib/auth');

const raw = new DynamoDBClient({
  region: cfg.AWS_REGION,
  ...(cfg.DYNAMODB_ENDPOINT
    ? { endpoint: cfg.DYNAMODB_ENDPOINT,
        credentials: { accessKeyId: cfg.AWS_ACCESS_KEY_ID, secretAccessKey: cfg.AWS_SECRET_ACCESS_KEY } }
    : {}),
});

const SCHEMAS = {
  [cfg.TABLES.users]: [['email', 'HASH']],
  [cfg.TABLES.products]: [['id', 'HASH']],
  [cfg.TABLES.orders]: [['id', 'HASH']],
  [cfg.TABLES.reviews]: [['productId', 'HASH'], ['id', 'RANGE']],
  [cfg.TABLES.coupons]: [['code', 'HASH']],
};

async function waitForDynamo() {
  for (let i = 0; i < 30; i++) {
    try { return await raw.send(new ListTablesCommand({})); }
    catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  throw new Error('DynamoDB não respondeu');
}

async function main() {
  const { TableNames = [] } = await waitForDynamo();
  for (const [name, keys] of Object.entries(SCHEMAS)) {
    if (TableNames.includes(name)) await raw.send(new DeleteTableCommand({ TableName: name }));
    await raw.send(new CreateTableCommand({
      TableName: name,
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: keys.map(([AttributeName, KeyType]) => ({ AttributeName, KeyType })),
      AttributeDefinitions: keys.map(([AttributeName]) => ({ AttributeName, AttributeType: 'S' })),
    }));
    console.log('tabela criada:', name);
  }

  const users = [
    { email: 'admin@jangada.store', name: 'Admin Jangada', role: 'admin', password: 'admin123',
      note: 'FLAG{idor_e_exposicao_excessiva}' },
    { email: 'ana@exemplo.com', name: 'Ana Cliente', role: 'customer', password: 'ana2026' },
    { email: 'bruno@exemplo.com', name: 'Bruno Cliente', role: 'customer', password: '123456' },
  ];
  for (const u of users) {
    await db.put(cfg.TABLES.users, { ...u, password: hashPassword(u.password), createdAt: new Date().toISOString() });
  }

  const products = [
    { id: 'p1', name: 'Livro: Threat Modeling na Prática', category: 'livros', price: 89.9, stock: 10, visibility: 'publico',
      description: 'STRIDE, DFDs e muito café.', costPrice: 31.5, supplierNote: 'fornecedor: Editora X, margem 65%' },
    { id: 'p2', name: 'Livro: OWASP Top 10 Comentado', category: 'livros', price: 0.1, stock: 100, visibility: 'publico',
      description: 'Preço promocional de 10 centavos (teste de float).', costPrice: 0.05 },
    { id: 'p3', name: 'Camiseta "Shift Left"', category: 'vestuario', price: 59.9, stock: 3, visibility: 'publico',
      description: 'Edição limitada — só 3 unidades.', costPrice: 18 },
    { id: 'p4', name: 'Rede de dormir cearense', category: 'casa', price: 149.0, stock: 5, visibility: 'publico',
      description: 'Feita em Jaguaruana.', costPrice: 60 },
    { id: 'p99', name: '[RASCUNHO] Lançamento secreto', category: 'livros', price: 999, stock: 1, visibility: 'rascunho',
      description: 'FLAG{partiql_injection_no_dynamodb}', costPrice: 1 },
  ];
  for (const p of products) await db.put(cfg.TABLES.products, p);

  await db.put(cfg.TABLES.coupons, { code: 'BEMVINDO10', rule: 'total * 0.9', freeShipping: false });
  await db.put(cfg.TABLES.coupons, { code: 'FRETEGRATIS', rule: 'total', freeShipping: true });

  await db.put(cfg.TABLES.orders, {
    id: '100001', owner: 'admin@jangada.store', total: 1999.9, status: 'PAGO', createdAt: '2026-11-30T10:00:00Z',
    lines: [{ productId: 'p99', name: 'Lote corporativo', price: 1999.9, quantity: 1 }],
    shippingAddress: 'Av. Beira Mar, 1000 — Fortaleza/CE', cardLast4: '4242',
    note: 'FLAG{bola_idor_em_pedidos}',
  });
  await db.put(cfg.TABLES.reviews, {
    productId: 'p1', id: 'r1', author: 'Ana Cliente', stars: 5, text: 'Excelente para a disciplina!',
    createdAt: '2026-11-20T12:00:00Z',
  });
  console.log('seed concluído');
}

main().catch((e) => { console.error(e); process.exit(1); });
