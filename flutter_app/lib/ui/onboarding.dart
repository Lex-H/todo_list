import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../services/sound.dart';
import 'pickers.dart';
import 'theme.dart';
import 'widgets.dart';

/// 第一次使用：選語言 → 選角色 → 選外觀
class OnboardingPage extends StatefulWidget {
  const OnboardingPage({super.key});

  @override
  State<OnboardingPage> createState() => _OnboardingPageState();
}

class _OnboardingPageState extends State<OnboardingPage> {
  late int _step = app.i18n.isChosen ? 1 : 0;

  void _next() {
    app.sound.play(Sfx.nav);
    if (_step == 0) app.i18n.markChosen();
    if (_step == 2) {
      app.settings.onboarded = true;
    } else {
      setState(() => _step++);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final (title, hint, picker, button) = switch (_step) {
      0 => (
        'Choose your language · 選擇語言',
        '',
        const LanguageGrid(),
        'OK · ${t('確定')}',
      ),
      1 => (
        t('切換 AI 角色'),
        t('這是陪伴你完成願望的 AI 夥伴，之後可在設定中更換。'),
        const CharacterPicker(),
        t('下一步 →'),
      ),
      _ => (
        t('選擇 UI 外觀'),
        t('之後可在設定中更換。'),
        const ThemePicker(),
        t('開始使用 ✦'),
      ),
    };
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: p.card,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: p.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        color: p.text,
                      ),
                    ),
                    if (hint.isNotEmpty) Hint(hint),
                    const SizedBox(height: 18),
                    picker,
                    const SizedBox(height: 22),
                    Align(
                      alignment: Alignment.centerRight,
                      child: FilledButton(
                        onPressed: _next,
                        child: Text(button),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
