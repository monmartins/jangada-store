module.exports = {
  JWT_SECRET: process.env.JWT_SECRET || 'jangada123',

  AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || 'AKIAJANGADADEMO12345',
  AWS_SECRET_ACCESS_KEY:
    process.env.AWS_SECRET_ACCESS_KEY || 'jAnGaDa/DeMo+SeCrEt/NaO+UsAr/2026xYz0123456',

  AWS_REGION: process.env.AWS_REGION || 'us-east-1',
  DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT,

  DEBUG: (process.env.DEBUG || 'true') === 'true',

  TABLES: {
    users: process.env.TABLE_USERS || 'jangada-users',
    products: process.env.TABLE_PRODUCTS || 'jangada-products',
    orders: process.env.TABLE_ORDERS || 'jangada-orders',
    reviews: process.env.TABLE_REVIEWS || 'jangada-reviews',
    coupons: process.env.TABLE_COUPONS || 'jangada-coupons',
  },
};
