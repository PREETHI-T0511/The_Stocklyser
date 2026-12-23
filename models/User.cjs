const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  paperTrading: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({
      cash: 100000,
      initialBalance: 100000,
      positions: {},
      orders: [],
      tradeHistory: [],
    }),
  },
  paperTradingVersion: {
    type: Number,
    default: 0,
  },
  screener: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({ alerts: [], watchlist: [] }),
  },
  screenerVersion: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
  minimize: false,
});

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
