// A sideways-scrolling row. On phones it is a plain horizontal ScrollView (swipe).
// On the web it also gets round arrow buttons pinned to the far left and far right edges
// (each shows only when there is more to scroll that way) and turns the mouse wheel into
// sideways scrolling while the pointer is over the row.
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, ScrollViewInstance, ScrollViewProps, View } from 'react-native';
import { Icon } from './ui';
import { c } from '../theme/tokens';

type Props = ScrollViewProps & { children: React.ReactNode; arrowTop?: number };

export function HRow({ children, arrowTop, style, ...rest }: Props) {
  const ref = useRef<ScrollViewInstance>(null);
  const [x, setX] = useState(0);
  const [w, setW] = useState(0);
  const [cw, setCw] = useState(0);
  const web = Platform.OS === 'web';

  useEffect(() => {
    if (!web) return;
    const node: HTMLElement | undefined = (ref.current as any)?.getScrollableNode?.();
    if (!node || typeof node.addEventListener !== 'function') return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // pinch zoom or a trackpad already going sideways
      const max = node.scrollWidth - node.clientWidth;
      if (max <= 1) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      if ((dy < 0 && node.scrollLeft <= 0) || (dy > 0 && node.scrollLeft >= max - 1)) return; // at an end: let the page scroll
      e.preventDefault();
      e.stopPropagation();
      node.scrollLeft = Math.max(0, Math.min(max, node.scrollLeft + dy));
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [web]);

  const max = Math.max(0, cw - w);
  const canLeft = web && x > 4;
  const canRight = web && x < max - 4;
  const go = (dir: 1 | -1) => {
    const to = Math.max(0, Math.min(max, x + dir * Math.max(240, w * 0.8)));
    ref.current?.scrollTo({ x: to, animated: true });
  };

  const arrow = (dir: 1 | -1) => (
    <Pressable
      onPress={() => go(dir)}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? 'Scroll left' : 'Scroll right'}
      style={({ hovered, pressed }: any) => ({
        position: 'absolute',
        top: arrowTop ?? 0,
        bottom: arrowTop == null ? 0 : undefined,
        [dir < 0 ? 'left' : 'right']: 6,
        justifyContent: 'center',
        zIndex: 5,
        opacity: pressed ? 0.7 : 1,
        transform: [{ scale: hovered ? 1.06 : 1 }],
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: c.bg,
          borderWidth: 0.5,
          borderColor: c.bd,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.18,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
        }}
      >
        <Icon as={dir < 0 ? ChevronLeft : ChevronRight} size={20} color={c.tx} />
      </View>
    </Pressable>
  );

  return (
    <View style={{ position: 'relative' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => setX(e.nativeEvent.contentOffset.x)}
        onContentSizeChange={(cwNew) => setCw(cwNew)}
        style={style}
        {...rest}
      >
        {children}
      </ScrollView>
      {canLeft ? arrow(-1) : null}
      {canRight ? arrow(1) : null}
    </View>
  );
}
