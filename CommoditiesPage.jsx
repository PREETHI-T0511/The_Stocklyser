import React, { useState } from 'react';
import GoldDashboard from './GoldDashBoard';
import SilverDashboard from './SilverDashBoard';
import BitcoinDashboard from './BitcoinDashboard';

export default function CommoditiesPage() {
  const [activeAsset, setActiveAsset] = useState('gold');

  const assets = [
    { id: 'gold', name: 'Gold (XAU)' },
    { id: 'silver', name: 'Silver (XAG)' },
    { id: 'bitcoin', name: 'Bitcoin (BTC)' },
  ];

  return (
    <main className="terminal-page commodities-page">
      <div className="commodities-content">
        <header className="commodities-header">
          <h1>
            Precious Metals & Digital Assets
          </h1>
          <p>
            Real-time spot price monitoring and live tick chart tracking.
          </p>
        </header>

        <div className="commodity-tabs">
          {assets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              className={`commodity-tab ${activeAsset === asset.id ? 'active' : ''}`}
              onClick={() => setActiveAsset(asset.id)}
            >
              {asset.name}
            </button>
          ))}
        </div>

        <section className="commodity-card">
          {activeAsset === 'gold' && <GoldDashboard />}
          {activeAsset === 'silver' && <SilverDashboard />}
          {activeAsset === 'bitcoin' && <BitcoinDashboard />}
        </section>
      </div>
    </main>
  );
}
