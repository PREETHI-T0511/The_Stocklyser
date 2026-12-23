import React, { useState } from 'react';
import { fetchApi } from './api.js';
import './aiResearch.css';

export default function AIResearchAssistant() {
  const [symbol, setSymbol] = useState('AAPL');
  const [query, setQuery] = useState('What are the key valuation drivers?');
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);

  const handleResearch = async () => {
    setLoading(true);
    setReport(null);
    try {
      const data = await fetchApi('/api/ai/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, query })
      });
      setReport(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="terminal-page ai-research-container">
      <header className="ai-header ai-title">
        <h1>AI Stock Research Assistant</h1>
        <p>Generate research with cited source data and financial metrics.</p>
      </header>
      <section className="ai-controls-card">
        <div className="ai-input-group">
          <input
            className="ai-custom-input"
          value={symbol} 
          onChange={(e) => setSymbol(e.target.value.toUpperCase())} 
          placeholder="Ticker (e.g. AAPL)"
          aria-label="Ticker symbol"
        />
          <input
          className="ai-custom-input"
          value={query} 
          onChange={(e) => setQuery(e.target.value)} 
          placeholder="Ask a question..."
          aria-label="Research question"
        />
        <button className="btn-generate-ai" type="button" onClick={handleResearch} disabled={loading}>
          {loading ? 'Analyzing...' : 'Generate Analysis'}
        </button>
      </div>
      </section>

      {report && (
        <section className="research-memo-card">
          <div className="memo-section">
            <h3>Grounded Facts &amp; Financial Metrics</h3>
          <ul>
            {report.facts.map((fact, idx) => (
                <li key={idx}>{fact}</li>
            ))}
          </ul>
          </div>

          <div className="memo-section">
            <h3>Generated Interpretation</h3>
          <ul>
            {report.interpretations.map((interp, idx) => (
                <li key={idx}>{interp}</li>
            ))}
          </ul>
          </div>

          <p className="research-disclaimer">
            {report.disclaimer}
          </p>
        </section>
      )}
    </main>
  );
}