import React from 'react';
import { Modal, TouchableOpacity, View, Text, StyleSheet, ActivityIndicator } from 'react-native';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'destructive';
  isRTL?: boolean;
  colors: any;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  visible,
  title,
  message,
  confirmLabel = 'OK',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isRTL = false,
  colors,
  onCancel,
  onConfirm,
  loading = false,
}) => {
  const styles = React.useMemo(() => createStyles(colors, isRTL), [colors, isRTL]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onCancel}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.button, styles.cancelButton]} onPress={onCancel} disabled={loading}>
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.button,
                variant === 'destructive' ? styles.destructiveButton : styles.primaryButton,
              ]}
              onPress={async () => {
                if (!loading) {
                  await onConfirm();
                }
              }}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.onPrimary || '#FFFFFF'} />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const createStyles = (colors: any, isRTL: boolean) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 24,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 2,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 12,
      textAlign: isRTL ? 'right' : 'left',
    },
    message: {
      fontSize: 15,
      lineHeight: 22,
      color: colors.textSecondary,
      marginBottom: 20,
      textAlign: isRTL ? 'right' : 'left',
    },
    actions: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      justifyContent: 'flex-end',
      gap: 12,
    },
    button: {
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 12,
    },
    cancelButton: {
      backgroundColor: `${colors.textSecondary}22`,
    },
    primaryButton: {
      backgroundColor: colors.primary,
    },
    destructiveButton: {
      backgroundColor: colors.error,
    },
    cancelText: {
      color: colors.text,
      fontWeight: '600',
      fontSize: 15,
    },
    confirmText: {
      color: colors.onPrimary || '#FFFFFF',
      fontWeight: '600',
      fontSize: 15,
    },
  });

export default ConfirmDialog;
