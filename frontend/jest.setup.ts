import '@testing-library/jest-dom';
class MockEventSource {
  addEventListener() {}
  close() {}
}
global.EventSource = MockEventSource as unknown as typeof EventSource;
