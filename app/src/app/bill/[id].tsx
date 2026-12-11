
import { useCallback, useState } from 'react';
import {
  Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';

import { useConfirm } from '../../components/ConfirmDialog';
import Icon from '../../components/Icon';
import IconButton from '../../components/IconButton';
import { useSnackbar } from '../../components/Snackbar';
import StatusBadge from '../../components/StatusBadge';
import SubHeader from '../../components/SubHeader';
import { colors } from '../../constants/colors';
import {
  deleteBill,
  getBill,
  markPaid,
  markPending,
  restoreBill,
} from '../../db/sales';
import type { BillItem, Sale } from '../../db/types';
import {
  dateTimeLabel,
  dueDateLabel,
  dueInfo,
  feeOf,
  LATE_FEE_PER_DAY,
  money,
  overdueDays,
  parseSqlDate,
} from '../../utils/format';

export default function BillDetailsScreen() {
  const router = useRouter();
  const snackbar = useSnackbar();
  const { confirm } = useConfirm();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [sale, setSale] = useState<Sale | null>(null);
  const [items, setItems] = useState<BillItem[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await getBill(undefined, Number(id));
      setSale(res.sale ?? null);
      setItems(res.items);
    } catch (error) {
      console.error('Bill loading failed:', error);
      Alert.alert('Could not load bill', 'Please try again.');
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const credit = sale?.payment_type === 'credit';
  const pending = credit && !sale?.paid_at;
  const info = dueInfo(sale?.due_date ?? null);
  const fee = sale ? feeOf(sale) : 0;

  const lateDays = pending
    ? overdueDays(sale?.due_date ?? null)
    : fee > 0
      ? Math.round(fee / LATE_FEE_PER_DAY)
      : 0;

  const toCollect = (sale?.total ?? 0) + fee;

  const receive = async () => {
    if (!sale) return;

    try {
      const amount = toCollect;

      await markPaid(undefined, [sale.id]);
      await load();

      snackbar.show({
        message: `${money(amount)} received for bill #${sale.id}`,
        actionLabel: 'Undo',
        onAction: async () => {
          await markPending(undefined, [sale.id]);
          await load();
        },
      });
    } catch (error) {
      console.error('Payment update failed:', error);
      Alert.alert('Could not update payment', 'Please try again.');
    }
  };

  const call = async () => {
    if (!sale?.customer_phone) return;

    try {
      await Linking.openURL(`tel:${sale.customer_phone}`);
    } catch {
      Alert.alert('Could not open the dialer');
    }
  };

  const remove = () => {
    if (!sale) return;

    confirm({
      title: 'Delete bill',
      message: `Delete bill #${sale.id} (${money(sale.total)})? It will be removed from History, totals and the graph.`,
      onConfirm: async () => {
        try {
          await deleteBill(undefined, sale.id);

          snackbar.show({
            message: `Bill #${sale.id} deleted`,
            actionLabel: 'Undo',
            onAction: async () => {
              await restoreBill(undefined, sale.id);
              await load();
            },
          });

          router.back();
        } catch (error) {
          console.error('Bill deletion failed:', error);
          Alert.alert('Could not delete bill', 'Please try again.');
        }
      },
    });
  };

  return (
    <View style={s.screen}>
      <SubHeader
        title={`Bill #${id}`}
        onBack={() => router.back()}
        right={
          sale ? (
            <IconButton
              icon="trash-outline"
              label="Delete bill"
              color="#f87171"
              onPress={remove}
            />
          ) : undefined
        }
      />

      <ScrollView contentContainerStyle={s.content}>
        {sale && (sale.customer_name || credit) && (
          <View style={s.customer}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>
                {(sale.customer_name ?? '?').trim()[0]?.toUpperCase() ?? '?'}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={s.cName}>
                {sale.customer_name ?? 'Customer'}
              </Text>

              {sale.customer_phone && (
                <Text style={s.cPhone}>
                  +91 {sale.customer_phone}
                </Text>
              )}
            </View>

            {sale.customer_phone && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Call customer"
                style={s.callBtn}
                onPress={call}
              >
                <Icon
                  name="call-outline"
                  size={20}
                  color={colors.primary}
                />
              </Pressable>
            )}
          </View>
        )}

        {sale && (
          <View style={[s.status, pending ? s.statusPending : s.statusPaid]}>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  s.statusTitle,
                  { color: pending ? colors.amberText : colors.success },
                ]}
              >
                {credit
                  ? pending
                    ? 'Credit · Payment pending'
                    : 'Credit · Paid'
                  : 'Cash · Paid'}
              </Text>

              {pending && sale.due_date && (
                <Text
                  style={[
                    s.statusSub,
                    info.overdue && {
                      color: '#dc2626',
                      fontWeight: '700',
                    },
                  ]}
                >
                  Pay by {dueDateLabel(sale.due_date)} · {info.text}
                </Text>
              )}

              {!pending && sale.paid_at && (
                <Text style={s.statusSub}>
                  Received on {dateTimeLabel(parseSqlDate(sale.paid_at))}
                </Text>
              )}
            </View>

            <StatusBadge sale={sale} />
          </View>
        )}

        <View style={s.card}>
          {sale && (
            <Text style={s.date}>
              {dateTimeLabel(parseSqlDate(sale.created_at))}
            </Text>
          )}

          <View style={[s.row, s.headRow]}>
            <Text style={[s.head, { flex: 1 }]}>Product name</Text>
            <Text style={[s.head, s.qtyCol]}>Qty</Text>
            <Text style={[s.head, s.priceCol]}>Price</Text>
          </View>

          {items.map((it, i) => (
            <View key={`${it.name}-${i}`} style={s.row}>
              <Text style={[s.cellName, { flex: 1 }]}>{it.name}</Text>
              <Text style={[s.cell, s.qtyCol]}>{it.qty}</Text>
              <Text style={[s.cell, s.priceCol]}>{money(it.price)}</Text>
            </View>
          ))}

          <View style={s.totalRow}>
            <Text style={s.totalLabel}>Total</Text>
            <Text style={s.totalValue}>
              {money(sale?.total ?? 0)}
            </Text>
          </View>

          {fee > 0 && (
            <>
              <View style={s.feeRow}>
                <Text style={s.feeLabel}>
                  Late fee ({lateDays} {lateDays === 1 ? 'day' : 'days'} × {money(LATE_FEE_PER_DAY)})
                </Text>

                <Text style={s.feeValue}>+{money(fee)}</Text>
              </View>

              <View style={s.grandRow}>
                <Text style={s.grandLabel}>
                  {pending ? 'To collect' : 'Received'}
                </Text>

                <Text style={s.grandValue}>{money(toCollect)}</Text>
              </View>
            </>
          )}
        </View>

        {pending && (
          <Pressable
            accessibilityRole="button"
            style={s.receive}
            onPress={receive}
          >
            <Icon
              name="checkmark-circle-outline"
              size={22}
              color="#fff"
            />
            <Text style={s.receiveText}>
              Mark as paid · {money(toCollect)}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  customer: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 14,
    borderWidth: 1, borderColor: colors.border, padding: 12,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.amberPill, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.amberText },
  cName: { fontSize: 16, fontWeight: '700', color: colors.text },
  cPhone: { fontSize: 13, color: colors.muted },
  callBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, padding: 12 },
  statusPending: { backgroundColor: colors.amberBg, borderColor: colors.amberBorder },
  statusPaid: { backgroundColor: '#f0fdf4', borderColor: '#86efac' },
  statusTitle: { fontSize: 15, fontWeight: '700' },
  statusSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 16 },
  date: { fontSize: 13, color: colors.muted, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  headRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  head: { fontSize: 13, color: colors.muted },
  cellName: { fontSize: 15, fontWeight: '600', color: colors.text },
  cell: { fontSize: 15, color: colors.text },
  qtyCol: { width: 48, textAlign: 'center' },
  priceCol: { width: 72, textAlign: 'right' },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.successTint, borderRadius: 10, marginTop: 8, paddingVertical: 12, paddingHorizontal: 14,
  },
  totalLabel: { fontSize: 16, fontWeight: '600', color: colors.text },
  totalValue: { fontSize: 20, fontWeight: '700', color: colors.success },
  feeRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fee2e2',
    borderRadius: 10, marginTop: 8, paddingVertical: 10, paddingHorizontal: 14,
  },
  feeLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: '#dc2626' },
  feeValue: { fontSize: 16, fontWeight: '800', color: '#dc2626' },
  grandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, paddingHorizontal: 4 },
  grandLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  grandValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  receive: {
    height: 52, borderRadius: 14, backgroundColor: colors.success, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8,
  },
  receiveText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});
