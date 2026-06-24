import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { waitForDb } from './db.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import categoryRoutes from './routes/categories.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import adminDashboard from './routes/admin/dashboard.js';
import adminProducts from './routes/admin/products.js';
import adminCategories from './routes/admin/categories.js';
import adminOrders from './routes/admin/orders.js';
import adminUsers from './routes/admin/users.js';
import storefrontRoutes from './routes/storefront.js';
import adminStorefront from './routes/admin/storefront.js';
import adminUploads from './routes/admin/uploads.js';
import adminAnalytics from './routes/admin/analytics.js';
import adminCrm from './routes/admin/crm.js';
import adminLocations from './routes/admin/locations.js';
import { ensureUploadDirs, getUploadDir } from './middleware/upload.js';
import { migrateStorefront } from './migrations/storefront.js';
import { migrateLocationCommerce } from './migrations/location-commerce.js';
import { migrateProductImages } from './migrations/product-images.js';
import { migrateIntegrations } from './migrations/integrations.js';
import { migrateSearch, ensureEmbeddingDimensions } from './migrations/search.js';
import { indexAllMissingProducts } from './search/indexer.js';
import { runHealthChecks } from './health.js';
import { getEmbeddingConfig } from './search/embeddingConfig.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174').split(',');

app.use(cors({ origin: corsOrigins, credentials: true }));
app.use(express.json());
ensureUploadDirs();
app.use('/uploads', express.static(getUploadDir()));

async function healthHandler(_req, res) {
  const report = await runHealthChecks();
  const code = report.status === 'ok' ? 200 : 503;
  res.status(code).json(report);
}

app.get('/health', healthHandler);
app.get('/health.json', healthHandler);

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/storefront', storefrontRoutes);
app.use('/api/admin/dashboard', adminDashboard);
app.use('/api/admin/products', adminProducts);
app.use('/api/admin/categories', adminCategories);
app.use('/api/admin/orders', adminOrders);
app.use('/api/admin/users', adminUsers);
app.use('/api/admin/storefront', adminStorefront);
app.use('/api/admin/upload', adminUploads);
app.use('/api/admin/analytics', adminAnalytics);
app.use('/api/admin/crm', adminCrm);
app.use('/api/admin/locations', adminLocations);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image must be 2 MB or smaller' });
  }
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  await waitForDb();
  await migrateStorefront();
  await migrateLocationCommerce();
  await migrateProductImages();
  await migrateIntegrations();
  await migrateSearch();
  const embeddingConfig = await getEmbeddingConfig();
  await ensureEmbeddingDimensions(embeddingConfig.dimensions);
  const indexResult = await indexAllMissingProducts();
  console.log(`Search index: ${indexResult.indexed}/${indexResult.total} products (provider: ${indexResult.provider})`);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shopora API running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
