import React, { useState, useRef } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

interface VerificationCodeInputProps {
  length?: number;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  disabled?: boolean;
}

export default function VerificationCodeInput({
  length = 6,
  value,
  onChangeText,
  error,
  disabled = false,
}: VerificationCodeInputProps) {
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  
  const styles = createStyles(colors);

  const handleChangeText = (text: string) => {
    // Only allow numeric input and limit to specified length
    const numericText = text.replace(/[^0-9]/g, '').slice(0, length);
    onChangeText(numericText);
  };

  return (
    <View style={styles.container}>
      <TextInput
        ref={inputRef}
        style={[
          styles.input,
          isFocused && styles.inputFocused,
          error && styles.inputError,
          disabled && styles.inputDisabled,
        ]}
        value={value}
        onChangeText={handleChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        keyboardType="numeric"
        maxLength={length}
        selectTextOnFocus
        editable={!disabled}
        autoComplete="one-time-code"
        placeholder="000000"
        placeholderTextColor={colors.textSecondary}
        textAlign="center"
      />
      
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  input: {
    height: 65,
    fontSize: 24,
    fontWeight: '600',
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: 16,
    textAlign: 'center',
    letterSpacing: 20, // Space out digits to look like separate boxes
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  inputFocused: {
    borderColor: colors.primary,
    shadowColor: colors.primary,
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  inputError: {
    borderColor: colors.error,
  },
  inputDisabled: {
    backgroundColor: colors.disabled || colors.border,
    opacity: 0.6,
    color: colors.textSecondary,
  },
  errorText: {
    fontSize: 12,
    color: colors.error,
    marginTop: 8,
    marginLeft: 8,
  },
});