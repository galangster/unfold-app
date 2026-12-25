import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { DayRoad, type RoadDay, type RoadTouch } from '@/components/light/DayRoad';
import { piecesNear, roadPieces, scrollToDay, type DayRoadPlan } from '@/lib/day-road';

/**
 * The road through a series, scrolled, with the days' words (`children`) laid
 * over it from the last day down. It opens at the day being read and stays there
 * while the page finds its size, until a finger moves it. What scrolling changes
 * is kept here, so the words are not worked out again on the way.
 */
export function DayRoadPage({ plan, width, room, days, here, touch, framed, children }: {
  plan: DayRoadPlan;
  width: number;
  /** How much of the road shows at once. */
  room: number;
  days: readonly RoadDay[];
  here: number;
  touch: RoadTouch;
  framed: boolean;
  children: ReactNode;
}) {
  const scroller = useRef<ScrollView>(null);
  const moved = useRef(false);
  const count = roadPieces(plan).length;
  const opensAt = scrollToDay(plan, here, room);
  // iOS scrolls again whenever this prop changes, so it keeps its first value.
  const [firstOffset] = useState({ x: 0, y: opensAt });
  const at = useRef(opensAt);
  const [near, setNear] = useState(() => piecesNear(opensAt, room, count));

  const showNear = () => {
    const next = piecesNear(at.current, room, count);
    setNear((now) => (now[0] === next[0] && now[1] === next[1] ? now : next));
  };

  useEffect(() => {
    if (!moved.current) {
      at.current = opensAt;
      scroller.current?.scrollTo?.({ y: opensAt, animated: false });
    }
    showNear();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the road or the page is laid out anew
  }, [count, opensAt, room]);

  return (
    <ScrollView
      ref={scroller}
      testID="day-road"
      style={{ flex: 1 }}
      contentOffset={firstOffset}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => { moved.current = true; }}
      onScroll={({ nativeEvent }) => {
        at.current = nativeEvent.contentOffset.y;
        showNear();
      }}
      showsVerticalScrollIndicator={false}
    >
      <View testID="day-road-days" style={{ height: plan.height, paddingTop: plan.end }}>
        <DayRoad plan={plan} width={width} days={days} here={here} near={near} touch={touch} framed={framed} />
        {children}
      </View>
    </ScrollView>
  );
}
