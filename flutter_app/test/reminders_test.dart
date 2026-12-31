import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:starwish/app_state.dart';
import 'package:starwish/core/util.dart';
import 'package:starwish/data/schema.dart';
import 'package:starwish/data/transfer.dart';
import 'package:starwish/main.dart';
import 'package:starwish/services/gemini.dart';
import 'package:starwish/services/reminders.dart';
import 'package:starwish/services/reminders_windows.dart';

import 'helpers.dart';

class FakeBackend implements ReminderBackend {
  FakeBackend({this.ringsNatively = false});
  @override
  final bool ringsNatively;
  final scheduled = <int, Reminder>{};
  final cancelled = <int>[];
  List<Reminder> alarms = [];
  final ringingNow = StreamController<List<Reminder>>.broadcast();

  @override
  Stream<List<Reminder>> get ringing => ringingNow.stream;
  @override
  Future<void> init() async {}
  @override
  Future<bool> askPermission({required bool alarm}) async => true;
  @override
  Future<void> schedule(Reminder reminder, String ringtone) async =>
      scheduled[reminder.id] = reminder;
  @override
  Future<void> cancel(int id) async {
    scheduled.remove(id);
    cancelled.add(id);
  }

  @override
  Future<void> commit(List<Reminder> alarms) async => this.alarms = alarms;
}

