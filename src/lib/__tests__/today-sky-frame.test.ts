import { Dimensions } from 'react-native';
import { measureSky, publishSkyFrame, readSkyFrame, watchSky } from '../today-sky-frame';

it('has the sky that is there say anew where it is, and waits for no one once it is gone', async () => {
  const window = Dimensions.get('window');
  publishSkyFrame({ x: 0, y: 100, width: 393, height: 400 });
  const stop = watchSky((done) => { publishSkyFrame({ x: 0, y: 60, width: 393, height: 400 }); done(); });
  await measureSky();
  expect(readSkyFrame(window)?.y).toBe(60);
  stop();
  publishSkyFrame({ x: 0, y: 80, width: 393, height: 400 });
  await measureSky();
  expect(readSkyFrame(window)?.y).toBe(80);
});
