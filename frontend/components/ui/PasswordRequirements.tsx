import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

interface PasswordRequirementsProps {
  password: string;
  style?: any;
}

export default function PasswordRequirements({ password, style }: PasswordRequirementsProps) {
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();

  const requirements = [
    {
      key: 'minLength',
      text: t('passwordReq.minLength') || 'At least 6 characters',
      met: password.length >= 6,
    },
  ];

  const styles = createStyles(colors, isRTL);

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>
        {t('passwordReq.title') || 'Password Requirements:'}
      </Text>
      {requirements.map((req) => (
        <View key={req.key} style={styles.requirement}>
          <Ionicons
            name={req.met ? 'checkmark-circle' : 'ellipse-outline'}
            size={16}
            color={req.met ? colors.success || '#10B981' : colors.textMuted || '#6B7280'}
            style={styles.icon}
          />
          <Text
            style={[
              styles.text,
              {
                color: req.met ? colors.success || '#10B981' : colors.textSecondary,
                textDecorationLine: req.met ? 'line-through' : 'none',
              },
            ]}
          >
            {req.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
      marginTop: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 12,
      textAlign: isRTL ? 'right' : 'left',
    },
    requirement: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    icon: {
      marginRight: isRTL ? 0 : 8,
      marginLeft: isRTL ? 8 : 0,
    },
    text: {
      fontSize: 13,
      flex: 1,
      textAlign: isRTL ? 'right' : 'left',
    },
  });
