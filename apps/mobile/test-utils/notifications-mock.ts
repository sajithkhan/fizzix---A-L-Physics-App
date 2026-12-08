/**
 * ST-46 · a stand-in for expo-notifications (no native module in Jest). Tests read what was
 * scheduled and choose whether the student allowed notifications.
 */
export const notifications = {
  granted: true,
  /** What a permission request answers. */
  grantOnRequest: true,
  requests: 0,
  scheduled: new Map<
    string,
    { content: { title: string; body: string }; trigger: { date: Date } }
  >(),
};

export function resetNotifications() {
  notifications.granted = true;
  notifications.grantOnRequest = true;
  notifications.requests = 0;
  notifications.scheduled.clear();
}

export const AndroidImportance = { DEFAULT: 3 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };

export const getPermissionsAsync = jest.fn(async () => ({ granted: notifications.granted }));
export const requestPermissionsAsync = jest.fn(async () => {
  notifications.requests += 1;
  notifications.granted = notifications.grantOnRequest;
  return { granted: notifications.granted };
});
export const setNotificationChannelAsync = jest.fn(async () => null);
export const scheduleNotificationAsync = jest.fn(
  async (req: {
    identifier: string;
    content: { title: string; body: string };
    trigger: { date: Date };
  }) => {
    notifications.scheduled.set(req.identifier, { content: req.content, trigger: req.trigger });
    return req.identifier;
  },
);
export const cancelScheduledNotificationAsync = jest.fn(async (id: string) => {
  notifications.scheduled.delete(id);
});
