function wordOn(OS: string, isPad: boolean): string {
  let word = '';
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS, isPad } }));
    word = (jest.requireActual('@/lib/device-word') as typeof import('@/lib/device-word')).DEVICE_WORD;
  });
  return word;
}

it('calls the reader’s device an iPad on an iPad and a phone everywhere else', () => {
  expect(wordOn('ios', true)).toBe('iPad');
  expect(wordOn('ios', false)).toBe('phone');
  expect(wordOn('android', false)).toBe('phone');
});
