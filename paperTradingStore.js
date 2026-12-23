/**
 * In-memory Paper Trading Engine
 * Manages virtual account balance, order matching, active portfolio holdings, and execution logs.
 */

export class PaperAccount {
  constructor(initialBalance = 100000) {
    this.cash = initialBalance;
    this.initialBalance = initialBalance;
    this.positions = {}; // { 'AAPL': { shares: 10, avgPrice: 150.00 } }
    this.orders = [];
    this.tradeHistory = [];
  }

  static fromSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)
      || !Number.isFinite(snapshot.cash)
      || snapshot.cash < 0
      || !Number.isFinite(snapshot.initialBalance)
      || snapshot.initialBalance <= 0
      || !snapshot.positions
      || typeof snapshot.positions !== 'object'
      || Array.isArray(snapshot.positions)
      || !Array.isArray(snapshot.orders)
      || !Array.isArray(snapshot.tradeHistory)) {
      throw new Error('Invalid paper-trading account snapshot');
    }

    const positionsAreValid = Object.values(snapshot.positions).every((position) => (
      position
      && Number.isFinite(position.shares)
      && position.shares > 0
      && Number.isFinite(position.avgPrice)
      && position.avgPrice >= 0
    ));
    if (!positionsAreValid) {
      throw new Error('Invalid paper-trading account snapshot');
    }

    const account = new PaperAccount(snapshot.initialBalance);
    account.cash = snapshot.cash;
    account.positions = JSON.parse(JSON.stringify(snapshot.positions));
    account.orders = JSON.parse(JSON.stringify(snapshot.orders));
    account.tradeHistory = JSON.parse(JSON.stringify(snapshot.tradeHistory));
    return account;
  }

  toSnapshot() {
    return JSON.parse(JSON.stringify({
      cash: this.cash,
      initialBalance: this.initialBalance,
      positions: this.positions,
      orders: this.orders,
      tradeHistory: this.tradeHistory,
    }));
  }

  placeOrder({ symbol, type = 'MARKET', side = 'BUY', shares, limitPrice, currentPrice }) {
    if (shares <= 0) throw new Error('Shares must be greater than zero');
    
    const executionPrice = type === 'LIMIT' ? limitPrice : currentPrice;
    const totalCost = executionPrice * shares;

    if (side === 'BUY' && this.cash < totalCost) {
      throw new Error('Insufficient virtual funds available');
    }

    if (side === 'SELL') {
      const currentShares = this.positions[symbol]?.shares || 0;
      if (currentShares < shares) {
        throw new Error('Insufficient shares in portfolio to execute sell');
      }
    }

    // Execute Market Order immediately
    if (type === 'MARKET') {
      return this._executeTrade({ symbol, side, shares, price: executionPrice });
    }

    // Pend Limit Order if limit price condition isn't met
    const order = {
      id: Date.now().toString(),
      symbol,
      type,
      side,
      shares,
      limitPrice,
      status: 'PENDING',
      timestamp: new Date().toISOString(),
    };
    
    this.orders.push(order);
    return order;
  }

  _executeTrade({ symbol, side, shares, price }) {
    const totalCost = shares * price;

    if (side === 'BUY') {
      this.cash -= totalCost;
      const currentPos = this.positions[symbol] || { shares: 0, avgPrice: 0 };
      const totalShares = currentPos.shares + shares;
      const newAvgPrice = (currentPos.shares * currentPos.avgPrice + totalCost) / totalShares;

      this.positions[symbol] = {
        shares: totalShares,
        avgPrice: parseFloat(newAvgPrice.toFixed(2)),
      };
    } else if (side === 'SELL') {
      this.cash += totalCost;
      const currentPos = this.positions[symbol];
      const remainingShares = currentPos.shares - shares;

      if (remainingShares === 0) {
        delete this.positions[symbol];
      } else {
        this.positions[symbol].shares = remainingShares;
      }
    }

    const tradeRecord = {
      id: Date.now().toString(),
      symbol,
      side,
      shares,
      price: parseFloat(price.toFixed(2)),
      timestamp: new Date().toISOString(),
    };

    this.tradeHistory.push(tradeRecord);
    return tradeRecord;
  }

  getPortfolioSummary(currentPrices = {}) {
    let holdingsValue = 0;

    Object.entries(this.positions).forEach(([symbol, pos]) => {
      const mktPrice = currentPrices[symbol] || pos.avgPrice;
      holdingsValue += pos.shares * mktPrice;
    });

    const totalEquity = this.cash + holdingsValue;
    const totalPnl = totalEquity - this.initialBalance;
    const totalPnlPercent = (totalPnl / this.initialBalance) * 100;

    return {
      cash: parseFloat(this.cash.toFixed(2)),
      holdingsValue: parseFloat(holdingsValue.toFixed(2)),
      totalEquity: parseFloat(totalEquity.toFixed(2)),
      totalPnl: parseFloat(totalPnl.toFixed(2)),
      totalPnlPercent: parseFloat(totalPnlPercent.toFixed(2)),
      positions: this.positions,
      tradeHistory: this.tradeHistory,
    };
  }
}