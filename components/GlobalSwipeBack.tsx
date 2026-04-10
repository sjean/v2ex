import { ReactNode, useCallback, useMemo, useRef } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS, useSharedValue } from 'react-native-reanimated'

import { navigationRef } from '@/navigation/navigationRef'
import { RootStackParamList } from '@/types'

const DISABLED_ROUTES = new Set<keyof RootStackParamList>([
  'Home',
  'SortTabs',
  'Webview',
  'CustomizeTheme',
])

interface GlobalSwipeBackProps {
  canGoBack: boolean
  children: ReactNode
  routeName?: keyof RootStackParamList
}

const HORIZONTAL_ACTIVATION_OFFSET = 18
const VERTICAL_FAIL_OFFSET = 12
const HORIZONTAL_DIRECTION_RATIO = 1.5
const MIN_COMPLETION_DISTANCE = 72
const MIN_FLING_DISTANCE = 24
const MIN_FLING_VELOCITY = 300

export default function GlobalSwipeBack({
  canGoBack,
  children,
  routeName,
}: GlobalSwipeBackProps) {
  const { width } = useWindowDimensions()
  const lockRef = useRef(false)
  const startTouchX = useSharedValue(0)
  const startTouchY = useSharedValue(0)
  const hasActiveTouch = useSharedValue(false)

  const enabled =
    Platform.OS === 'android' &&
    canGoBack &&
    !!routeName &&
    !DISABLED_ROUTES.has(routeName)

  const handleSwipeEnd = useCallback(
    (translationX: number, velocityX: number) => {
      if (!enabled || lockRef.current || !navigationRef.isReady()) {
        return
      }

      const travelledEnough =
        translationX >= Math.min(width * 0.14, MIN_COMPLETION_DISTANCE)
      const fastEnough =
        translationX >= Math.min(width * 0.04, MIN_FLING_DISTANCE) &&
        velocityX >= MIN_FLING_VELOCITY

      if (!travelledEnough && !fastEnough) {
        return
      }

      if (!navigationRef.canGoBack()) {
        return
      }

      lockRef.current = true
      navigationRef.goBack()

      setTimeout(() => {
        lockRef.current = false
      }, 320)
    },
    [enabled, width]
  )

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .manualActivation(true)
        .activeOffsetX([HORIZONTAL_ACTIVATION_OFFSET, 9999])
        .failOffsetY([-32, 32])
        .maxPointers(1)
        .onTouchesDown((event, stateManager) => {
          const touch = event.allTouches[0]

          if (!touch) {
            hasActiveTouch.value = false
            stateManager.fail()
            return
          }

          startTouchX.value = touch.absoluteX
          startTouchY.value = touch.absoluteY
          hasActiveTouch.value = true
        })
        .onTouchesMove((event, stateManager) => {
          const touch = event.allTouches[0]

          if (!touch || !hasActiveTouch.value) {
            stateManager.fail()
            return
          }

          const deltaX = touch.absoluteX - startTouchX.value
          const deltaY = touch.absoluteY - startTouchY.value
          const absX = Math.abs(deltaX)
          const absY = Math.abs(deltaY)

          if (deltaX < -VERTICAL_FAIL_OFFSET) {
            stateManager.fail()
            return
          }

          if (
            absY > VERTICAL_FAIL_OFFSET &&
            absY > absX / HORIZONTAL_DIRECTION_RATIO
          ) {
            stateManager.fail()
            return
          }

          if (
            deltaX > HORIZONTAL_ACTIVATION_OFFSET &&
            absX > absY * HORIZONTAL_DIRECTION_RATIO
          ) {
            stateManager.activate()
          }
        })
        .onTouchesUp(() => {
          hasActiveTouch.value = false
        })
        .onTouchesCancelled(() => {
          hasActiveTouch.value = false
        })
        .onEnd(event => {
          const totalTranslationX = event.absoluteX - startTouchX.value

          if (totalTranslationX <= 0) {
            return
          }

          runOnJS(handleSwipeEnd)(totalTranslationX, event.velocityX)
        })
        .onFinalize(() => {
          hasActiveTouch.value = false
        }),
    [
      enabled,
      handleSwipeEnd,
      hasActiveTouch,
      startTouchX,
      startTouchY,
    ]
  )

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ flex: 1 }}>{children}</View>
    </GestureDetector>
  )
}
