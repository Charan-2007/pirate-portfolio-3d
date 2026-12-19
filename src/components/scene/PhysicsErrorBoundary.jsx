import { Component } from 'react';
import { useWorldStore } from '../../lib/worldStore';

export default class PhysicsErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    const message = error?.message || String(error || 'Physics layer error');
    useWorldStore.getState().setPhysicsError(message);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}
