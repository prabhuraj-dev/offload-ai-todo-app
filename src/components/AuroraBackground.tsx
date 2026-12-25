import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '../theme';

interface BlobSpec {
  /** Center, as a fraction of the screen. */
  x: number;
  y: number;
  /** Diameter, as a fraction of the screen width. */
  size: number;
  /** Drift, as a fraction of the screen width. */
  dx: number;
  dy: number;
  duration: number;
}

const BLOBS: BlobSpec[] = [
  { x: 0.12, y: 0.1, size: 1.25, dx: 0.14, dy: 0.06, duration: 17000 },
  { x: 0.95, y: 0.3, size: 1.1, dx: -0.12, dy: 0.1, duration: 21000 },
  { x: 0.2, y: 0.72, size: 1.2, dx: 0.1, dy: -0.08, duration: 19000 },
  { x: 0.9, y: 0.95, size: 1.05, dx: -0.1, dy: -0.06, duration: 23000 },
];

function Blob({
  spec,
  color,
  index,
  width,
  height,
}: {
  spec: BlobSpec;
  color: string;
  index: number;
  width: number;
  height: number;
}) {
  const reduceMotion = useReducedMotion();
  const drift = useSharedValue(0);
  const size = spec.size * width;

  useEffect(() => {
    if (reduceMotion) return;
    drift.set(
      withRepeat(withTiming(1, { duration: spec.duration, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [drift, reduceMotion, spec.duration]);

  // Only transforms animate, so the blobs never trigger layout or a redraw of
  // the gradient itself.
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: drift.value * spec.dx * width },
      { translateY: drift.value * spec.dy * width },
      { scale: 1 + drift.value * 0.12 },
    ],
  }));

  const id = `aurora-${index}`;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: spec.x * width - size / 2,
          top: spec.y * height - size / 2,
          width: size,
          height: size,
        },
        style,
      ]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="0.55" stopColor={color} stopOpacity={0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Slow drifting color fields. They give the glass something to refract. */
export function AuroraBackground() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, overflow: 'hidden' }]}
    >
      <View style={[StyleSheet.absoluteFill, { opacity: theme.auroraOpacity }]}>
        {BLOBS.map((spec, index) => (
          <Blob
            key={index}
            spec={spec}
            index={index}
            color={theme.aurora[index]}
            width={width}
            height={height}
          />
        ))}
      </View>
    </View>
  );
}
