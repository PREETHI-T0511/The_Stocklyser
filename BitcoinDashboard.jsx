

import React, { useEffect, useState } from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  LineElement,
  CategoryScale,
  LinearScale,
  PointElement,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(LineElement, CategoryScale, LinearScale, PointElement, Tooltip, Legend);

function BitcoinDashboard() {
  const [data, setData] = useState(null);
  const [prices, setPrices] = useState([]);
  const [timestamps, setTimestamps] = useState([]);
  const [lastUpdated, setLastUpdated] = useState(null);

  const API_URL = "https://api.gold-api.com/price/BTC"; // your API endpoint

  const fetchBitcoinData = async () => {
    try {
      const response = await fetch(API_URL);
      if (!response.ok) throw new Error("Failed to fetch Bitcoin data");

      const result = await response.json();

      setData(result);

      const newPrice = result.price ?? 0;
      const newTime = new Date().toLocaleTimeString();

      setPrices((prev) => [...prev.slice(-29), newPrice]);
      setTimestamps((prev) => [...prev.slice(-29), newTime]);
      setLastUpdated(newTime);
    } catch (error) {
      console.error("Error fetching data:", error);
      setData({});
    }
  };

  useEffect(() => {
    fetchBitcoinData();
    const interval = setInterval(fetchBitcoinData, 15000); // update every 15 seconds
    return () => clearInterval(interval);
  }, []);

  const chartData = {
    labels: timestamps,
    datasets: [
      {
        label: "Bitcoin Price (USD/oz)",
        data: prices,
        borderColor: "#10b981",
        backgroundColor: "rgba(16, 185, 129, 0.12)",
        tension: 0.3,
        pointRadius: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    scales: {
      x: { display: true, ticks: { color: '#9ca3af', font: { family: '"SFMono-Regular", Consolas, "Liberation Mono", monospace' } }, grid: { color: '#1e2421' }, border: { color: '#3a141c' } },
      y: { beginAtZero: false, ticks: { color: '#9ca3af', font: { family: '"SFMono-Regular", Consolas, "Liberation Mono", monospace' }, callback: (value) => `$${value}` }, grid: { color: '#1e2421' }, border: { color: '#3a141c' } },
    },
    plugins: { legend: { display: true, position: "top", labels: { color: '#9ca3af', font: { family: '"SFMono-Regular", Consolas, "Liberation Mono", monospace' } } } },
  };

  const thStyle = { textAlign: "left", color: "var(--text-primary)", backgroundColor: "var(--surface)", padding: "10px", borderBottom: "1px solid var(--border-maroon)", width: "40%" };
  const tdStyle = { color: "var(--text-muted)", backgroundColor: "var(--surface)", padding: "10px", borderBottom: "1px solid var(--border-secondary)", width: "60%" };
  const tableStyle = { marginBottom: "60px" };

  const display = (value) => (value !== undefined && value !== null ? value : "-");

  return (
    <div className="commodity-market-dashboard">
      

      {/* Chart Section */}
      <div style={{ textAlign: "center", marginTop: "20px" }}>
        <h2> Real-Time Bitcoin Price (USD)</h2>
        <Line data={chartData} options={chartOptions} />
        <p style={{ color: "var(--text-muted)", marginTop: "10px" }}>
          Last updated: {lastUpdated || "Loading..."}
        </p>
      </div>

      {/* Table Section */}
      <div style={{ marginTop: "40px" }}>
        <h2 style={{ textAlign: "center" }}>Bitcoin Price Details</h2>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "20px", border: "1px solid var(--border-maroon)" }}>
          <tbody style={tableStyle}>
            <tr><th style={thStyle}>Metal</th><td style={tdStyle}>{display(data?.name)}</td></tr>
            <tr><th style={thStyle}>Symbol</th><td style={tdStyle}>{display(data?.symbol)}</td></tr>
            <tr><th style={thStyle}>Current Price</th><td style={tdStyle}>${display(data?.price)}</td></tr>
            <tr><th style={thStyle}>Last Updated</th><td style={tdStyle}>{display(data?.updatedAtReadable)}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default BitcoinDashboard;
