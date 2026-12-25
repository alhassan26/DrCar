import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

const { width } = Dimensions.get('window');

const CarDetailsSkeleton: React.FC = () => {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  return (
    <View style={styles.container}>
      {/* Image skeleton */}
      <View style={styles.imageSkeleton} />
      
      {/* Content skeleton */}
      <View style={styles.contentContainer}>
        {/* Title and price */}
        <View style={styles.titleSkeleton} />
        <View style={styles.priceSkeleton} />
        
        {/* Description */}
        <View style={styles.descriptionContainer}>
          <View style={[styles.descriptionLine, { width: '100%' }]} />
          <View style={[styles.descriptionLine, { width: '80%' }]} />
          <View style={[styles.descriptionLine, { width: '60%' }]} />
        </View>
        
        {/* Specs skeleton */}
        <View style={styles.specsTitle} />
        <View style={styles.specsRow}>
          <View style={styles.specCard} />
          <View style={styles.specCard} />
        </View>
        <View style={styles.specsRow}>
          <View style={styles.specCard} />
          <View style={styles.specCard} />
        </View>
      </View>
    </View>
  );
};

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  imageSkeleton: {
    width: width,
    height: 300,
    backgroundColor: colors.card,
  },
  contentContainer: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -24,
    paddingHorizontal: 14,
    paddingTop: 32,
  },
  titleSkeleton: {
    height: 32,
    backgroundColor: colors.card,
    borderRadius: 8,
    marginBottom: 12,
    width: '70%',
  },
  priceSkeleton: {
    height: 24,
    backgroundColor: colors.card,
    borderRadius: 8,
    marginBottom: 24,
    width: '40%',
  },
  descriptionContainer: {
    marginBottom: 32,
  },
  descriptionLine: {
    height: 16,
    backgroundColor: colors.card,
    borderRadius: 8,
    marginBottom: 8,
  },
  specsTitle: {
    height: 24,
    backgroundColor: colors.card,
    borderRadius: 8,
    marginBottom: 20,
    width: '50%',
  },
  specsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  specCard: {
    flex: 1,
    height: 80,
    backgroundColor: colors.card,
    borderRadius: 12,
    marginHorizontal: 8,
  },
});

export default CarDetailsSkeleton;
