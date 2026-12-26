// Covers patches/query-string@7.1.3.patch. The patch lets query-string load
// decode-uri-component, which ships only as an ES module. expo-router depends on
// query-string, so the test loads the copy that expo-router gets.
const queryString = jest.requireActual<{ parse: (query: string) => Record<string, unknown> }>(
  require.resolve('query-string', { paths: [require.resolve('expo-router/package.json')] }),
);

describe('patched query-string', () => {
  it('decodes encoded values', () => {
    expect(queryString.parse('title=John%203%3A16&note=%F0%9F%99%8F')).toEqual({
      title: 'John 3:16',
      note: '🙏',
    });
  });

  it('returns a malformed value unchanged', () => {
    expect(queryString.parse('title=%zz&id=7')).toEqual({ title: '%zz', id: '7' });
  });
});
