import 'dart:convert';

import 'package:alarm/alarm.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/timezone.dart' as tz;

import '../core/i18n.dart';
import 'reminders.dart';

/// Android：時間到由系統直接執行，App 沒開、手機待機或重新開機後都有效。
/// 通知用 AlarmManager 的精準排程；鬧鐘另外用前景服務播放音樂，直到按停止。
class AndroidReminders implements ReminderBackend {
  AndroidReminders(this._i18n);

  final I18n _i18n;
  final _notifications = FlutterLocalNotificationsPlugin();

  AndroidFlutterLocalNotificationsPlugin get _android => _notifications
      .resolvePlatformSpecificImplementation<
        AndroidFlutterLocalNotificationsPlugin
      >()!;

  @override
  bool get ringsNatively => true;

  @override
  Stream<List<Reminder>> get ringing => Alarm.ringing.map(
    (set) => [
      for (final alarm in set.alarms)
        if (alarm.payload case final payload?)
          Reminder.fromJson(jsonDecode(payload) as Map),
    ],
  );

  @override
  Future<void> init() async {
    await Alarm.init();
    await _notifications.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('ic_notification'),
      ),
    );
  }

  @override
  Future<bool> askPermission({required bool alarm}) async {
    final allowed = await _android.requestNotificationsPermission() ?? true;
    if (alarm && allowed) {
      await _android.requestFullScreenIntentPermission();
    }
    return allowed;
  }

  @override
  Future<void> schedule(Reminder reminder, String ringtone) async {
    await cancel(reminder.id); // 可能從通知改成鬧鐘，或反過來
    if (!reminder.isAlarm) {
      await _notifications.zonedSchedule(
        id: reminder.id,
        title: reminder.title,
        body: _i18n.t('待辦提醒'),
        scheduledDate: tz.TZDateTime.from(reminder.at, tz.UTC),
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            'reminders',
            _i18n.t('待辦提醒'),
            importance: Importance.max,
            priority: Priority.max,
            category: AndroidNotificationCategory.reminder,
          ),
        ),
        // 和系統鬧鐘同一種排程，省電模式也不會延後
        androidScheduleMode: AndroidScheduleMode.alarmClock,
      );
      return;
    }
    await Alarm.set(
      alarmSettings: AlarmSettings(
        id: reminder.id,
        dateTime: reminder.at,
        assetAudioPath: 'assets/audio/$ringtone.ogg',
        // 不改音量，用手機的「鬧鐘音量」，前三秒漸強
        volumeSettings: VolumeSettings.fade(
          fadeDuration: const Duration(seconds: 3),
        ),
        notificationSettings: NotificationSettings(
          title: reminder.title,
          body: _i18n.t('鬧鐘'),
          stopButton: _i18n.t('停止'),
          icon: 'ic_notification',
        ),
        warningNotificationOnKill: false,
        androidStopAlarmOnTermination: false,
        allowAlarmOverlap: true,
        allowSameSecondScheduling: true,
        payload: jsonEncode(reminder.toJson()),
      ),
    );
  }

  @override
  Future<void> cancel(int id) async {
    await Alarm.stop(id);
    try {
      await _notifications.cancel(id: id);
    } on PlatformException {
      // 沒有這個通知
    }
  }

  @override
  Future<void> commit(List<Reminder> alarms) async {}
}
