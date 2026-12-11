
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../constants/colors';
import { getMonthTotal, getTodayTotal } from '../db/sales';
import { money } from '../utils/format';
import Icon from './Icon';
import IconButton from './IconButton';

const ym = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

type Trend = { pct: number; up: boolean } | null;

export default function AppHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [today, setToday] = useState(0);
  const [trend, setTrend] = useState<Trend>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadSales = async () => {
        try {
          const now = new Date();
          const prev = new Date(
            now.getFullYear(),
            now.getMonth() - 1,
            1
          );

          const [t, cur, last] = await Promise.all([
            getTodayTotal(undefined),
            getMonthTotal(undefined, ym(now)),
            getMonthTotal(undefined, ym(prev)),
          ]);

          if (!active) return;

          setToday(t);

          if (last > 0 && cur !== last) {
            const raw = Math.abs(((cur - last) / last) * 100);

            setTrend({
              pct: Math.max(Math.round(raw), 1),
              up: cur > last,
            });
          } else {
            setTrend(null);
          }
        } catch (error) {
          console.error('Header sales loading failed:', error);
        }
      };

      loadSales();

      return () => {
        active = false;
      };
    }, [])
  );

  const color = trend?.up ? '#4ade80' : '#f87171';

  return (
    <View style={[s.bar, { paddingTop: insets.top + 12 }]}>
      <Text style={s.title}>My Shop POS</Text>

      <View style={s.right}>
        <Text style={s.today}>Today {money(today)}</Text>

        {trend ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sales ${trend.up ? 'up' : 'down'} ${trend.pct} percent than last month. Open sales graph`}
            onPress={() => router.push('/graph')}
            style={[
              s.trend,
              {
                backgroundColor: trend.up
                  ? 'rgba(74,222,128,0.15)'
                  : 'rgba(248,113,113,0.15)',
              },
            ]}
          >
            <Text style={[s.trendText, { color }]}>
              {trend.pct}%
            </Text>

            <Icon
              name={trend.up ? 'trending-up' : 'trending-down'}
              size={20}
              color={color}
            />
          </Pressable>
        ) : (
          <IconButton
            icon="stats-chart"
            label="Sales graph"
            background="#334155"
            size={36}
            iconSize={18}
            onPress={() => router.push('/graph')}
          />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    backgroundColor: colors.header,
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  today: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.todayText,
  },
  trend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 18,
  },
  trendText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
