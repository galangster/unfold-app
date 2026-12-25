import { announcesNewerVersion, isOlderVersion } from '../app-version';

it.each([
  ['1.1.9', '1.1.30', true],
  ['1.1.30', '1.1.9', false],
  ['1.1.30', '1.1.30', false],
  ['1.1', '1.1.1', true],
  ['1.2', '1.2.0', false],
  ['1.9.9', '2', true],
  [null, '1.1.30', false],
  ['dev', '1.1.30', false],
  ['1.1.30', 'soon', false],
])('%s is older than %s: %s', (version, than, older) => {
  expect(isOlderVersion(version, than)).toBe(older);
});

it('asks for an update only for an update notice that names a newer version', () => {
  const notice = { type: 'announcement', kind: 'app_update', version: '1.1.40' };
  expect(announcesNewerVersion(notice, '1.1.34')).toBe(true);
  expect(announcesNewerVersion({ ...notice, kind: 'news' }, '1.1.34')).toBe(false);
  expect(announcesNewerVersion({ ...notice, version: undefined }, '1.1.34')).toBe(false);
  expect(announcesNewerVersion({ ...notice, type: 'devotional_ready' }, '1.1.34')).toBe(false);
});
