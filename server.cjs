const mongoose = require('mongoose');
require('dotenv').config();
const { createApp } = require('./app.cjs');

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured before starting the API server');
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const app = createApp();
  const port = process.env.PORT || 5000;

  return app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Failed to start API server:', error);
    process.exitCode = 1;
  });
}

module.exports = { start };
