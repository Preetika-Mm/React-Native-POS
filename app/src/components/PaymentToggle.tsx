import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/colors';
import type { PaymentType } from '../db/types';
import Icon from './Icon';
type Props = { value: PaymentType; onChange: (p: PaymentType) => void };
const OPTIONS: { key: PaymentType; label: string; icon: 'cash-outline' | 'card-outline'; bg: string; border: string; text: string }[] = [
  { key: 'cash', label: 'Cash', icon: 'cash-outline', bg: '#dcfce7', border: '#86efac', text: colors.success },
  { key: 'credit', label: 'Credit', icon: 'card-outline', bg: colors.amberBg, border: colors.amberBorder, text: colors.amberText },
];
export default function PaymentToggle({ value, onChange }: Props) {
  return (
    <View style={s.row}>
      {OPTIONS.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[s.btn, on && { backgroundColor: o.bg, borderColor: o.border }]}
          >
            <Icon name={o.icon} size={20} color={on ? o.text : colors.muted} />
            <Text style={[s.text, on && { color: o.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: '#fff',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  text: { fontSize: 15, fontWeight: '700', color: colors.muted },
});