import 'package:flutter/gestures.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:starwish/app_state.dart';
import 'package:starwish/core/i18n.dart';
import 'package:starwish/main.dart';
import 'package:starwish/ui/auth_page.dart';
import 'package:starwish/ui/home.dart';
import 'package:starwish/ui/onboarding.dart';

import 'helpers.dart';

/// 頭像會一直發光，pumpAndSettle 不會結束，改用固定時間
Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 8; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> tapText(WidgetTester tester, String text) async {
  await tester.ensureVisible(find.text(text).last);
  await tester.pump();
  await tester.tap(find.text(text).last);
  await settle(tester);
}

Future<void> start(
  WidgetTester tester, {
  String lang = 'zh-TW',
  FakeAuth? auth,
  Map<String, Object> saved = const {},
  Size size = const Size(360, 640),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await initializeDateFormatting();
  final state = await createApp(lang: lang, auth: auth, saved: saved);
  await tester.pumpWidget(const StarwishApp());
  await settle(tester);
  addTearDown(state.dispose);
}

Finder handle(String title) => find.byWidgetPredicate(
  (w) => w is Semantics && (w.properties.label ?? '').contains('長按拖曳「$title」'),
);

void main() {
  testWidgets('新增、連續輸入、勾選、刪除、復原', (tester) async {
    await start(tester);
    app.store.deleteAll();
    await settle(tester);
    expect(find.text('Inbox 目前是空的，把想法放進來吧。'), findsOneWidget);

    await tester.tap(find.byTooltip('新增空白任務'));
    await settle(tester);
    await tester.enterText(find.byType(TextField), '買菜');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await settle(tester);
    // 換到下一筆時鍵盤要保持開著
    final field = tester.widget<TextField>(find.byType(TextField));
    expect(field.focusNode!.hasFocus, isTrue);
    expect(tester.testTextInput.isVisible, isTrue);
    await tester.enterText(find.byType(TextField), '運動 #健康');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await settle(tester);
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await settle(tester);
    expect(find.byType(TextField), findsNothing);
    final exercise = app.store.todos[1];
    expect(exercise['summary'], '運動');
    expect(exercise['categories'], ['健康']);

    await tester.tap(find.byTooltip('刪除「買菜」'));
    await settle(tester);
    expect(find.text('買菜'), findsNothing);
    await tester.tap(find.byTooltip('復原'));
    await settle(tester);
    expect(find.text('買菜'), findsOneWidget);
  });

  testWidgets('長按拖曳可以排序、縮排和取消縮排', (tester) async {
    await start(tester);
    app.store.deleteAll();
    for (final title in ['丙', '乙', '甲']) {
      app.store.add(title);
    }
    await settle(tester);

    Future<void> drag(String title, Offset by) async {
      final gesture = await tester.startGesture(
        tester.getCenter(handle(title)),
      );
      await tester.pump(const Duration(milliseconds: 500));
      for (var i = 1; i <= 5; i++) {
        await gesture.moveBy(by / 5);
        await tester.pump(const Duration(milliseconds: 20));
      }
      await gesture.up();
      await settle(tester);
    }

    List<Object?> titles() => [
      for (final item in app.store.visible) item['summary'],
    ];
    await drag('甲', const Offset(0, 150));
    expect(titles(), ['乙', '丙', '甲']);
    await drag('丙', const Offset(60, 0));
    expect(app.store.visible[1]['parentId'], app.store.visible[0]['id']);
    // 上層帶著子項目一起移動
    await drag('乙', const Offset(0, 150));
    expect(titles(), ['甲', '乙', '丙']);
    await drag('丙', const Offset(-60, 0));
    expect(app.store.visible[2]['parentId'], isNull);
  });

  testWidgets('大視窗：側欄、新增列、滑鼠拖曳、快速鍵', (tester) async {
    await start(tester, size: const Size(1100, 700));
    app.store.deleteAll();
    await settle(tester);
    for (final title in ['乙', '甲 #工作']) {
      await tester.enterText(find.byType(TextField), title);
      await tester.testTextInput.receiveAction(TextInputAction.done);
      await settle(tester);
    }
    expect(app.store.todos.first['categories'], ['工作']);

    final mouse = await tester.startGesture(
      tester.getCenter(handle('甲')),
      kind: PointerDeviceKind.mouse,
    );
    for (var i = 0; i < 5; i++) {
      await mouse.moveBy(const Offset(0, 20));
      await tester.pump(const Duration(milliseconds: 20));
    }
    await mouse.up();
    await settle(tester);
    expect(app.store.visible.first['summary'], '乙');

    Future<void> ctrl(LogicalKeyboardKey key) async {
      await tester.sendKeyDownEvent(LogicalKeyboardKey.controlLeft);
      await tester.sendKeyEvent(key);
      await tester.sendKeyUpEvent(LogicalKeyboardKey.controlLeft);
      await settle(tester);
    }

    await ctrl(LogicalKeyboardKey.keyZ);
    expect(app.store.visible.first['summary'], '甲');
    await ctrl(LogicalKeyboardKey.keyY);
    expect(app.store.visible.first['summary'], '乙');
    await ctrl(LogicalKeyboardKey.digit2);
    expect(find.text('今天沒有任何待辦事項。'), findsOneWidget);
    await tapText(tester, '設定');
    expect(find.text('背景音樂'), findsOneWidget);
  });

  testWidgets('切換視圖和標籤', (tester) async {
    await start(tester);
    await tester.tap(find.byTooltip('切換視圖'));
    await settle(tester);
    await tapText(tester, '今天');
    expect(find.text('今天沒有任何待辦事項。'), findsOneWidget);
    await tester.tap(find.byTooltip('切換視圖'));
    await settle(tester);
    await tapText(tester, '標籤');
    await tapText(tester, '工作');
    expect(find.textContaining('「工作」目前沒有'), findsOneWidget);
  });

  testWidgets('完整編輯會存檔', (tester) async {
    await start(tester);
    await tapText(tester, '歡迎使用星願清單');
    await tapText(tester, '完整編輯 ···');
    await tester.enterText(
      find.widgetWithText(TextField, '歡迎使用星願清單').last,
      '新標題',
    );
    await tapText(tester, '儲存');
    expect(app.store.todos.first['summary'], '新標題');
  });

  testWidgets('沒登入時只看到登入頁，登入後進入清單，登出後關掉視窗', (tester) async {
    final auth = FakeAuth()..failWith = '電子郵件或密碼錯誤';
    await start(tester, auth: auth);
    expect(find.byType(AuthPage), findsOneWidget);
    expect(find.byType(HomePage), findsNothing);
    await tester.enterText(find.byType(TextField).at(0), 'a@example.com');
    await tester.enterText(find.byType(TextField).at(1), 'secret1');
    await tapText(tester, '登入');
    expect(find.text('電子郵件或密碼錯誤'), findsOneWidget);
    auth.failWith = null;
    await tapText(tester, '登入');
    expect(find.byType(HomePage), findsOneWidget);
    await tester.tap(find.byTooltip('設定'));
    await settle(tester);
    expect(find.text('背景音樂'), findsOneWidget);
    auth.become(null);
    await settle(tester);
    expect(find.text('背景音樂'), findsNothing);
    expect(find.byType(AuthPage), findsOneWidget);
  });

  testWidgets('第一次使用的引導', (tester) async {
    await start(
      tester,
      saved: {'sw_lang_chosen': false, '_sw_onboarded': false},
    );
    expect(find.byType(OnboardingPage), findsOneWidget);
    for (final text in ['OK', '下一步', '開始使用']) {
      await tester.ensureVisible(find.textContaining(text));
      await tester.pump();
      await tester.tap(find.textContaining(text));
      await settle(tester);
    }
    expect(find.byType(HomePage), findsOneWidget);
  });

  // 小螢幕上每種語言的每個視窗都不能超出畫面（超出時測試會自動失敗）
  for (final lang in I18n.langs.keys) {
    testWidgets('小螢幕版面：$lang', (tester) async {
      await start(tester, lang: lang);
      Future<void> check(Future<void> Function() open) async {
        await open();
        await settle(tester);
        for (var i = 0; i < 4; i++) {
          await tester.drag(
            find.byType(Scrollable).last,
            const Offset(0, -500),
            warnIfMissed: false,
          );
          await tester.pump(const Duration(milliseconds: 100));
        }
        await tester.binding.handlePopRoute();
        await settle(tester);
      }

      await check(() => tester.tap(find.byTooltip(t('設定'))));
      await check(() => tester.tap(find.byTooltip(t('升級 Pro'))));
      await check(() => tester.tap(find.byTooltip(t('開始語音對話'))));
      final title = '${app.store.todos.first['summary']}';
      for (final button in ['完整編輯 ···', '查看詳情']) {
        await tapText(tester, title);
        await check(() => tester.tap(find.text(t(button))));
      }
      await tester.tap(find.byTooltip(t('切換視圖')));
      await settle(tester);
    });
  }
}