Map<String, dynamic> alarm(String trigger, [String action = 'DISPLAY']) => {
  'trigger': trigger,
  'action': action,
};

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('提醒時間的算法和網頁版相同', () {
    DateTime? at(Map<String, dynamic> todo) => remindersOf([
      Schema.migrate({
        'id': 1,
        'summary': 'x',
        'valarm': [alarm('-PT15M')],
        ...todo,
      }),
    ], DateTime(2000)).firstOrNull?.at;
    expect(at({'dtstart': '2027-01-02T10:00'}), DateTime(2027, 1, 2, 9, 45));
    expect(at({'due': '2027-01-02'}), DateTime(2027, 1, 2, 8, 45));
    expect(
      at({'dtstart': '2027-01-02T10:00', 'allDay': true}),
      DateTime(2027, 1, 2, 8, 45),
    );
    expect(at({'dtstart': '2027-01-02T10:00', 'completed': true}), isNull);
    expect(at({}), isNull);
    expect(parseTrigger('-P1DT2H'), const Duration(hours: -26));
    expect(parseTrigger('19970317T133000Z'), isNull);
  });

  test('編輯、完成、復原、登出時，系統裡的提醒跟著改', () async {
    final backend = FakeBackend(ringsNatively: true);
    final auth = FakeAuth()..become('u1');
    final state = await createApp(auth: auth, reminders: backend);
    addTearDown(state.dispose);
    Future<void> settle() async {
      await pumpEventQueue();
      await state.reminders.settled;
    }

    final start = DateTime.now().add(const Duration(days: 1));
    final id = state.store.add('開會');
    state.store.update(id, {
      'dtstart': localDateTime(start),
      'valarm': [alarm('-PT0M', 'AUDIO'), alarm('-PT30M')],
    });
    await settle();
    expect(backend.scheduled, hasLength(2));
    expect(backend.alarms.single.title, '開會');

    final later = start.add(const Duration(hours: 1));
    state.store.update(id, {'dtstart': localDateTime(later)});
    await settle();
    expect(backend.scheduled, hasLength(2));
    expect(backend.alarms.single.at.hour, later.hour);

    state.store.toggle(id);
    await settle();
    expect(backend.scheduled, isEmpty);
    expect(backend.alarms, isEmpty);
    state.store.undo();
    await settle();
    expect(backend.scheduled, hasLength(2));
    auth.become(null);
    await settle();
    expect(backend.scheduled, isEmpty);
  });

  test('App 自己響鈴：延後、停止、待辦完成後停止', () async {
    final backend = FakeBackend();
    final state = await createApp(reminders: backend);
    addTearDown(state.dispose);
    final id = state.store.add('起床');
    final due = DateTime.now().subtract(const Duration(minutes: 1));
    state.store.update(id, {
      'dtstart': localDateTime(due),
      'valarm': [alarm('-PT0M', 'AUDIO')],
    });
    await pumpEventQueue();
    expect(state.reminders.ringing.single.title, '起床');

    state.reminders.snooze();
    await pumpEventQueue();
    expect(state.reminders.ringing, isEmpty);
    final snoozed = backend.scheduled.values.single.at;
    expect(snoozed.difference(DateTime.now()).inMinutes, closeTo(10, 1));

    state.store.toggle(id);
    await pumpEventQueue();
    expect(backend.scheduled, isEmpty);
    state.store.toggle(id);
    state.store.update(id, {
      'dtstart': localDateTime(due.subtract(const Duration(minutes: 2))),
    });
    await pumpEventQueue();
    expect(state.reminders.ringing, hasLength(1));
    state.reminders.stop();
    state.reminders.sync();
    await pumpEventQueue();
    expect(state.reminders.ringing, isEmpty);
  });

  test('系統正在響的鬧鐘不會被重新安排關掉，待辦完成才關', () async {
    final backend = FakeBackend(ringsNatively: true);
    final state = await createApp(reminders: backend);
    addTearDown(state.dispose);
    final id = state.store.add('吃藥');
    state.store.update(id, {
      'dtstart': localDateTime(DateTime.now()),
      'valarm': [alarm('-PT0M', 'AUDIO')],
    });
    await pumpEventQueue();
    final item = remindersOf(state.store.todos, DateTime(2000)).single;
    backend.ringingNow.add([item]);
    await pumpEventQueue();
    backend.cancelled.clear();
    state.store.add('別的事');
    await pumpEventQueue();
    expect(backend.cancelled, isEmpty);
    expect(state.reminders.ringing, hasLength(1));
    state.store.toggle(id);
    await pumpEventQueue();
    expect(backend.cancelled, contains(item.id));
  });

  test('鬧鐘匯出 iCal 再匯入仍是鬧鐘', () async {
    final store = (await createApp()).store..deleteAll();
    final id = store.add('x');
    store.update(id, {
      'valarm': [alarm('-PT0M', 'AUDIO'), alarm('-PT15M')],
    });
    expect(parseIcal(exportIcal(store.todos)).single['valarm'], [
      alarm('-PT0M', 'AUDIO'),
      alarm('-PT15M'),
    ]);
  });

  test('預設提醒', () {
    final far = DateTime.now().add(const Duration(days: 3));
    final timed = {'dtstart': localDateTime(far)};
    expect(defaultTrigger(timed, 60), '-PT60M');
    expect(defaultTrigger(timed, null), isNull);
    final soon = DateTime.now().add(const Duration(minutes: 30));
    expect(defaultTrigger({'dtstart': localDateTime(soon)}, 60), '-PT0M');
    expect(defaultTrigger({'dtstart': '2020-01-01T09:00'}, 60), isNull);
    final dateOnly = Schema.migrate({
      'id': 1,
      'summary': 'x',
      'due': '2030-05-02',
      'valarm': [
        alarm(defaultTrigger({'due': '2030-05-02'}, 60)!),
      ],
    });
    expect(
      remindersOf([dateOnly], DateTime(2000)).single.at,
      DateTime(2030, 5, 1, 20),
    );
  });

  test('語音新增帶日期時間和預設提醒，也能改時間', () async {
    final state = await createApp();
    addTearDown(state.dispose);
    state.store.deleteAll();
    String run(Map<String, dynamic> action, {int? minutes = 60}) =>
        applyVoiceCommand(
          (transcript: '', actions: [action], answer: ''),
          state.store,
          state.i18n,
          defaultReminder: minutes,
        );
    final reply = run({
      'type': 'add',
      'text': '開會',
      'date': '2030-05-02',
      'time': '15:00',
    });
    expect(reply, '已新增「開會 · 2030-05-02 15:00」。');
    final item = state.store.todos.first;
    expect(item['dtstart'], '2030-05-02T15:00');
    expect(item['valarm'], [alarm('-PT60M')]);

    run({
      'type': 'update',
      'target_id': item.id,
      'date': '2030-05-03',
      'time': '16:00',
    });
    expect(state.store.todos.first['dtstart'], '2030-05-03T16:00');
    expect(state.store.todos.first.summary, '開會');
    expect(state.store.todos.first['valarm'], [alarm('-PT60M')]);

    run({'type': 'add', 'text': '繳費', 'date': '2030-05-02'});
    expect(state.store.todos.first['due'], '2030-05-02');
    expect(state.store.todos.first['valarm'], [alarm('-PT780M')]);
    run({
      'type': 'add',
      'text': '亂填',
      'date': '2030-02-30',
      'time': '25:00',
    }, minutes: null);
    expect(state.store.todos.first['due'], isNull);
    expect(state.store.todos.first['valarm'], isEmpty);
  });

  test('Windows 排程工作的內容', () {
    final xml = alarmTaskXml(r'C:\A & B\starwish.exe', [
      DateTime(2027, 1, 2, 7, 5, 9),
      DateTime(2027, 1, 2, 7, 5, 9),
    ]);
    expect('<TimeTrigger>'.allMatches(xml), hasLength(1));
    expect(xml, contains('2027-01-02T07:05:09'));
    expect(xml, contains(r'C:\A &amp; B\starwish.exe'));
  });

  testWidgets('選時間加提醒，響鈴畫面和設定都不用捲動', (tester) async {
    tester.view.physicalSize = const Size(360, 600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await initializeDateFormatting();
    final backend = FakeBackend();
    final state = await createApp(reminders: backend, lang: 'de');
    addTearDown(state.dispose);
    await tester.pumpWidget(const StarwishApp());
    Future<void> settle() async {
      for (var i = 0; i < 8; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
    }

    /// 最上面的視窗內容要一次看得完
    void noScroll() {
      final view = tester.state<ScrollableState>(
        find
            .descendant(
              of: find.byType(BottomSheet).last,
              matching: find.byType(Scrollable),
            )
            .first,
      );
      expect(view.position.maxScrollExtent, 0);
    }

    await settle();
    final todo = state.store.todos.first;
    await tester.tap(find.text(todo.summary));
    await settle();
    await tester.tap(find.text(t('設定提醒')));
    await settle();
    noScroll();
    await tester.tap(find.text(t('加入')));
    await settle();
    final saved = state.store.find(todo.id)!;
    expect(saved['valarm'], [alarm('-PT0M', 'AUDIO')]);
    expect(backend.scheduled.values.single.at.minute, 0);

    await tester.tap(find.byTooltip(t('設定')));
    await settle();
    await tester.ensureVisible(find.text(t('提醒與鬧鐘')));
    await tester.pump();
    await tester.tap(find.text(t('提醒與鬧鐘')));
    await settle();
    noScroll();

    state.store.update(todo.id, {
      'dtstart': localDateTime(DateTime.now()),
      'summary': '很長的標題' * 12,
    });
    await settle();
    expect(find.text(t('停止')), findsOneWidget);
    await tester.tap(find.text(t('停止')));
    await settle();
    expect(find.text(t('停止')), findsNothing);
  });
}
