const express = require('express');
const router = express.Router();
const db = require('../config/db');

/**
 * POST /api/products
 * Creates a new product and sets its initial inventory in a given warehouse.
 *
 * PART 1 - BUGS FIXED FROM ORIGINAL CODE:
 * 1. Added input validation — prevents crashes from missing/wrong fields
 * 2. Added SKU uniqueness check — SKUs must be unique across the platform
 * 3. Used DB transaction — product + inventory insert are atomic (both succeed or both fail)
 * 4. Used db.session.flush() equivalent (transaction) instead of two separate commits
 * 5. Price validated as positive number (use DECIMAL in DB, not float, to avoid rounding errors)
 * 6. initial_quantity validated as non-negative integer
 * 7. Returns 201 Created instead of 200 (REST best practice for resource creation)
 * 8. Wrapped in try/catch with proper error responses
 */

router.post('/products', async (req, res) => {
  const { name, sku, price, warehouse_id, initial_quantity } = req.body;

  // --- 1. Input Validation ---
  if (!name || !sku || price === undefined || !warehouse_id || initial_quantity === undefined) {
    return res.status(400).json({ error: 'Missing required fields: name, sku, price, warehouse_id, initial_quantity' });
  }

  if (typeof price !== 'number' || price < 0) {
    return res.status(400).json({ error: 'Price must be a positive number' });
  }

  if (!Number.isInteger(initial_quantity) || initial_quantity < 0) {
    return res.status(400).json({ error: 'initial_quantity must be a non-negative integer' });
  }

  // --- 2. Use a transaction so both inserts are atomic ---
  const connection = await db.getConnection();
  await connection.beginTransaction();

  try {
    // --- 3. Check SKU uniqueness ---
    const [existing] = await connection.query(
      'SELECT id FROM products WHERE sku = ?',
      [sku.trim().toUpperCase()]
    );

    if (existing.length > 0) {
      await connection.rollback();
      return res.status(409).json({ error: 'A product with this SKU already exists' });
    }

    // --- 4. Insert Product ---
    const [productResult] = await connection.query(
      'INSERT INTO products (name, sku, price, warehouse_id) VALUES (?, ?, ?, ?)',
      [name, sku.trim().toUpperCase(), price, warehouse_id]
    );
    const productId = productResult.insertId;

    // --- 5. Insert Inventory (same transaction) ---
    await connection.query(
      'INSERT INTO inventory (product_id, warehouse_id, quantity) VALUES (?, ?, ?)',
      [productId, warehouse_id, initial_quantity]
    );

    // --- 6. Commit only if both succeed ---
    await connection.commit();

    // --- 7. Return 201 Created ---
    return res.status(201).json({
      message: 'Product created successfully',
      product_id: productId
    });

  } catch (error) {
    await connection.rollback();
    console.error('Error creating product:', error.message);
    return res.status(500).json({ error: 'Internal server error' });

  } finally {
    connection.release();
  }
});

module.exports = router;
