import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmbientSoundPlayer } from '@/components/ambient/AmbientSoundPlayer';
import { ArrowUpRightIcon, CheckCircleIcon, FolderSimpleIcon, StarIcon, TrashIcon } from '@/components/icons';
import { AppText as Text } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CloseButton } from '@/components/ui/CloseButton';
import { FloatingBar } from '@/components/ui/FloatingBar';
import { Menu } from '@/components/ui/Menu';
import { Tip } from '@/components/ui/Tip';
import { Toast } from '@/components/ui/Toast';
import { Page, Spacing } from '@/constants/spacing';
import { Type } from '@/constants/typography';
import { useAmbientAudioState } from '@/lib/ambient-audio-state';
import { showDialog } from '@/lib/dialog';
import { isQaToolsEnabled } from '@/lib/qa-tools';
import { useTheme } from '@/lib/theme';

const nothing = () => undefined;

function Piece({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.piece}>
      <Text style={[styles.name, { color: colors.textMuted }]}>{title}</Text>
      {children}
    </View>
  );
}

/** Everything that floats over a page, side by side, to judge as one family. */
export default function FloatingKit() {
  const { colors } = useTheme();
  const playing = useAmbientAudioState((state) => state.status === 'playing');
  const [toast, setToast] = useState<'word' | 'offer' | null>(null);
  const [tip, setTip] = useState(0);
  const [tipHeight, setTipHeight] = useState(140);
  if (!isQaToolsEnabled()) return <Redirect href="/" />;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.page}>
        <Piece title="Music player">
          <AmbientSoundPlayer onOpen={() => useAmbientAudioState.getState().patch({ status: playing ? 'paused' : 'playing' })} onDismissStart={nothing} onDismissEnd={nothing} />
        </Piece>
        <Piece title="Bar">
          <FloatingBar placed onClose={nothing} closeLabel="Dismiss">
            <Button size="md" shape="pill" label="Return to reading" onPress={nothing} />
          </FloatingBar>
        </Piece>
        <Piece title="Toasts">
          <View style={styles.row}>
            <Button testID="kit-toast" size="md" variant="soft" label="A word" onPress={() => setToast('word')} />
            <Button testID="kit-toast-undo" size="md" variant="soft" label="With Undo" onPress={() => setToast('offer')} />
          </View>
        </Piece>
        <Piece title="Pop-ups">
          <View style={styles.row}>
            <Button
              testID="kit-dialog"
              size="md"
              variant="soft"
              label="Confirm"
              onPress={() => showDialog('Delete this note?', 'It moves to Recently deleted, where you can bring it back for 30 days.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive' }])}
            />
            <Button testID="kit-dialog-say" size="md" variant="soft" label="Tell" onPress={() => showDialog('You’re offline', 'Connect to the internet and try again.')} />
            <Button
              testID="kit-dialog-choose"
              size="md"
              variant="soft"
              label="Choose"
              onPress={() => showDialog('Leave this series?', undefined, [{ text: 'Pause it' }, { text: 'End it', style: 'destructive' }, { text: 'Not now', style: 'cancel' }])}
            />
          </View>
        </Piece>
        <Piece title="Menu">
          <View style={styles.menuRoom}>
            <Menu
              onClose={nothing}
              place={{ top: 0, right: 0, width: 220 }}
              items={[
                { key: 'share', label: 'Share', icon: <ArrowUpRightIcon />, onPress: nothing },
                { key: 'favorite', label: 'Remove favorite', icon: <StarIcon />, selected: true, onPress: nothing },
                { key: 'move', label: 'Move', icon: <FolderSimpleIcon />, onPress: nothing },
                { key: 'delete', label: 'Delete note', icon: <TrashIcon />, destructive: true, onPress: nothing },
              ]}
            />
          </View>
        </Piece>
        <Piece title="Tip">
          <View style={styles.tipRoom}>
            <Tip
              title="Today’s thread"
              message="Each day’s reading opens here. One a day is enough."
              left={0}
              top={Spacing[4]}
              width={300}
              height={tipHeight}
              pointer={{ edge: 'top', at: 80 }}
              step={{ index: tip, count: 3 }}
              onNext={() => setTip((tip + 1) % 3)}
              onSkip={nothing}
              onLayout={(event) => setTipHeight(event.nativeEvent.layout.height)}
            />
          </View>
        </Piece>
        <Piece title="Close: page, sheet, card">
          <View style={styles.row}>
            <CloseButton on="page" />
            <CloseButton />
            <CloseButton on="card" />
            <CloseButton disabled />
          </View>
        </Piece>
      </ScrollView>
      <Toast testID="kit-toast-shown" message={toast === 'word' ? 'Copied to your notes' : null} icon={<CheckCircleIcon />} onHide={() => setToast(null)} />
      <Toast testID="kit-offer-shown" message={toast === 'offer' ? 'Highlight removed' : null} action={{ label: 'Undo', onPress: () => setToast(null) }} onHide={() => setToast(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { padding: Page.gutter, gap: Spacing[8], paddingBottom: Spacing[40] },
  piece: { gap: Spacing[3] },
  name: { ...Type.line.text.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[3] },
  menuRoom: { height: 200 },
  tipRoom: { height: 180 },
});
