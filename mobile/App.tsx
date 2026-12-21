import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  TextInput,
  Image,
  Alert,
  AppState,
  Switch,
  Modal,
  StyleSheet as S,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Manrope_500Medium, Manrope_700Bold, useFonts } from "@expo-google-fonts/manrope";
import {
  Settings,
  Smile,
  Frown,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ChartNoAxesColumn,
  Check,
  X,
  CalendarDays,
  CircleHelp,
} from "lucide-react-native";
import Storage from "@react-native-async-storage/async-storage";
import * as Secure from "expo-secure-store";
import * as Picker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import RangeDialog from "./RangeDialog";
import { remind } from "./reminders";
import {
  forecast,
  grid,
  periodRange,
  periods,
  today,
  shift,
  stats,
  pretty,
  pct,
  mark,
  merge,
  importKit,
  type Days,
  type Period,
  type Mood,
} from "../shared/day";
const green = "#44df88",
  red = "#ff7479",
  purple = "#a59cff",
  dim = "#aaa9b4",
  white = "#f6f6fa";
const s = S.create({
  screen: { flex: 1, backgroundColor: "#101012" },
  body: { padding: 16, gap: 14 },
  dashboard: { paddingBottom: 6 },
  settingsBody: { paddingBottom: 42 },
  row: { alignItems: "center", flexDirection: "row", gap: 9 },
  card: {
    backgroundColor: "#1b1b1f",
    borderRadius: 24,
    padding: 17,
    borderWidth: 1,
    borderColor: "#303036",
    gap: 14,
  },
  btn: {
    backgroundColor: "#29292f",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    padding: 12,
  },
  field: { backgroundColor: "#26262b", padding: 14, color: white, borderRadius: 12 },
  grow: { flex: 1 },
  center: { alignItems: "center" },
});
function T({
  children,
  size = 14,
  color = white,
}: {
  children: React.ReactNode;
  size?: number;
  color?: string;
}) {
  return <Text style={{ fontFamily: "Manrope_700Bold", color, fontSize: size }}>{children}</Text>;
}
function Gap() {
  return <View style={s.grow} />;
}
function Arrows({
  onChange,
  back = true,
  forward,
  children,
}: {
  onChange: (n: number) => void;
  back?: boolean;
  forward: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[s.row, { justifyContent: "space-between" }]}>
      <Pressable
        accessibilityLabel="Earlier"
        hitSlop={9}
        disabled={!back}
        onPress={() => onChange(-1)}
      >
        <ChevronLeft color={back ? white : dim} />
      </Pressable>
      {children}
      <Pressable
        accessibilityLabel="Later"
        hitSlop={9}
        disabled={!forward}
        onPress={() => onChange(1)}
      >
        <ChevronRight color={forward ? white : "#505056"} />
      </Pressable>
    </View>
  );
}
function OutlookDialog({ f, close }: { f: ReturnType<typeof forecast>; close: () => void }) {
  const streak = f.last === 1 ? "positive" : "negative";
  return (
    <Modal transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={help.overlay}>
        <Pressable accessible={false} style={S.absoluteFill} onPress={close} />
        <View style={[s.card, help.dialog]} accessibilityViewIsModal>
          <View style={s.row}>
            <Sparkles color={purple} size={23} />
            <View style={s.grow} accessibilityRole="header">
              <T size={21}>How it works</T>
            </View>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              hitSlop={8}
              style={help.close}
              onPress={close}
            >
              <X size={19} color={dim} />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 17 }} bounces={false}>
            {f.estimate !== null && (
              <View style={help.summary}>
                <View style={s.row}>
                  <View style={s.grow}>
                    <T color={dim} size={13}>
                      Positive
                    </T>
                    <T size={23} color={green}>
                      {pct(f.estimate)}
                    </T>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <T color={dim} size={13}>
                      Negative
                    </T>
                    <T size={23} color={red}>
                      {pct(1 - f.estimate)}
                    </T>
                  </View>
                </View>
                <View style={help.bar}>
                  <View
                    style={{ height: 7, backgroundColor: green, width: `${f.estimate * 100}%` }}
                  />
                </View>
              </View>
            )}
            <View style={{ gap: 5 }}>
              <T size={16}>Your past year</T>
              <Text style={help.copy}>
                {f.rate === null
                  ? "Record a day to see your first outlook. MyDay uses the last 365 days and skips unmarked dates."
                  : `You marked ${pct(f.rate)} of your ${f.count} recorded ${f.count === 1 ? "day" : "days"} as positive in the last 365 days.`}
              </Text>
            </View>
            <View style={{ gap: 5 }}>
              <T size={16}>
                {f.run
                  ? `${f.run} ${streak} ${f.run === 1 ? "day" : "days"} in a row`
                  : "Your streak"}
              </T>
              <Text style={help.copy}>
                {f.matches
                  ? `After streaks like this, the next day was positive ${f.wins} out of ${f.matches} times. A missed day resets the streak.`
                  : f.run
                    ? "No earlier streak of this length and type has a recorded next day. The outlook uses your yearly rate alone."
                    : "Consecutive days with the same rating form a streak. An unmarked day breaks it."}
              </Text>
            </View>
            <View style={{ gap: 5 }}>
              <T size={16}>How the two combine</T>
              <Text style={help.copy}>
                Your yearly rate carries the weight of 48 days. Each recorded day after a matching
                streak adds one more, so rare streaks have less effect.
              </Text>
            </View>
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={close}
            style={({ pressed }) => [
              s.btn,
              { backgroundColor: purple, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <T color="#171524" size={16}>
              Got it
            </T>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
const help = S.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000ac",
    padding: 16,
  },
  dialog: { width: "100%", maxWidth: 420, maxHeight: "88%", padding: 20, gap: 18 },
  close: {
    backgroundColor: "#303036",
    borderRadius: 18,
    width: 34,
    height: 34,
    justifyContent: "center",
    alignItems: "center",
  },
  summary: { backgroundColor: "#121215", borderRadius: 16, padding: 15, gap: 12 },
  bar: { height: 7, backgroundColor: red, borderRadius: 7, overflow: "hidden" },
  copy: { fontFamily: "Manrope_500Medium", color: "#bcbcc6", fontSize: 14, lineHeight: 21 },
});
export default function App() {
  const [fonts] = useFonts({ Manrope_500Medium, Manrope_700Bold });
  const [helpOpen, setHelpOpen] = useState(false);
  const [now, setNow] = useState(today),
    [picked, pick] = useState(""),
    [days, show] = useState<Days>({}),
    [status, setStatus] = useState("On device"),
    [period, setPeriod] = useState<Period>("Month"),
    [offset, move] = useState(0);
  const [open, settings] = useState(false),
    [url, setUrl] = useState(process.env.EXPO_PUBLIC_SERVER || ""),
    [code, setCode] = useState(""),
    [notification, setNotification] = useState(""),
    [enabled, enable] = useState(true),
    [ready, setReady] = useState(false);
  const state = useRef<Days>({}),
    connection = useRef({ url: "", code: "" }),
    busy = useRef(false);
  function persist(next: Days) {
    state.current = next;
    show(next);
    Storage.setItem("days", JSON.stringify(next)).catch(() =>
      Alert.alert("Could not save locally", "Check device storage."),
    );
  }
  async function sync() {
    const config = connection.current;
    if (!config.code || busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const sent = state.current;
      const r = await fetch(config.url + "/sync", {
        method: "POST",
        signal: controller.signal,
        headers: { Authorization: "Bearer " + config.code, "Content-Type": "application/json" },
        body: JSON.stringify(sent),
      });
      if (config !== connection.current) return;
      if (!r.ok) {
        setStatus(r.status === 401 ? "Check pairing code" : "Sync failed");
        return;
      }
      const remote = await r.json();
      if (config !== connection.current) return;
      const changed = sent !== state.current;
      if (
        Object.keys(remote).some(
          (d) =>
            remote[d].at !== state.current[d]?.at || remote[d].value !== state.current[d]?.value,
        )
      )
        persist(merge(state.current, remote));
      setStatus(changed ? "Sync pending" : "Synced");
      if (changed) setTimeout(sync, 100);
    } catch {
      setStatus("Offline · saved locally");
    } finally {
      clearTimeout(timer);
      busy.current = false;
    }
  }
  function reminder(on: boolean) {
    enable(on);
    Storage.setItem("reminder", String(on));
    remind(on)
      .then(setNotification)
      .catch(() => setNotification("Could not schedule · retry"));
  }
  useEffect(() => {
    Promise.all([Storage.getItem("days"), Secure.getItemAsync("pair"), Storage.getItem("reminder")])
      .then(([saved, config, on]) => {
        state.current = JSON.parse(saved || "{}");
        show(state.current);
        if (config) {
          connection.current = JSON.parse(config);
          setUrl(connection.current.url);
          setCode(connection.current.code);
          void sync();
        }
        setReady(true);
        reminder(on !== "false");
      })
      .catch(() => Alert.alert("Could not load saved days"));
    const tick = () => {
      setNow(today());
      void sync();
    };
    const timer = setInterval(tick, 20000);
    const sub = AppState.addEventListener("change", (v) => {
      if (v === "active") tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  async function pair() {
    const host = url.trim().replace(/\/$/, "");
    if (
      !/^https:\/\/[a-z0-9.-]+\.ts\.net(:\d+)?$/i.test(host) ||
      !/^([a-f0-9]{20})$/i.test(code.trim())
    )
      return Alert.alert("Enter the Tailscale HTTPS address and 20-character pairing code.");
    const config = { url: host, code: code.trim().toLowerCase() };
    await Secure.setItemAsync("pair", JSON.stringify(config));
    connection.current = config;
    setStatus("Connecting");
    void sync();
  }
  async function load() {
    try {
      const result = await Picker.getDocumentAsync({ copyToCacheDirectory: true });
      if (result.canceled) return;
      const file = new File(result.assets[0].uri);
      const raw = await file.text();
      if (file.uri.startsWith(Paths.cache.uri)) file.delete();

      const parsed = importKit(raw, state.current);
      if (!parsed.size) return Alert.alert("HabitKit", parsed.summary);
      Alert.alert("Import HabitKit?", parsed.summary, [
        { text: "Cancel" },
        {
          text: "Import",
          onPress: () => {
            persist(merge(state.current, parsed.rows));
            void sync();
            settings(false);
          },
        },
      ]);
    } catch {
      Alert.alert("Choose a HabitKit JSON export containing Positive Day or Negative Day.");
    }
  }
  const day = picked || now,
    value = days[day]?.value;
  const columns = grid(day < shift(now, -133) ? day : now, 20);
  const [custom, setCustom] = useState<string[] | null>(null);
  const [editing, edit] = useState(false);
  const [start, end] = custom || periodRange(now, period, offset),
    summary = stats(days, start, end),
    f = forecast(days, now);
  function record(v: Mood) {
    persist(mark(state.current, day, v));
    void sync();
  }
  if (!fonts || !ready) return <View style={s.screen} />;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.screen}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={[s.body, s.dashboard]} overScrollMode="never">
          <View style={s.row}>
            <Image
              source={require("./sunrise.png")}
              style={{ width: 36, height: 29 }}
              accessible={false}
            />
            <T size={28}>MyDay</T>
            <Gap />
            <View style={{ flexShrink: 1 }}>
              <T size={12} color={dim}>
                {status}
              </T>
            </View>
            <Pressable accessibilityLabel="Settings" style={s.btn} onPress={() => settings(true)}>
              <Settings size={20} color={white} />
            </Pressable>
          </View>
          <View style={[s.card, { backgroundColor: "#1c2221" }]}>
            <View style={s.row}>
              <CalendarDays color={purple} size={20} />
              <T size={17}>{day === now ? "Today" : pretty(day, { weekday: "long" })}</T>
              <T color={dim} size={13}>
                {pretty(day)}
              </T>
              <Gap />
              {day !== now && (
                <Pressable hitSlop={10} onPress={() => pick("")}>
                  <T color={purple}>Today</T>
                </Pressable>
              )}
            </View>
            <Arrows
              forward={day < now}
              onChange={(n) => pick(n === 1 && shift(day, 126) >= now ? "" : shift(day, n * 126))}
            >
              <T size={12} color={dim}>
                {pretty(columns[0][0])} – {pretty(columns[19][6])}
              </T>
            </Arrows>
            <View style={{ flexDirection: "row", gap: 3 }}>
              {columns.map((col) => (
                <View key={col[0]} style={{ flex: 1, gap: 3 }}>
                  {col.map((d) => (
                    <Pressable
                      accessibilityLabel={
                        d +
                        " " +
                        (days[d]?.value === 1
                          ? "Positive"
                          : days[d]?.value
                            ? "Negative"
                            : "Unmarked")
                      }
                      key={d}
                      onPress={() => pick(d === now ? "" : d)}
                      disabled={d > now}
                      style={{
                        aspectRatio: 1,
                        borderRadius: 4,
                        opacity: d > now ? 0.25 : 1,
                        borderWidth: d === day ? 1.6 : 0,
                        borderColor: white,
                        backgroundColor:
                          days[d]?.value === 1 ? green : days[d]?.value ? red : "#313735",
                      }}
                    />
                  ))}
                </View>
              ))}
            </View>
            <View style={s.row}>
              {([-1, 1] as const).map((v) => {
                const c = v === 1 ? green : red,
                  Icon = value === v ? Check : v === 1 ? Smile : Frown;
                return (
                  <Pressable
                    key={v}
                    accessibilityRole="button"
                    accessibilityState={{ selected: value === v }}
                    accessibilityHint={value === v ? "Tap again to clear this check-in" : undefined}
                    onPress={() => record(v)}
                    style={[
                      s.btn,
                      s.row,
                      s.grow,
                      {
                        backgroundColor: c + "20",
                        borderColor: value === v ? c : c + "33",
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Icon color={c} size={21} />
                    <T color={c} size={16}>
                      {v === 1 ? "Positive" : "Negative"}
                    </T>
                  </Pressable>
                );
              })}
            </View>
            {!!value && (
              <Pressable style={s.center} hitSlop={5} onPress={() => record(0)}>
                <T color={dim} size={12}>
                  Clear check-in
                </T>
              </Pressable>
            )}
          </View>
          <View style={s.card}>
            <View style={s.row}>
              <Sparkles color={purple} size={21} />
              <T size={17}>{f.target === now ? "Today" : "Tomorrow"}’s outlook</T>
              <Gap />
              <Pressable
                accessibilityLabel="How it works"
                hitSlop={8}
                accessibilityRole="button"
                onPress={() => setHelpOpen(true)}
              >
                <CircleHelp size={20} color={purple} />
              </Pressable>
            </View>
            <View style={s.row}>
              {[green, red].map((color, i) => (
                <View key={color} style={s.grow}>
                  <T color={color} size={27}>
                    {pct(f.estimate === null ? null : i ? 1 - f.estimate : f.estimate)}
                  </T>
                  <T color={dim}>{i ? "Negative" : "Positive"}</T>
                </View>
              ))}
            </View>
            <T color={dim} size={12}>
              {f.run ? f.run + " " + (f.last === 1 ? "positive" : "negative") + " in a row · " : ""}
              {f.count} days logged in the past year
            </T>
          </View>
          <View style={s.card}>
            <View style={s.row}>
              <ChartNoAxesColumn color={purple} size={21} />
              <T size={17}>Day breakdown</T>
              <Gap />
              <Pressable hitSlop={8} onPress={() => edit(true)}>
                <T size={13} color={purple}>
                  Custom
                </T>
              </Pressable>
            </View>
            <View
              style={{
                flexDirection: "row",
                backgroundColor: "#121214",
                padding: 4,
                borderRadius: 12,
              }}
            >
              {periods.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    move(0);
                    setCustom(null);
                    setPeriod(p);
                  }}
                  style={[
                    s.grow,
                    s.center,
                    {
                      paddingVertical: 9,
                      backgroundColor: !custom && p === period ? "#353344" : "transparent",
                      borderRadius: 9,
                    },
                  ]}
                >
                  <T color={!custom && p === period ? "#d4d0ff" : dim} size={13}>
                    {p}
                  </T>
                </Pressable>
              ))}
            </View>
            <Arrows
              back={!custom}
              forward={!custom && offset < 0}
              onChange={(n) => move(offset + n)}
            >
              <T size={13}>
                {pretty(start)} – {pretty(end)}
              </T>
            </Arrows>
            <View
              style={{
                height: 9,
                borderRadius: 6,
                overflow: "hidden",
                backgroundColor: summary.count ? red : "#343439",
              }}
            >
              <View
                style={{
                  height: 9,
                  width: ((summary.rate || 0) * 100 + "%") as `${number}%`,
                  backgroundColor: green,
                }}
              />
            </View>
            <View style={s.row}>
              <View>
                <T color={green} size={21}>
                  {pct(summary.rate)}
                </T>
                <T color={dim}>{summary.pos} positive</T>
              </View>
              <Gap />
              <View style={{ alignItems: "flex-end" }}>
                <T color={red} size={21}>
                  {pct(summary.rate === null ? null : 1 - summary.rate)}
                </T>
                <T color={dim}>{summary.neg} negative</T>
              </View>
            </View>
          </View>
        </ScrollView>
        {editing && (
          <RangeDialog
            start={start}
            end={end > now ? now : end}
            now={now}
            close={() => edit(false)}
            apply={(dates) => {
              setCustom(dates);
              edit(false);
            }}
          />
        )}
        {helpOpen && <OutlookDialog f={f} close={() => setHelpOpen(false)} />}
        <Modal visible={open} onRequestClose={() => settings(false)}>
          <SafeAreaView style={s.screen}>
            <ScrollView
              contentContainerStyle={[s.body, s.settingsBody]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={s.row}>
                <T size={24}>Settings</T>
                <Gap />
                <Pressable style={s.btn} onPress={() => settings(false)}>
                  <X color={white} />
                </Pressable>
              </View>
              <View style={s.card}>
                <View style={s.row}>
                  <T size={17}>Evening reminder</T>
                  <Gap />
                  <Switch value={enabled} onValueChange={reminder} />
                </View>
                <T color={dim}>{notification}</T>
              </View>
              <View style={s.card}>
                <T size={17}>Tailscale sync</T>
                <T color={dim}>
                  Connect to Tailscale and choose Pair phone on your Mac. Pairing merges both
                  histories.
                </T>
                <TextInput
                  style={s.field}
                  value={url}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="https://…ts.net:8460"
                  onChangeText={setUrl}
                />
                <TextInput
                  secureTextEntry
                  style={s.field}
                  value={code}
                  autoCapitalize="none"
                  placeholder="Pairing code"
                  onChangeText={setCode}
                />
                <Pressable style={s.btn} onPress={pair}>
                  <T color={purple}>Save and sync</T>
                </Pressable>
                <T color={dim}>{status}</T>
              </View>
              <View style={s.card}>
                <T size={17}>HabitKit</T>
                <T color={dim}>
                  Choose Export a copy in Backup &amp; Restore. Existing MyDay entries are
                  preserved.
                </T>
                <Pressable style={s.btn} onPress={load}>
                  <T color={purple}>Import HabitKit JSON</T>
                </Pressable>
              </View>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
