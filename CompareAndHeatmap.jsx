import React, { useState } from 'react';
import { calculateSectorHeatmap } from './compareUtils';
import './compareAndHeatmap.css';

const SAMPLE_SECTOR_DATA = [
  { symbol: 'AAPL', name: 'Apple', sector: 'Technology', changePercent: 1.85 },
  { symbol: 'MSFT', name: 'Microsoft', sector: 'Technology', changePercent: -0.42 },
  { symbol: 'NVDA', name: 'NVIDIA', sector: 'Technology', changePercent: 3.12 },
  { symbol: 'JPM', name: 'JPMorgan', sector: 'Financials', changePercent: 0.75 },
  { symbol: 'BAC', name: 'Bank of America', sector: 'Financials', changePercent: -1.10 },
  { symbol: 'XOM', name: 'ExxonMobil', sector: 'Energy', changePercent: -2.30 },
  { symbol: 'CVX', name: 'Chevron', sector: 'Energy', changePercent: -1.80 },
];

export default function CompareAndHeatmap() {
  const [activeTab, setActiveTab] = useState('heatmap');
  const groupedSectors = calculateSectorHeatmap(SAMPLE_SECTOR_DATA);

  return (
    <main className="terminal-page compare-page-container">
      <header className="compare-header">
        <div className="compare-title">
          <h1>Market Comparisons &amp; Sector Heatmap</h1>
          <p>Relative performance across selected market sectors.</p>
        </div>
      </header>

      <div className="main-mode-tabs">
        <button
          type="button"
          className={`main-mode-tab ${activeTab === 'heatmap' ? 'active' : ''}`}
          onClick={() => setActiveTab('heatmap')}
        >
          Sector Heatmap
        </button>
      </div>

      {activeTab === 'heatmap' && (
        <div className="sectors-grid">
          {Object.entries(groupedSectors).map(([sectorName, data]) => {
            const avgChange = (data.totalChange / data.count).toFixed(2);
            const isPositive = avgChange >= 0;
            return (
              <article
                key={sectorName}
                className={`sector-tile-card ${isPositive ? 'heatmap-positive' : 'heatmap-negative'}`}
              >
                <div className="sector-tile-header">
                  <h2 className="sector-tile-name">{sectorName}</h2>
                  <span className={`sector-tile-perf ${isPositive ? 'positive' : 'negative'}`}>
                    {isPositive ? '+' : ''}{avgChange}%
                  </span>
                </div>
                <div className="sector-stocks-list">
                  {data.stocks.map((stock) => (
                    <div className="sector-stock-row" key={stock.symbol}>
                      <span>{stock.symbol}</span>
                      <span className={stock.changePercent >= 0 ? 'positive' : 'negative'}>
                        {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
