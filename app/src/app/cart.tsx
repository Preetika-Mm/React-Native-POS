
import { useEffect, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useRouter } from 'expo-router';
import CartRow from '../components/CartRow';
import FloatingField from '../components/FloatingField';
import PaymentToggle from '../components/PaymentToggle';
import { useSnackbar } from '../components/Snackbar';
import SubHeader from '../components/SubHeader';
import { colors } from '../constants/colors';
import { useCart } from '../context/CartContext';
import { findCustomers } from '../db/customers';
import { saveBill } from '../db/sales';
import type { Customer } from '../db/types';
import { useDebounce } from '../hooks/use-debounce';
import { addDaysLabel, LATE_FEE_PER_DAY, money } from '../utils/format';

const DUE_OPTIONS = [7, 10, 15, 30];
type Field = 'name' | 'phone' | null;

export default function CartScreen() {
  const router = useRouter();
  const snackbar = useSnackbar();
  const cart = useCart();

  const { customer, setCustomer } = cart;
  const credit = customer.payment === 'credit';

  const [saving, setSaving] = useState(false);
  const [focus, setFocus] = useState<Field>(null);
  const [known, setKnown] = useState<Customer[]>([]);

  const text = focus === 'phone' ? customer.phone : customer.name;
  const typed = useDebounce(text, 250).trim();

  // Firebase customer autocomplete
  useEffect(() => {
    let on = true;

    if (!focus || !typed) {
      setKnown([]);
      return;
    }

    findCustomers(undefined, typed).then((rows) => {
      if (!on) return;

      setKnown(
        rows.filter(
          (r) =>
            !(r.name === customer.name &&
              (r.phone ?? '') === customer.phone)
        )
      );
    }).catch((error) => {
      console.error('Customer search failed:', error);
    });

    return () => {
      on = false;
    };
  }, [typed, focus, customer.name, customer.phone]);

  // Automatically fill customer name when phone number matches
  useEffect(() => {
    if (customer.phone.length !== 10 || customer.name.trim()) return;

    let on = true;

    findCustomers(undefined, customer.phone).then((rows) => {
      const hit = rows.find((r) => r.phone === customer.phone);

      if (on && hit?.name) {
        setCustomer({ name: hit.name });
      }
    }).catch((error) => {
      console.error('Customer lookup failed:', error);
    });

    return () => {
      on = false;
    };
  }, [customer.phone, customer.name, setCustomer]);

  const pick = (c: Customer) => {
    setCustomer({
      name: c.name,
      phone: c.phone ?? '',
    });
    setKnown([]);
  };

  const suggestions = (field: 'name' | 'phone') => {
    if (focus !== field || !text.trim() || typed !== text.trim()) {
      return null;
    }

    if (known.length > 0) {
      return (
        <View style={s.suggestBox}>
          {known.map((k) => (
            <Pressable
              key={k.id}
              style={s.suggestRow}
              onPress={() => pick(k)}
            >
              <Text style={s.suggestName} numberOfLines={1}>
                {k.name || 'No name'}
              </Text>

              {k.phone ? (
                <Text style={s.suggestPhone}>+91 {k.phone}</Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      );
    }

    return (
      <Text style={s.newHint}>
        New customer · saved when you save the bill
      </Text>
    );
  };

  const validate = () => {
    const name = customer.name.trim();
    const digits = customer.phone.replace(/\D/g, '');

    if (credit) {
      if (!name) {
        return 'Enter the customer name for a credit bill.';
      }

      if (digits.length !== 10) {
        return 'Enter a 10 digit phone number for a credit bill.';
      }
    } else if (digits && digits.length !== 10) {
      return 'Phone number must be 10 digits.';
    }

    return null;
  };

  const onSave = async () => {
    if (cart.items.length === 0 || saving) return;

    const problem = validate();

    if (problem) {
      return Alert.alert('Customer details needed', problem);
    }

    const who = customer.name.trim();

    setSaving(true);

    try {
      // Save bill and sale items to Firebase Firestore
      const bill = await saveBill(undefined, cart.items, customer);

      cart.clear();

      snackbar.show({
        message: credit
          ? `Credit bill #${bill.id} saved for ${who} · ${money(bill.total)}`
          : `Bill #${bill.id} saved · ${money(bill.total)}`,
      });

      router.back();
    } catch (error) {
      console.error('Bill save failed:', error);

      Alert.alert(
        'Could not save the bill',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const disabled = cart.items.length === 0 || saving;

  return (
    <View style={s.screen}>
      <SubHeader
        title={`Cart (${cart.count})`}
        onBack={() => router.back()}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={s.list}
          keyboardShouldPersistTaps="handled"
        >
          {cart.items.length === 0 && (
            <Text style={s.empty}>
              Your cart is empty. Go back and add products.
            </Text>
          )}

          {cart.items.map((item) => (
            <CartRow
              key={item.id}
              item={item}
              onMinus={() => cart.changeQty(item.id, -1)}
              onPlus={() => cart.changeQty(item.id, 1)}
            />
          ))}

          <View style={s.card}>
            <Text style={s.section}>Payment</Text>

            <PaymentToggle
              value={customer.payment}
              onChange={(p) => setCustomer({ payment: p })}
            />

            <Text style={s.help}>
              {credit
                ? `Customer takes the items now and pays later. Name and phone are needed. After the due date a late fee of ${money(LATE_FEE_PER_DAY)} per day is added.`
                : 'Customer name and phone are optional for a cash bill.'}
            </Text>

            <View>
              <FloatingField
                label={credit ? 'Customer name *' : 'Customer name (optional)'}
              >
                <TextInput
                  value={customer.name}
                  onChangeText={(t) => setCustomer({ name: t })}
                  onFocus={() => setFocus('name')}
                  onBlur={() =>
                    setFocus((f) => (f === 'name' ? null : f))
                  }
                  placeholder="e.g. Ravi Kumar"
                  placeholderTextColor={colors.placeholder}
                  style={s.input}
                />
              </FloatingField>

              {suggestions('name')}
            </View>

            <View>
              <FloatingField
                label={credit ? 'Phone number *' : 'Phone number (optional)'}
                labelLeft={64}
              >
                <View style={s.phoneRow}>
                  <View style={s.code}>
                    <Text style={s.codeText}>+91</Text>
                  </View>

                  <TextInput
                    value={customer.phone}
                    onChangeText={(t) =>
                      setCustomer({
                        phone: t.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    onFocus={() => setFocus('phone')}
                    onBlur={() =>
                      setFocus((f) => (f === 'phone' ? null : f))
                    }
                    placeholder="10 digit number"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="phone-pad"
                    maxLength={10}
                    style={[s.input, { flex: 1 }]}
                  />
                </View>
              </FloatingField>

              {suggestions('phone')}
            </View>

            {credit && (
              <View style={{ gap: 8 }}>
                <Text style={s.section}>Customer will pay in</Text>

                <View style={s.dueRow}>
                  {DUE_OPTIONS.map((d) => {
                    const on = customer.dueDays === d;

                    return (
                      <Pressable
                        key={d}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setCustomer({ dueDays: d })}
                        style={[s.dueChip, on && s.dueChipOn]}
                      >
                        <Text style={[s.dueText, on && { color: '#fff' }]}>
                          {d} days
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={s.payBy}>
                  Pay by {addDaysLabel(customer.dueDays)}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>

        <View style={s.footer}>
          <View style={s.totalRow}>
            <Text style={s.totalLabel}>
              {credit ? 'Credit amount' : 'Total'}
            </Text>

            <Text style={s.totalValue}>{money(cart.total)}</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onSave}
            disabled={disabled}
            style={[
              s.save,
              credit && s.saveCredit,
              disabled && { opacity: 0.4 },
            ]}
          >
            <Text style={s.saveText}>
              {credit ? 'Save Credit Bill' : 'Save Bill'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: 16, gap: 8, paddingBottom: 24 },
  empty: { textAlign: 'center', color: colors.muted, padding: 24 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 16,
    marginTop: 8,
  },
  section: { fontSize: 14, fontWeight: '700', color: colors.text },
  help: { fontSize: 12, color: colors.muted, marginTop: -6 },
  input: {
    fontSize: 16,
    fontWeight: '500',
    color: colors.text,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  code: {
    width: 52,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 13,
    borderBottomLeftRadius: 13,
  },
  codeText: { fontSize: 15, fontWeight: '600', color: colors.muted },
  suggestBox: {
    marginTop: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  suggestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  suggestName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
  suggestPhone: { fontSize: 13, color: colors.muted },
  newHint: { marginTop: 6, fontSize: 12, fontWeight: '600', color: colors.success },
  dueRow: { flexDirection: 'row', gap: 8 },
  dueChip: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueChipOn: { backgroundColor: colors.amberText },
  dueText: { fontSize: 13, fontWeight: '700', color: colors.chipText },
  payBy: { fontSize: 13, fontWeight: '600', color: colors.amberText },
  footer: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: 16,
    gap: 12,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  totalLabel: { fontSize: 16, color: colors.muted },
  totalValue: { fontSize: 28, fontWeight: '700', color: colors.text },
  save: {
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCredit: { backgroundColor: colors.amberText },
  saveText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});
