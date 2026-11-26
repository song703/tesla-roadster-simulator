/** Catches render/lifecycle errors in the app tree and shows a readable panel, not a blank page. */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { showFatal } from './fatal';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the console trace for debugging, then show the survivable panel.
    console.error('Simulator crashed:', error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error) {
      showFatal(this.state.error.stack ?? this.state.error.message);
      return null;
    }
    return this.props.children;
  }
}
