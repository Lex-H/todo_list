import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app_state.dart';
import 'core/i18n.dart';
import 'data/cloud_sync.dart';
import 'firebase_options.dart';
import 'services/age_gate.dart';
import 'services/auth.dart';
import 'services/google_desktop.dart';
import 'services/reminders_android.dart';
import 'services/reminders_windows.dart';
import 'ui/age_page.dart';
import 'ui/alarm_page.dart';
import 'ui/auth_page.dart';
import 'ui/home.dart';
import 'ui/onboarding.dart';
import 'ui/theme.dart';
import 'ui/toast_host.dart';

/// 開發用：flutter run --dart-define=FIREBASE_EMULATOR=localhost 會改連本機模擬器，不碰正式資料
const _emulator = String.fromEnvironment('FIREBASE_EMULATOR');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting();
  final prefs = await SharedPreferences.getInstance();
  final i18n = await I18n.load(prefs);
  await Firebase.initializeApp(options: firebaseOptions);
  if (_emulator.isNotEmpty) {
    await FirebaseAuth.instance.useAuthEmulator(_emulator, 9099);
    FirebaseFirestore.instance.useFirestoreEmulator(_emulator, 8080);
  }
  final windows = !kIsWeb && defaultTargetPlatform == TargetPlatform.windows;
  final desktop = windows ? DesktopGoogle() : null;
  if (!kIsWeb && !windows) {
    await GoogleSignIn.instance.initialize(
      serverClientId: googleServerClientId,
    );
  }
  app = AppState(
    prefs: prefs,
    i18n: i18n,
    auth: FirebaseAuthService(FirebaseAuth.instance, desktop: desktop),
    calendarAccess: desktop,
    ageRecords: FirestoreAgeRecords(FirebaseFirestore.instance),
    reminderBackend: kIsWeb
        ? null
        : windows
        ? WindowsReminders(i18n)
        : AndroidReminders(i18n),
    sync: (store) => CloudSync(FirebaseFirestore.instance, store),
  );
  runApp(const StarwishApp());
}

class StarwishApp extends StatefulWidget {
  const StarwishApp({super.key});

  @override
  State<StarwishApp> createState() => _StarwishAppState();
}

class _StarwishAppState extends State<StarwishApp> {
  final _navigator = GlobalKey<NavigatorState>();
  String? _uid = app.auth.profile?.uid;

  @override
  void initState() {
    super.initState();
    app.auth.addListener(_onAuthChanged);
  }

  @override
  void dispose() {
    app.auth.removeListener(_onAuthChanged);
    super.dispose();
  }

  /// 登出或換帳號時，關掉還開著的視窗，不留下前一個人的內容
  void _onAuthChanged() {
    final uid = app.auth.profile?.uid;
    if (uid != _uid) {
      _navigator.currentState?.popUntil((route) => route.isFirst);
    }
    _uid = uid;
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([
      app.settings,
      app.language,
      app.auth,
      app.age,
    ]),
    builder: (context, _) {
      final palette = Palette.of(app.settings.theme);
      final dark = palette.brightness == Brightness.dark;
      return AnnotatedRegion(
        value: SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: dark ? Brightness.light : Brightness.dark,
          systemNavigationBarColor: palette.nav,
          systemNavigationBarIconBrightness: dark
              ? Brightness.light
              : Brightness.dark,
        ),
        child: MaterialApp(
          navigatorKey: _navigator,
          title: t('星願清單'),
          debugShowCheckedModeBanner: false,
          theme: buildTheme(palette, app.i18n.lang),
          locale: app.i18n.locale,
          // 目前語言放最前面，繁體中文才不會被當成簡體
          supportedLocales: [
            app.i18n.locale,
            ...kMaterialSupportedLanguages.map(Locale.new),
          ],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          builder: (context, child) =>
              AlarmHost(child: ToastHost(child: child!)),
          home: _home(),
        ),
      );
    },
  );

  Widget _home() {
    if (!app.i18n.isChosen || !app.settings.onboarded) {
      return const OnboardingPage();
    }
    if (app.auth.checking) return const _Splash();
    if (app.auth.profile == null) return const AuthPage();
    return switch (app.age.status) {
      AgeStatus.checking => const _Splash(),
      AgeStatus.ok => const HomePage(),
      AgeStatus.needed => const AgeGatePage(blocked: false),
      AgeStatus.blocked => const AgeGatePage(blocked: true),
    };
  }
}

class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Icon(Icons.auto_awesome, size: 56, color: context.pal.accent),
    ),
  );
}
