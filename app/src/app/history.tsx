
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import AppHeader from '../components/AppHeader';
import HistoryGroup from '../components/HistoryGroup';
import Icon from '../components/Icon';
import SearchBar from '../components/SearchBar';
import { colors } from '../constants/colors';
import { getPendingCredits, getSales } from '../db/sales';
import type { Sale } from '../db/types';
import { useDebounce } from '../hooks/use-debounce';
import {
  dayLabel,
  dueInfo,
  feeOf,
  money,
  parseSqlDate,
} from '../utils/format';

type Group = {
  key: string;
  title: string;
  total: number;
  bills: Sale[];
};

export default function HistoryScreen() {
  const router = useRouter();

  const [sales, setSales] = useState<Sale[]>([]);
  const [pending, setPending] = useState<Sale[]>([]);
  const [search, setSearch] = useState('');

  const query = useDebounce(search, 300).trim().toLowerCase();

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadHistory = async () => {
        try {
          const [salesData, pendingData] = await Promise.all([
            getSales(undefined),
            getPendingCredits(undefined),
          ]);

          if (!active) return;

          setSales(salesData);
          setPending(pendingData);
        } catch (error) {
          console.error('History loading failed:', error);
        }
      };

      loadHistory();

      return () => {
        active = false;
      };
    }, [])
  );

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Group>();
    const q = query.replace(/^(bill)?\s*#?\s*/, '');

    for (const sale of sales) {
      const d = parseSqlDate(sale.created_at);
      const title = dayLabel(d);

      const who =
        `${sale.customer_name ?? ''} ${sale.customer_phone ?? ''}`.toLowerCase();

      const match =
        !query ||
        !q ||
        String(sale.id).includes(q) ||
        title.toLowerCase().includes(q) ||
        who.includes(query);

      if (!match) continue;

      const key = d.toDateString();

      const g = map.get(key) ?? {
        key,
        title,
        total: 0,
        bills: [],
      };

      g.total += sale.total;
      g.bills.push(sale);

      map.set(key, g);
    }

    return [...map.values()];
  }, [sales, query]);

  const pendingTotal = pending.reduce(
    (sum, b) => sum + b.total + feeOf(b),
    0
  );

  const overdueTotal = pending
    .filter((b) => dueInfo(b.due_date).overdue)
    .reduce((sum, b) => sum + b.total, 0);

  const customers = new Set(
    pending.map(
      (b) => b.customer_phone || (b.customer_name ?? '').toLowerCase()
    )
  ).size;

  return (
    <View style={s.screen}>
      <AppHeader />

      <View style={s.top}>
        <Text style={s.title}>History</Text>

        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search bills, customer, phone"
        />

        {pending.length > 0 && (
          <Pressable
            accessibilityRole="button"
            style={s.banner}
            onPress={() => router.push('/credits')}
          >
            <View style={s.bannerIcon}>
              <Icon
                name="wallet-outline"
                size={22}
                color={colors.amberText}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={s.bannerTitle}>
                Credit pending {money(pendingTotal)}
              </Text>

              <Text style={s.bannerSub}>
                {customers} {customers === 1 ? 'customer' : 'customers'}
                {overdueTotal > 0
                  ? ` · ${money(overdueTotal)} overdue`
                  : ''}
              </Text>
            </View>

            <Icon
              name="chevron-forward"
              size={20}
              color={colors.amberText}
            />
          </Pressable>
        )}

        {groups.length === 0 && (
          <Text style={s.empty}>
            {sales.length === 0
              ? 'No bills yet.'
              : 'No bills match your search.'}
          </Text>
        )}
      </View>

      <FlatList
        data={groups}
        keyExtractor={(g) => g.key}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <HistoryGroup
            title={item.title}
            total={item.total}
            bills={item.bills}
            onOpen={(id) =>
              router.push({
                pathname: '/bill/[id]',
                params: { id: String(id) },
              })
            }
          />
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  top: {
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.text,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  empty: {
    textAlign: 'center',
    color: colors.muted,
    padding: 24,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.amberBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    padding: 12,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.amberPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  bannerSub: {
    fontSize: 12,
    color: colors.amberText,
    marginTop: 1,
  },
});
