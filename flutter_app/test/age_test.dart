import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:starwish/app_state.dart';
import 'package:starwish/main.dart';
import 'package:starwish/services/age_gate.dart';
import 'package:starwish/ui/age_page.dart';
import 'package:starwish/ui/home.dart';

import 'helpers.dart';

Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 8; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<FakeAgeRecords> start(
  WidgetTester tester, {
  Map<String, Object> saved = const {},
  String lang = 'zh-TW',
}) async {
  tester.view.physicalSize = const Size(360, 640);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await initializeDateFormatting();
  final records = FakeAgeRecords();
  final state = await createApp(ageRecords: records, saved: saved, lang: lang);
  await tester.pumpWidget(const StarwishApp());
  await settle(tester);
  addTearDown(state.dispose);
  return records;
}

void main() {
  test('滿 18 歲以生日當天起算', () {
    final now = DateTime(2026, 6, 15, 12);
    expect(isAdult(DateTime(2008, 6, 15), now), isTrue);
    expect(isAdult(DateTime(2008, 6, 16), now), isFalse);
  });

  testWidgets('沒確認過的帳號先看到年齡確認，填成年生日後進入', (tester) async {
    final records = await start(tester);
    expect(find.byType(AgeGatePage), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);

    await tester.tap(find.text('確認年齡'));
    await settle(tester);
    expect(find.text('請選擇完整且正確的日期。'), findsOneWidget);

    app.age.submit(DateTime(1990, 1, 1));
    await settle(tester);
    expect(find.byType(HomePage), findsOneWidget);
    expect(records.confirmed, {'u1'});
  });

  testWidgets('未滿 18 歲擋下，登出再登入仍擋', (tester) async {
    final records = await start(tester);
    app.age.submit(DateTime.now());
    await settle(tester);
    expect(find.text('很抱歉，本服務僅限 18 歲以上使用。'), findsOneWidget);
    expect(records.confirmed, isEmpty);

    await tester.tap(find.text('登出'));
    await settle(tester);
    (app.auth as FakeAuth).become('u2');
    await settle(tester);
    expect(app.age.status, AgeStatus.blocked);
  });

  testWidgets('雲端已有紀錄就不再問', (tester) async {
    final records = await start(tester);
    records.confirmed.add('u3');
    (app.auth as FakeAuth).become('u3');
    await settle(tester);
    expect(find.byType(HomePage), findsOneWidget);
  });

  for (final lang in ['de', 'ru', 'vi']) {
    testWidgets('小螢幕不超出版面：$lang', (tester) async {
      await start(tester, lang: lang);
      expect(find.byType(AgeGatePage), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
