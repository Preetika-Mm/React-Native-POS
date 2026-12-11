import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/colors';
import type { Sale } from '../db/types';
import { dueInfo } from '../utils/format';
export default function StatusBadge({ sale }: { sale: Sale }) {
  if (sale.payment_type !== 'credit') return null;
  const paid = !!sale.paid_at;
  const overdue = !paid && dueInfo(sale.due_date).overdue;
  const look = paid
    ? { label: 'Credit · Paid', bg: '#dcfce7', fg: colors.success }
    : overdue
      ? { label: 'Credit · Overdue', bg: '#fee2e2', fg: '#dc2626' }
      : { label: 'Credit · Pending', bg: colors.amberPill, fg: colors.amberText };
  return (
    <View style={[s.badge, { backgroundColor: look.bg }]}>
      <Text style={[s.text, { color: look.fg }]}>{look.label}</Text>
    </View>
  );
}
const s = StyleSheet.create({
  badge: { alignSelf: 'flex-end', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  text: { fontSize: 11, fontWeight: '700' },
} );