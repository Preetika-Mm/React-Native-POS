
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import Icon from '../components/Icon';
import { useSnackbar } from '../components/Snackbar';
import SubHeader from '../components/SubHeader';
import { colors } from '../constants/colors';

import { getPendingCredits, markPaid, markPending } from '../db/sales';
import type { Sale } from '../db/types';

import {
  dayLabel,
  dueDateLabel,
  dueInfo,
  LATE_FEE_PER_DAY,
  lateFeeFor,
  money,
  overdueDays,
  parseSqlDate,
} from '../utils/format';

const COUNTRY_CODE = '91';

type Group = {
  key: string;
  name: string;
  phone: string | null;
  bills: Sale[];
  total: number;
  fee: number;
  earliest: string;
};

export default function CreditsScreen() {
  const router = useRouter();
  const snackbar = useSnackbar();

  const [sales, setSales] = useState<Sale[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getPendingCredits(undefined);
      setSales(data);
    } catch (error) {
      console.error('Pending credits loading failed:', error);
      Alert.alert('Loading failed', 'Could not load pending credits.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();

    for (const b of sales) {
      const key =
        b.customer_phone ||
        (b.customer_name ?? 'customer').toLowerCase();

      const due = b.due_date ?? '9999-12-31';

      const g = map.get(key) ?? {
        key,
        name: b.customer_name ?? 'Customer',
        phone: b.customer_phone,
        bills: [],
        total: 0,
        fee: 0,
        earliest: due,
      };

      g.bills.push(b);
      g.total += b.total;
      g.fee += lateFeeFor(b.due_date);

      if (due < g.earliest) {
        g.earliest = due;
      }

      map.set(key, g);
    }

    return [...map.values()].sort((a, b) =>
      a.earliest < b.earliest ? -1 : 1
    );
  }, [sales]);

  const bills = sales.reduce((sum, b) => sum + b.total, 0);

  const fees = sales.reduce(
    (sum, b) => sum + lateFeeFor(b.due_date),
    0
  );

  const overdue = sales
    .filter((b) => dueInfo(b.due_date).overdue)
    .reduce((sum, b) => sum + b.total, 0);

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Could not open',
        'This action is not available on this phone.'
      );
    }
  };

  const call = (g: Group) =>
    g.phone && openUrl(`tel:${g.phone}`);

  const remind = (g: Group) => {
    if (!g.phone) return;

    const amount =
      g.fee > 0
        ? `${money(g.total + g.fee)} (including a late fee of ${money(g.fee)})`
        : money(g.total);

    const text =
      `Hello ${g.name}, this is a reminder from My Shop. ` +
      `Your pending amount is ${amount}. Please pay at your convenience. Thank you!`;

    openUrl(
      `https://wa.me/${COUNTRY_CODE}${g.phone}?text=${encodeURIComponent(text)}`
    );
  };

  // Cash received for these bills. Undo puts them back as pending.
  const collect = async (
    ids: number[],
    amount: number,
    who: string
  ) => {
    try {
      await markPaid(undefined, ids);
      await load();

      snackbar.show({
        message: `${money(amount)} collected from ${who}`,
        actionLabel: 'Undo',
        onAction: async () => {
          try {
            await markPending(undefined, ids);
            await load();
          } catch (error) {
            console.error('Undo payment failed:', error);
            Alert.alert('Undo failed', 'Could not restore pending bills.');
          }
        },
      });
    } catch (error) {
      console.error('Collect payment failed:', error);
      Alert.alert('Payment failed', 'Could not update the payment.');
    }
  };

  const collectAll = (g: Group) =>
    Alert.alert(
      'Collect payment',
      `Received ${money(g.total + g.fee)} from ${g.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Received',
          onPress: () =>
            collect(
              g.bills.map((b) => b.id),
              g.total + g.fee,
              g.name
            ),
        },
      ]
    );

  return (
    <View style={s.screen}>
      <SubHeader
        title="Credit pending"
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={s.content}>
        <View style={s.summary}>
          <View style={{ flex: 1 }}>
            <Text style={s.summaryLabel}>Total to collect</Text>
            <Text style={s.summaryAmount}>
              {money(bills + fees)}
            </Text>

            {fees > 0 && (
              <Text style={s.summaryFee}>
                Bills {money(bills)} + late fee {money(fees)}
              </Text>
            )}
          </View>

          {overdue > 0 && (
            <View style={s.overdueBox}>
              <Text style={s.overdueLabel}>Overdue</Text>
              <Text style={s.overdueAmount}>
                {money(overdue)}
              </Text>
            </View>
          )}
        </View>

        <Text style={s.rule}>
          Late fee: {money(LATE_FEE_PER_DAY)} per day after the due date.
        </Text>

        {groups.length === 0 && (
          <Text style={s.empty}>
            No pending credit. All customers have paid.
          </Text>
        )}

        {groups.map((g) => {
          const info = dueInfo(g.earliest);
          const expanded = open === g.key;

          return (
            <View key={g.key} style={s.card}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Show bills of ${g.name}`}
                style={s.cardHead}
                onPress={() => setOpen(expanded ? null : g.key)}
              >
                <View style={s.avatar}>
                  <Text style={s.avatarText}>
                    {g.name.trim()[0]?.toUpperCase() ?? '?'}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={s.name} numberOfLines={1}>
                    {g.name}
                  </Text>

                  {g.phone && (
                    <Text style={s.phone}>
                      +{COUNTRY_CODE} {g.phone}
                    </Text>
                  )}

                  <Text
                    style={[
                      s.due,
                      info.overdue && { color: '#dc2626' },
                    ]}
                  >
                    {g.bills.length}{' '}
                    {g.bills.length === 1 ? 'bill' : 'bills'} · {info.text}
                  </Text>

                  {g.fee > 0 && (
                    <Text style={s.feeTag}>
                      Late fee +{money(g.fee)}
                    </Text>
                  )}
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.amount}>
                    {money(g.total + g.fee)}
                  </Text>

                  <Icon
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                  />
                </View>
              </Pressable>

              {expanded && (
                <View style={s.bills}>
                  {g.bills.map((b) => {
                    const bi = dueInfo(b.due_date);
                    const fee = lateFeeFor(b.due_date);
                    const days = overdueDays(b.due_date);

                    return (
                      <View key={b.id} style={s.billRow}>
                        <Pressable
                          style={{ flex: 1 }}
                          accessibilityRole="button"
                          onPress={() =>
                            router.push({
                              pathname: '/bill/[id]',
                              params: { id: String(b.id) },
                            })
                          }
                        >
                          <Text style={s.billName}>
                            Bill #{b.id} · {money(b.total)}
                          </Text>

                          <Text style={s.billSub}>
                            {dayLabel(parseSqlDate(b.created_at))} · pay by{' '}
                            {b.due_date ? dueDateLabel(b.due_date) : '-'}
                          </Text>

                          <Text
                            style={[
                              s.billSub,
                              bi.overdue && {
                                color: '#dc2626',
                                fontWeight: '700',
                              },
                            ]}
                          >
                            {bi.text}
                          </Text>

                          {fee > 0 && (
                            <Text style={s.billFee}>
                              Late fee {days}{' '}
                              {days === 1 ? 'day' : 'days'} ×{' '}
                              {money(LATE_FEE_PER_DAY)} = {money(fee)}
                            </Text>
                          )}
                        </Pressable>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Mark bill ${b.id} paid`}
                          style={s.paidBtn}
                          onPress={() =>
                            collect([b.id], b.total + fee, g.name)
                          }
                        >
                          <Text style={s.paidText}>Paid</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              <View style={s.actions}>
                {g.phone && (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${g.name}`}
                      style={s.iconAction}
                      onPress={() => call(g)}
                    >
                      <Icon
                        name="call-outline"
                        size={20}
                        color={colors.primary}
                      />
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`WhatsApp reminder to ${g.name}`}
                      style={s.iconAction}
                      onPress={() => remind(g)}
                    >
                      <Icon
                        name="logo-whatsapp"
                        size={20}
                        color="#16a34a"
                      />
                    </Pressable>
                  </>
                )}

                <Pressable
                  accessibilityRole="button"
                  style={s.collect}
                  onPress={() => collectAll(g)}
                >
                  <Text style={s.collectText}>
                    Collect {money(g.total + g.fee)}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 24 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.amberBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    padding: 16,
  },
  summaryLabel: { fontSize: 13, color: colors.amberText, fontWeight: '600' },
  summaryAmount: { fontSize: 30, fontWeight: '800', color: colors.text },
  summaryFee: { fontSize: 12, color: '#dc2626', fontWeight: '600', marginTop: 2 },
  overdueBox: {
    backgroundColor: '#fee2e2',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  overdueLabel: { fontSize: 12, fontWeight: '600', color: '#dc2626' },
  overdueAmount: { fontSize: 18, fontWeight: '800', color: '#dc2626' },
  rule: { fontSize: 12, color: colors.muted, marginTop: -4 },
  empty: { textAlign: 'center', color: colors.muted, padding: 24 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.amberPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.amberText },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  phone: { fontSize: 13, color: colors.muted },
  due: { fontSize: 12, fontWeight: '600', color: colors.amberText, marginTop: 2 },
  feeTag: { fontSize: 12, fontWeight: '700', color: '#dc2626', marginTop: 1 },
  amount: { fontSize: 18, fontWeight: '800', color: colors.text },
  bills: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: '#f8fafc' },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  billName: { fontSize: 14, fontWeight: '700', color: colors.text },
  billSub: { fontSize: 12, color: colors.muted },
  billFee: { fontSize: 12, fontWeight: '700', color: '#dc2626', marginTop: 1 },
  paidBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.success,
    justifyContent: 'center',
  },
  paidText: { fontSize: 13, fontWeight: '700', color: colors.success },
  actions: { flexDirection: 'row', gap: 10, padding: 14, paddingTop: 0 },
  iconAction: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collect: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
