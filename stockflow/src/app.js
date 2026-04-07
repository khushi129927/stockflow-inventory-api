const express = require('express');
const app = express();
require('dotenv').config();

app.use(express.json());

// Routes
const productRoutes = require('./routes/products');
const alertRoutes = require('./routes/alerts');

app.use('/api', productRoutes);
app.use('/api', alertRoutes);

// Base route
app.get('/', (req, res) => {
  res.json({ message: 'StockFlow Inventory API is running' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
