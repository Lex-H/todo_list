import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/timezone.dart' as tz;

import '../core/i18n.dart';
import '../core/util.dart';
import 'reminders.dart';

/// Windows：通知交給系統的排程，程式沒開也會準時跳出。
/// 鬧鐘的通知會一直響系統鈴聲，同時由「工作排程器」準時打開星願清單，接手播放音樂。
class WindowsReminders implements ReminderBackend {
  WindowsReminders(this._i18n);

  static const taskName = r'Starwish Alarm';

  /// 工作排程器一項工作最多 48 個觸發時間；較晚的下次打開程式時再排
  static const _maxTriggers = 48;

  final I18n _i18n;
  final _notifications = FlutterLocalNotificationsPlugin();

  @override
  bool get ringsNatively => false;

  @override
  Stream<List<Reminder>> get ringing => const Stream.empty();

  @override
  Future<void> init() async {
    final ready = await _notifications.initialize(
      settings: const InitializationSettings(
        windows: WindowsInitializationSettings(
          appName: '星願清單',
          appUserModelId: 'LexH.Starwish',
          guid: '3b1f0c52-7d0e-4c43-9c39-2f6f3f7ad1c4',
          groupName: 'reminders',
        ),
      ),
    );
    if (ready != true) throw StateError('Windows 通知無法使用');
  }

  @override
  Future<bool> askPermission({required bool alarm}) async => true;

  @override
  Future<void> schedule(Reminder reminder, String ringtone) =>
      _notifications.zonedSchedule(
        id: reminder.id,
        title: reminder.title,
        body: _i18n.t(reminder.isAlarm ? '鬧鐘' : '待辦提醒'),
        scheduledDate: tz.TZDateTime.from(reminder.at, tz.UTC),
        notificationDetails: NotificationDetails(
          windows: reminder.isAlarm
              ? WindowsNotificationDetails(
                  scenario: WindowsNotificationScenario.alarm,
                  duration: WindowsNotificationDuration.long,
                  audio: WindowsNotificationAudio.preset(
                    sound: WindowsNotificationSound.alarm1,
                    shouldLoop: true,
                  ),
                  actions: [
                    WindowsAction(content: _i18n.t('開啟'), arguments: 'open'),
                  ],
                )
              : const WindowsNotificationDetails(
                  duration: WindowsNotificationDuration.long,
                ),
        ),
        androidScheduleMode: AndroidScheduleMode.exact,
      );

  @override
  Future<void> cancel(int id) => _notifications.cancel(id: id);

  @override
  Future<void> commit(List<Reminder> alarms) async {
    if (alarms.isEmpty) {
      await _schtasks(['/delete', '/f', '/tn', taskName], mayFail: true);
      return;
    }
    final file = File('${Directory.systemTemp.path}\\starwish-alarm.xml');
    await file.writeAsBytes(
      _utf16(
        alarmTaskXml(
          Platform.resolvedExecutable,
          alarms.take(_maxTriggers).map((item) => item.at),
        ),
      ),
    );
    await _schtasks(['/create', '/f', '/tn', taskName, '/xml', file.path]);
    await file.delete();
  }

  Future<void> _schtasks(List<String> args, {bool mayFail = false}) async {
    final result = await Process.run('schtasks.exe', args);
    if (result.exitCode != 0 && !mayFail) {
      debugPrint('[reminders] 工作排程器：${result.stderr}');
    }
  }

  static List<int> _utf16(String text) => [
    0xff,
    0xfe,
    ...Uint16List.fromList(text.codeUnits).buffer.asUint8List(),
  ];
}

/// 時間到就打開 [exe] 的排程工作；電腦睡眠時會喚醒，關機錯過的不補開
@visibleForTesting
String alarmTaskXml(String exe, Iterable<DateTime> times) =>
    '''
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers>
${[
      for (final time in {for (final t in times) '${localDateTime(t)}:${'${t.second}'.padLeft(2, '0')}'}) '    <TimeTrigger><StartBoundary>$time</StartBoundary></TimeTrigger>',
    ].join('\n')}
  </Triggers>
  <Settings>
    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>false</StartWhenAvailable>
    <WakeToRun>true</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>5</Priority>
  </Settings>
  <Actions>
    <Exec>
      <Command>${const HtmlEscape(HtmlEscapeMode.element).convert(exe)}</Command>
      <Arguments>--alarm</Arguments>
    </Exec>
  </Actions>
</Task>
''';
