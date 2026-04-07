const express = require('express');
const router = express.Router();
const db = require('../config/db');

/**
 * GET /api/companies/:company_id/alerts/low-stock
 * Returns low-stock alerts for all warehouses of a company.
 *
 * ASSUMPTIONS MADE:
 * - "Recent sales activity" = at least 1 sale in the last 30 days
 * - days_until_stockout = current stock / average daily sales (last 30 days)
 * - If avg daily sales = 0, days_until_stockout is returned as null
 * - Preferred supplier is returned first; if none marked preferred, first supplier is used
 * - Only is_active = TRUE products are included
 * - low_stock_threshold is stored per product in the products table
 */

router.get('/companies/:company_id/alerts/low-stock', async (req, res) => {
  const { company_id } = req.params;

  try {
    // --- 1. Check if company exists ---
    const [company] = await db.query(
      'SELECT id FROM companies WHERE id = ?',
      [company_id]
    );

    if (company.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    // --- 2. Main query: low stock products with recent sales + supplier info ---
    const query = `
      SELECT 
        p.id AS product_id,
        p.name AS product_name,
        p.sku,
        p.low_stock_threshold AS threshold,
        w.id AS warehouse_id,
        w.name AS warehouse_name,
        i.quantity AS current_stock,

        -- Total sales in last 30 days for this product+warehouse
        COALESCE(SUM(s.quantity_sold), 0) AS total_sold_30_days,

        -- Preferred supplier details
        sup.id AS supplier_id,
        sup.name AS supplier_name,
        sup.contact_email

      FROM products p

      -- Join warehouses belonging to this company
      JOIN warehouses w ON w.company_id = p.company_id

      -- Join inventory for stock levels
      JOIN inventory i 
        ON i.product_id = p.id 
        AND i.warehouse_id = w.id

      -- Only include products with recent sales (INNER JOIN filters out no-sales products)
      JOIN sales s 
        ON s.product_id = p.id 
        AND s.warehouse_id = w.id
        AND s.sold_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)

      -- Get supplier (preferred first)
      LEFT JOIN product_suppliers ps 
        ON ps.product_id = p.id
      LEFT JOIN suppliers sup 
        ON sup.id = ps.supplier_id

      WHERE p.company_id = ?
        AND p.is_active = TRUE
        AND i.quantity < p.low_stock_threshold

      GROUP BY 
        p.id, p.name, p.sku, p.low_stock_threshold,
        w.id, w.name, i.quantity,
        sup.id, sup.name, sup.contact_email

      ORDER BY ps.is_preferred DESC
    `;

    const [rows] = await db.query(query, [company_id]);

    if (rows.length === 0) {
      return res.status(200).json({ alerts: [], total_alerts: 0 });
    }

    // --- 3. Format response ---
    const alerts = rows.map(row => {
      // Calculate days until stockout
      const avgDailySales = row.total_sold_30_days / 30;
      const days_until_stockout = avgDailySales > 0
        ? Math.round(row.current_stock / avgDailySales)
        : null; // null means no sales trend available

      return {
        product_id: row.product_id,
        product_name: row.product_name,
        sku: row.sku,
        warehouse_id: row.warehouse_id,
        warehouse_name: row.warehouse_name,
        current_stock: row.current_stock,
        threshold: row.threshold,
        days_until_stockout,
        supplier: row.supplier_id ? {
          id: row.supplier_id,
          name: row.supplier_name,
          contact_email: row.contact_email
        } : null
      };
    });

    // --- 4. Sort by most urgent first (fewest days until stockout) ---
    alerts.sort((a, b) => {
      if (a.days_until_stockout === null) return 1;
      if (b.days_until_stockout === null) return -1;
      return a.days_until_stockout - b.days_until_stockout;
    });

    return res.status(200).json({
      alerts,
      total_alerts: alerts.length
    });

  } catch (error) {
    console.error('Error fetching low stock alerts:', error.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
