import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled UI Error caught by ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '30px', backgroundColor: 'var(--surface)', color: 'var(--negative-soft)', borderRadius: 'var(--surface-radius)', border: '1px solid var(--maroon-border)', margin: '20px 0' }}>
          <h2>Something went wrong loading this section.</h2>
          <p style={{ color: 'var(--text-muted)' }}>{this.state.error?.toString() || 'An unexpected error occurred.'}</p>
          <button 
            onClick={() => this.setState({ hasError: false, error: null })} 
            style={{ padding: '8px 16px', backgroundColor: 'var(--emerald-fill)', color: 'var(--text-primary)', border: '1px solid var(--emerald)', borderRadius: 'var(--surface-radius)', cursor: 'pointer', marginTop: '10px' }}
          >
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}