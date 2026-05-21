import { Component } from 'react';
import { PixelButton } from './PixelUIComponents';

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[AppErrorBoundary]', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-[100dvh] bg-[#3B82F6] px-4 py-10 flex items-center justify-center">
        <div className="w-full max-w-xl border-4 border-black bg-[#FFF9E6] p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <p className="font-pixel text-[10px] uppercase text-black">
            Something went wrong.
          </p>
          <p className="mt-2 text-sm text-black/70">
            The page hit a render error. You can retry without reloading the whole app.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <PixelButton
              variant="primary"
              onClick={() => this.setState({ error: null })}
            >
              Retry
            </PixelButton>
            <PixelButton
              variant="secondary"
              onClick={() => {
                window.location.href = '/home';
              }}
            >
              Go Home
            </PixelButton>
          </div>
        </div>
      </div>
    );
  }
}
