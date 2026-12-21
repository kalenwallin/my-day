import React, { useState, useRef } from "react";
import {
  Modal,
  Pressable,
  View,
  Text,
  ScrollView,
  TextInput,
  Keyboard,
  StyleSheet,
} from "react-native";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
} from "lucide-react-native";
import {
  formatDateInput,
  monthCells,
  rangeError,
  validDate,
  periodRange,
  pretty,
} from "../shared/day";

const purple = "#a59cff",
  white = "#f6f6fa",
  dim = "#aaa9b4",
  dark = "#171524";
type Props = {
  start: string;
  end: string;
  now: string;
  close: () => void;
  apply: (dates: string[]) => void;
};
export default function RangeDialog({ start, end, now, close, apply }: Props) {
  const [dates, setDates] = useState([start, end]);
  const [active, setActive] = useState(0);
  const [month, setMonth] = useState(start.slice(0, 7) + "-01");
  const [typing, setTyping] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const endInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const error = rangeError(dates[0], dates[1], now);
  const monthOf = (day: string) => day.slice(0, 7) + "-01";
  function focusDate(index: number, keyboard: boolean) {
    if (!keyboard) Keyboard.dismiss();
    setTyping(keyboard);
    setActive(index);
    const day = dates[index];
    if (validDate(day) && day <= now) setMonth(monthOf(day));
  }
  function change(index: number, text: string) {
    const day = formatDateInput(text);
    setDates((old) => old.map((d, i) => (i === index ? day : d)));
    if (validDate(day) && day <= now) setMonth(monthOf(day));
  }
  function select(day: string) {
    if (active === 0) {
      setDates([day, validDate(dates[1]) && dates[1] >= day && dates[1] <= now ? dates[1] : day]);
      setActive(1);
    } else if (validDate(dates[0]) && day < dates[0]) {
      setDates([day, day]);
    } else setDates([dates[0], day]);
    setAttempted(false);
  }
  function submit() {
    if (error) {
      setAttempted(true);
      return;
    }
    Keyboard.dismiss();
    apply(dates);
  }
  function arrow(n: number, Icon: typeof ChevronLeft, label: string) {
    const dest = periodRange(month, "Month", n)[0];
    const disabled = dest > now || dest < "1000-01-01";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onPress={() => setMonth(dest)}
        style={s.icon}
      >
        <Icon size={20} color={disabled ? "#52515b" : white} />
      </Pressable>
    );
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={[s.overlay, typing && { justifyContent: "flex-start" }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <View accessibilityViewIsModal style={s.card}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.content}
            bounces={false}
          >
            <View style={s.row}>
              <CalendarDays color={purple} size={23} />
              <Text style={[s.text, s.title]}>Custom range</Text>
              <Pressable
                style={[s.icon, s.close]}
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={close}
              >
                <X size={19} color={dim} />
              </Pressable>
            </View>
            <View style={s.row}>
              {["Start", "End"].map((name, i) => (
                <View key={name} style={[s.box, i === active && s.selected]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={name + " calendar"}
                    onPress={() => focusDate(i, false)}
                    style={s.label}
                  >
                    <Text style={[s.text, { color: i === active ? purple : dim, fontSize: 13 }]}>
                      {name}
                    </Text>
                    <CalendarDays color={i === active ? purple : dim} size={17} />
                  </Pressable>
                  <TextInput
                    ref={i === 1 ? endInput : undefined}
                    accessibilityLabel={name + " date"}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={dim}
                    style={[s.text, s.input]}
                    value={dates[i]}
                    selectionColor={purple}
                    keyboardType="number-pad"
                    selectTextOnFocus
                    onFocus={() => focusDate(i, true)}
                    onBlur={() => setTyping(false)}
                    onChangeText={(v) => change(i, v)}
                    returnKeyType={i === 0 ? "next" : "done"}
                    onSubmitEditing={() => (i === 0 ? endInput.current?.focus() : submit())}
                  />
                </View>
              ))}
            </View>
            {typing ? (
              <Text style={s.note}>Type YYYYMMDD or tap a calendar icon to pick a date.</Text>
            ) : (
              <>
                <View style={s.month}>
                  {arrow(-12, ChevronsLeft, "Previous year")}
                  {arrow(-1, ChevronLeft, "Previous month")}
                  <Text style={[s.text, { flex: 1, textAlign: "center" }]}>
                    {pretty(month, { month: "long", year: "numeric" })}
                  </Text>
                  {arrow(1, ChevronRight, "Next month")}
                  {arrow(12, ChevronsRight, "Next year")}
                </View>
                <View style={{ gap: 4 }}>
                  <View style={s.week}>
                    {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                      <Text key={d} style={[s.text, s.dow]}>
                        {d}
                      </Text>
                    ))}
                  </View>
                  {monthCells(month).map((week, i) => (
                    <View key={i} style={s.week}>
                      {week.map((day, j) => {
                        if (!day) return <View key={j} style={s.cell} />;
                        const disabled = day > now;
                        const edge = dates.includes(day);
                        const inside = !error && day > dates[0] && day < dates[1];
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={pretty(day)}
                            accessibilityState={{ selected: edge, disabled }}
                            key={j}
                            disabled={disabled}
                            onPress={() => select(day)}
                            style={({ pressed }) => [
                              s.cell,
                              inside && s.inside,
                              day === now && s.today,
                              edge && !disabled && s.edge,
                              pressed && { opacity: 0.6 },
                            ]}
                          >
                            <Text
                              style={[
                                s.text,
                                {
                                  color: disabled
                                    ? "#585861"
                                    : edge
                                      ? dark
                                      : inside
                                        ? "#dcd8ff"
                                        : white,
                                },
                              ]}
                            >
                              {Number(day.slice(-2))}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
                <View style={s.row}>
                  <Text style={[s.note, { flex: 1 }]}>
                    Choose {active === 0 ? "a start" : "an end"} date
                  </Text>
                  <Pressable
                    hitSlop={6}
                    onPress={() => {
                      setMonth(monthOf(now));
                      select(now);
                    }}
                  >
                    <Text style={[s.text, { color: purple }]}>Today</Text>
                  </Pressable>
                </View>
              </>
            )}
            {!!error && (attempted || !typing || dates.every((d) => d.length === 10)) && (
              <Text accessibilityLiveRegion="polite" style={[s.note, { color: "#ff7479" }]}>
                {error}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [s.apply, pressed && { opacity: 0.8 }]}
              onPress={submit}
            >
              <Text style={[s.text, { color: dark, fontSize: 16 }]}>Apply range</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 24,
    backgroundColor: "#000000ad",
  },
  card: {
    width: "100%",
    maxWidth: 430,
    maxHeight: "100%",
    backgroundColor: "#1b1b1f",
    borderRadius: 24,
    borderColor: "#303036",
    borderWidth: 1,
    overflow: "hidden",
  },
  content: { padding: 16, gap: 14 },
  text: { fontFamily: "Manrope_700Bold", color: white, fontSize: 14 },
  title: { flex: 1, fontSize: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  close: { backgroundColor: "#303036", borderRadius: 20 },
  icon: { width: 34, height: 36, alignItems: "center", justifyContent: "center" },
  box: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#38383f",
    backgroundColor: "#25252a",
  },
  selected: { borderColor: purple, backgroundColor: "#2d2a40" },
  label: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 4,
  },
  input: { paddingHorizontal: 10, paddingTop: 0, paddingBottom: 9, fontVariant: ["tabular-nums"] },
  note: { fontFamily: "Manrope_500Medium", color: dim, fontSize: 13 },
  month: { flexDirection: "row", alignItems: "center" },
  week: { flexDirection: "row", gap: 3 },
  dow: { flex: 1, textAlign: "center", color: dim, fontSize: 12, paddingBottom: 5 },
  cell: { flex: 1, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 11 },
  edge: { backgroundColor: purple },
  inside: { backgroundColor: "#353344" },
  today: { borderWidth: 1, borderColor: purple },
  apply: { alignItems: "center", backgroundColor: purple, borderRadius: 14, padding: 13 },
});
