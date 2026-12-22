// Reanimated and worklets need native code; under jest their own mocks stand in (values jump to
// their targets, as with "Remove animations").
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// Endless animation loops (the silk curtain, the voice orb, a drifting background) would keep Jest
// running after the tests end, on screens a test never unmounts. In tests a loop does nothing.
{
  const { Animated } = require('react-native');
  Animated.loop = () => ({ start: () => {}, stop: () => {}, reset: () => {} });
}
