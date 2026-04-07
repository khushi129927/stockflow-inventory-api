-- ============================================
-- StockFlow - Database Schema
-- Part 2: Database Design
-- ============================================

CREATE DATABASE IF NOT EXISTS stockflow;
USE stockflow;

-- Companies using StockFlow
CREATE TABLE companies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Each company can have multiple warehouses
CREATE TABLE warehouses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    location TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (company_id) REFERENCES companies(id)
);

-- Products belong to a company
-- SKU is unique per company (not globally)
CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    company_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,               -- DECIMAL avoids float rounding issues
    product_type ENUM('standard', 'bundle') DEFAULT 'standard',
    low_stock_threshold INT DEFAULT 10,           -- alert when stock falls below this
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_sku_per_company (company_id, sku),
    FOREIGN KEY (company_id) REFERENCES companies(id)
);

-- Stock levels: how much of each product is in each warehouse
CREATE TABLE inventory (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    warehouse_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_product_warehouse (product_id, warehouse_id),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)
);

-- Audit trail: every inventory change is logged
CREATE TABLE inventory_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    inventory_id INT NOT NULL,
    change_quantity INT NOT NULL,    -- positive = stock added, negative = stock removed
    reason VARCHAR(100),             -- 'sale', 'restock', 'manual_adjustment'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (inventory_id) REFERENCES inventory(id)
);

-- Suppliers who provide products
CREATE TABLE suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Which supplier provides which product (many-to-many)
CREATE TABLE product_suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    supplier_id INT NOT NULL,
    is_preferred BOOLEAN DEFAULT FALSE,  -- preferred supplier for reordering
    lead_time_days INT,                  -- how many days to deliver
    unit_cost DECIMAL(10, 2),
    UNIQUE KEY unique_product_supplier (product_id, supplier_id),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

-- Bundle products: which products are inside a bundle
CREATE TABLE bundle_components (
    id INT AUTO_INCREMENT PRIMARY KEY,
    bundle_product_id INT NOT NULL,
    component_product_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    FOREIGN KEY (bundle_product_id) REFERENCES products(id),
    FOREIGN KEY (component_product_id) REFERENCES products(id)
);

-- Sales records (used to calculate avg daily sales for stockout prediction)
CREATE TABLE sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    warehouse_id INT NOT NULL,
    company_id INT NOT NULL,
    quantity_sold INT NOT NULL,
    sold_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id),
    FOREIGN KEY (company_id) REFERENCES companies(id)
);

-- ============================================
-- Indexes for performance
-- ============================================
CREATE INDEX idx_inventory_product ON inventory(product_id);
CREATE INDEX idx_inventory_warehouse ON inventory(warehouse_id);
CREATE INDEX idx_sales_product_date ON sales(product_id, sold_at DESC);
CREATE INDEX idx_sales_warehouse ON sales(warehouse_id);
CREATE INDEX idx_products_company ON products(company_id);
