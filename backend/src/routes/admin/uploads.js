import { Router } from 'express';
import { authRequired, adminRequired } from '../../middleware/auth.js';
import { productImageUpload } from '../../middleware/upload.js';

const router = Router();
router.use(authRequired, adminRequired);

router.post('/product-image', (req, res) => {
  productImageUpload.single('image')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Image must be 2 MB or smaller' });
      }
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }
    const url = `/uploads/products/${req.file.filename}`;
    res.status(201).json({ url, filename: req.file.filename });
  });
});

export default router;
