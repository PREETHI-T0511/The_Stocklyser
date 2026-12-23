import React, { useState, useEffect } from 'react';
import { fetchApi } from './api.js';
import './newsAndEarnings.css';

export default function NewsAndEarnings({ symbol = 'AAPL' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function fetchSentiment() {
      setLoading(true);
      try {
        const result = await fetchApi(`/api/news/sentiment?symbol=${encodeURIComponent(symbol)}`);
        setData(result);
      } catch (err) {
        console.error('Error loading news sentiment:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchSentiment();
  }, [symbol]);

  if (loading) return <main className="terminal-page news-earnings-container">Loading news &amp; sentiment data...</main>;
  if (!data) return <main className="terminal-page news-earnings-container">No news data is available.</main>;

  const sentimentTone = data.overallSentiment?.toLowerCase();

  return (
    <main className="terminal-page news-earnings-container">
      <header className="news-header">
        <div className="news-title">
          <h1>News Sentiment &amp; Earnings Summary</h1>
          <p>{data.symbol} · News flow and upcoming earnings context</p>
        </div>
        <span className={`sentiment-badge-large ${sentimentTone}`}>
          {data.overallSentiment} · {data.overallScore}
        </span>
      </header>

      <section className="sentiment-overview-card">
        <div className="sentiment-overview-header">
          <h2>Upcoming Earnings</h2>
        </div>
        <p>
          Upcoming Earnings Report Date: <strong>{data.upcomingEarnings.reportDate}</strong> | Est. EPS:{' '}
          <strong>{data.upcomingEarnings.estimatedEPS}</strong>
        </p>
      </section>

      <h2 className="news-section-heading">Recent Headlines</h2>
      <div className="news-articles-grid">
        {data.articles.map((item) => (
          <article
            key={item.id}
            className={`article-card sentiment-${item.sentimentLabel.toLowerCase()}`}
          >
            <p className="article-headline">{item.headline}</p>
            <div className="article-meta-row">
              <span>{item.source} · {item.publishedAt}</span>
              <span className={`article-sentiment-pill ${item.sentimentLabel.toLowerCase()}`}>
                {item.sentimentLabel} ({item.sentimentScore})
              </span>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}