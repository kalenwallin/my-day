import * as N from "expo-notifications";
N.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
const id = "evening";
export async function remind(enabled: boolean) {
  if (!enabled) {
    await N.cancelScheduledNotificationAsync(id);
    return "Off";
  }
  await N.setNotificationChannelAsync(id, {
    name: "Daily check-in",
    importance: N.AndroidImportance.HIGH,
  });
  if (!(await N.requestPermissionsAsync()).granted)
    return "Allow notifications in Android settings";
  const list = await N.getAllScheduledNotificationsAsync();
  if (!list.some((item) => item.identifier === id))
    await N.scheduleNotificationAsync({
      identifier: id,
      content: { title: "MyDay", body: "How was your day? Take a moment to check in." },
      trigger: { channelId: id, type: N.SchedulableTriggerInputTypes.DAILY, hour: 19, minute: 0 },
    });
  return "Daily at 7:00 PM";
}
