import React from 'react';
import { instantiateSandboxedReactComponent } from '../lib/indicatorSandbox';

interface ErrorBoundaryProps {
  fallbackTitle: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class CustomSandboxErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Runtime UI error inside custom component.',
    };
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.children !== this.props.children && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="rounded border border-[#FF4D5A]/50 bg-[#FF4D5A]/10 p-2.5 text-[11px] font-mono text-[#FF4D5A]">
          <div className="font-bold">{this.props.fallbackTitle}</div>
          <div className="mt-0.5 text-[#FF8A93]">{this.state.message}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function CustomUiSandboxRenderer({
  compiledUiJs,
  componentProps,
  fallbackTitle = 'Custom Interface Error',
}: {
  compiledUiJs: string;
  componentProps: Record<string, unknown>;
  fallbackTitle?: string;
}) {
  const { Component, error } = React.useMemo(
    () => instantiateSandboxedReactComponent(compiledUiJs),
    [compiledUiJs]
  );

  if (error || !Component) {
    return (
      <div className="rounded border border-[#FF4D5A]/40 bg-[#FF4D5A]/10 p-2 text-[11px] font-mono text-[#FF8A93]">
        {error || 'Custom React panel unavailable.'}
      </div>
    );
  }

  return (
    <CustomSandboxErrorBoundary fallbackTitle={fallbackTitle}>
      <Component {...componentProps} />
    </CustomSandboxErrorBoundary>
  );
}
