import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';

interface LoadingIndicatorProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  style?: any;
  type?: 'spinner' | 'dots' | 'pulse' | 'car';
}

export default function LoadingIndicator({ 
  size = 'medium', 
  color, 
  style,
  type = 'spinner'
}: LoadingIndicatorProps) {
  const { colors } = useTheme();
  const spinValue = useRef(new Animated.Value(0)).current;
  const pulseValue = useRef(new Animated.Value(0)).current;
  const dotValues = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0)
  ]).current;

  const indicatorColor = color || colors.primary;
  
  const sizes = {
    small: 20,
    medium: 32,
    large: 48
  };

  const indicatorSize = sizes[size];

  useEffect(() => {
    if (type === 'spinner' || type === 'car') {
      // Spinning animation
      const spinAnimation = Animated.loop(
        Animated.timing(spinValue, {
          toValue: 1,
          duration: 1000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinAnimation.start();

      return () => spinAnimation.stop();
    } else if (type === 'pulse') {
      // Pulse animation
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseValue, {
            toValue: 1,
            duration: 800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseValue, {
            toValue: 0,
            duration: 800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.start();

      return () => pulseAnimation.stop();
    } else if (type === 'dots') {
      // Dots animation
      const createDotAnimation = (dotValue: Animated.Value, delay: number) => {
        return Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.timing(dotValue, {
              toValue: 1,
              duration: 400,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(dotValue, {
              toValue: 0,
              duration: 400,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        );
      };

      const dotAnimations = dotValues.map((dotValue, index) => 
        createDotAnimation(dotValue, index * 200)
      );

      dotAnimations.forEach(animation => animation.start());

      return () => dotAnimations.forEach(animation => animation.stop());
    }
  }, [type, spinValue, pulseValue, dotValues]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const pulseScale = pulseValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1.2],
  });

  const pulseOpacity = pulseValue.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.3],
  });

  const renderSpinner = () => (
    <Animated.View
      style={[
        styles.spinner,
        {
          width: indicatorSize,
          height: indicatorSize,
          transform: [{ rotate: spin }],
        },
      ]}
    >
      <View
        style={[
          styles.spinnerBorder,
          {
            width: indicatorSize,
            height: indicatorSize,
            borderRadius: indicatorSize / 2,
            borderColor: `${indicatorColor}20`,
            borderTopColor: indicatorColor,
            borderWidth: Math.max(2, indicatorSize / 8),
          },
        ]}
      />
    </Animated.View>
  );

  const renderDots = () => (
    <View style={styles.dotsContainer}>
      {dotValues.map((dotValue, index) => (
        <Animated.View
          key={index}
          style={[
            styles.dot,
            {
              backgroundColor: indicatorColor,
              width: indicatorSize / 4,
              height: indicatorSize / 4,
              borderRadius: indicatorSize / 8,
              opacity: dotValue,
              transform: [
                {
                  scale: dotValue.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.8, 1.2],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );

  const renderPulse = () => (
    <Animated.View
      style={[
        styles.pulse,
        {
          width: indicatorSize,
          height: indicatorSize,
          borderRadius: indicatorSize / 2,
          backgroundColor: indicatorColor,
          transform: [{ scale: pulseScale }],
          opacity: pulseOpacity,
        },
      ]}
    />
  );

  const renderCar = () => (
    <Animated.View
      style={[
        styles.carContainer,
        {
          transform: [{ rotate: spin }],
        },
      ]}
    >
      <Ionicons
        name="car-sport"
        size={indicatorSize}
        color={indicatorColor}
      />
    </Animated.View>
  );

  const renderIndicator = () => {
    switch (type) {
      case 'dots':
        return renderDots();
      case 'pulse':
        return renderPulse();
      case 'car':
        return renderCar();
      default:
        return renderSpinner();
    }
  };

  return (
    <View style={[styles.container, style]}>
      {renderIndicator()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerBorder: {
    borderStyle: 'solid',
  },
  dotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    marginHorizontal: 2,
  },
  pulse: {
    // No additional styles needed, handled inline
  },
  carContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
