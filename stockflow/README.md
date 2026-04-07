# StockFlow – Inventory Management API

A B2B inventory management backend built with **Node.js**, **Express.js**, and **MySQL**.  
This is a case study submission covering code review, database design, and API implementation.

---

## Table of Contents
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
- [API Endpoints](#api-endpoints)
- [Part 1 – Code Review & Bug Fixes](#part-1--code-review--bug-fixes)
- [Part 2 – Database Design](#part-2--database-design)
- [Part 3 – Low Stock Alert Endpoint](#part-3--low-stock-alert-endpoint)
- [Assumptions Made](#assumptions-made)
- [Questions for Product Team](#questions-for-product-team)

---

## Project Structure

```
stockflow/
├── src/
│   ├── app.js                  # Entry point
│   ├── config/
│   │   └── db.js               # MySQL connection pool
│   └── routes/
│       ├── products.js         # POST /api/products (Part 1)
│       └── alerts.js           # GET /api/companies/:id/alerts/low-stock (Part 3)
├── database/
│   └── schema.sql              # Full DB schema (Part 2)
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Setup Instructions

### 1. Clone the repo
```bash
git clone https://github.com/YOUR_USERNAME/stockflow-inventory-api.git
cd stockflow-inventory-api
```

### 2. Install dependencies
```bash
npm install
```

### 3. Set up environment variables
```bash
cp .env.example .env
# Edit .env with your MySQL credentials
```

### 4. Set up the database
```bash
mysql -u root -p < database/schema.sql
```

### 5. Start the server
```bash
# Development
npm run dev

# Production
npm start
```

---

## API Endpoints

### POST /api/products
Creates a new product and sets initial inventory.

**Request Body:**
```json
{
  "name": "Widget A",
  "sku": "WID-001",
  "price": 29.99,
  "warehouse_id": 1,
  "initial_quantity": 100
}
```

**Success Response (201):**
```json
{
  "message": "Product created successfully",
  "product_id": 5
}
```

---

### GET /api/companies/:company_id/alerts/low-stock
Returns low-stock alerts for all warehouses of a company.

**Success Response (200):**
```json
{
  "alerts": [
    {
      "product_id": 123,
      "product_name": "Widget A",
      "sku": "WID-001",
      "warehouse_id": 456,
      "warehouse_name": "Main Warehouse",
      "current_stock": 5,
      "threshold": 20,
      "days_until_stockout": 12,
      "supplier": {
        "id": 789,
        "name": "Supplier Corp",
        "contact_email": "orders@supplier.com"
      }
    }
  ],
  "total_alerts": 1
}
```

---

## Part 1 – Code Review & Bug Fixes

### Bugs found in original code:

| # | Issue | Impact |
|---|-------|--------|
| 1 | No input validation | App crashes with unhandled error if fields are missing |
| 2 | Two separate `commit()` calls | If inventory insert fails, product exists with no inventory — bad data |
| 3 | No SKU uniqueness check | Duplicate SKUs get inserted, breaking business logic |
| 4 | No try/catch | Any DB error returns an unhandled 500 crash |
| 5 | Price stored as float | `0.1 + 0.2 = 0.30000000000004` — billing bugs |
| 6 | Returns 200 instead of 201 | Wrong HTTP status for resource creation |
| 7 | No check for negative quantity | `initial_quantity: -5` would be accepted |
| 8 | No auth check | Any caller can create products for any warehouse |

### Fix summary:
- Added full input validation before touching the DB
- Used a **single transaction** — product + inventory insert are atomic
- Added SKU duplicate check before insert
- Wrapped everything in try/catch/finally with proper rollback
- Returns **201 Created** on success
- SKU is normalized (trimmed + uppercased) before saving

---

## Part 2 – Database Design

See full schema in [`database/schema.sql`](./database/schema.sql)

### Tables:
- `companies` — businesses using StockFlow
- `warehouses` — each company can have many warehouses
- `products` — SKU unique per company, price stored as DECIMAL
- `inventory` — stock levels per product per warehouse
- `inventory_logs` — audit trail of every stock change
- `suppliers` — supplier contact info
- `product_suppliers` — links products to suppliers (many-to-many), marks preferred supplier
- `bundle_components` — defines which products make up a bundle
- `sales` — sales records used for stockout prediction

### Key design decisions:
- `DECIMAL(10,2)` for price — avoids float rounding errors
- `UNIQUE(company_id, sku)` — SKU unique per company, not globally
- `inventory_logs` for audit trail — required for compliance and debugging
- `is_preferred` on `product_suppliers` — to quickly find the right supplier for reordering
- Indexes on frequently queried columns (product_id, warehouse_id, sold_at)

---

## Part 3 – Low Stock Alert Endpoint

See implementation in [`src/routes/alerts.js`](./src/routes/alerts.js)

### Logic:
1. Verify the company exists
2. Query products where `current_stock < low_stock_threshold`
3. Only include products with at least 1 sale in the last 30 days (recent activity filter)
4. Calculate `days_until_stockout = current_stock / (total_sold_30_days / 30)`
5. Attach preferred supplier info for each alert
6. Sort by most urgent first (fewest days until stockout)

---

## Assumptions Made

- "Recent sales activity" = at least 1 sale in the **last 30 days**
- `days_until_stockout` is `null` if avg daily sales = 0 (no trend to calculate from)
- `low_stock_threshold` is stored **per product** (not per warehouse or product type)
- SKU is **unique per company**, not globally across all companies
- Preferred supplier is returned in alerts; falls back to first available supplier
- Only `is_active = TRUE` products are included in alerts

---

## Questions for Product Team

1. Is SKU unique per company or globally across all companies?
2. What defines "recent" sales — last 7 days? 30 days? Should it be configurable?
3. Is `low_stock_threshold` the same for all warehouses or different per warehouse?
4. Can a bundle product carry its own stock, or is it always derived from its components?
5. Do we need user roles (admin vs staff) per company?
6. Should deleted products be hard deleted or soft deleted (is_active flag)?
7. Do we need multi-currency support for pricing?

---

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MySQL (via mysql2)
- **Environment:** dotenv
